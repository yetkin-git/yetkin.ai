# 14. V2 Halka 1 — Giriş, Dönüşüm & Kabuk Muhkemleştirme — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok) — **İkinci Dövme / V2 Muhkemleştirme · Halka 1**  
**Tarih:** 2026-12-14  
**Rol:** Baş Mimarı + Baş Güvenlik Mühendisi + Dönüşüm (CRO) Lideri  
**Kapsam:** Uçtan uca ilk 60 sn / auth `next` sürekliliği; misafir claim; mobil kabuk; teknik SEO / hata yüzeyleri.  
**Önceki zincir:** `docs/01` … `docs/13` (Go-Live imzalı). Bu belge yeni aşamayı açar; önceki tedavileri kopyalamaz.  
**Sınır:** Canlı env / prod DB / gerçek tarayıcı ölçümü yok. Bulgular yalnız kaynak kod + mevcut test sözleşmelerine dayanır. Satır numaraları denetim anındaki dosya hâline göredir.

---

## 0. Yöntem ve yol düzeltmesi

- “Kırık” = kullanıcı niyetinin (`next`, claim, taslak) kaybolduğu veya güvenlik/allowlist sapması.
- “Soğuk” = teknik olarak çalışır ama ilk 60 sn / mobil / SEO dönüşümünü düşüren sürtünme.
- Düzeltme önerileri **tespit**tir; bu aşamada uygulanmamıştır.
- Beklenen yollar `app/login/**`, `app/register/**`, `components/marketing/**` → **yok**. Canlı yüzeyler:

| Beklenen | Gerçek |
|---|---|
| `app/login/**`, `app/register/**` | `app/(auth)/login`, `app/(auth)/register` → URL `/login`, `/register` |
| `components/marketing/**` | Yok; kamu kabuğu `components/public/**` + `app/(public)/**` |
| Misafir Pro claim | `app/(public)/claim/[token]` + `/api/auth/claim-order` |
| Misafir Tezgâh çıktısı | `sessionStorage` + `/api/tezgah/claim-guest` (oturum zorunlu) |

---

## 1. Uçtan uca ilk 60 saniye & auth akışı

### 1.1 `next` allowlist ve sanitizer — güçlü çekirdek

`lib/kernel/auth/redirects.ts` açık yön savunması + niyet korumasını tek yerde tutar:

| Mekanizma | Kanıt | Sonuç |
|---|---|---|
| Varsayılan giriş dönüşü | L15–19 `AUTH_CALLBACK_DEFAULT_NEXT = "/dashboard"` | Mevcut kullanıcı kokpite iner |
| Kayıt “ilk değer” | L36 `AUTH_SIGNUP_FIRST_VALUE_NEXT = "/tezgah"`; L45–56 `markSignupFirstValueLanding` | E-posta doğrulamasında `next=/dashboard` → `/tezgah?tool=tetkik&ilk=1` |
| Allowlist | L75–104 `NEXT_EXACT` + `NEXT_PREFIXES` (`/tezgah`, `/career`, `/magazam`, `/fiyatlandirma`, `/kasa` …) | `/magazam/yeni`, `/career#yetkincv`, `/fiyatlandirma` path olarak güvenli |
| Tezgâh `?tool=` | L235–241 `sanitizeTezgahToolSearch` + `TEZGAH_NEXT_TOOL_IDS` | `/tezgah?tool=tetkik` korunur; yabancı tool düşer |
| Çapa | L252 `SAFE_NEXT_HASH`; L292 | `#yetkincv`, `#tetkik` allowlist’te kalır |
| Kampanya / plan / sekme | L156–232 | `utm_*`, `plan=starter|growth|scale`, `sekme`, `fikir`, `mod=agency` sanitize edilir |
| Login/register href | L322–337 `buildCitizenLoginHref` / `buildCitizenRegisterHref` | Güvenli `next` encode edilir |
| Callback çözüm | L364–395 `resolveAuthCallbackNext` | Recovery → şifre; signup+boş dashboard → Tezgâh ilk değer; aksi allowlist `next` |

**Test mühürü:** `tests/kernel/auth-callback-redirects.test.ts`, `tests/kernel/contextual-bridge-seed.test.ts`, `tests/ui/public-purchase-next-step.test.ts` — fiyat/e-ticaret/hibe CTA’larında `next` taşıma sözleşmesi yeşil.

