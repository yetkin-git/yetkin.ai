import { beforeEach, describe, expect, it } from "vitest";
import {
  TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE,
  TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE,
} from "@/lib/tezgah/catalog";
import { peekTezgahQuota, resetTezgahQuotaForTests } from "@/lib/tezgah/quota";
import { resetTetkikDomainClaimsForTests } from "@/lib/tezgah/tetkik/domain-claim";
import { TETKIK_PUBLIC_STORE_FAIL, type PublicTetkikSnapshot } from "@/lib/tezgah/tetkik/public-report";
import { publishGatedPublicTetkik } from "@/lib/tezgah/tetkik/public-gate";

const NOW = new Date("2026-11-14T12:00:00+03:00");

function snapshot(url: string): PublicTetkikSnapshot {
  return {
    score: 61,
    maxScore: 100,
    disclaimer: "Ölçülen kontrol listesi; garanti değildir.",
    measuredAt: NOW.toISOString(),
    url,
    pageTitle: "Örnek",
    ttfbMs: 120,
    htmlBytes: 2048,
    checks: [
      { id: "title", label: "Başlık", earned: 10, weight: 10, passed: true, detail: "var", opportunity: "" },
    ],
    opportunities: [],
    action: { stage: "ready", title: "Hazır", body: "Devam et." },
  };
}

const deps = {
  now: () => NOW,
  measure: async (rawUrl: string) => ({ ok: true as const, snapshot: snapshot(rawUrl) }),
  persist: async () => ({ id: "A".repeat(22) }),
};

describe("/tetkik kamu hattı — çift kilit", () => {
  beforeEach(() => {
    resetTezgahQuotaForTests();
    resetTetkikDomainClaimsForTests();
  });

  it("hesap kilidi: aynı hesap ikinci analizi ücretsiz alamaz; misafir mesajı kredi yolunu söyler", async () => {
    const first = await publishGatedPublicTetkik(
      { actorId: "guest:gate-a", guest: true, url: "https://ornek-firin.com" },
      deps,
    );
    expect(first).toMatchObject({ ok: true, score: 61 });
    const second = await publishGatedPublicTetkik(
      { actorId: "guest:gate-a", guest: true, url: "https://baska-site.com" },
      deps,
    );
    expect(second).toMatchObject({ ok: false, status: 429, error: TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE });
    expect(TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE).toContain("tekil üretim kredisiyle");
    expect(TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE).not.toMatch(/Aylık|Pro paket/);
  });

  it("alan adı kilidi: başka hesap aynı alan adını ücretsiz analiz edemez", async () => {
    expect(
      await publishGatedPublicTetkik({ actorId: "guest:gate-b", guest: true, url: "https://ornek-firin.com" }, deps),
    ).toMatchObject({ ok: true });
    const other = await publishGatedPublicTetkik(
      { actorId: "guest:gate-c", guest: true, url: "https://www.ornek-firin.com/iletisim" },
      deps,
    );
    expect(other).toMatchObject({ ok: false, status: 402, error: TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE });
    expect(TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE).toContain("alan adı başına 1 kez");
    expect(TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE).toContain("tekil üretim kredisiyle");
    // Reddedilen aktörün hakkı yanmaz.
    expect(await peekTezgahQuota("guest:gate-c", true, NOW, "tetkik")).toMatchObject({ used: 0, remaining: 1 });
  });

  it("ölçüm veya saklama başarısızsa hak iade edilir ve alan adı kilitlenmez", async () => {
    const failedStore = await publishGatedPublicTetkik(
      { actorId: "guest:gate-d", guest: true, url: "https://ornek-firin.com" },
      { ...deps, persist: async () => null },
    );
    expect(failedStore).toMatchObject({ ok: false, status: 503, error: TETKIK_PUBLIC_STORE_FAIL });
    expect(await peekTezgahQuota("guest:gate-d", true, NOW, "tetkik")).toMatchObject({ used: 0, remaining: 1 });

    const failedMeasure = await publishGatedPublicTetkik(
      { actorId: "guest:gate-d", guest: true, url: "https://ornek-firin.com" },
      { ...deps, measure: async () => ({ ok: false as const, error: "okunamadı", status: 503 as const }) },
    );
    expect(failedMeasure).toMatchObject({ ok: false, status: 503 });
    expect(await peekTezgahQuota("guest:gate-d", true, NOW, "tetkik")).toMatchObject({ used: 0, remaining: 1 });

    // Alan adı hâlâ boş: başka aktör ücretsiz alabilir.
    expect(
      await publishGatedPublicTetkik({ actorId: "guest:gate-e", guest: true, url: "https://ornek-firin.com" }, deps),
    ).toMatchObject({ ok: true });
  });

  it("geçersiz adres 400 ile reddedilir ve hak yakmaz", async () => {
    const result = await publishGatedPublicTetkik(
      { actorId: "guest:gate-f", guest: true, url: "http://127.0.0.1" },
      deps,
    );
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(await peekTezgahQuota("guest:gate-f", true, NOW, "tetkik")).toMatchObject({ used: 0 });
  });

  it("Tezgâh hattıyla aynı sayaç satırını kullanır: ikinci hat ayrı hak vermez", async () => {
    await publishGatedPublicTetkik({ actorId: "guest:gate-g", guest: true, url: "https://ornek-firin.com" }, deps);
    const snap = await peekTezgahQuota("guest:gate-g", true, NOW, "tetkik");
    expect(snap).toMatchObject({ allowed: false, remaining: 0, used: 1, limit: 1 });
  });
});
