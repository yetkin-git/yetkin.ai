import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyEdgeSecurityHeaders, buildEdgeCsp } from "@/lib/kernel/security/edge-guard";
import { ga4ConnectSrcExtra, ga4ImgSrcExtra, ga4ScriptSrcExtra } from "@/lib/kernel/telemetry/csp";
import { emitGa4Event, publicPageQuery, trackPageView, trackPurchase, trackViewItem } from "@/lib/kernel/telemetry/funnel";
import { JUNIOR_YEARLY_GA_ITEM_ID } from "@/lib/kernel/telemetry/junior-item";
import { pollJuniorPlanActive } from "@/lib/kernel/telemetry/junior-plan-poll";
import { readGaMeasurementId } from "@/lib/kernel/telemetry/measurement-id";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { COOKIE_CONSENT_COPY } from "@/lib/copy/legal-launch";
import { markPurchaseEmitted } from "@/components/kernel/kasa-return-panel";
import { buildPaytrMerchantBrowserReturnUrl } from "@/lib/kernel/payments/paytr/checkout";
import { deskForPurpose } from "@/lib/kernel/payments/verified-purchase";
import { emitGuestTezgahProPurchaseOnce } from "@/components/tezgah/guest-return-signal";
import {
  purchaseItemIdForPurpose,
  TEZGAH_PRO_GA_ITEM_ID,
} from "@/lib/kernel/telemetry/purchase-item";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GA4 ölçüm kimliği", () => {
  it("boş, bozuk ve GTM kabını reddeder; G- kimliğini bırakır", () => {
    expect(readGaMeasurementId("")).toBeNull();
    expect(readGaMeasurementId("   ")).toBeNull();
    expect(readGaMeasurementId("GTM-ABC123")).toBeNull();
    expect(readGaMeasurementId("UA-123456-1")).toBeNull();
    expect(readGaMeasurementId("G-AB")).toBeNull();
    expect(readGaMeasurementId("G-ABCDE123")).toBe("G-ABCDE123");
    expect(readGaMeasurementId(" G-ABCDE123 ")).toBe("G-ABCDE123");
    expect(readGaMeasurementId("G-ABCDE123';alert(1)//")).toBeNull();
  });
});