### 1.2 Senaryo matrisi — `next` korunuyor mu?

| Giriş noktası | CTA / köprü | Oturum açma yolu | `next` sonucu | Verdict |
|---|---|---|---|---|
| Ana sayfa üst menü | `HomeAccountNav` → çıplak `/login`, `/register` (`components/public/home-account-nav.tsx` L36–41) | Şifre / Google | `next` yok → login sonrası `/dashboard`; Google’da da `type=signup` yok → **boş kokpit** | **P0 niyet kaybı** |
| Ana sayfa hero | `primaryHref=/tezgah?tool=tetkik`, `buildHref=/tezgah?tool=dukkan` (`lib/copy/sen-voice/public.ts` L41–42, L76–78) — kayıt CTA’sı değil, doğrudan Tezgâh | Misafir üretim | Auth yok; sonra Tezgâh duvarı | OK (ürün denemesi) |
| Tezgâh misafir duvarı | `buildCitizenRegisterHref(tezgahToolAnchorPath(active.id))` → `/register?next=%2Ftezgah%23{tool}` (`workbench.tsx` L2344; `catalog.ts` L865–866) + Google `nextPath` aynı | Şifre (hemen oturum) / Google | Hash `next` korunur; workbench hash okur (`workbench.tsx` L1579–1593) | **OK** (hemen oturum / OAuth) |
| Fiyatlandırma | `buildCitizenRegisterHref(href)` (`fiyatlandirma/page.tsx` L200, L485); satın alma niyeti `isPurchaseIntentNext` | Şifre hemen / Google | `next` korunur | **OK** (hemen oturum / OAuth) |
| E-ticaret / Hibe vitrin | `buildCitizenRegisterHref(panelPath)` vb. | Aynı | `?plan=` / panel yolu korunur (test L87–96) | **OK** (hemen oturum / OAuth) |
| Kariyer `#yetkincv` | Vitrin/rehber href `/career#yetkincv` | Register/login `next` ile | Hash allowlist’te | **OK** (hemen oturum / OAuth) |
| `/magazam/yeni` | Allowlist prefix `/magazam` | Login `next` | Test: `buildCitizenLoginHref("/magazam/yeni")` | **OK** (hemen oturum / OAuth) |
| **E-posta doğrulama (signup mail)** | Her kayıt | Mail linki | **Her zaman** `emailRedirectTo = …/auth/callback?next=/dashboard` → callback signup’ta `/tezgah?tool=tetkik&ilk=1` | **P0 — özel `next` silinir** |
| Doğrulama yeniden gönder | `resend-confirmation` | Aynı | Yine `buildSignupEmailRedirectTo` (`route.ts` L47) | **P0 aynı delik** |

### 1.3 Kritik kırık: e-posta doğrulama `next`’i taşımaz

**Kanıt zinciri:**

1. `register-citizen.ts` L111: `emailRedirectTo: buildSignupEmailRedirectTo(origin)` — formdaki `next` API’ye hiç gitmez (`RegisterForm` body’sinde yalnız e-posta/şifre/onaylar, L104–110).
2. `redirects.ts` L409–411: `buildSignupEmailRedirectTo` → `buildAuthCallbackRedirectTo(origin, AUTH_CALLBACK_DEFAULT_NEXT)` yani **sabit `/dashboard`**.
3. `auth/callback/route.ts` L48–51: `resolveAuthCallbackNext({ next, type })`.
4. `resolveAuthCallbackNext` L375–384: `type=signup` + `next=/dashboard` (query/hash yok) → `markSignupFirstValueLanding` → `/tezgah?tool=tetkik&ilk=1`.
5. Test sözleşmesi bunu **bilinçli kilitler:** `auth-identity-ux-surface.test.ts` L50–52 beklenen URL `…/auth/callback?next=%2Fdashboard`.

**CRO etkisi:** Kullanıcı `/register?next=/fiyatlandirma`, `/register?next=/career%23yetkincv`, `/register?next=%2Fmagazam%2Fyeni` veya `/register?next=/panel/e-ticaret?plan=scale` ile geldiyse, doğrulama mailindeki bağlantı niyeti yok sayar. İlk değer Tezgâh’a iner — boş dashboard’dan iyidir — ama **satın alma / Kariyer / mağaza niyeti kaybolur**.

