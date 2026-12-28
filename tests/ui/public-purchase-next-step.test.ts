import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommercePage from "@/app/(public)/e-ticaret/page";
import PricingPage from "@/app/(public)/fiyatlandirma/page";
import HibePage from "@/app/(public)/hibe/page";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { resolveAuthCallbackNext, resolvePostLoginPath } from "@/lib/kernel/auth/redirects";
import { toAmountMinor } from "@/lib/kernel/money/amount-minor";
import { loadPublicPricingVitrine } from "@/lib/pricing/public-vitrine";
import { TEZGAH_CREDIT_PACK_SIZE, TEZGAH_PATH } from "@/lib/tezgah/catalog";
import {
  resetTezgahEntitlementReadersForTests,
  setTezgahEntitlementReadersForTests,
} from "@/lib/tezgah/paid-lane";
import { parseHibeTab } from "@/lib/yetkinhibe/os-brief";

const stubs = vi.hoisted(() => ({
  findActiveEntry: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/kernel/pricing/prisma-catalog-store", () => ({
  createPrismaPriceCatalogStore: () => ({ findActiveEntry: stubs.findActiveEntry }),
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

function setCatalogAmount(
  creditPack: number | null,
  grantDossier: number | null = 49_350,
  grantAgency: number | null = null,
): void {
  setTezgahEntitlementReadersForTests({
    catalogAmount: async (module, unit) => {
      if (module === "tezgah" && unit === "credit-pack") return creditPack;
      if (module === "hibe" && unit === "dossier") return grantDossier;
      if (module === "hibe" && unit === "agency") return grantAgency;
      return null;
    },
  });
}

describe("public purchase next steps", () => {
  beforeEach(() => {
    stubs.getSession.mockResolvedValue(null);
    stubs.findActiveEntry.mockImplementation(async (moduleKey: string, unitKey: string) => {
      const activeTezgahUnit = unitKey === "pro" || unitKey.startsWith("hosted-");
      if (moduleKey !== "commerce" && !(moduleKey === "tezgah" && activeTezgahUnit)) return null;
      return {
        id: `${moduleKey}:${unitKey}`,
        moduleKey,
        unitKey,
        unitType: "MINOR",
        amountMinor: toAmountMinor(34_870),
        currencyCode: "TRY",
        isActive: true,
        minMinor: null,
        maxMinor: null,
      };
    });
    setCatalogAmount(12_340);
  });

  afterEach(() => {
    resetTezgahEntitlementReadersForTests();
    vi.resetAllMocks();
  });

  it("carries explicit Commerce plans through registration, login and the member link", async () => {
    const renderCommerce = async (plan?: string) =>
      renderToStaticMarkup(await CommercePage({ searchParams: Promise.resolve({ plan }) }));

    const anonymous = await renderCommerce("scale");
    const target = "/panel/e-ticaret?plan=scale";
    expect(anonymous).toContain("Hesap açmak denemeyi başlatmaz; panelde VKN/TCKN ve ₺1 kart doğrulamasıyla başlar.");
    expect(anonymous).toContain("API anahtarların şifreli saklanır");
    expect(anonymous).toContain("Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez");
    expect(anonymous).toContain("Başlangıç tek pazaryeri / dört kanal Büyüme ve üzerindedir");
    expect(resolveAuthCallbackNext({ next: nextFrom(anonymous, "register", target), type: "signup" })).toBe(target);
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

  it("renders monthly plans as three aligned columns with one trial note and a separate credit block", async () => {
    const html = renderToStaticMarkup(await renderPricing());
    const cards = [...html.matchAll(/<article data-vitrine-item="commerce:[a-z]+"[\s\S]*?<\/article>/gu)].map(
      (match) => match[0],
    );
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card).not.toContain("data-pricing-decision");
      expect(card.match(/otomatik yenilenir/gu)).toHaveLength(1);
      expect(card.match(/data-vitrine-trial-headline/gu)).toHaveLength(1);
      expect(card).toContain("data-pricing-cta");
    }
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

  it("renders the static decision guide and commerce plan boundary before package groups", async () => {
    const html = renderToStaticMarkup(await renderPricing());
    expect(html).toContain('data-pricing-decision-guide=""');
    expect(html.indexOf('data-pricing-decision-guide=""')).toBeLessThan(
      html.indexOf('data-pricing-group="commerce"'),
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
});