describe("GA4 kenar CSP", () => {
  it("kimlik yokken köken eklemez; geçerli kimlikte collect ve etiket kökenini ekler", () => {
    expect(ga4ScriptSrcExtra({})).toBe("");
    expect(ga4ConnectSrcExtra({})).toBe("");
    expect(ga4ScriptSrcExtra({ NEXT_PUBLIC_GA_ID: "" })).toBe("");
    expect(ga4ConnectSrcExtra({ NEXT_PUBLIC_GA_ID: "GTM-ABC123" })).toBe("");
    const script = ga4ScriptSrcExtra({ NEXT_PUBLIC_GA_ID: "G-ABCDE123" });
    const connect = ga4ConnectSrcExtra({ NEXT_PUBLIC_GA_ID: "G-ABCDE123" });
    const image = ga4ImgSrcExtra({ NEXT_PUBLIC_GA_ID: "G-ABCDE123" });
    expect(script).toContain("https://www.googletagmanager.com");
    expect(connect).toContain("https://www.google-analytics.com");
    expect(connect).toContain("https://*.google-analytics.com");
    expect(image).toContain("https://www.google-analytics.com");
    expect(image).toContain("https://www.googletagmanager.com");
    expect(ga4ImgSrcExtra({ NEXT_PUBLIC_GA_ID: "" })).toBe("");

    const closed = buildEdgeCsp("nonce", { NODE_ENV: "test" });
    expect(closed).not.toContain("google-analytics");
    expect(closed).not.toContain("googletagmanager");
    const open = buildEdgeCsp("nonce", { NODE_ENV: "test", NEXT_PUBLIC_GA_ID: "G-ABCDE123" });
    expect(open).toContain("https://www.google-analytics.com");
    expect(open).toContain("https://www.googletagmanager.com");
    expect(open).toMatch(/script-src[^;]*googletagmanager\.com/);
    expect(open).toMatch(/connect-src[^;]*google-analytics\.com/);
    expect(open).toMatch(/img-src[^;]*google-analytics\.com/);
    expect(open).toContain(`script-src 'self' 'nonce-nonce'`);
  });

  it("kenar ve huni sayfaları etiket adresini kaynakta taşımaz", () => {
    const files = [
      "app/layout.tsx",
      // Akademi sayfaları arşivde; GA4 etiket adresi yasağı orada da bağlayıcı.
      "archived/academy/app/[slug]/page.tsx",
      "archived/academy/app/[slug]/oyna/page.tsx",
      "lib/kernel/security/edge-guard.ts",
      "lib/kernel/sem/conversion.ts",
    ];
    for (const relative of files) {
      const source = readSrc(relative);
      expect(source, relative).not.toContain("gtag.js");
      expect(source, relative).not.toContain("googletagmanager");
      expect(source, relative).not.toContain("google-analytics");
    }
    expect(readSrc("app/layout.tsx")).toContain("Ga4Bootstrap");
    expect(readSrc("app/layout.tsx")).toContain("CookieConsentBanner");
    expect(readSrc("app/layout.tsx")).toContain("parseCookieConsent");
    expect(readSrc("components/kernel/ga4-bootstrap.tsx")).toContain("initialAllowed");
    expect(readSrc("components/kernel/ga4-bootstrap.tsx")).not.toContain("<Script");
    expect(readSrc("components/kernel/ga4-consent-scripts.tsx")).toContain("isGa4PrivatePath(pathname)");
    expect(COOKIE_CONSENT_COPY.accept).toBe("Analitik Çerezleri Kabul Et");
    expect(COOKIE_CONSENT_COPY.necessaryOnly).toBe("Sadece Zorunlu");
    expect(COOKIE_CONSENT_COPY.necessaryLegend).toBe("Zorunlu çerezler");
    expect(readSrc("components/legal/cookie-consent-banner.tsx")).toContain("COOKIE_CONSENT_COPY.accept");
    expect(readSrc("components/legal/cookie-consent-banner.tsx")).toContain("COOKIE_CONSENT_COPY.necessaryOnly");
    expect(readSrc("archived/academy/app/[slug]/page.tsx")).toContain("AcademyViewItem");
    expect(readSrc("archived/academy/components/purchase-button.tsx")).toContain("trackBeginCheckout");
    expect(readSrc("archived/academy/components/curriculum-player.tsx")).toContain("trackPlayFreePreview");
    expect(readSrc("components/kernel/paytr-checkout-iframe.tsx")).toContain("trackPaytrIframeLoaded");
    expect(readSrc("components/kernel/kasa-return-panel.tsx")).toContain("trackPurchase");
    expect(readSrc("archived/academy/components/purchase-button.tsx")).toContain("trackPurchase");
    expect(readSrc("lib/kernel/sem/conversion.ts")).toContain("emitSemConversion");
    expect(readSrc("lib/kernel/sem/conversion.ts")).not.toContain("dataLayer.push");
    expect(readSrc("components/kernel/ga4-bootstrap.tsx")).toContain("send_page_view");
    expect(readSrc("components/kernel/ga4-route-page-view.tsx")).toContain("usePathname");
    expect(readSrc("components/kernel/ga4-route-page-view.tsx")).toContain("useSearchParams");
    expect(readSrc("components/kernel/ga4-route-page-view.tsx")).toContain("trackPageView");
    expect(readSrc("app/junior/page.tsx")).toContain("JuniorPackageViewItem");
    expect(readSrc("app/junior/checkout/page.tsx")).not.toContain("JuniorCheckoutBeacon");
    expect(readSrc("components/junior/checkout-form.tsx")).toContain("trackPurchase");
    expect(readSrc("lib/junior/price.ts")).toContain(`JUNIOR_YEARLY_CATALOG_ID = "${JUNIOR_YEARLY_GA_ITEM_ID}"`);
  });
});

