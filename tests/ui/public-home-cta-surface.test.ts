import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { readStyleBundle } from "../helpers/style-bundle";
import {
  AUTH_SIGNUP_FIRST_VALUE_NEXT,
  buildCitizenLoginHref,
  buildCitizenRegisterHref,
  markSignupFirstValueLanding,
  resolvePostLoginPath,
} from "@/lib/kernel/auth/redirects";
import { isProtectedCitizenPath } from "@/lib/kernel/security/edge-guard";
import { FREE_QUOTA_PUBLIC_LINE, WEB_STARS_RULE_LINE } from "@/lib/copy/free-quota";
import {
  ANASAYFA_ENTER_CTA,
  ANASAYFA_NAV_LABEL,
  ON_PANEL_NAV_LABEL,
  REHBER_NAV_LABEL,
  TEZGAH_NAV_LABEL,
} from "@/lib/copy/platform-discovery";
import { resolveTezgahDeskTool } from "@/lib/tezgah/catalog";
import { HOME_PRIMARY_TRIAL_STEPS } from "@/lib/copy/sen-voice/public";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("ana sayfa Hero CTA oturum yüzeyi", () => {
  it("hero Yetkin Commerce hattını öne çıkarır; birincil plan anchor'ı, ikincil /rehber", () => {
    const page = readSrc("app/(public)/page.tsx");
    const copy = SEN_VOICE.public.home;
    // Faz 5: birincil eylem deneme koşullarını gösteren Commerce plan bölümüne iner;
    // "ücretsiz dene" yerine inceleme niyeti ve ilk ay fiyat şeffaflığı birlikte basılır.
    expect(copy.primaryCta).toBe("Planını seç");
    expect(copy.primaryHref).toBe("/e-ticaret#eticaret-planlar");
    expect(copy.primaryTrialSteps).toBe(HOME_PRIMARY_TRIAL_STEPS);
    expect(copy.primaryTrialSteps).toEqual([
      "Başlangıç ve Büyüme'de ilk ay %90 indirim",
      "Kurumsal'da ilk ay %50 indirim",
      "TCKN veya VKN ile bireysel ya da kurumsal başvuru",
      "Sonraki aylar liste fiyatından yenilenir",
    ]);
    expect(copy.description).toContain("Trendyol, Hepsiburada, Amazon TR ve N11’de satış yapan KOBİ’ler");
    expect(page).toContain("data-home-hero-trial-note");
    expect(page).toContain("data-home-hero-price-anchor");
    expect(page).toContain("commerceStarterPriceAnchorLine");
    expect(page).toContain("copy.primaryTrialSteps.map");
    expect(copy.buildCta).toBe("Kartsız kâr hesapla");
    expect(copy.buildHref).toBe("/pazaryeri-kar-hesaplama");
    expect(copy.tezgahHubHref).toBe("/tezgah");
    expect(page).toContain("href={copy.buildHref}");
    expect(page).toContain("{copy.buildCta}");
    expect(page).toContain('id="nasil-calisir"');
    expect(page).toContain('data-home-hero-actions=""');
    // Vitrin kartı Wix paleti: birincil Wix Mavisi. İkincil "Nasıl çalışır?"
    // (Faz 2 CRO) birincille yarışmasın diye soluk ghost varyanta düştü.
    expect(page).toMatch(/href=\{copy\.primaryHref\} size="lg" variant="wixBlue"/);
    expect(page).toMatch(/href=\{copy\.buildHref\} size="lg" variant="outline"/);
    const button = readSrc("components/ui/button.tsx");
    expect(button).toContain('"bg-[#162D98] hover:bg-[#11237A] text-white border-transparent shadow-sm');
    expect(button).toContain('"bg-[#00573F] hover:bg-[#004632] text-white border-transparent shadow-sm');
    // `/e-ticaret` kamu vitrinidir; korumalı kokpit `/panel/e-ticaret` değil.
    expect(isProtectedCitizenPath("/e-ticaret")).toBe(false);
    expect(isProtectedCitizenPath("/panel/e-ticaret")).toBe(true);
    const toolUrl = new URL(copy.productDescriptionHref, "https://yetkin.ai");
    expect(toolUrl.pathname).toBe("/tezgah");
    expect(resolveTezgahDeskTool(toolUrl.searchParams.get("tool"))).toBe("ecommerce");
    // V2 Halka 6 — hızlı giriş 3 ana kapıya indi: Commerce, Tezgâh, YetkinHibe.
    expect(copy.tracks[0].title).toBe("Pazaryerlerimi yönet");
    expect(copy.primaryCta).not.toBe(copy.tracks[0].cta);
    // Vitrin kartının altında açıklama bloğu / ayırıcı çizgi yok (kart sıkı); kural metni sabitte kalır.
    expect(copy).not.toHaveProperty("primaryQuota");
    expect(page).not.toContain("copy.primaryQuota");
    expect(page).not.toContain("home-production-quota");
    expect(page).not.toContain("border-t border-emerald-100");
    expect(WEB_STARS_RULE_LINE).toBe(
      "Web Site Analizi hesap ve alan adı başına 1 kez ücretsizdir. Basit site önizlemesi ücretsizdir; Standart ve Kurumsal paketler satın almayla açılır.",
    );
    expect(WEB_STARS_RULE_LINE).not.toContain(FREE_QUOTA_PUBLIC_LINE);
    expect(WEB_STARS_RULE_LINE).not.toContain("Kayıt veya ödeme gerekmez");
    expect(copy).not.toHaveProperty("secondaryCta");
    expect(copy.tezgahCta).toBe("Tezgâhı Aç");
    expect(copy).not.toHaveProperty("freeLessonCta");
    expect(copy.loginCta).toBe("Giriş Yap");
    expect(copy.registerCta).toBe("Kayıt Ol");
    expect(copy.cockpitCta).toBe("Çalışma alanına geç");
    expect(ANASAYFA_ENTER_CTA).toBe("Çalışma alanına geç");
    expect(copy.showcaseBadge).toBe("Yetkin Commerce");
    const nav = readSrc("components/public/home-account-nav.tsx");
    // M-03: üst menü ortak bileşende; ana sayfa `HomeAccountNav`'ı doğrudan basmaz.
    const topBar = readSrc("components/public/public-top-bar.tsx");
    expect(page).not.toContain("HomeAccountNav");
    expect(topBar).toContain("HomeAccountNav");
    expect(page).not.toContain("getSession");
    expect(nav).toContain("getSession");
    expect(nav).toContain("Suspense");
    expect(page).toContain("copy.primaryCta");
    expect(page).not.toContain("copy.secondaryCta");
    expect(page).not.toContain("copy.academyCta");
    expect(nav).toContain("copy.loginCta");
    expect(nav).toContain("copy.registerCta");
    expect(nav).toContain("copy.cockpitCta");
    expect(nav).toContain("AUTH_SIGNUP_FIRST_VALUE_NEXT");
    expect(nav).toContain("markSignupFirstValueLanding");
    expect(
      buildCitizenRegisterHref(
        markSignupFirstValueLanding({ next: AUTH_SIGNUP_FIRST_VALUE_NEXT, type: "signup" }),
      ),
    ).toBe("/register?next=%2Ftezgah%3Ftool%3Dtetkik%26ilk%3D1");
    expect(nav).toContain('PUBLIC_AUTH_LOGIN_NEXT = "/panel/e-ticaret"');
    expect(page).toContain("href={copy.primaryHref}");
    expect(page).not.toContain("aria-describedby");
    // Hero'da ikincil "Paketleri İncele" bağı yok; fiyat hunisi zincir 3. adım + üst menüde.
    expect(page).not.toContain("Paketleri İncele");
    // M-03: üst menü artık ortak bileşende. Ana sayfa kendi `<header>`'ını basmaz,
    // böylece çift header doğmaz; bağlar `PublicTopBar`'dan gelir.
    expect(page).not.toContain("<header");
    // Bağlar `PUBLIC_TOP_BAR_PATHS` sicilinden gelir (tek liste, kopya metin yok).
    expect(topBar).toContain('href: "/e-ticaret", label: "E-Ticaret"');
    expect(topBar).toContain('href: "/hibe", label: "YetkinHibe"');
    // Tezgâh dış etiketi tek kelime, yalın.
    expect(TEZGAH_NAV_LABEL).toBe("Tezgâh");
    expect(topBar).toContain('href: "/tezgah", label: TEZGAH_NAV_LABEL');
    // Kariyer sol panelde olduğu gibi kamu menüsünde de görünür.
    expect(topBar).toContain('href: "/career", label: "Kariyer"');
    // Faz 1 Tedavi: ayrı "Anasayfa" bağı kaldırıldı — logo bloğu `/` adresine
    // gider, çift bağlantı tekrarı yok. `/dashboard` etiketi "Çalışma Alanım"dır.
    expect(ON_PANEL_NAV_LABEL).toBe("Anasayfa");
    expect(ANASAYFA_NAV_LABEL).toBe("Çalışma Alanım");
    expect(topBar).not.toContain("data-public-home-link");
    expect(topBar).not.toContain("{ON_PANEL_NAV_LABEL}");
    expect(topBar).not.toContain("{ANASAYFA_NAV_LABEL}");
    expect(topBar).toContain('href="/"');
    // K1: Fiyatlandırma üst menüde görünür.
    expect(topBar).toContain('href: "/fiyatlandirma", label: "Fiyatlandırma"');
    expect(topBar).toContain('href: "/kurumsal", label: "Kurumsal"');
    // Rehber dış etiketi tek kelime, yalın.
    expect(REHBER_NAV_LABEL).toBe("Rehber");
    expect(topBar).toContain('href: "/rehber", label: REHBER_NAV_LABEL');
    expect(readSrc("app/(public)/layout.tsx")).toContain("PublicTopBar");
    expect(page).toContain("{copy.primaryCta}");
    expect(page).not.toContain("{copy.secondaryCta}");
    expect(page).toContain("track.href");
    expect(page).toContain("track.cta");
    expect(page).toContain('data-sem-kind="commerce"');
    expect(page).not.toContain("E-Ticaret İşletim Sistemi");
    expect(page).not.toContain("copy.freeLessonCta");
    expect(page).not.toContain("/academy");
    expect(page).not.toContain("/junior");
    expect(page).not.toContain("/young");
    // P0-2: çıplak /login|/register yok — ticari öncelikli Commerce panel niyeti taşınır.
    expect(nav).toContain("buildCitizenLoginHref");
    expect(nav).toContain("buildCitizenRegisterHref");
    expect(nav).toContain("/panel/e-ticaret");
    expect(nav).not.toContain('href="/login"');
    expect(nav).not.toContain('href="/register"');
    expect(nav).toContain('href="/dashboard"');
    expect(nav).toContain("session ?");
    expect(nav).toContain('aria-label="Hesap"');
    expect(page).not.toContain("enterCta");
    expect(page).not.toContain("Anasayfaya gir");
    expect(page).not.toContain("Anasayfaya geç");
    expect(page).not.toContain("Panele geç");
    expect(page).not.toContain("VERTICAL_ROOMS");
    expect(page).not.toContain("ROOM_ICONS");
    expect(page).toContain("copy.chain");
    expect(page).toContain("copy.tracks");
    expect(page).not.toContain("copy.footnotes");
    expect(page).not.toContain("copy.journey");
    expect(page).not.toContain("/freelancer");
    expect(copy.tracks.map((track) => track.href)).toEqual([
      "/e-ticaret",
      "/tezgah?tool=ecommerce",
      "/hibe#home-grant",
    ]);
    expect(copy.chain).toHaveLength(3);
    expect(copy.chain.map((step) => step.title)).toEqual([
      "Ücretsiz dene",
      "Sonucu gör",
      "Paket seç",
    ]);
    expect(copy.chain[2]?.href).toBe("/fiyatlandirma");
    expect(copy.tracks).toHaveLength(3);
    expect(copy.tracks.every((track) => typeof track.cta === "string")).toBe(true);
    expect(copy).not.toHaveProperty("footnotes");
    expect(copy).not.toHaveProperty("footnoteLead");
  });

  it("korumalı CTA'lar giriş duvarına çarpmaz: hibe kamu vitrinine, e-ticaret kamu vitrinine iner", () => {
    const copy = SEN_VOICE.public.home;
    const page = readSrc("app/(public)/page.tsx");
    // `/hibe` kamu vitrinidir. Tezgâh hibe aracı sayfa içi taramada kalır.
    const grantHrefs = [
      ...copy.chain.filter((step) => "href" in step).map((step) => ("href" in step ? step.href : "")),
      ...copy.products.map((item) => item.href),
      ...copy.tracks.map((track) => track.href),
    ];
    expect(grantHrefs).toContain("/hibe#home-grant");
    expect(grantHrefs).not.toContain("/panel/hibe");
    expect(isProtectedCitizenPath("/hibe")).toBe(false);
    // Ürün kartındaki YetkinHibe kapısı kamu vitrinine (`/hibe`) iner.
    expect(copy.products.find((item) => item.id === "hibe")?.href).toBe("/hibe");
    // E-ticaret: kamu vitrinidir, korumasız; ana sayfa ham `/e-ticaret` basar.
    // Kokpit `/panel/e-ticaret` korumalıdır ve ana sayfada doğrudan bağlanmaz.
    expect(grantHrefs).toContain("/e-ticaret");
    expect(grantHrefs).not.toContain("/panel/e-ticaret");
    expect(isProtectedCitizenPath("/e-ticaret")).toBe(false);
    expect(isProtectedCitizenPath("/panel/e-ticaret")).toBe(true);
    expect(page).not.toContain("buildCitizenRegisterHref");
    // V2 Halka 6 — 4. kart (Kurumsal) hızlı girişten kaldırıldı; üst menü ve footer'da durur.
    expect(copy.tracks.some((track) => track.href === "/kurumsal")).toBe(false);
    // Özel ticari bağ kurucu panel hedefini korur; genel üst-nav kaydı ayrıca Tezgâh'a iner.
    expect(buildCitizenRegisterHref("/panel/e-ticaret")).toBe("/register?next=%2Fpanel%2Fe-ticaret");
    expect(buildCitizenLoginHref("/panel/e-ticaret")).toBe("/login?next=%2Fpanel%2Fe-ticaret");
    // Açık yön (open redirect) kapalı: dış adres ve protokol-göreli yol reddedilir.
    expect(buildCitizenRegisterHref("https://evil.example")).toBe("/register");
    expect(buildCitizenRegisterHref("//evil.example")).toBe("/register");
    expect(buildCitizenLoginHref("https://evil.example")).toBe("/login");
  });

  it("`next` güvenli iç yola çözülür; dış hedef panele düşer", () => {
    // Güvenli iç yol korunur.
    expect(resolvePostLoginPath("/e-ticaret")).toBe("/e-ticaret");
    expect(resolvePostLoginPath("/panel/e-ticaret")).toBe("/panel/e-ticaret");
    expect(resolvePostLoginPath("/hibe")).toBe("/hibe");
    // Açık yön denemeleri varsayılana düşer.
    expect(resolvePostLoginPath("https://evil.example/x")).toBe("/dashboard");
    expect(resolvePostLoginPath("//evil.example")).toBe("/dashboard");
    expect(resolvePostLoginPath("/\\evil.example")).toBe("/dashboard");
    expect(resolvePostLoginPath("javascript:alert(1)")).toBe("/dashboard");
    expect(resolvePostLoginPath(undefined)).toBe("/dashboard");
  });

  it("fiyat kartı ürün karşılığı olmayan 'Seviye Testi' satırı basmaz", () => {
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    expect(vitrine).not.toContain("Seviye Testi");
    expect(vitrine).toContain("YetkinCV & Yetkinlik Pasaportu");
    const copy = readSrc("lib/copy/sen-voice/public.ts");
    // Kullanılmayan CTA artıkları temizlendi.
    expect(copy).not.toContain("levelCta");
    expect(copy).not.toContain("tracksCta");
  });

  it("Beta rozeti ve viewport kilidi taşımaz; marka sol üstte, hesap sağ üstte", () => {
    const page = readSrc("app/(public)/page.tsx");
    const nav = readSrc("components/public/home-account-nav.tsx");
    const copy = SEN_VOICE.public.home;
    const css = readStyleBundle();
    expect(copy).not.toHaveProperty("versionBadge");
    expect(copy.badge).toBe(YETKIN_BRAND);
    expect(page).not.toContain("home-viewport-lock");
    expect(page).not.toContain("lg:h-dvh");
    expect(page).not.toContain("lg:max-h-dvh");
    expect(page).not.toContain("lg:overflow-hidden");
    expect(page).not.toContain("versionBadge");
    expect(page).not.toContain("v1.0.0 Beta");
    // Kartlar bütünüyle tıklanabilir (stretched link); hover'da hafif yükselme bilinçli.
    expect(page).toContain("CLICKABLE_CARD_CLASS");
    expect(page).toContain("after:absolute after:inset-0");
    expect(page).toContain("pt-4");
    // M-03: marka ve hesap nav'ı ortak üst menüde; ana sayfa kendi header'ını basmaz.
    const topBar = readSrc("components/public/public-top-bar.tsx");
    expect(topBar).toContain("YETKIN_BRAND");
    expect(topBar).toContain("BrandIcon");
    expect(topBar).toContain("<header");
    expect(nav).toContain("ml-auto");
    expect(page).not.toContain("pt-16");
    expect(page).not.toContain("pb-20");
    expect(page).not.toContain("gap-10");
    expect(page).not.toMatch(/flex-col justify-center/);
    expect(css).not.toContain("html:has(.home-viewport-lock)");
    expect(css).not.toContain("max-height: 779px");
    expect(css).toContain("nav-progress-root");
    expect(css).toContain("nav-progress-indeterminate");
  });
});