**Yumuşak yama (kısmi):** `RegisterForm` L119–124 satın alma niyetinde soft path + `buildCitizenLoginHref(resolvedNext)` (“Doğruladıktan sonra ödemeye dön”). Mail linkine tıklayan kullanıcı bu soft path’i **atlar**; soft path yalnız kayıt formunda kalan oturuma bağlıdır.

### 1.4 Google / OAuth — `next` taşınır; çıplak kayıtta ilk değer yok

`GoogleContinueButton` L104–111: `readPostLoginPathFromSearch` + `buildAuthCallbackRedirectTo(origin, next)` → OAuth `redirectTo` içinde `next` var.

- Tezgâh duvarı / fiyat / panel CTA’larından: **niyet korunur**.
- Ana sayfa çıplak `/register` → `nextPath` sayfada `/dashboard`’a çözülür (`register/page.tsx` L24 + `resolvePostLoginPath`) → OAuth dönüşünde `type` genelde yok → `resolveAuthCallbackNext` L394 → **`/dashboard`** (signup ilk-değer Tezgâh’ına **inmez**).

Şifreli giriş (`login-form.tsx` L64) URL’deki `next`’i korur; çıplak `/login` → dashboard.

### 1.5 Misafir Tezgâh taslağı / çıktı bağlama

| Katman | Depo | Bağlama | Kayıp riski |
|---|---|---|---|
| Form taslağı | `sessionStorage` `tezgah:draft:{tool}` (`guest-local.ts` L8–57) | API yok; aynı tarayıcıda `readTezgahDraft` ile devam | Cihaz/tarayıcı değişimi, gizli mod kapanışı → **kayıp** |
| Üretilmiş çıktı | `sessionStorage` `tezgah:guest-outputs` (max 6) | Oturum açılınca `workbench.tsx` L1388–1408 → `POST /api/tezgah/claim-guest` → arşiv; başarıda `clearGuestOutputs` | Claim yalnız **Tezgâh sayfası açıldığında** ve **aynı tarayıcıda** çalışır; e-posta doğrulaması başka cihazda → çıktılar **bağlanmaz** |
| API sözleşmesi | `claim-guest/route.ts` | `auth: session`; toolKey katalog allowlist; kota düşmez | Sağlam |

**Verdict:** Aynı cihazda Tezgâh’a dönen oturumlu kullanıcı için çıktı bağlama **tasarlanmış ve çalışır**. “Kayıpsız %100” iddiası e-posta doğrulama + çok cihaz için **doğru değildir**.

### 1.6 Misafir Pro paketi — `/claim/[token]`

| Adım | Kanıt | Verdict |
|---|---|---|
| Token şekli / süre / tek kullanımlık | `claim/[token]/page.tsx` L15–17, L46–81; `guest-checkout.ts` L244–252 | Dürüst hata mesajları; noindex (`unindexedPageMetadata`) |
| Sahiplenme formu | `claim-order-form.tsx` L35–54 → `/api/auth/claim-order`; başarıda L53 `router.push("/tezgah")` | Pro + cüzdan mühürleri (`deliveryVerified`, `proActivated`, `walletCredited`) zorunlu |
| Başarısız sayfa “Giriş yap” | `claim/[token]/page.tsx` L72 `href="/login"` — **claim token’ı `next` olarak taşınmaz** | Kullanıcı giriş sonrası claim’e dönmeyebilir → **P1** |
| Ödeme dönüşü | Misafir checkout fiyatlandırmaya döner (`guest-checkout.ts` ~192); hesap claim e-posta ile | Akış bütünlüğü OK |

**Verdict:** Mutlu yolda Pro hesabına bağlanır. Hata/yeniden giriş yolunda token köprüsü zayıf.

### 1.7 Auth güvenlik notu (gevşetilmemeli)

- Açık yön: path `//`, `..`, şema, `/admin` (catalog hariç) reddedilir.
- Query serbest taşınmaz; yalnız sanitizer anahtarları.
- Callback hata yönü `next`’i koruyarak `/login`’e düşer (`callback/route.ts` L17–23) — iyi.

---

