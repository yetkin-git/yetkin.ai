import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommercePage from "@/app/(public)/e-ticaret/page";
import PricingPage from "@/app/(public)/fiyatlandirma/page";
import HibePage from "@/app/(public)/hibe/page";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { resolveAuthCallbackNext, resolvePostLoginPath } from "@/lib/kernel/auth/redirects";
import { toAmountMinor } from "@/lib/kernel/money/amount-minor";
import { loadPublicPricingVitrine } from "@/lib/pricing/public-vitrine";
import { resolveTezgahDeskTool, TEZGAH_CREDIT_PACK_SIZE } from "@/lib/tezgah/catalog";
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

function creditCard(html: string): string {
  const card = html.match(/<article data-vitrine-item="tezgah:credit-pack"[\s\S]*?<\/article>/u)?.[0];
  expect(card).toBeDefined();
  return card ?? "";
}

function setCatalogAmount(creditPack: number | null, grantDossier: number | null = 49_350): void {
  setTezgahEntitlementReadersForTests({
    catalogAmount: async (module, unit) => {
      if (module === "tezgah" && unit === "credit-pack") return creditPack;
      if (module === "hibe" && unit === "dossier") return grantDossier;
      return null;
    },
  });
}

describe("public purchase next steps", () => {
  beforeEach(() => {
    stubs.getSession.mockResolvedValue(null);
    stubs.findActiveEntry.mockImplementation(async (moduleKey: string, unitKey: string) => {
      if (moduleKey !== "commerce" && !(moduleKey === "tezgah" && unitKey === "pro")) return null;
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
    expect(anonymous).toContain("Hesap açmak denemeyi başlatmaz.");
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
    const anonymous = renderToStaticMarkup(await HibePage());
    const target = PUBLIC_SEN.hibe.dossierPanelHref;
    expect(anonymous).toContain("Tarama ücretsizdir ve hesap gerektirmez.");
    expect(anonymous).toContain('id="hibe-proje-dosyasi"');
    expect(anonymous).toContain(`Tek seferlik ücret: ${vitrine.grantDossier.priceLabel}.`);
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

  it("uses active catalog price, distinguishes credit from Pro, and does not imply immediate checkout", async () => {
    const vitrine = await loadPublicPricingVitrine();
    const creditPack = vitrine.tezgahCreditPack;
    const target = PUBLIC_SEN.home.productDescriptionHref;
    expect(creditPack).toMatchObject({
      amountMinor: 12_340,
      title: `${TEZGAH_CREDIT_PACK_SIZE} üretim kredisi`,
      href: target,
      honesty: "live",
    });
    expect(vitrine.commercePlans.map((plan) => plan.href)).toEqual([
      "/e-ticaret?plan=starter",
      "/e-ticaret?plan=growth",
      "/e-ticaret?plan=scale",
    ]);

    const anonymous = creditCard(renderToStaticMarkup(await PricingPage()));
    expect(anonymous).toContain("Üretim kredisi için hesap aç");
    expect(anonymous).toContain("Üretim hakkın dolduğunda");
    expect(anonymous).toContain("ücretsiz kotadan ve 30 günlük Pro erişiminden ayrıdır");
    const next = nextFrom(anonymous, "register", target);
    const callback = resolveAuthCallbackNext({ next, type: "signup" });
    expect(callback).toBe(target);
    expect(resolveTezgahDeskTool(new URL(callback, "https://yetkin.ai").searchParams.get("tool"))).toBe("ecommerce");

    stubs.getSession.mockResolvedValue({ id: "member" });
    const member = creditCard(renderToStaticMarkup(await PricingPage()));
    expect(member).toContain(`href="${target}"`);
    expect(member).toContain("Tezgâh’a git");
    expect(member).not.toContain("Üretim kredisi için hesap aç");
  });

  it("renders monthly plans as three aligned columns with one trial note and a separate credit block", async () => {
    const html = renderToStaticMarkup(await PricingPage());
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
    const plansGrid = html.match(/<ul class="[^"]*md:grid-cols-3">[\s\S]*?<\/ul><p[^>]*data-pricing-micro="grid"/u)?.[0];
    expect(plansGrid).toBeDefined();
    expect(plansGrid).not.toContain("tezgah:credit-pack");
    expect(html.indexOf("tezgah:credit-pack")).toBeGreaterThan(html.indexOf('data-pricing-micro="grid"'));
  });

  it.each([null, 12_341])("does not offer missing or invalid credit prices (%s)", async (amount) => {
    setCatalogAmount(amount);
    const vitrine = await loadPublicPricingVitrine();
    expect(vitrine.tezgahCreditPack).toMatchObject({ amountMinor: null, href: null, honesty: "planned" });
    const html = creditCard(renderToStaticMarkup(await PricingPage()));
    expect(html).toContain("Şu an satışa kapalı");
    expect(html).not.toContain("<a ");
  });
});