describe("GA4 purchase — /cuzdan dönüşü davranış testi", () => {
  /**
   * CRO/GA4 (P0): `purchase` olayının **gerçekten tetiklendiği** doğrulanır.
   * Eski test yalnız `kasa-return-panel.tsx` içinde `trackPurchase` metnini arıyordu;
   * `/cuzdan` dönüşünde olay hiç çalışmadığı hâlde test yeşildi.
   */
  function fakeWindow(pathname = "/cuzdan") {
    const gtag = vi.fn();
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "" });
    const store = new Map<string, string>();
    const sessionStorageStub = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
    };
    vi.stubGlobal("window", {
      location: { pathname, origin: "https://yetkin.ai" },
      dataLayer: [],
      gtag,
    });
    vi.stubGlobal("sessionStorage", sessionStorageStub);
    return { gtag, store };
  }

  it("idempotans: aynı merchant_oid ikinci kez purchase basmaz", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    const { gtag } = fakeWindow();
    expect(markPurchaseEmitted("TZP0123456789AB")).toBe(true);
    expect(markPurchaseEmitted("TZP0123456789AB")).toBe(false);
    trackPurchase({ itemId: TEZGAH_PRO_GA_ITEM_ID, transactionId: "TZP0123456789AB" });
    // Aynı transaction_id GA4 tarafında da tekilleşir (DEDUPE_MS içinde).
    trackPurchase({ itemId: TEZGAH_PRO_GA_ITEM_ID, transactionId: "TZP0123456789AB" });
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag.mock.calls[0]?.[1]).toBe("purchase");
    const params = gtag.mock.calls[0]?.[2] as {
      item_id?: string;
      transaction_id?: string;
      items?: Array<{ item_id?: string }>;
    };
    expect(params.item_id).toBe(TEZGAH_PRO_GA_ITEM_ID);
    expect(params.transaction_id).toBe("TZP0123456789AB");
    expect(params.items?.[0]?.item_id).toBe(TEZGAH_PRO_GA_ITEM_ID);
  });

  it("masa başına farklı merchant_oid ayrı dönüşüm üretir", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    const { gtag } = fakeWindow();
    expect(markPurchaseEmitted("TZC0000000000001")).toBe(true);
    trackPurchase({ itemId: "commerce:growth", valueMinor: 149_000, transactionId: "TZC0000000000001" });
    expect(markPurchaseEmitted("TZC0000000000002")).toBe(true);
    trackPurchase({ itemId: TEZGAH_PRO_GA_ITEM_ID, valueMinor: 59_000, transactionId: "TZC0000000000002" });
    expect(gtag).toHaveBeenCalledTimes(2);
    const rows = gtag.mock.calls.map((call) => call[2] as { item_id?: string; value?: number });
    expect(rows.map((row) => row.item_id)).toEqual(["commerce:growth", TEZGAH_PRO_GA_ITEM_ID]);
    expect(rows.map((row) => row.value)).toEqual([1490, 590]);
  });

  it("depolama kapalıyken (gizli pencere) dönüşüm yine bir kez denenir", () => {
    vi.stubGlobal("sessionStorage", undefined);
    expect(markPurchaseEmitted("TZP0123456789AB")).toBe(true);
  });

  it("depolama erişimi hata fırlattığında purchase akışını kırmaz", () => {
    const globalWithStorage = globalThis as { sessionStorage?: unknown };
    const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get() {
        throw new Error("storage denied");
      },
    });
    try {
      expect(markPurchaseEmitted("TZP0123456789AB")).toBe(true);
    } finally {
      if (previous) {
        Object.defineProperty(globalThis, "sessionStorage", previous);
      } else {
        delete globalWithStorage.sessionStorage;
      }
    }
  });

  it("/cuzdan sayfası doğrulanmış ödemeyi purchase'a bağlar; ham `sonuc=ok` yetmez", () => {
    const page = readSrc("app/(kernel)/cuzdan/page.tsx");
    expect(page).toContain("CuzdanReturnSignal");
    expect(page).toContain("loadVerifiedPurchase");
    expect(page).toContain("deskForPurpose");
    expect(page).toContain("purchaseItemIdForPurpose");
    expect(page).toContain("itemId: purchaseItemIdForPurpose");
    expect(page).toContain("pendingMerchantOid");
    const signal = readSrc("components/kernel/cuzdan-return-signal.tsx");
    expect(signal).toContain("trackPurchase");
    expect(signal).toContain("markPurchaseEmitted");
    expect(signal).toContain("valueMinor");
    expect(signal).toContain("transactionId");
    // P2: webhook yarışında boş ekran yok — pending bandı + kısa refresh poll.
    expect(signal).toContain("pendingMerchantOid");
    expect(signal).toContain("Ödemen onaylanıyor, hesabına tanımlanıyor");
    expect(signal).toContain("router.refresh");
    expect(signal).toContain("data-cuzdan-return-pending");
    // Masa bağlamı korunur: satın alınan masaya geçiş butonu.
    for (const desk of ["tezgah", "sitelerim", "e-ticaret", "hibe", "junior", "kurumsal", "career", "cuzdan"] as const) {
      expect(signal, desk).toContain(desk);
    }
    expect(signal).toContain('career: "/career"');
    expect(signal).toContain("YetkinCV Kartıma Dön");
    expect(signal).toContain("Tezgâh’a Dön");
    expect(signal).toContain("Sitelerime Dön");
    expect(signal).toContain("creditsWallet");
    expect(signal).toContain("Satın aldığın paket hesabına tanımlandı.");
    expect(signal).toContain("Bakiyen hesabına işlendi.");
    expect(signal).not.toContain("Bakiyen ve satın aldığın paket hesabına işlendi.");
    expect(readSrc("app/(kernel)/cuzdan/page.tsx")).not.toContain('sonuc === "ok"');
    expect(readSrc("app/(kernel)/cuzdan/page.tsx")).toContain("PROFILE_BILLING_SURFACE_HREF");
    expect(readSrc("app/(kernel)/cuzdan/page.tsx")).toContain("loadWalletRecentOrders");
    expect(readSrc("app/(kernel)/cuzdan/page.tsx")).toContain("isWalletTopUpPurpose");
  });

  it("ürün ve niyet eşlemesi: purchase item_id masa adı değil SKU/ürün kimliğidir", () => {
    expect(purchaseItemIdForPurpose("commerce-license:starter", "e-ticaret")).toBe("commerce:starter");
    expect(purchaseItemIdForPurpose("commerce-license:growth", "e-ticaret")).toBe("commerce:growth");
    expect(purchaseItemIdForPurpose("commerce-license:scale", "e-ticaret")).toBe("commerce:scale");
    expect(purchaseItemIdForPurpose("commerce-license:monthly", "e-ticaret")).toBe("commerce:monthly");
    expect(purchaseItemIdForPurpose("tezgah-license:pro", "tezgah")).toBe("tezgah:pro");
    expect(purchaseItemIdForPurpose("TEZGAH_PRO", "tezgah")).toBe("tezgah:pro");
    expect(purchaseItemIdForPurpose("tezgah-credit:pack", "tezgah")).toBe("tezgah:credit-pack");
    expect(purchaseItemIdForPurpose("grant-dossier", "hibe")).toBe("tezgah:grant-dossier");
    expect(purchaseItemIdForPurpose("hibe-agency", "hibe")).toBe("tezgah:hibe-agency");
    expect(purchaseItemIdForPurpose("kurumsal-license:job-screening-pack", "kurumsal")).toBe("kurumsal:job-screening-pack");
    expect(purchaseItemIdForPurpose("career-license:yetkincv-publication:" + "a".repeat(64), "career")).toBe("career:yetkincv-exam");
    expect(purchaseItemIdForPurpose("hosted-site:standart:cksiteid1234567890abcd", "sitelerim")).toBe("tezgah:hosted-standart");
    expect(purchaseItemIdForPurpose("junior-license:yearly", "junior")).toBe(JUNIOR_YEARLY_GA_ITEM_ID);
    expect(purchaseItemIdForPurpose("wallet-top-up", "cuzdan")).toBe("wallet-top-up");
    expect(purchaseItemIdForPurpose("WALLET_TOPUP", "cuzdan")).toBe("wallet-top-up");
  });

  it("masa ve niyet eşlemesi: ödeme emri niyeti → GA4 masa kimliği", () => {
    expect(deskForPurpose("tezgah-license:pro")).toBe("tezgah");
    expect(deskForPurpose("TEZGAH_CREDIT")).toBe("tezgah");
    expect(deskForPurpose("hosted-site:basit:cksiteid1234567890abcd")).toBe("sitelerim");
    expect(deskForPurpose("HOSTED_SITE")).toBe("sitelerim");
    expect(deskForPurpose("commerce-license:monthly")).toBe("e-ticaret");
    expect(deskForPurpose("COMMERCE_LICENSE")).toBe("e-ticaret");
    expect(deskForPurpose("junior-license:yearly")).toBe("junior");
    expect(deskForPurpose("grant-dossier")).toBe("hibe");
    expect(deskForPurpose("GRANT_DOSSIER")).toBe("hibe");
    expect(deskForPurpose("HIBE_AGENCY")).toBe("hibe");
    expect(deskForPurpose("hibe-agency")).toBe("hibe");
    expect(deskForPurpose("wallet-top-up")).toBe("cuzdan");
    expect(deskForPurpose("kurumsal-license:job-screening-pack")).toBe("kurumsal");
    expect(deskForPurpose("career-license:yetkincv-publication")).toBe("career");
    expect(deskForPurpose("CAREER_PUBLICATION")).toBe("career");
    expect(deskForPurpose(null)).toBe("cuzdan");
  });

  it("misafir Tezgâh Pro purchase doğrulanmış dönüşte ürün kimliği ve transaction_id ile bir kez basılır", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    const { gtag } = fakeWindow();
    expect(emitGuestTezgahProPurchaseOnce({
      merchantOid: "TZGUEST0123456789",
      amountMinor: 59_000,
      currencyCode: "TRY",
    })).toBe(true);
    expect(emitGuestTezgahProPurchaseOnce({
      merchantOid: "TZGUEST0123456789",
      amountMinor: 59_000,
      currencyCode: "TRY",
    })).toBe(false);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag.mock.calls[0]?.[1]).toBe("purchase");
    const params = gtag.mock.calls[0]?.[2] as {
      item_id?: string;
      value?: number;
      currency?: string;
      transaction_id?: string;
      items?: Array<{ item_id?: string; item_name?: string; price?: number }>;
    };
    expect(params.item_id).toBe(TEZGAH_PRO_GA_ITEM_ID);
    expect(params.transaction_id).toBe("TZGUEST0123456789");
    expect(params.value).toBe(590);
    expect(params.currency).toBe("TRY");
    expect(params.items?.[0]).toMatchObject({
      item_id: TEZGAH_PRO_GA_ITEM_ID,
      item_name: "Tezgâh Pro",
      price: 590,
    });
  });

  it("misafir purchase yüzeyi sunucu doğrulamasına bağlıdır; pending veya failed ölçülmez", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).toContain("loadVerifiedGuestPurchase");
    expect(page).toContain("purchase={guestVerified ?");
    expect(page).toContain("amountMinor: guestVerified.amountMinor");
    const verifier = readSrc("lib/kernel/payments/verified-purchase.ts");
    expect(verifier).toContain("purpose: true");
    expect(verifier).toContain("orderPurpose: true");
    expect(verifier).toContain("PAYMENT_ORDER_PURPOSE.TEZGAH_PRO");
    const signal = readSrc("components/tezgah/guest-return-signal.tsx");
    expect(signal).toContain("TEZGAH_PRO_GA_ITEM_ID");
    expect(signal).toContain("trackPurchase");
    expect(signal).toContain("transactionId: input.merchantOid");
    expect(signal).toContain('if (state !== "verified" || !merchantOid || purchaseAmountMinor == null || !purchaseCurrencyCode)');
    expect(signal).toContain("markPurchaseEmitted");
  });

  it("açık yön / enjeksiyon: bozuk merchant_oid dönüş adresine yazılmaz", () => {
    const ok = buildPaytrMerchantBrowserReturnUrl("https://yetkin.ai", "tezgah", "TZP0123456789AB");
    expect(ok).toBe("https://yetkin.ai/cuzdan?masa=tezgah&merchant_oid=TZP0123456789AB");
    const bad = buildPaytrMerchantBrowserReturnUrl("https://yetkin.ai", "tezgah", "bad oid &x=1");
    expect(bad).toBe("https://yetkin.ai/cuzdan?masa=tezgah");
  });
});