## 2. Mobil görünüm, duyarlılık ve kabuk bütünlüğü

### 2.1 AppShell — sidebar + drawer

| Parça | Kanıt | 375–430px |
|---|---|---|
| Masaüstü sidebar | `desktop-sidebar.tsx` L270–271 `hidden … lg:flex` | Mobilde gizli — **taşma yok** |
| Mobil drawer | `shell-chrome.tsx` L59–88 `data-shell-drawer`, `lg:hidden`, `-translate-x-full` / `translate-x-0` | Hamburger `HeaderBar` L53–59 `lg:hidden` |
| Ana içerik ofseti | `ShellMain` L312–325 yalnız `lg:[padding-left:…]` | Mobilde sidebar boşluğu yok — **OK** |
| Geri navigasyon | `NavHistoryControls` + `HeaderBar` L67 | Oturumlu sayfalarda mevcut |
| `/career` oturumlu | `career/layout.tsx` L13–16 çocuk; `career/page.tsx` `AppShell` import L19 | Drawer kabuğu **aynı** — **OK** |
| `/career` misafir | `SurfaceShell` + `PublicTopBar` | Kamu menüsü |

**Verdict:** Kabuk mimarisi mobil için doğru ayrılmış. Drawer + geri kontrolleri `/career` dahil oturumlu odalarda mevcut.

### 2.2 Üst şerit kalabalığı (P1 soğuk)

`HeaderBar` L63–106 sağ kümede: NavHistory, Anasayfa, Rehber, Yetenek Vitrini, Açık İlanlar, Fiyatlar, Destek, `userCluster` — `flex-wrap`. Yatay scroll zorunlu değil; **375px’te iki–üç sıra şerit** oluşur, içerik viewport’unu yer, birincil eylemler “aşağıda” kalır.  
`PublicTopBar` L53 `flex-wrap` bilinçli (yorum L33–34); kamu menüde de aynı kalabalık.

### 2.3 Tezgâh araç şeridi

| Mod | Kanıt | Mobil |
|---|---|---|
| Hub (parametresiz) | `workbench.tsx` L2412 `flex flex-wrap gap-2` tablist | Sarılır; yatay scroll **beklenmez** |
| Focused (`?tool=`) | `focused-chrome.tsx` L55–161 kompakt + “Diğer Araçlar” dropdown `w-[min(20rem,calc(100vw-2rem))]` | 375px için **uygun** |
| Izgara | L2512 `grid … lg:grid-cols-12` | Mobilde tek sütun |

**Verdict:** Eski “9 sekme tek satır taşması” riski focused modda giderilmiş; hub’da wrap var. Kalan risk uzun etiket + “Buradan başla” rozetinin satır yüksekliği (soğuk, P2).

### 2.4 Ödeme / tablo

- PayTR iframe: `paytr-checkout-iframe.tsx` L69 `w-full min-h-[24rem]` — genişlik OK; üçüncü parti iç UI taşması kodda kontrol edilemez (P2 gözlem).
- `pazaryeri-preview.tsx` L79 `overflow-x-auto` — tablo için bilinçli yatay kaydırma.
- Checkout fatura alanları dikey form; mobil için belirgin `min-w` sabiti görülmedi.

### 2.5 Breadcrumb

`header-breadcrumb.tsx` L72–73 `flex-nowrap` + `truncate` — dar ekranda taşmayı keser; ara segmentler sıkışabilir (P2).

---

## 3. Teknik SEO, metadata, OG ve hata sayfaları

### 3.1 Sitemap / robots / canonical — sağlam

| Yüzey | Kanıt | Verdict |
|---|---|---|
| Canonical kök | `CANONICAL_SITE_ORIGIN = "https://yetkin.ai"` (`seo.ts` L9); sitemap L17–22 staging yazmaz | **OK** |
| `sitemap.ts` | Statik kamu + sözlük + rehber + magaza + doğrulanmış ilan; `force-dynamic`; disallow filtre | **OK** |
| `robots.ts` | Allow kamu; disallow oturum/sığınak; shutdown modu yasal sayfalara indirger; sitemap URL kanonik | **OK** |
| `metadataBase` | `app/layout.tsx` L27 | OG mutlak URL |
| `pageMetadata` | L521–571 canonical + OG `tr_TR` + Twitter `summary_large_image` | **OK** |
| Varsayılan OG görsel | `app/opengraph-image.tsx` 1200×630; `PAGE_SEO.*.image = DEFAULT_OG_IMAGE` | Ana/kritik kamu sayfalarında **OK** |
| Auth / claim noindex | `AUTH_ROBOTS`; claim `unindexedPageMetadata` | **OK** |

