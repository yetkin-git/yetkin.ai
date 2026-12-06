"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import { CheckoutConsentFields } from "@/components/legal/checkout-consent-fields";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { CHECKOUT_LEGAL_CONSENT_PAYLOAD } from "@/lib/kernel/legal/checkout-consent";
import { readPaytrIframeSrcFromCheckout } from "@/lib/kernel/payments/paytr/iframe-embed";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";
import type { OwnerBoard, OwnerSiteView } from "@/lib/tezgah/hosting/owner-board";

/**
 * Site yönetimi: yayınlar, abonelik, özel alan adı ve «Sitemi Güncelle → Önizle → Onayla ve Yayınla».
 * Tutar ve hak sayıları sunucudan gelir; burada sabit fiyat yoktur. Önizleme, yayındaki sayfayla
 * aynı kum havuzlu iframe'de basılır (betik çalışmaz, çerez okunamaz).
 */

const PREVIEW_SANDBOX = "allow-popups allow-popups-to-escape-sandbox allow-forms";
const FIELD =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]";

type Envelope<T> = { ok?: boolean; error?: string; data?: T } | null;

async function postJson<T>(
  url: string,
  payload: unknown,
  headers: Record<string, string> = {},
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(
      url,
      withRailApiVersion({
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(payload),
      }),
    );
    const body = (await response.json().catch(() => null)) as Envelope<T>;
    if (!response.ok || body?.ok === false || !body?.data) {
      return { ok: false, error: typeof body?.error === "string" ? body.error : "İşlem tamamlanamadı." };
    }
    return { ok: true, data: body.data };
  } catch {
    return { ok: false, error: "Bağlantı kurulamadı. Yeniden dene." };
  }
}