describe("GA4 huni olayı", () => {
  it("kimlik yokken pencere yoksa fırlatmaz", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "");
    expect(() => trackViewItem({ itemId: "01_office_ai", valueMinor: 89000, currency: "TRY" })).not.toThrow();
  });

  it("geçerli kimlikte view_item bir kez kuyruğa yazılır", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "" });
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/academy/01_office_ai", origin: "https://yetkin.ai" },
      dataLayer: [],
      gtag,
    });
    trackViewItem({
      itemId: "01_office_ai",
      itemName: "İş Hayatında Yapay Zekâ",
      valueMinor: 89000,
      currency: "TRY",
    });
    trackViewItem({
      itemId: "01_office_ai",
      itemName: "İş Hayatında Yapay Zekâ",
      valueMinor: 89000,
      currency: "TRY",
    });
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag.mock.calls[0]?.[0]).toBe("event");
    expect(gtag.mock.calls[0]?.[1]).toBe("view_item");
    const params = gtag.mock.calls[0]?.[2] as {
      item_id?: string;
      value_minor?: number;
      value?: number;
      page_path?: string;
      items?: Array<{ item_id?: string; price?: number }>;
    };
    expect(params.item_id).toBe("01_office_ai");
    expect(params.value_minor).toBe(89000);
    expect(params.value).toBe(890);
    expect(params.page_path).toBe("/academy/[slug]");
    expect(params.page_path).not.toContain("?");
    expect(params.items?.[0]?.price).toBe(890);
  });

  it("sayfa geçişi page_view basar; pasaport sorgusu düşer, kampanya kalır", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "" });
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/academy", origin: "https://yetkin.ai" },
      dataLayer: [],
      gtag,
    });
    expect(publicPageQuery("p=secret-passport&utm_source=ads")).toBe("?utm_source=ads");
    trackPageView("/kasa", "p=secret-passport&utm_source=ads");
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag.mock.calls[0]?.[0]).toBe("event");
    expect(gtag.mock.calls[0]?.[1]).toBe("page_view");
    const params = gtag.mock.calls[0]?.[2] as { page_path?: string; page_location?: string };
    expect(params.page_path).toBe("/kasa?utm_source=ads");
    expect(params.page_location).toBe("https://yetkin.ai/kasa?utm_source=ads");
    expect(params.page_path).not.toContain("secret");
  });

  it("cüzdan kapanışı ve PayTR dönüşü aynı purchase gtag çağrısıdır", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "" });
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/academy/01_office_ai", origin: "https://yetkin.ai" },
      dataLayer: [],
      gtag,
      dispatchEvent: () => true,
    });
    emitSemConversion("purchase", {
      courseId: "01_office_ai",
      valueMinor: 89000,
      currency: "TRY",
      transactionId: "ckwalletpurchase01",
    });
    trackPurchase({
      itemId: "01_office_ai",
      valueMinor: 89000,
      currency: "TRY",
      transactionId: "ckpaytrreturn01",
    });
    expect(gtag).toHaveBeenCalledTimes(2);
    const wallet = gtag.mock.calls[0]?.[2] as { value?: number; currency?: string; transaction_id?: string; items?: unknown };
    const paytr = gtag.mock.calls[1]?.[2] as { value?: number; currency?: string; transaction_id?: string; items?: unknown };
    expect(gtag.mock.calls[0]?.[1]).toBe("purchase");
    expect(gtag.mock.calls[1]?.[1]).toBe("purchase");
    expect(wallet.value).toBe(paytr.value);
    expect(wallet.currency).toBe(paytr.currency);
    expect(wallet.items).toEqual(paytr.items);
    expect(wallet.transaction_id).toBe("ckwalletpurchase01");
    expect(paytr.transaction_id).toBe("ckpaytrreturn01");
    expect(gtag.mock.calls.every((call) => call[0] === "event")).toBe(true);
  });

  it("kayıt sign_up olayını gtag ile basar; dataLayer nesnesi itilmez", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "" });
    const gtag = vi.fn();
    const dataLayer: unknown[] = [];
    vi.stubGlobal("window", {
      location: { pathname: "/register", origin: "https://yetkin.ai" },
      dataLayer,
      gtag,
      dispatchEvent: () => true,
    });
    emitSemConversion("register");
    expect(gtag).toHaveBeenCalledWith(
      "event",
      "sign_up",
      expect.objectContaining({ method: "email", page_path: "/register" }),
    );
    expect(dataLayer).toEqual([]);
  });

  it("ücretsiz araç ve lead dönüşümleri tool/source ile basılır; e-posta GA4'e gitmez", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "" });
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/pazaryeri-kar-hesaplama", origin: "https://yetkin.ai" },
      dataLayer: [],
      gtag,
      dispatchEvent: () => true,
    });

    emitSemConversion("freeToolResult", { tool: "profit-audit", marketplace: "trendyol" });
    emitSemConversion("leadSubmit", { source: "profit-audit", duplicate: false, email: "kisi@example.com" });

    expect(gtag.mock.calls[0]?.[1]).toBe("free_tool_result");
    expect(gtag.mock.calls[0]?.[2]).toEqual(
      expect.objectContaining({ tool: "profit-audit", marketplace: "trendyol" }),
    );
    expect(gtag.mock.calls[1]?.[1]).toBe("lead_submit");
    expect(gtag.mock.calls[1]?.[2]).toEqual(
      expect.objectContaining({ source: "profit-audit", duplicate: false }),
    );
    expect(gtag.mock.calls[1]?.[2]).not.toHaveProperty("email");
  });

  it("Junior paket yoklaması açık plan yoksa purchase üretmez", async () => {
    const waits: number[] = [];
    const active = await pollJuniorPlanActive({
      readActive: async () => false,
      gapsMs: [5, 5],
      wait: async (ms) => {
        waits.push(ms);
      },
    });
    expect(active).toBe(false);
    expect(waits).toEqual([5, 5]);
    const opened = await pollJuniorPlanActive({
      readActive: async () => true,
      gapsMs: [50],
      wait: async () => {
        throw new Error("açık planda beklenmez");
      },
    });
    expect(opened).toBe(true);
  });
});

