import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommercePage from "@/app/(public)/e-ticaret/page";
import PricingPage from "@/app/(public)/fiyatlandirma/page";
import HibePage from "@/app/(public)/hibe/page";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { resolveAuthCallbackNext, resolvePostLoginPath } from "@/lib/kernel/auth/redirects";
import { toAmountMinor } from "@/lib/kernel/money/amount-minor";
import type { PriceCatalogEntrySnapshot } from "@/lib/kernel/pricing/catalog";
import { commerceStarterPriceAnchorLine, loadPublicPricingVitrine } from "@/lib/pricing/public-vitrine";
import { TEZGAH_CREDIT_PACK_SIZE, TEZGAH_PATH } from "@/lib/tezgah/catalog";
import { parseHibeTab } from "@/lib/yetkinhibe/os-brief";

const stubs = vi.hoisted(() => ({
  findActiveEntry: vi.fn(),
  listActiveEntriesByKeys: vi.fn(),
  getSession: vi.fn(),
  catalogAmounts: {
    creditPack: 12_340 as number | null,
    grantDossier: 49_350 as number | null,
    grantAgency: null as number | null,
  },
}));

vi.mock("@/lib/kernel/pricing/prisma-catalog-store", () => ({
  createPrismaPriceCatalogStore: () => ({
    findActiveEntry: stubs.findActiveEntry,
    listActiveEntriesByKeys: stubs.listActiveEntriesByKeys,
  }),
}));

vi.mock("@/lib/kernel/auth/session", () => ({ getSession: stubs.getSession }));

vi.mock("@/components/pricing/pricing-checkout-tracker", () => ({ PricingCheckoutTracker: () => null }));
vi.mock("@/components/tezgah/guest-checkout-card", () => ({ TezgahGuestCheckoutCard: () => null }));

function nextFrom(html: string, type: "register" | "login", target: string): string | null {
  const expected = `/${type}?next=${encodeURIComponent(target)}`;
  expect(html).toContain(`href="${expected}"`);
  return new URL(expected, "https://yetkin.ai").searchParams.get("next");
}

function renderPricing(odeme?: string) {
  return PricingPage({ searchParams: Promise.resolve({ odeme }) });
}

function creditCard(html: string): string {
  const card = html.match(/<article data-vitrine-item="tezgah:credit-pack"[\s\S]*?<\/article>/u)?.[0];
  expect(card).toBeDefined();
  return card ?? "";
}

function catalogEntry(moduleKey: string, unitKey: string): PriceCatalogEntrySnapshot | null {
  const activeTezgahUnit = unitKey === "pro" || unitKey.startsWith("hosted-");
  let amount: number | null = null;
  if (moduleKey === "commerce") {
    amount = unitKey === "growth" ? 349_000 : unitKey === "scale" ? 749_000 : 149_000;
  } else if (moduleKey === "tezgah" && activeTezgahUnit) {
    amount = 34_870;
  } else if (moduleKey === "tezgah" && unitKey === "credit-pack") {
    amount = stubs.catalogAmounts.creditPack;
  } else if (moduleKey === "hibe" && unitKey === "dossier") {
    amount = stubs.catalogAmounts.grantDossier;
  } else if (moduleKey === "hibe" && unitKey === "agency") {
    amount = stubs.catalogAmounts.grantAgency;
  }
  if (amount == null) {
    return null;
  }
  return {
    id: `${moduleKey}:${unitKey}`,
    moduleKey,
    unitKey,
    unitType: "MINOR",
    amountMinor: toAmountMinor(amount),
    currencyCode: "TRY",
    isActive: true,
    minMinor: null,
    maxMinor: null,
  };
}

function setCatalogAmount(
  creditPack: number | null,
  grantDossier: number | null = 49_350,
  grantAgency: number | null = null,
): void {
  stubs.catalogAmounts.creditPack = creditPack;
  stubs.catalogAmounts.grantDossier = grantDossier;
  stubs.catalogAmounts.grantAgency = grantAgency;
}

