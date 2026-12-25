import { describe, expect, it } from "vitest";
import { PASSWORD_RECOVERY_PATH } from "@/lib/kernel/auth/password";
import {
  AUTH_CALLBACK_DEFAULT_NEXT,
  AUTH_CALLBACK_PATH,
  AUTH_LOGOUT_API_PATH,
  AUTH_REGISTER_API_PATH,
  AUTH_RESET_PASSWORD_API_PATH,
  AUTH_SIGNUP_FIRST_VALUE_NEXT,
  buildCitizenLoginHref,
  buildPasswordResetRedirectTo,
  buildSignupEmailRedirectTo,
  isPurchaseIntentNext,
  isSafeAuthNextPath,
  markSignupFirstValueLanding,
  resolveAuthCallbackNext,
  resolvePostLoginPath,
  supabaseDashboardRedirectUrls,
} from "@/lib/kernel/auth/redirects";

describe("Auth redirect sicili", () => {
  it("Dashboard URL listesi callback + sifre-yenile taşır", () => {
    expect(supabaseDashboardRedirectUrls("https://rail.example/")).toEqual([
      "https://rail.example/auth/callback",
      "https://rail.example/sifre-yenile",
    ]);
    expect(PASSWORD_RECOVERY_PATH).toBe("/sifre-yenile");
    expect(AUTH_CALLBACK_PATH).toBe("/auth/callback");
    expect(AUTH_LOGOUT_API_PATH).toBe("/api/auth/logout");
    expect(AUTH_REGISTER_API_PATH).toBe("/api/auth/register");
    expect(AUTH_RESET_PASSWORD_API_PATH).toBe("/api/auth/reset-password");
  });

  it("next allowlist dışı ve açık yönü dashboard'a düşürür", () => {
    expect(isSafeAuthNextPath("/dashboard")).toBe(true);
    expect(isSafeAuthNextPath("//evil.example")).toBe(false);
    expect(isSafeAuthNextPath("https://evil.example")).toBe(false);
    expect(isSafeAuthNextPath("/admin")).toBe(false);
    expect(isSafeAuthNextPath("/admin/catalog")).toBe(true);
    expect(isSafeAuthNextPath("/admin/curriculum-revisions")).toBe(false);
    expect(buildCitizenLoginHref("/admin/catalog")).toBe("/login?next=%2Fadmin%2Fcatalog");
    expect(resolvePostLoginPath("/admin/catalog")).toBe("/admin/catalog");
    expect(buildCitizenLoginHref("/admin")).toBe("/login");
    expect(isSafeAuthNextPath("/magazam")).toBe(true);
    expect(isSafeAuthNextPath("/e-ticaret")).toBe(true);
    expect(isSafeAuthNextPath("/panel/e-ticaret")).toBe(true);
    expect(isSafeAuthNextPath("/fiyatlandirma")).toBe(true);
    expect(isSafeAuthNextPath("/kasa")).toBe(true);
    expect(isSafeAuthNextPath("/kasa/donus")).toBe(true);
    expect(isPurchaseIntentNext("/fiyatlandirma")).toBe(true);
    expect(isPurchaseIntentNext("/kasa")).toBe(true);
    expect(isPurchaseIntentNext("/e-ticaret?plan=growth")).toBe(true);
    expect(isPurchaseIntentNext("/panel/e-ticaret")).toBe(true);
    expect(isPurchaseIntentNext("/tezgah")).toBe(false);
    expect(isPurchaseIntentNext("/dashboard")).toBe(false);
    expect(isSafeAuthNextPath("/hibe")).toBe(true);
    expect(buildCitizenLoginHref("/hibe")).toBe("/login?next=%2Fhibe");
    expect(resolvePostLoginPath("/hibe?sekme=analiz")).toBe("/hibe?sekme=analiz");
    expect(resolvePostLoginPath("/panel/hibe?sekme=evil&fikir=Depo+yazılımı")).toBe(
      `/panel/hibe?${new URLSearchParams({ fikir: "Depo yazılımı" }).toString()}`,
    );
    expect(resolvePostLoginPath("/panel/hibe?mod=agency")).toBe("/panel/hibe?mod=agency");
    expect(resolvePostLoginPath("/panel/hibe?mod=evil")).toBe("/panel/hibe");
    expect(buildCitizenLoginHref("/panel/hibe?mod=agency")).toBe(
      "/login?next=%2Fpanel%2Fhibe%3Fmod%3Dagency",
    );
    const hibeContext = resolvePostLoginPath(
      "/panel/hibe?sekme=proje&hesap=1&il=34&nace=62&isletme=kobi&calisan=4&yas=2&grantId=tubitak-1501-sanayi-arge&fikir=Depo+yazılımı",
    );
    expect(hibeContext.startsWith("/panel/hibe?")).toBe(true);
    const hibeParams = new URLSearchParams(hibeContext.slice("/panel/hibe?".length));
    expect(hibeParams.get("sekme")).toBe("proje");
    expect(hibeParams.get("hesap")).toBe("1");
    expect(hibeParams.get("il")).toBe("34");
    expect(hibeParams.get("nace")).toBe("62");
    expect(hibeParams.get("isletme")).toBe("kobi");
    expect(hibeParams.get("calisan")).toBe("4");
    expect(hibeParams.get("yas")).toBe("2");
    expect(hibeParams.get("grantId")).toBe("tubitak-1501-sanayi-arge");
    expect(hibeParams.get("fikir")).toBe("Depo yazılımı");
    expect(
      resolvePostLoginPath(
        "/panel/hibe?sekme=proje&hesap=2&il=99&nace=99&isletme=evil&calisan=100001&yas=151&grantId=javascript:alert",
      ),
    ).toBe("/panel/hibe?sekme=proje");
    expect(resolvePostLoginPath("/panel/e-ticaret?sekme=havuz")).toBe("/panel/e-ticaret?sekme=havuz");
    expect(resolvePostLoginPath("/vize/abc123")).toBe("/vize/abc123");
    expect(isSafeAuthNextPath("/vize/abc123")).toBe(true);
    expect(resolvePostLoginPath("/panel/hibe?fikir=" + "a".repeat(500))).toBe(
      `/panel/hibe?fikir=${"a".repeat(400)}`,
    );
    expect(resolvePostLoginPath("/tezgah?tool=pazaryeri")).toBe("/tezgah?tool=pazaryeri");
    expect(resolvePostLoginPath("/tezgah?tool=evil")).toBe("/tezgah");
    expect(resolvePostLoginPath("/tezgah#studio-photo")).toBe("/tezgah#studio-photo");
    expect(isSafeAuthNextPath("/kurumsal")).toBe(true);
    expect(isSafeAuthNextPath("/kurumsal/ilanlar")).toBe(true);
    expect(isSafeAuthNextPath("/kurumsal/ilan/yeni")).toBe(false);
    expect(isSafeAuthNextPath("/ilan/depo-sorumlusu")).toBe(true);
    expect(isSafeAuthNextPath("/magazam/yeni")).toBe(true);
    expect(isSafeAuthNextPath("/magaza/ornek")).toBe(false);
    expect(buildCitizenLoginHref("/magazam/yeni")).toBe("/login?next=%2Fmagazam%2Fyeni");
    expect(isSafeAuthNextPath("/junior")).toBe(true);
    expect(isSafeAuthNextPath("/junior/ders/jr_06_mat-1")).toBe(true);
    expect(resolvePostLoginPath("/junior")).toBe("/junior");
    expect(resolveAuthCallbackNext({ next: "/sifre-yenile" })).toBe("/sifre-yenile");
    expect(resolveAuthCallbackNext({ type: "recovery" })).toBe("/sifre-yenile");
    expect(resolveAuthCallbackNext({ next: "//phish" })).toBe("/dashboard");
    expect(buildSignupEmailRedirectTo("http://localhost:3000")).toContain("/auth/callback");
    expect(buildSignupEmailRedirectTo("http://localhost:3000")).toContain("next=%2Fdashboard");
    expect(buildSignupEmailRedirectTo("https://rail.example", "/fiyatlandirma")).toBe(
      "https://rail.example/auth/callback?next=%2Ffiyatlandirma",
    );
    expect(buildSignupEmailRedirectTo("https://rail.example", "/career#yetkincv")).toBe(
      "https://rail.example/auth/callback?next=%2Fcareer%23yetkincv",
    );
    expect(buildSignupEmailRedirectTo("https://rail.example", "/magazam/yeni")).toBe(
      "https://rail.example/auth/callback?next=%2Fmagazam%2Fyeni",
    );
    expect(buildSignupEmailRedirectTo("https://rail.example", "https://evil.example")).toBe(
      "https://rail.example/auth/callback?next=%2Fdashboard",
    );
    expect(isSafeAuthNextPath("/claim/tok_example")).toBe(true);
    expect(buildCitizenLoginHref("/claim/tok_example")).toBe("/login?next=%2Fclaim%2Ftok_example");
    expect(buildPasswordResetRedirectTo("http://localhost:3000")).toContain("next=");
  });

  it("akademi kasa çapasını next içinde taşır; güvenli olmayan hash düşer", () => {    expect(isSafeAuthNextPath("/academy/01_office_ai#satin-al")).toBe(true);
    expect(buildCitizenLoginHref("/academy/01_office_ai#satin-al")).toBe(
      "/login?next=%2Facademy%2F01_office_ai%23satin-al",
    );
    expect(resolvePostLoginPath("/academy/01_office_ai#satin-al")).toBe(
      "/academy/01_office_ai#satin-al",
    );
    expect(resolveAuthCallbackNext({ next: "/academy/01_office_ai#satin-al" })).toBe(
      "/academy/01_office_ai#satin-al",
    );
    expect(buildCitizenLoginHref("/academy/01_office_ai#javascript:alert(1)")).toBe(
      "/login?next=%2Facademy%2F01_office_ai",
    );
    expect(buildCitizenLoginHref("/admin#satin-al")).toBe("/login");
  });

  /**
   * B-03 (Tedavi) — kayıt sonrası ilk değer anı.
   *
   * Giriş yapan mevcut kullanıcı kokpite döner; **yeni** kullanıcı (kayıt
   * doğrulaması) Tezgâh'ta ilk çıktısını üretmeye iner. Özel `next` hedefi
   * verilmişse ona dokunulmaz ve açık yön allowlist'i değişmez.
   */
  it("kayıt doğrulaması Tezgâh'a iner; giriş ve özel hedef korunur", () => {
    expect(AUTH_CALLBACK_DEFAULT_NEXT).toBe("/dashboard");
    expect(AUTH_SIGNUP_FIRST_VALUE_NEXT).toBe("/tezgah");

    // Signup + varsayılan hedef → ilk değer anı.
    expect(resolveAuthCallbackNext({ next: "/dashboard", type: "signup" })).toBe(
      "/tezgah?tool=tetkik&ilk=1",
    );
    expect(resolveAuthCallbackNext({ type: "signup" })).toBe("/tezgah?tool=tetkik&ilk=1");
    // Açık yön denemesi de güvenli hedefe düşer.
    expect(resolveAuthCallbackNext({ next: "https://evil.example", type: "signup" })).toBe(
      "/tezgah?tool=tetkik&ilk=1",
    );

    // Özel hedef korunur (kullanıcı ne istediyse oraya gider).
    expect(resolveAuthCallbackNext({ next: "/e-ticaret", type: "signup" })).toBe("/e-ticaret");
    expect(resolveAuthCallbackNext({ next: "/fiyatlandirma", type: "signup" })).toBe("/fiyatlandirma");
    expect(resolveAuthCallbackNext({ next: "/career#yetkincv", type: "signup" })).toBe(
      "/career#yetkincv",
    );
    expect(resolveAuthCallbackNext({ next: "/magazam/yeni", type: "signup" })).toBe("/magazam/yeni");
    expect(resolveAuthCallbackNext({ next: "/panel/e-ticaret?plan=scale", type: "signup" })).toBe(
      "/panel/e-ticaret?plan=scale",
    );
    expect(resolveAuthCallbackNext({ next: "/tezgah" , type: "signup" })).toBe("/tezgah");
    // Hash'li hedef de korunur; işaret eklenmez.
    expect(resolveAuthCallbackNext({ next: "/dashboard#x", type: "signup" })).toBe("/dashboard#x");

    // Signup değilse davranış değişmez.
    expect(resolveAuthCallbackNext({ next: "/dashboard" })).toBe("/dashboard");
    expect(resolveAuthCallbackNext({})).toBe("/dashboard");
    expect(resolveAuthCallbackNext({ type: "recovery" })).toBe("/sifre-yenile");
    expect(resolvePostLoginPath(undefined)).toBe("/dashboard");

    // `ilk` işaretçisi yalnız varsayılan Tezgâh hedefinde eklenir.
    expect(markSignupFirstValueLanding({ next: "/tezgah", type: "signup" })).toBe(
      "/tezgah?tool=tetkik&ilk=1",
    );
    expect(markSignupFirstValueLanding({ next: "/e-ticaret", type: "signup" })).toBe("/e-ticaret");
    expect(markSignupFirstValueLanding({ next: "/tezgah" })).toBe("/tezgah");
  });
});