describe("GA4 kişisel veri sınırı", () => {
  const origin = "https://yetkin.ai";

  it.each([
    "/claim/order-secret",
    "/ilan/ozel-ilan/aday/candidate-secret/",
    "/ilan/ozel-ilan/%61day/candidate-secret",
    "/sifre-yenile",
    "/tetkik/report-secret",
    "/auth/callback",
  ])("rıza olsa da %s içinde GA4 olayını ve GA CSP kaynaklarını kapatır", (pathname) => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", { cookie: "yetkin_cookie_consent=analytics", referrer: "", title: "Aday Adı" });
    const gtag = vi.fn();
    vi.stubGlobal("window", { location: { pathname, origin }, gtag });
    trackPageView(pathname, "utm_source=newsletter");
    trackPageView("/"); // SPA'da eski bileşen URL değişiminden sonra çalışsa da göndermez.
    trackViewItem({ itemId: "test" });
    expect(gtag).not.toHaveBeenCalled();
    const response = { headers: new Headers() };
    applyEdgeSecurityHeaders(response, { nonce: "n", pathname });
    expect(response.headers.get("content-security-policy")).not.toMatch(/googletagmanager|google-analytics/);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("dinamik yol ve başlık yerine şablonu kullanır; gizli referrer ve izinsiz sorgu çıkmaz", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubGlobal("document", {
      cookie: "yetkin_cookie_consent=analytics",
      referrer: `${origin}/claim/private-token?utm_source=ads`,
      title: "Aday Adı",
    });
    const gtag = vi.fn();
    const pathname = "/ilan/aday-kisisel-veri";
    vi.stubGlobal("window", { location: { pathname, origin }, gtag });
    trackPageView(pathname, "utm_source=ads&email=a%40b.com&foo=secret&utm_term=a%40b.com");
    emitGa4Event("custom", {
      page_path: "/claim/private-token",
      page_title: "Aday Adı",
      page_referrer: "raw referrer",
      page_location: `${origin}/claim/private-token`,
    });
    expect(gtag).toHaveBeenNthCalledWith(1, "event", "page_view", {
      page_path: "/ilan/[slug]?utm_source=ads",
      page_location: `${origin}/ilan/[slug]?utm_source=ads`,
      page_referrer: "",
      page_title: "yetkin.ai · /ilan/[slug]",
    });
    expect(gtag).toHaveBeenNthCalledWith(2, "event", "custom", {
      page_path: "/ilan/[slug]",
      page_location: `${origin}/ilan/[slug]`,
      page_referrer: "",
      page_title: "yetkin.ai · /ilan/[slug]",
    });
  });

  it("rıza yokken kuyruğa yazmaz; begin_checkout rızalı tarayıcıdan bile atılmaz", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    const gtag = vi.fn();
    const document = { cookie: "yetkin_cookie_consent=necessary", referrer: "" };
    vi.stubGlobal("document", document);
    vi.stubGlobal("window", { location: { pathname: "/fiyatlandirma", origin }, gtag });
    trackPageView("/fiyatlandirma");
    document.cookie = "yetkin_cookie_consent=analytics";
    emitGa4Event("begin_checkout", {});
    expect(gtag).not.toHaveBeenCalled();
  });
});