describe("public purchase next steps", () => {
  beforeEach(() => {
    stubs.getSession.mockResolvedValue(null);
    stubs.findActiveEntry.mockImplementation(async (moduleKey: string, unitKey: string) =>
      catalogEntry(moduleKey, unitKey),
    );
    stubs.listActiveEntriesByKeys.mockImplementation(
      async (keys: readonly { moduleKey: string; unitKey: string }[]) =>
        keys
          .map((key) => catalogEntry(key.moduleKey, key.unitKey))
          .filter((row): row is PriceCatalogEntrySnapshot => row != null),
    );
    setCatalogAmount(12_340);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("carries explicit Commerce plans through login and the member link", async () => {
    const renderCommerce = async (plan?: string) =>
      renderToStaticMarkup(await CommercePage({ searchParams: Promise.resolve({ plan }) }));

    const anonymous = await renderCommerce("scale");
    const target = "/panel/e-ticaret?plan=scale";
    expect(anonymous).toContain("İşletme başına tek seferlik ilk ay tanışma fiyatı");
    expect(anonymous).toContain("API anahtarların şifreli saklanır");
    expect(anonymous).toContain("Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez");
    expect(anonymous).toContain("Başlangıç tek pazaryeri / dört kanal Büyüme ve üzerindedir");
    expect(anonymous).not.toContain('href="/register?next=');
    expect(resolvePostLoginPath(nextFrom(anonymous, "login", target))).toBe(target);
    expect(nextFrom(anonymous, "login", "/panel/e-ticaret?plan=starter")).toBe("/panel/e-ticaret?plan=starter");

    const noPlan = await renderCommerce("unknown");
    expect(noPlan).toContain('href="#eticaret-planlar"');
    expect(nextFrom(noPlan, "login", "/panel/e-ticaret")).toBe("/panel/e-ticaret");

    stubs.getSession.mockResolvedValue({ id: "member" });
    const member = await renderCommerce("scale");
    expect(member).toContain(`href="${target}"`);
    expect(member).toContain(PUBLIC_SEN.eTicaret.memberCta);
    expect(member).not.toContain('href="/register?next=');
  });

  it("keeps the free Hibe scan separate from price and preserves the actual project tab", async () => {
    const vitrine = await loadPublicPricingVitrine();
    expect(vitrine.grantDossier.href).toBe("/hibe#hibe-proje-dosyasi");
    expect(vitrine.grantAgency.honesty).toBe("planned");
    const anonymous = renderToStaticMarkup(await HibePage());
    const target = PUBLIC_SEN.hibe.dossierPanelHref;
    expect(anonymous).toContain("Tarama ücretsizdir ve hesap gerektirmez.");
    expect(anonymous).toContain('id="hibe-proje-dosyasi"');
    expect(anonymous).toContain(`Tek seferlik ücret: ${vitrine.grantDossier.priceLabel}.`);
    expect(anonymous).not.toContain("data-hibe-agency-vitrine");
    expect(resolvePostLoginPath(nextFrom(anonymous, "login", target))).toBe(target);
    const next = nextFrom(anonymous, "register", target);
    const callback = resolveAuthCallbackNext({ next, type: "signup" });
    expect(parseHibeTab(new URL(callback, "https://yetkin.ai").searchParams.get("sekme") ?? undefined)).toBe("proje");

    stubs.getSession.mockResolvedValue({ id: "member" });
    const member = renderToStaticMarkup(await HibePage());
    expect(member).toContain(`href="${target}"`);
    expect(member).not.toContain('href="/register?next=');

    setCatalogAmount(12_340, null);
    const unavailable = renderToStaticMarkup(await HibePage());
    expect(unavailable).toContain("şu an bir fiyat gösterilemiyor");
    expect(unavailable).not.toContain(target);
    expect(unavailable).toContain("Tarama ücretsizdir ve hesap gerektirmez.");
  });

  it("shows the live Hibe agency pack with panel bridge when catalog is open", async () => {
    setCatalogAmount(12_340, 49_350, 499_000);
    const vitrine = await loadPublicPricingVitrine();
    expect(vitrine.grantAgency).toMatchObject({
      honesty: "live",
      amountMinor: 499_000,
      href: PUBLIC_SEN.hibe.agencyVitrineHref,
    });
    const target = PUBLIC_SEN.hibe.agencyPanelHref;
    const anonymous = renderToStaticMarkup(await HibePage());
    expect(anonymous).toContain('data-hibe-agency-vitrine=""');
    expect(anonymous).toContain(`Tek seferlik ücret: ${vitrine.grantAgency.priceLabel}`);
    expect(resolvePostLoginPath(nextFrom(anonymous, "login", target))).toBe(target);
    expect(resolveAuthCallbackNext({ next: nextFrom(anonymous, "register", target), type: "signup" })).toBe(
      target,
    );

    stubs.getSession.mockResolvedValue({ id: "member" });
    const member = renderToStaticMarkup(await HibePage());
    expect(member).toContain(`href="${target}"`);
    expect(member).toContain(PUBLIC_SEN.hibe.agencyMemberCta);

    const pricing = renderToStaticMarkup(await renderPricing());
    expect(pricing).toContain('data-vitrine-item="hibe:agency"');
    expect(pricing).toContain(vitrine.grantAgency.priceLabel);
  });

  it("uses active catalog price, distinguishes credit from Pro, and does not imply immediate checkout", async () => {
    const vitrine = await loadPublicPricingVitrine();
    const creditPack = vitrine.tezgahCreditPack;
    const target = TEZGAH_PATH;
    expect(creditPack).toMatchObject({
      amountMinor: 12_340,
      title: `${TEZGAH_CREDIT_PACK_SIZE} üretim kredisi`,
      href: target,
      honesty: "live",
    });
    expect(creditPack.href).not.toContain("tool=ecommerce");
    expect(vitrine.commercePlans.map((plan) => plan.href)).toEqual([
      "/e-ticaret?plan=starter",
      "/e-ticaret?plan=growth",
      "/e-ticaret?plan=scale",
    ]);

    const anonymous = creditCard(renderToStaticMarkup(await renderPricing()));
    expect(anonymous).toContain("Üretim kredisi için hesap aç");
    expect(anonymous).toContain("Üretim hakkın dolduğunda");
    expect(anonymous).toContain("ücretsiz kotadan ve 30 günlük Pro erişiminden ayrıdır");
    const next = nextFrom(anonymous, "register", target);
    const callback = resolveAuthCallbackNext({ next, type: "signup" });
    expect(callback).toBe(target);
    const callbackUrl = new URL(callback, "https://yetkin.ai");
    expect(callbackUrl.pathname).toBe("/tezgah");
    expect(callbackUrl.searchParams.get("tool")).toBeNull();

    stubs.getSession.mockResolvedValue({ id: "member" });
    const member = creditCard(renderToStaticMarkup(await renderPricing()));
    expect(member).toContain(`href="${target}"`);
    expect(member).toContain("Tezgâh’a git");
    expect(member).not.toContain("Üretim kredisi için hesap aç");
  });

  it("keeps YetkinCV and Kurumsal sales badges honest when catalog rows are absent", async () => {
    const vitrine = await loadPublicPricingVitrine();
    expect(vitrine.yetkinCv).toMatchObject({
      honesty: "planned",
      amountMinor: null,
      href: "/career#yetkincv",
    });
    expect(vitrine.kurumsal).toMatchObject({
      honesty: "planned",
      amountMinor: null,
      href: "/kurumsal",
    });

    const html = renderToStaticMarkup(await renderPricing());
    const cvStart = html.indexOf('<article data-vitrine-item="career:yetkincv-exam"');
    const cvCard = html.slice(cvStart, html.indexOf("</article>", cvStart));
    const kurumsalStart = html.indexOf('<article data-vitrine-item="kurumsal"');
    const kurumsalCard = html.slice(kurumsalStart, html.indexOf("</article>", kurumsalStart));
    expect(cvCard).toContain("Liste hazırlanıyor");
    expect(cvCard).toContain("Ücretsiz YetkinCV sınavına git");
    expect(cvCard).not.toContain(">Açık<");
    expect(kurumsalCard).toContain("Liste hazırlanıyor");
    expect(kurumsalCard).toContain("Kurumsal teklife git");
    expect(kurumsalCard).not.toContain(">Açık<");
  });

  it("renders monthly plans as three aligned columns with first-month prices and a separate credit block", async () => {
    const html = renderToStaticMarkup(await renderPricing());
    const cards = [...html.matchAll(/<article data-vitrine-item="commerce:[a-z]+"[\s\S]*?<\/article>/gu)].map(
      (match) => match[0],
    );
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card).not.toContain("data-pricing-decision");
      expect(card).toContain("data-pricing-cta");
      expect(card).toContain("data-vitrine-trial-headline");
      expect(card).toContain("Sonraki aylar");
    }
    expect(cards[0]).toContain("₺149");
    expect(cards[0]).toContain("%90 ilk ay");
    expect(cards[0]).toContain("Sonraki aylar ₺1.490 / ay");
    expect(cards[1]).toContain("₺349");
    expect(cards[1]).toContain("%90 ilk ay");
    expect(cards[2]).toContain("₺3.745");
    expect(cards[2]).toContain("%50 ilk ay");
    expect(html.match(/data-vitrine-trial-headline/gu)).toHaveLength(3);
    const plansGrid = html.match(/data-pricing-commerce-plans=""[\s\S]*?data-pricing-micro="grid"/u)?.[0];
    expect(plansGrid).toBeDefined();
    expect(plansGrid).not.toContain("tezgah:credit-pack");
    expect(html).not.toContain("data-pricing-renewal-floor");
    expect(html).not.toContain("/aydan başlayan plan");
    // Yeni IA: ana ürün (Commerce) önce, Tezgâh ikinci, Ek Hizmetler sonra.
    expect(html.indexOf("data-pricing-commerce-plans")).toBeLessThan(
      html.indexOf("tezgah:credit-pack"),
    );
    expect(html.indexOf("tezgah:credit-pack")).toBeLessThan(
      html.indexOf("data-pricing-hosted-plans"),
    );
    expect(html).toContain("data-pricing-hosted-plans");
    expect(html).toContain("tezgah:hosted-basit");
  });

  it("builds the first-viewport price anchor only from a live starter catalog row", async () => {
    const vitrine = await loadPublicPricingVitrine();
    const starter = vitrine.commercePlans.find((plan) => plan.id === "commerce:starter");
    expect(commerceStarterPriceAnchorLine(starter)).toBe(
      "Başlangıç: ilk ay ₺149, sonrasında ayda ₺1.490 (KDV dahil).",
    );
    expect(commerceStarterPriceAnchorLine({ ...starter!, honesty: "planned" })).toBeNull();
  });

  it("keeps canonical first-month fields on commerce plans even while checkout rows are planned", async () => {
    const withoutCommerceRows = async (moduleKey: string, unitKey: string) =>
      moduleKey === "commerce" ? null : catalogEntry(moduleKey, unitKey);
    stubs.findActiveEntry.mockImplementation(withoutCommerceRows);
    stubs.listActiveEntriesByKeys.mockImplementation(
      async (keys: readonly { moduleKey: string; unitKey: string }[]) =>
        keys
          .map((key) => (key.moduleKey === "commerce" ? null : catalogEntry(key.moduleKey, key.unitKey)))
          .filter((row): row is PriceCatalogEntrySnapshot => row != null),
    );

    const vitrine = await loadPublicPricingVitrine();
    expect(vitrine.commercePlans.map((plan) => plan.honesty)).toEqual(["planned", "planned", "planned"]);
    expect(vitrine.commercePlans.map((plan) => plan.href)).toEqual([null, null, null]);
    expect(vitrine.commercePlans.map((plan) => plan.introAmountMinor)).toEqual([14_900, 34_900, 374_500]);
    expect(vitrine.commercePlans.map((plan) => plan.renewalAmountMinor)).toEqual([149_000, 349_000, 749_000]);
    expect(vitrine.commercePlans.map((plan) => plan.introDiscountPercent)).toEqual([90, 90, 50]);
    expect(vitrine.commercePlans.map((plan) => plan.renewalLabel)).toEqual([
      "Sonraki aylar ₺1.490 / ay",
      "Sonraki aylar ₺3.490 / ay",
      "Sonraki aylar ₺7.490 / ay",
    ]);
  });

  it("routes hosted package CTA through draft production for guests and Sitelerim for members", async () => {
    const guest = renderToStaticMarkup(await renderPricing());
    expect(guest.match(/href="\/tezgah\?tool=dukkan"/gu)).toHaveLength(3);
    expect(guest).not.toContain('href="/tezgah/sitelerim"');
    expect(guest).toContain("Önce site taslağını üret");
    expect(guest).toContain("yayın paketi bu taslağa bağlanır");

    stubs.getSession.mockResolvedValue({ id: "member" });
    const member = renderToStaticMarkup(await renderPricing());
    expect(member.match(/href="\/tezgah\/sitelerim"/gu)).toHaveLength(3);
    expect(member).not.toContain('href="/tezgah?tool=dukkan"');
    expect(member).toContain("Sitelerime git");
  });

  it("renders commerce plan cards before the static decision guide", async () => {
    const html = renderToStaticMarkup(await renderPricing());
    expect(html).toContain('data-pricing-decision-guide=""');
    expect(html.indexOf('data-pricing-commerce-plans=""')).toBeLessThan(
      html.indexOf('data-pricing-decision-guide=""'),
    );
    for (const label of [
      "Pazaryerlerimi yönetmek istiyorum",
      "İçerik veya site üretmek istiyorum",
      "Hibe / destek dosyası lazım",
      "Aday veya ekip değerlendiriyorum",
    ]) {
      expect(html).toContain(label);
    }
    for (const anchor of ["pricing-commerce", "pricing-tezgah", "pricing-hibe", "pricing-kurumsal"]) {
      expect(html).toContain(`href="#${anchor}"`);
      expect(html).toContain(`id="${anchor}"`);
    }
    expect(html).toContain("Başlangıç 1 pazaryeri içindir.");
    expect(html).toContain("Büyüme ve üzerindedir.");
  });

  it.each([null, 12_341])("does not offer missing or invalid credit prices (%s)", async (amount) => {
    setCatalogAmount(amount);
    const vitrine = await loadPublicPricingVitrine();
    expect(vitrine.tezgahCreditPack).toMatchObject({ amountMinor: null, href: null, honesty: "planned" });
    const html = creditCard(renderToStaticMarkup(await renderPricing()));
    expect(html).toContain("Şu an satışa kapalı");
    // K2: planned kartta satın alma yok; yalnız ücretsiz deneme / aktivasyon soft CTA.
    expect(html).toContain('data-pricing-intent="try_free_while_planned"');
    expect(html).not.toContain('data-pricing-intent="buy"');
  });

  it("eşzamanlı soğuk vitrin okumaları tek katalog sorgusunu paylaşır", async () => {
    delete (globalThis as { __yetkinPublicPricingVitrine?: unknown }).__yetkinPublicPricingVitrine;
    let releaseRows!: (rows: PriceCatalogEntrySnapshot[]) => void;
    stubs.listActiveEntriesByKeys.mockImplementation(
      () => new Promise<PriceCatalogEntrySnapshot[]>((resolve) => {
        releaseRows = resolve;
      }),
    );

    const firstPromise = loadPublicPricingVitrine();
    const secondPromise = loadPublicPricingVitrine();
    await new Promise((resolve) => setImmediate(resolve));
    expect(stubs.listActiveEntriesByKeys).toHaveBeenCalledTimes(1);

    releaseRows([]);
    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(first).toBe(second);
  });

  it("DB connection timeout'ta son canlı katalog anlık görüntüsünü korur", async () => {
    delete (globalThis as { __yetkinPublicPricingVitrine?: unknown }).__yetkinPublicPricingVitrine;
    const seeded = await loadPublicPricingVitrine();
    expect(seeded.commercePlans[0]?.honesty).toBe("live");
    expect(stubs.listActiveEntriesByKeys).toHaveBeenCalledTimes(1);

    stubs.listActiveEntriesByKeys.mockRejectedValue(
      new Error("Connection terminated due to connection timeout"),
    );
    const degraded = await loadPublicPricingVitrine();
    expect(degraded).toBe(seeded);
    expect(degraded.commercePlans[0]?.honesty).toBe("live");
    expect(stubs.listActiveEntriesByKeys).toHaveBeenCalledTimes(2);

    const backedOff = await loadPublicPricingVitrine();
    expect(backedOff).toBe(seeded);
    expect(stubs.listActiveEntriesByKeys).toHaveBeenCalledTimes(2);
  });

  it("DB connection timeout'ta fiyat uydurmadan planned fallback basar ve backoff'ta DB'yi tekrar zorlamaz", async () => {
    delete (globalThis as { __yetkinPublicPricingVitrine?: unknown }).__yetkinPublicPricingVitrine;
    stubs.listActiveEntriesByKeys.mockRejectedValue(
      new Error("Connection terminated due to connection timeout"),
    );

    const first = await loadPublicPricingVitrine();
    expect(first.tezgahPro).toMatchObject({ honesty: "planned", href: null, amountMinor: null });
    expect(first.commercePlans.map((plan) => plan.honesty)).toEqual(["planned", "planned", "planned"]);
    expect(stubs.listActiveEntriesByKeys).toHaveBeenCalledTimes(1);

    const second = await loadPublicPricingVitrine();
    expect(second.tezgahPro).toMatchObject({ honesty: "planned", href: null, amountMinor: null });
    expect(stubs.listActiveEntriesByKeys).toHaveBeenCalledTimes(1);
  });
});