function formatDate(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

function statusLabel(site: OwnerSiteView): string {
  if (site.status === "suspended") {
    return "Askıda";
  }
  if (site.live) {
    return "Yayında";
  }
  if (site.status === "active") {
    return "Abonelik bitti";
  }
  return "Yayın kapalı";
}

type DomainResult = {
  verified: boolean;
  domain: string;
  targets: { cname: string; a: string };
  provider: string;
};

function SiteCard({
  site,
  board,
  consentReady,
  onPay,
  pendingTier,
}: {
  site: OwnerSiteView;
  board: OwnerBoard;
  consentReady: boolean;
  onPay: (slug: string, tier: string) => void;
  pendingTier: string | null;
}) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [draft, setDraft] = useState<string | null>(site.draftHtml);
  const [quota, setQuota] = useState(site.revisionQuotaRemaining);
  const [busy, setBusy] = useState<"revise" | "approve" | "domain" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [domain, setDomain] = useState(site.customDomain ?? "");
  const [domainResult, setDomainResult] = useState<DomainResult | null>(null);

  const canEdit = site.live && quota > 0;
  const canDomain = site.live && site.domainAllowedByTier;

  async function revise() {
    setBusy("revise");
    setError("");
    setMessage("");
    const result = await postJson<{ draftHtml: string; revisionQuotaRemaining: number }>(
      "/api/tezgah/dukkan/revise",
      { slug: site.slug, instruction },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(result.data.draftHtml);
    setQuota(result.data.revisionQuotaRemaining);
    setInstruction("");
    setMessage("Önizleme hazır. Beğendiysen «Onayla ve Yayınla»ya bas; canlı site o zaman değişir.");
  }

  async function approve() {
    setBusy("approve");
    setError("");
    setMessage("");
    const result = await postJson<{ path: string }>("/api/tezgah/dukkan/approve-revision", { slug: site.slug });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(null);
    setMessage("Yayınlandı. Canlı site yeni haliyle güncellendi.");
    router.refresh();
  }

  async function attachDomain() {
    setBusy("domain");
    setError("");
    setMessage("");
    const result = await postJson<DomainResult>("/api/tezgah/dukkan/domain", { slug: site.slug, domain });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDomainResult(result.data);
    router.refresh();
  }

  return (
    <article
      data-hosted-site-card={site.slug}
      className="grid gap-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-[var(--foreground)]">{site.title}</h3>
          <p className="text-sm text-[var(--muted)]">yetkin.ai/v/{site.slug}</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold text-[var(--foreground)]">{statusLabel(site)}</p>
          <p className="text-[var(--muted)]">
            Paket: {site.tier} · Bitiş: {formatDate(site.subscriptionEndsAt)}
          </p>
          <p className="text-[var(--muted)]">Kalan sohbet revizyonu: {quota}</p>
        </div>
      </header>

      {site.live ? (
        <LinkButton href={`/v/${site.slug}`} variant="outline" size="sm" target="_blank" rel="noopener noreferrer">
          Canlı siteyi aç
        </LinkButton>
      ) : null}

      <section className="grid gap-2" aria-label="Yayın aboneliği">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Yayın aboneliği · 30 gün · otomatik yenileme yok
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {board.offers.map((offer) => (
            <div key={offer.tier} className="grid gap-2 rounded-2xl border border-[var(--border)] p-3">
              <p className="text-sm font-semibold text-[var(--foreground)]">{offer.label}</p>
              <ul className="grid gap-1 text-xs text-[var(--muted)]">
                {offer.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              {offer.open ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={!consentReady || pendingTier !== null}
                  onClick={() => onPay(site.slug, offer.tier)}
                >
                  {offer.priceLabel} · {site.live ? "Yenile" : "Başlat"}
                </Button>
              ) : (
                <p className="text-xs text-[var(--muted)]">Satın alma kapalı</p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-2" aria-label="Özel alan adı">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Özel alan adı</p>
        {canDomain ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-2">
              <input
                className={`${FIELD} max-w-sm`}
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
                placeholder="ornekisletme.com"
                inputMode="url"
                autoCapitalize="none"
                aria-label="Alan adı"
              />
              <Button type="button" size="sm" disabled={busy !== null || domain.trim().length < 4} onClick={() => void attachDomain()}>
                {busy === "domain" ? "Doğrulanıyor" : "Bağla ve doğrula"}
              </Button>
            </div>
            {site.customDomain ? (
              <p className="text-sm text-[var(--muted)]">
                {site.customDomain} · {site.domainVerified ? "DNS doğrulandı" : "DNS doğrulanmadı"}
              </p>
            ) : null}
            {domainResult && !domainResult.verified ? (
              <p className="text-sm text-[var(--muted)]">
                DNS&apos;e CNAME {domainResult.targets.cname} veya A {domainResult.targets.a} kaydı ekle; yayılınca
                yeniden doğrula.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm leading-6 text-[var(--muted)]">
            {site.live
              ? "Özel alan adı Standart veya Kurumsal Yayın paketinde. Yukarıdan paketini yükselt."
              : "Özel alan adı için yayın aboneliğin aktif olmalı. Yukarıdan bir paket başlat."}
          </p>
        )}
      </section>

      <section className="grid gap-2" aria-label="Sohbetle güncelle">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Sitemi Güncelle → Önizle → Onayla ve Yayınla
        </p>
        {site.live ? (
          <>
            <textarea
              className={`${FIELD} min-h-24`}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              maxLength={1000}
              placeholder="Örn. Kampanya bandı ekle, telefon numarasını 0532 000 00 00 yap."
              aria-label="Değişiklik isteği"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!canEdit || busy !== null || instruction.trim().length < 3}
                onClick={() => void revise()}
              >
                {busy === "revise" ? "Hazırlanıyor" : "Önizle"}
              </Button>
              {draft ? (
                <Button type="button" size="sm" variant="outline" disabled={busy !== null} onClick={() => void approve()}>
                  {busy === "approve" ? "Yayınlanıyor" : "Onayla ve Yayınla"}
                </Button>
              ) : null}
            </div>
            {quota === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                Bu dönemin revizyon hakkı bitti. Paketi yenileyince hak yeniden açılır.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm leading-6 text-[var(--muted)]">
            Sohbetle güncelleme için yayın aboneliğin aktif olmalı.
          </p>
        )}
        {draft ? (
          <div className="grid gap-1">
            <p className="text-xs text-[var(--muted)]">Taslak önizleme (canlı site henüz değişmedi)</p>
            <iframe
              title={`${site.title} taslak önizleme`}
              sandbox={PREVIEW_SANDBOX}
              referrerPolicy="no-referrer"
              srcDoc={draft}
              className="h-[28rem] w-full rounded-2xl border border-[var(--border)] bg-white"
            />
          </div>
        ) : null}
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
      </section>
    </article>
  );
}

function PublishForm({ board }: { board: OwnerBoard }) {
  const router = useRouter();
  const [outputId, setOutputId] = useState(board.archive[0]?.id ?? "");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function publish() {
    setBusy(true);
    setError("");
    const result = await postJson<{ slug: string }>("/api/tezgah/dukkan/publish", {
      outputId,
      slug: slug.trim().toLowerCase(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSlug("");
    router.refresh();
  }

  if (board.archive.length === 0) {
    return (
      <p className="text-sm leading-6 text-[var(--muted)]">
        Yayınlanacak site yok. Önce Tezgâh&apos;ta bir Web Site veya Mobil Vitrin üret; çıktı arşivine düşer.
      </p>
    );
  }
  return (
    <div className="grid gap-2">
      <select className={FIELD} value={outputId} onChange={(event) => setOutputId(event.target.value)} aria-label="Arşiv çıktısı">
        {board.archive.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title} ({item.toolKey})
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <input
          className={`${FIELD} max-w-xs`}
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          placeholder="ornek-isletme"
          autoCapitalize="none"
          aria-label="Site adresi"
        />
        <Button type="button" size="sm" disabled={busy || slug.trim().length < 3} onClick={() => void publish()}>
          {busy ? "Kaydediliyor" : "Siteyi ekle"}
        </Button>
      </div>
      <p className="text-xs text-[var(--muted)]">
        Site yayına, yayın aboneliği başlayınca girer. Adres: yetkin.ai/v/adres
      </p>
      {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
    </div>
  );
}

export function HostedSitesPanel({ board }: { board: OwnerBoard }) {
  const router = useRouter();
  const [distanceAccepted, setDistanceAccepted] = useState(false);
  const [digitalAccepted, setDigitalAccepted] = useState(false);
  const [pendingTier, setPendingTier] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);

  const consentReady = board.billingReady && distanceAccepted && digitalAccepted;

  async function pay(slug: string, tier: string) {
    if (!consentReady) {
      return;
    }
    setPendingTier(tier);
    setError("");
    setIframeUrl(null);
    const result = await postJson<Record<string, unknown>>(
      "/api/tezgah/dukkan/subscribe",
      { slug, tier, ...CHECKOUT_LEGAL_CONSENT_PAYLOAD },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    setPendingTier(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.data.kind === "settled") {
      window.location.reload();
      return;
    }
    const src = readPaytrIframeSrcFromCheckout(result.data);
    if (!src) {
      setError("Ödeme penceresi açılmadı.");
      return;
    }
    setIframeUrl(src);
  }

  return (
    <div className="grid gap-4 print:hidden" data-hosted-sites-panel="">
      <section className="grid gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold text-[var(--foreground)]">Yeni site ekle</h2>
        <PublishForm board={board} />
      </section>

      <section className="grid gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold text-[var(--foreground)]">Ödeme</h2>
        {board.billingReady ? null : (
          <div className="grid gap-2">
            <p className="text-sm text-[var(--muted)]">Fatura künyesi olmadan tahsilat açılmaz.</p>
            <LinkButton href="/profil" variant="outline" size="sm">
              Fatura künyesi
            </LinkButton>
          </div>
        )}
        <CheckoutConsentFields
          distanceAccepted={distanceAccepted}
          digitalAccepted={digitalAccepted}
          onDistanceChange={setDistanceAccepted}
          onDigitalChange={setDigitalAccepted}
        />
        {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
        {iframeUrl ? (
          <PaytrCheckoutIframe
            src={iframeUrl}
            title="Site yayın aboneliği ödemesi"
            onReturn={(event) => {
              if (!event.ok || !event.merchantOid) {
                return;
              }
              router.refresh();
            }}
          />
        ) : null}
      </section>

      {board.sites.length === 0 ? (
        <p className="text-sm leading-6 text-[var(--muted)]">Henüz bir siten yok. Yukarıdan arşivinden ekle.</p>
      ) : (
        board.sites.map((site) => (
          <SiteCard
            key={site.id}
            site={site}
            board={board}
            consentReady={consentReady}
            onPay={(slug, tier) => void pay(slug, tier)}
            pendingTier={pendingTier}
          />
        ))
      )}
    </div>
  );
}