### 3.2 Hata sayfaları — marka tonu mevcut

| Dosya | Kanıt | Verdict |
|---|---|---|
| `not-found.tsx` | `SEN_VOICE.public.notFound` + ana sayfa CTA | Markalı 404 |
| `error.tsx` | `PUBLIC_SEN.error` + retry / ana / destek + digest | Markalı 500 segment |
| `global-error.tsx` | Kendi `<html>/<body>`, satır içi stil, marka rengi, digest | Kök çökmede beyaz ekran yok |

Ton: kısa, dürüst, Satır-Sen uyumlu (`public.ts` L352–391).

### 3.3 Ana sayfa performans / bundle

| Gözlem | Kanıt | Risk |
|---|---|---|
| Server component + metadata | `page.tsx` L63–66 | İyi |
| Ağır Lucide import listesi | L7–25 | Server tree-shake; yine de geniş ikon yüzeyi — **P2** |
| Hibe widget dinamik | L37–51 `next/dynamic` | TTFB/LCP koruması — **OK** |
| Sosyal kanıt Suspense | L68–71 `HomeSocialProofSlot` | Hero’yu bloklamaz — **OK** |
| `getSession` Suspense | `HomeAccountNav` L10–14 | HTML kabuğu bloklanmaz — **OK** |
| Kök `connection()` CSP | `layout.tsx` L79+ | Bilinçli dinamik TTFB bedeli (güvenlik > cache) |

Belirgin “senkron blocking fetch hero’da” yok. Asıl CRO riski SEO değil, auth niyet kaybı.

---

## 4. V2 Halka 1 — Önceliklendirilmiş muhkemleştirme matrisi

### P0 — Dönüşüm / niyet kaybı (ilk tedavi adayı)

| ID | Zayıf halka | Kanıt | Etki |
|---|---|---|---|
| **P0-1** | E-posta doğrulama `emailRedirectTo` sabit `/dashboard`; özel `next` mailde yok | `register-citizen.ts` L111; `redirects.ts` L409–411; `resend-confirmation` L47; test L50–52 | `/fiyatlandirma`, `/career#yetkincv`, `/magazam/yeni`, planlı e-ticaret kayıtları doğrulama sonrası Tezgâh varsayılanına düşer |
| **P0-2** | Ana sayfa (ve tüm `PublicTopBar`) Giriş/Kayıt **çıplak** — `next` yok | `home-account-nav.tsx` L36–41 | Giriş → boş `/dashboard`; Google kayıt → yine dashboard (ilk-değer Tezgâh’ı da yok) |
| **P0-3** | Google OAuth’ta `type=signup` yokken “ilk değer” Tezgâh’ına düşülmez | `resolveAuthCallbackNext` L388–394 yalnız `type===signup`; Google button L104–111 | Çıplak kayıt OAuth → boş kokpit (e-posta yolundan **daha soğuk**) |

### P1 — Kayıp / sürtünme

| ID | Zayıf halka | Kanıt | Etki |
|---|---|---|---|
| **P1-1** | Misafir çıktı claim yalnız aynı tarayıcı + Tezgâh mount | `guest-local.ts` sessionStorage; `workbench.tsx` L1388–1408 | Mail doğrulama başka cihazda → ücretsiz üretim kaybı |
| **P1-2** | Form taslağı hiç sunucuya bağlanmaz | `guest-local.ts` draft API yok | Aynı risk; çıktıdan daha sessiz kayıp |
| **P1-3** | Claim hata CTA `/login` tokensız | `claim/[token]/page.tsx` L72 | Yeniden giriş claim’e dönmeyebilir |
| **P1-4** | Satın alma soft path mail linkini yenemez | `RegisterForm` L291–319 vs sabit emailRedirect | Soft path UX iyi ama birincil mail yolu P0-1’i bypass eder |
| **P1-5** | AppShell üst aksiyon şeridi mobil kalabalık | `header-bar.tsx` L63–106 | 375px’te çok sıra; birincil iş aşağı itilir |
| **P1-6** | Katalog yorumu eski: “Auth next sorguyu düşürür” | `catalog.ts` L862–863 | `?tool=` artık korunuyor; hash köprüsü hâlâ kullanılıyor — dokümantasyon/çift strateji karmaşası |

