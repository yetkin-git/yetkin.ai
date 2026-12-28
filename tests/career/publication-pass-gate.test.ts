import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPublicSealVisible, YETKINCV_PASS_SCORE } from "@/lib/career/yetkincv";
import { HOME_TRUST_BADGES } from "@/lib/pricing/home-trust-badges";
import { isWalletCardRefundPaused } from "@/lib/kernel/payments/wallet-card-refund-pause";

function src(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8");
}

describe("YetkinCV baraj kapısı (ANAYASA A4, karar: gate_now)", () => {
  it("baraj 70 ve kamu görünürlüğü ücretli yayın + baraj üstü puan birlikte ister", () => {
    expect(YETKINCV_PASS_SCORE).toBe(70);
    expect(isPublicSealVisible({ sealedPublication: true, score: 70 })).toBe(true);
    expect(isPublicSealVisible({ sealedPublication: true, score: 100 })).toBe(true);
    expect(isPublicSealVisible({ sealedPublication: true, score: 69 })).toBe(false);
    expect(isPublicSealVisible({ sealedPublication: true, score: 0 })).toBe(false);
    expect(isPublicSealVisible({ sealedPublication: false, score: 95 })).toBe(false);
  });

  it("satın alma rotası baraj altı mühürde yayın satın almayı placeSingleCatalogPurchase'tan önce keser", () => {
    const route = src("app/api/career/yetkincv/purchase/route.ts");
    const gate = route.indexOf("if (!publication.passing)");
    expect(gate).toBeGreaterThan(-1);
    expect(route).toContain("YETKINCV_PASS_SCORE");
    expect(gate).toBeLessThan(route.indexOf("placeSingleCatalogPurchase("));
    expect(gate).toBeGreaterThan(route.indexOf("if (!publication.hasSeal)"));
  });

  it("yayın durumu baraj kuralını uygular ve sahip görünümünü belirler", () => {
    const publication = src("lib/career/yetkincv-publication.ts");
    expect(publication).toContain("passing: row.score >= YETKINCV_PASS_SCORE");
    expect(publication).toContain("published: isPublicSealVisible(row),");
    expect(publication).toContain("return row ? { published: isPublicSealVisible(row) } : null;");
    expect(publication).toContain('event: "career.publication.below_pass"');
  });

  it("baraj kontrolü idempotent yayın kontrolünden sonra gelir (webhook yeniden gönderimi alarm üretmez)", () => {
    const publication = src("lib/career/yetkincv-publication.ts");
    const alreadyPublished = publication.indexOf('return { applied: false, reason: "already_published" };');
    const belowPass = publication.indexOf("if (seal.score < YETKINCV_PASS_SCORE) {");
    expect(alreadyPublished).toBeGreaterThan(-1);
    expect(belowPass).toBeGreaterThan(alreadyPublished);
  });

  it("kamu kartı, uzman dizini, iletişim ve hash kartı aynı baraj kuralını kullanır", () => {
    const cvStore = src("lib/career/cv-store.ts");
    expect(cvStore).toContain("score: { gte: YETKINCV_PASS_SCORE }");
    expect(cvStore).toContain("if (!seal || !isPublicSealVisible(seal)) {");

    const directory = src("lib/career/talent-directory-load.ts");
    expect(directory).toContain("sealedPublication: true, score: { gte: YETKINCV_PASS_SCORE }");

    const contact = src("app/api/career/contact/route.ts");
    expect(contact).toContain("score: true");
    expect(contact).toContain("if (!seal || !isPublicSealVisible(seal)) {");

    const store = src("lib/career/yetkincv-store.ts");
    expect(store).toContain("published: isPublicSealVisible(row),");
    expect(store).not.toContain("published: row.sealedPublication,");
  });

  it("vize sayfası baraj altı puanda satın alma düğmesi göstermez", () => {
    const page = src("app/(public)/vize/[id]/page.tsx");
    expect(page).toContain("seal.score >= YETKINCV_PASS_SCORE ? (");
    expect(page).toContain("<YetkinCvPublicationCta");
    expect(page).toContain("Puan satın alınmaz; test sonucundan doğar.");
  });
});

describe("Güven taahhüdü ve kart iadesi duraklatması (karar: trust_token=add, card_refund_route=pause)", () => {
  it("canlı güven rozeti kart numarası yerine yenileme belirtecinin tutulduğunu söyler", () => {
    const paytr = HOME_TRUST_BADGES.find((badge) => badge.id === "paytr");
    expect(paytr?.hint).toContain("yenileme için ödeme sağlayıcısı belirteci tutulur");
    expect(paytr?.hint).toContain("Kart numaran saklanmaz");
    expect(HOME_TRUST_BADGES.map((badge) => `${badge.label} ${badge.hint}`).join("\n")).not.toMatch(/Türk Lirası|₺/);
  });

  it("kart iadesi varsayılan olarak duraklatılmıştır", () => {
    expect(isWalletCardRefundPaused()).toBe(true);
  });

  it("iade rotası oturum doğrulamasından sonra, rate limit ve idempotency'den önce duraklatmayı uygular", () => {
    const route = src("app/api/(kernel)/wallet/refund/route.ts");
    const session = route.indexOf("await requireSession(request)");
    const pause = route.indexOf("if (isWalletCardRefundPaused()) {");
    const rateLimit = route.indexOf("applyHttpRateLimit(request");
    const idempotency = route.indexOf("settleHttpIdempotency(");
    expect(session).toBeGreaterThan(-1);
    expect(pause).toBeGreaterThan(session);
    expect(rateLimit).toBeGreaterThan(pause);
    expect(idempotency).toBeGreaterThan(pause);
  });
});
