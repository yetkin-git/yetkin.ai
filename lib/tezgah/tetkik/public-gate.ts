import "server-only";

import {
  TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE,
  TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE,
  TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE,
  TEZGAH_TETKIK_PUBLIC_CREDIT_MESSAGE,
} from "@/lib/tezgah/catalog";
import { consumeTezgahQuota, peekTezgahQuota, refundTezgahQuota } from "@/lib/tezgah/quota";
import { claimTetkikDomain, isTetkikDomainClaimed } from "@/lib/tezgah/tetkik/domain-claim";
import { inspectTetkikUrl } from "@/lib/tezgah/tetkik/guard";
import {
  measureDeterministicTetkik,
  persistPublicTetkikReport,
  publicTetkikPath,
  TETKIK_PUBLIC_STORE_FAIL,
  type PublicTetkikMeasure,
  type PublicTetkikSnapshot,
} from "@/lib/tezgah/tetkik/public-report";
import { TETKIK_REJECTED_MESSAGE } from "@/lib/tezgah/tetkik/rubric";
import { normalizeTetkikSiteAddress, tetkikHostKey } from "@/lib/tezgah/tetkik/site-address";

/**
 * `/tetkik` kamu hattı da Web Site Analizi çift kilidine bağlıdır:
 *
 * 1. **Hesap kilidi:** hesap (veya misafir cihaz kovası) başına ömür boyu 1 ücretsiz analiz.
 *    `/tezgah?tool=tetkik` ile **aynı** `tetkik` / `lifetime` sayaç satırıdır; iki hat ayrı hak vermez.
 * 2. **Alan adı kilidi:** alan adı başına 1 kez ücretsiz analiz. `tetkik_domain_claims` ortaktır.
 *
 * Kamu hattı model çağırmaz ve kredi harcamaz. Hak biterse çıkış yolu Tezgâh'taki tekil kredidir
 * (`TEZGAH_TETKIK_PUBLIC_CREDIT_MESSAGE`). Ölçüm veya saklama başarısızsa hak iade edilir ve alan adı
 * kilidi yazılmaz.
 */

export type PublicTetkikGateResult =
  | { ok: true; id: string; path: string; score: number }
  | { ok: false; error: string; status: 400 | 402 | 429 | 503 };

export type PublicTetkikGateDeps = {
  now?: () => Date;
  measure?: (rawUrl: string, now: Date) => Promise<PublicTetkikMeasure>;
  persist?: (snapshot: PublicTetkikSnapshot) => Promise<{ id: string } | null>;
};

export async function publishGatedPublicTetkik(
  input: {
    actorId: string;
    guest: boolean;
    url: string;
    email?: string | null;
    emailConfirmedAt?: string | null;
  },
  deps: PublicTetkikGateDeps = {},
): Promise<PublicTetkikGateResult> {
  const now = deps.now?.() ?? new Date();
  const identity = { email: input.email, emailConfirmedAt: input.emailConfirmedAt };
  const normalized = normalizeTetkikSiteAddress(input.url);
  const inspected = inspectTetkikUrl(normalized ?? input.url);
  const host = inspected.ok ? (tetkikHostKey(inspected.url.toString()) ?? tetkikHostKey(input.url)) : null;
  if (!normalized || !inspected.ok || !host) {
    return { ok: false, error: TETKIK_REJECTED_MESSAGE, status: 400 };
  }

  // Kilit 1 (peek): hesap başına ömür boyu hak. Super Admin lane=admin ile geçer.
  const preview = await peekTezgahQuota(input.actorId, input.guest, now, "tetkik", identity);
  if (!preview.allowed) {
    return {
      ok: false,
      error:
        preview.error ??
        (input.guest ? TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE : TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE),
      status: preview.status === 400 ? 400 : 429,
    };
  }
  // Kredi hattı kamu sayfasında çalışmaz: kredi Tezgâh'ta model çağrısıyla birlikte harcanır.
  if (preview.lane === "credit") {
    return { ok: false, error: TEZGAH_TETKIK_PUBLIC_CREDIT_MESSAGE, status: 402 };
  }

  // Kilit 2 (peek): alan adı başına 1 kez; yalnız ücretsiz hat (admin kilidi atlar, claim yazmaz).
  if (preview.lane === "free" && (await isTetkikDomainClaimed(host))) {
    return { ok: false, error: TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE, status: 402 };
  }

  const slot = await consumeTezgahQuota(input.actorId, input.guest, now, null, "tetkik", identity);
  if (!slot.allowed) {
    return {
      ok: false,
      error:
        slot.error ??
        (input.guest ? TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE : TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE),
      status: slot.status === 400 ? 400 : 429,
    };
  }
  if (slot.lane === "credit") {
    // Yarış: peek'ten sonra hat krediye döndü. Rezerv serbest bırakılır, hak yazılmaz.
    await refundTezgahQuota(input.actorId, input.guest, now, slot.lane, "tetkik", { hold: slot.hold });
    return { ok: false, error: TEZGAH_TETKIK_PUBLIC_CREDIT_MESSAGE, status: 402 };
  }

  const restore = async (error: string, status: 400 | 402 | 503): Promise<PublicTetkikGateResult> => {
    await refundTezgahQuota(input.actorId, input.guest, now, slot.lane, "tetkik", {});
    return { ok: false, error, status };
  };

  const measure = deps.measure ?? ((rawUrl: string, at: Date) => measureDeterministicTetkik(rawUrl, {}, at));
  const measured = await measure(input.url, now);
  if (!measured.ok) {
    return restore(measured.error, measured.status);
  }

  // Önce saklama: başarısızsa alan adı kilidi yazılmaz, kullanıcı hakkını yakmadan yeniden dener.
  const persist = deps.persist ?? persistPublicTetkikReport;
  const saved = await persist(measured.snapshot);
  if (!saved) {
    return restore(TETKIK_PUBLIC_STORE_FAIL, 503);
  }

  // Kilit 2 (claim): yarışta ikinci aktör `claimed` alır; hak iade edilir, rapor adresi verilmez.
  if (slot.lane === "free") {
    const claim = await claimTetkikDomain(host, input.actorId, now);
    if (claim === "claimed") {
      return restore(TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE, 402);
    }
  }
  return {
    ok: true,
    id: saved.id,
    path: publicTetkikPath(saved.id),
    score: measured.snapshot.score,
  };
}