### P2 — Cilâ / gözlem

| ID | Zayıf halka | Kanıt |
|---|---|---|
| **P2-1** | Hub araç chip’leri wrap + “Buradan başla” yüksekliği | `workbench.tsx` L2412–2448 |
| **P2-2** | Breadcrumb `flex-nowrap` dar ekranda agresif truncate | `header-breadcrumb.tsx` L73 |
| **P2-3** | PayTR iframe iç UI mobil davranışı üçüncü parti | `paytr-checkout-iframe.tsx` |
| **P2-4** | Ana sayfa geniş Lucide import yüzeyi | `page.tsx` L7–25 |
| **P2-5** | Claim başarı her zaman `/tezgah` (araç derin linki yok) | `claim-order-form.tsx` L53 — kabul edilebilir; Pro vaadi Tezgâh |

---

## 5. Ne sağlam kaldı (tedavi sırasında bozulmamalı)

1. **Açık yön allowlist + sanitizer** — güvenlik A katmanı; `next` serbest bırakılmamalı, **allowlist’e yazılarak** mail/OAuth’a taşınmalı.
2. **Fiyat / e-ticaret / hibe / Tezgâh duvarı CTA’ları** `buildCitizen*Href` kullanıyor — hemen oturum ve Google’da niyet korunuyor.
3. **Signup ilk değer** (`/tezgah?tool=tetkik&ilk=1`) boş kokpit felaketini e-posta yolunda azaltıyor — özel `next` gelince **ezilmemeli**, yokken kalmalı.
4. **AppShell mobil drawer** mimarisi doğru; sidebar `lg:` kırılımı doğru.
5. **SEO paketi** (sitemap, robots, canonical `https://yetkin.ai`, OG, 404/500/global-error) Go-Live seviyesinde.
6. **Misafir Pro claim** mutlu yolu defter mühürlü; noindex doğru.

---

## 6. Halka 1 tedavi sırası (öneri — uygulanmadı)

1. **P0-1:** `buildSignupEmailRedirectTo(origin, next?)` — kayıt API’si güvenli `next` alsın; resend aynı `next`’i taşısın; test sözleşmesi güncellensin.  
2. **P0-2:** `HomeAccountNav` / kamu menü — bağlam yolu varsa `buildCitizenLoginHref` / `buildCitizenRegisterHref` (ör. `/fiyatlandirma` sayfasında next=`/fiyatlandirma`; Tezgâh’ta tool anchor). Ana sayfada en azından signup ilk değer (`/tezgah` veya `/tezgah?tool=tetkik`).  
3. **P0-3:** OAuth dönüşünde “yeni kullanıcı / ilk oturum” sinyali ile `AUTH_SIGNUP_FIRST_VALUE_NEXT` (veya gelen `next`) — boş dashboard’a düşmeyi kes.  
4. **P1-1/2:** Claim sonrası veya login callback’te Tezgâh’a zorunlu dönüş + (opsiyonel) sunucu yanlı taslak köprüsü — en azından CRO kopyasında “aynı tarayıcı” dürüstlüğü.  
5. **P1-3/5:** Claim login `next=/claim/{token}`; HeaderBar mobil’de ikincil linkleri overflow menüye al.

---

## 7. Kapanış

**Karar:** V2 Halka 1 tespit tamam. Go-Live mühürleri (`docs/13`) korunur; bu halka **giriş hunisi niyet sürekliliği** ve **mobil kabuk cilâsı** üzerinedir.

**En kritik tek cümle:** Allowlist’li `next` altyapısı güçlü; fakat **e-posta doğrulama linki ve ana sayfa çıplak Giriş/Kayıt** bu altyapıyı bypass ederek kullanıcıyı niyetinden koparıyor.

**Sonraki belge:** `docs/14-v2-halka1-giris-donusum-tedavi.md` (bu matristeki P0 → P1 uygulaması).
`)