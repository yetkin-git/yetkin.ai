# V2 Halka 6 — Ürün, Marka ve Dönüşüm Netliği: Tespit Raporu

**Tarih:** 18 Aralık 2026
**Dayanak:** `docs/Analiz1412.md` + 2 yeni CEO kararı
**Kapsam:** Salt-okunur tarama. Kaynak koda dokunulmadı.

## CEO Kararları (bu turun çerçevesi)

1. **Akademi:** Yeniden yayınlanmayacak. Vitrinden, menülerden, iletişim/hakkımızda/fiyatlandırma metinlerinden tamamen kaldırılacak (tarihsel sertifika doğrulama gibi zorunlu uçlar hariç).
2. **Junior:** `yetkin.ai` ana vitrininden çıkarılıp ayrı alt alan adı (`junior.yetkin.ai`) olarak ayrılacak. Altyapı şimdilik aynı repo/DB'de kalabilir.

---

## T-1 — Akademi ve Eski Metin Temizliği

### Yönetici özeti

Analiz1412'nin işaret ettiği "İletişim'de dijital eğitim / yetkinlik sınavı / Akademi / cüzdan" sorunu **büyük ölçüde giderilmiş** durumda: kamu sayfalarının gövdesi `lib/copy/legal-launch.ts` ve `lib/copy/sen-voice/*` sabitlerinden besleniyor ve bu metinler artık Akademi/Junior ürünü satmıyor. Ancak **tam temizlik için kalan referanslar** aşağıda dosya + satır ile listelidir. Kritik bulgu: metinlerin çoğu `app/`/`components/` içinde değil, `lib/copy/` altındaki kopya dosyalarında yaşıyor — temizlik turunda asıl edilecek yer orası.

### Kamu yüzeyi (vitirn / menü / footer / sitemap)

| Konum | Durum | Not |
|---|---|---|
| `components/public/public-top-bar.tsx:36-44` (`PUBLIC_TOP_BAR_PATHS`) | **Temiz** | Menü: E-Ticaret, YetkinHibe, Tezgâh, Fiyatlandırma, Kariyer, Kurumsal, Rehber. Akademi/Junior yok. |
| `components/legal/legal-site-footer.tsx:23-70` + `lib/copy/platform-discovery.ts:32-53` | **Temiz** | Footer "Platform & Keşif" + yasal sicil; Junior/Academy bağı yok. |
| `components/legal/legal-colophon-strip.tsx:12` | Yorum | "Ürün vitrini (Akademi / Kariyer / Freelancer)" — yalnız kod yorumu, render edilmez. Panel içi şerit. |
| `app/sitemap.ts:3,41-49` | **Junior referansı var** | `JUNIOR_GUARDIAN_NOTICE_HREF` (`/legal/junior-veli`) site haritasına ayrıca yazılıyor. `/academy` ve `/junior` `SITEMAP_STATIC_PATHS`'te yok (doğru). |
| `app/llms.txt/route.ts:106` | Metin | "Kapalı odalar (Akademi, Junior, Freelancer) kamu vitrininde listelenmez." — AI botlarına giden metinde isimler geçiyor. |
| `app/(public)/iletisim/page.tsx` | **Temiz** | Sayfa gövdesinde Akademi/eğitim/cüzdan ifadesi yok. "Tahsilat" kartı (satır 95-99) yalnız Yetkili Ödeme Kuruluşu dili taşıyor. |
| `app/(public)/hakkimizda/page.tsx` | **Kısmen** | Doğrudan eşleşme yok; ama `LEGAL_ABOUT_STORY` 3. paragrafı `LEGAL_AGE_POLICY_BODY`'yi içeriyor → `lib/copy/legal-launch.ts:43-44` Junior istisnası metni **Hakkımızda sayfasında render ediliyor** (sayfa satır 56-58). |
| `app/(public)/fiyatlandirma/page.tsx:43` | Yorum | Ops notunda "akademi/freelancer floor" ifadesi — yorum, render yok. |
| `app/(public)/page.tsx:56` | Yorum | "Kapalı odalar (Akademi / Junior / Young) basılmaz." — doğru davranışı belgeliyor. |
| `app/(public)/legal/junior-veli/page.tsx:8-21` | **Tam sayfa Junior** | Veli aydınlatma metni kamuya açık 200 sayfası; sitemap'te. Junior alt alana taşınınca bu sayfanın akıbeti karar ister (zorunlu yasal yüzey olarak `yetkin.ai`'de kalması veya `junior.yetkin.ai/legal/junior-veli`'ye taşınması). |
| `app/(public)/career/vitrin/page.tsx` | **Temiz** | "Yetenek Vitrini" — sınav/rozet dili var, Akademi/Junior yok. |

### Metin/kopya katmanı (render edilen asıl kaynak — `lib/copy/`)

| Dosya:satır | İçerik | Etki |
|---|---|---|
| `lib/copy/legal-launch.ts:43-44` | `LEGAL_AGE_POLICY_BODY` — "Junior bölümü, veli hesabının altında…" | Hakkımızda hikâyesi + tüm yasal metinlerde görünür. Junior kararı sonrası güncellenmeli. |
| `lib/copy/legal-launch.ts:128-130` | `LEGAL_SOLD_PRODUCTS_BODY` — "Kapalı Akademi bu listede yoktur." yorumu + satılan ürün listesi | Yasal metinlerde; ürün listesi zaten Akademi'siz. |
| `lib/copy/legal-launch.ts:81` | `LEGAL_ACTIVITY_SCOPE_BODY` — modül listesi (E-Ticaret OS, YetkinHibe OS, AI Tezgâh, YetkinCV, kurumsal ilan) | İletişim/Hakkımızda'da basılıyor; **Akademi/Junior yok — temiz**. |
| `lib/copy/seo.ts:22-42` | `JUNIOR_SEO_BRAND`, `JUNIOR_TITLE_TEMPLATE`, `juniorLessonSeoTitle`, `JUNIOR_SEO_KEYWORDS` | Junior ders sayfalarının SEO meta'sı. Subdomain kararında canonical/host güncellemesi gerekir. |
| `lib/copy/seo.ts:264-273` | `PAGE_SEO.junior` (title/description/path `/junior`, OG görseli) | `/junior` meta girdisi. |
| `lib/copy/seo.ts:317,327-349,371-396,485` | `PRODUCT_ROOM_PATHS`, `SITEMAP_STATIC_PATHS`, `ROBOTS_DISALLOW_PATHS` (`/junior`, `/junior/checkout`, `/academy`, `/academy/*/oyna`…), `sitemapRoutePolicy` | Junior ve Akademi robots/sitemap politikası. Subdomain'de `junior.yetkin.ai` için ayrı robots kararı gerekir. |
| `lib/copy/sen-voice/career-coach.ts:5,52` | "Doğrulanmış rozet yalnız **Akademi sertifikası** ve 70+ YetkinCV puan kartından…" / "Akademi sertifikası veya 70+ YetkinCV puan kartı kayda düşünce bağlanır." | `/career` Koç panelinde (`components/career/ai-career-studio.tsx`) kullanıcıya görünen metin. Akademi sertifikası "tarihsel doğrulama" olarak kalıyorsa metin savunulabilir; karar gerektirir. |
| `lib/copy/sen-voice/public.ts:65-66,364,372` | `academyCta` (kapalı yüzeyin okuduğu anahtar), error odaları `academy`/`junior` metinleri | Kapalı hata yüzeyleri; kamu ana sayfası kullanmıyor. Temizlikte silinebilir. |
| `lib/copy/sen-voice/cuzdan.ts:4-8,52`, `sen-voice/dashboard.ts:172`, `sen-voice/auth.ts:47`, `legal-launch.ts:84-115` | "Cüzdan" = platform içi dijital üretim kredisi | **Ürün dilinde "cüzdan" Tezgâh kredisidir — eğitim tahsilatı değil.** Analiz1412'deki eski "eğitim tahsilatı cüzdanı" ifadesi artık yok; "cüzdan" kalabilir ya da yeniden adlandırma ayrı karar. |
| `lib/copy/junior-guardian-notice.ts:8-12` | `JUNIOR_GUARDIAN_NOTICE_VERSION`, `TITLE`, `HREF` | Veli onayı sürüm kaydı; Junior taşınınca birlikte taşınmalı. |

### Uygulama / bileşen katmanı

| Dosya:satır | İçerik |
|---|---|
| `app/career/page.tsx:48,128-140` | `loadAcademyActionPulse` (`lib/academy/load`) Kariyer sayfasına Akademi veri bağı olarak bağlı; `stamps` → `MeritSealBand`/`coachVerifiedBadgeTitles` üzerinden "doğrulanmış rozet" üretir. Akademi yeniden yayınlanmayacaksa bu akış "tarihsel sertifika" kapsamına mı giriyor netleştirilmeli. |
| `components/shell/header-bar.tsx:7,13,25,67` | `JuniorLessonHeaderNav` — `/junior/ders/*` yollarında header'a Junior nav basar. |
| `components/shell/app-shell-switch.tsx:10,40-42,56-58` | Junior rota tanıma (`/^\/junior\/ders\/[^/]+\/?$/`, `/junior` vitrin) — shell davranışını path üzerinden seçer. |
| `components/shell/sidebar-nav.tsx:9,18,84-144`, `desktop-sidebar.tsx:24,260-280`, `shell-chrome.tsx:21,45-86`, `user-hub.tsx:21,48,148-155`, `app-shell.tsx:4,12-17` | `isJuniorShellPath` + `canAccessJunior` ile Junior oda satırı ve kabuk varyantı. |
| `components/academy/*` (3 dosya) | Sertifika paylaşım/doğrulama QR bileşenleri — "tarihsel sertifika doğrulama" istisnası kapsamında kalabilir. |
| `components/showcase/listing-card.tsx:99,127` | Yorum satırları ("akademi ön yüzü", "eğitim sayfası") — davranış yok. |
| `components/kernel/kasa-return-panel.tsx:56-69`, `quick-top-up-modal.tsx:49`, `admin-ai-model-desk.tsx:251`, `admin-shelter-actions.tsx:13`, `visa-wax-seal.tsx:67` | Admin/iç yüzeylerde "Akademi" referansları — kamu vitrini değil; temizlik kapsamı dışında tutulabilir ama envanter notu. |
| `app/(kernel)/cuzdan/page.tsx:139` | İç cüzdan sayfası — kamu değil. |
| `app/api/academy/**` (19 rota dosyası) | Akademi API ağacı diskte duruyor; kenar `isFrozenRoomApi` ile `/api/academy*` 410 basıyor (`DRON_KAYIT` academy `kapali: true`, `lib/dronlar/kayit.ts:48-65`). Silme kararı ayrı. |

### T-1 sonucu

- **Kamu vitrini fiilen temiz:** menü, footer, ana sayfa, İletişim, Hakkımızda gövdesi, Fiyatlandırma gövdesi Akademi/Junior ürünü satmıyor.
- **Kalan zorunlu işler:** (a) `hakkimizda`'ya sızan `LEGAL_AGE_POLICY_BODY` Junior cümlesi; (b) `/legal/junior-veli` sayfası + sitemap kaydı; (c) `career-coach` "Akademi sertifikası" metni; (d) `llms.txt` ve `seo.ts`'teki Junior SEO girdileri; (e) `app/career` → `lib/academy/load` bağı.
- Not: `/vize` (public) `loadPublicAcademyVerifyByHash` ile **sunucu tarafında DB'den** doğrular (`app/(public)/vize/[id]/page.tsx:16,115,241`); donmuş `/api/academy/*` kenar 410'u bu yüzeyi kırmaz. Tarihsel sertifika doğrulama zaten canlı ve korunuyor.

---

## T-2 — Junior Ayrıştırma Fizibilitesi

### Mevcut Junior yüzeyi envanteri

**Sayfalar:**
- `app/junior/page.tsx` — vitrin/oda (`/junior`), `force-dynamic`, `pageMetadata` + `robots: noindex`
- `app/junior/ders/[lessonKey]/page.tsx` — ders sayfası
- `app/junior/checkout/page.tsx` — ödeme (PayTR köprüsü)
- `app/junior/layout.tsx` — `redirectUnlessJuniorVisible()` + `AppShell` + Junior SEO metadata
- `app/junior/error.tsx`, `opengraph-image.tsx`, `twitter-image.tsx`

**API'ler:**
- `app/api/junior/` — `lessons/[key]` (route, play, progress, practice), `progress`, `shelves`, `live-tutor`
- `app/api/junior-pilot/` — `checkout`, `electives`, `grade`, `practice`, `profiles`, `quiz`, `tell`
- Native istemci (`apps/rail-is`) aynı hop'ları `/api/v1/junior*` ve `/api/v1/junior-pilot/*` üzerinden **Bearer token** ile tüketir (`apps/rail-is/src/api/hops.ts:121-160`). Cookie'ye bağımlı değil.

**Bileşen/kütüphane bağımlılıkları:**
- `components/junior/**` (~40 dosya: player, lesson-engine, pilot-player, activity-*, checkout-form…)
- `lib/junior/**` (catalog, load, guardian-notice, paytr, price, seo, lesson-index, lesson-key-alias, limits, elective-*, live-tutor…)
- `packages/junior-content` — `@yetkin/junior-content` `transpilePackages`'te (`next.config.ts:42`)
- `prisma/schema/junior.prisma` — `JuniorProfile`, `JuniorGuardianConsent`, `JuniorProgress`, `JuniorXp`, `JuniorSubscription` (+ `kernel.prisma` user ilişkileri, satır 112-116)
- `lib/copy/junior-guardian-notice.ts`, `lib/copy/seo.ts` JUNIOR_* sabitleri

**Ana uygulamayla paylaşılan bağımlılıklar:**
- **Auth:** `getSession`/`requireSession` → Supabase SSR cookie (`lib/kernel/auth/*`). `proxy.ts` kenarı JWT doğrular (`resolveEdgeSessionState`), `collectSupabaseAuthCookieRefresh` çerez yeniler.
- **Kapılar:** `lib/kernel/security/junior-gate.ts` (`canEnterJunior`, `isJuniorAuditActor`, `isJuniorCheckoutLocked`, `DRON_JUNIOR_OPEN`, `JUNIOR_BETA_ALLOWLIST`, `JUNIOR_CHECKOUT_OPEN`), `lib/access.ts` (`canAccessJunior`, `JUNIOR_ALLOWED_EMAILS`), `lib/kernel/security/edge-api-auth.ts` (`isFrozenRoomApi`, `isJuniorPilotApiPath`, `isJuniorPaidActionApiPath`), `lib/kernel/security/edge-guard.ts` (`isJuniorRoomPath`, satır 204-210), `lib/dronlar/kayit.ts` (junior satırı 98-124, `DRON_JUNIOR_ROOM_OPEN` bayrağı), `proxy.ts:225-242` (legacy ders redirect + `isUnknownJuniorLessonPath` 404).
- **Shell:** `components/shell/*` (AppShell, sidebar, header-bar, app-shell-switch, user-hub) + `lib/ui/junior-shell.ts` (`isJuniorShellPath`, `shellBrandHome`).
- **Marka/SEO:** `JUNIOR_TITLE_TEMPLATE`, `PAGE_SEO.junior`, `/junior/opengraph-image`.
- **Ödeme:** `lib/junior/checkout-paytr.ts`, `paytr-license-bridge.ts`, `lib/junior/paytr.ts`; PayTR callback'leri ana `/api/paytr/*` ve `/api/payments/webhooks/paytr` üzerinden (`proxy.ts:76-83`).

### Subdomain routing için en temiz yol

**Öneri: `proxy.ts`'e host dalı (mevcut custom-domain emsaliyle aynı desen).**

`proxy.ts:129-160` zaten `resolveVerifiedCustomDomainSlug(resolveRequestHostname(request))` ile host'a bakıp rewrite yapıyor. Aynı yere bir dal eklenir:

- `Host = junior.yetkin.ai` → path'i **olduğu gibi** bırak (`/junior`, `/junior/ders/*`, `/api/junior*`, `/legal/junior-veli`, auth yolları). Böylece `isJuniorShellPath`, `juniorLessonKeyFromPath`, `JUNIOR_LESSON_PATH` regex'i ve tüm `lib/junior/*` path mantığı **hiç değişmeden** çalışır — client `usePathname` de aynı yolu gördüğü için shell davranışı bozulmaz. Host'a izinli olmayan yollar (örn. `/dashboard`, `/e-ticaret`) `yetkin.ai`'ye 301'e veya 404'e düşer.
- `Host = yetkin.ai` + path `/junior*` → `junior.yetkin.ai`'ye 308/301 (path korunarak). `next.config.ts redirects()` `has: [{type:"host"}]` desteklediği için (`www.yetkin.ai` emsali, satır 232-237) tek yön kuralı config'de de yazılabilir; ancak proxy tek yerde toplamak daha izlenebilir.
- `middleware.ts` **yok** — Next 16'da tek edge girişi `proxy.ts`'dir (`proxy.ts:61-62` notu). Yeni middleware eklemek mimariyi böler; önerilmez.
- `next.config.ts rewrites()` şu an boş (satır 240-242); host koşullu rewrite config'de de mümkün ama proxy'deki mevcut hostname çözümü ve nonce/CSP/Rail header zinciri (`attachEdgeNonceRequestHeaders`, `RAIL_PATHNAME_HEADER`) rewrite'ı orada yapmayı daha güvenli kılar.

**Karar gerektiren noktalar:**
1. **Auth çerezi host kapsamlı.** `normalizeAuthCookieOptions` (`lib/kernel/auth/cookie-options.ts:93-95`) `domain` yalnız açıkça verilirse yazar; Supabase SSR varsayılanı host-only'dir. `yetkin.ai`'de giriş yapan veli `junior.yetkin.ai`'de oturum taşımaz → ya (a) auth çerezlerine `Domain=.yetkin.ai` yazılır (SSO, tek login), ya (b) subdomain kendi `/login` akışını çalıştırır (çift oturum). (a) üretim cookie politikasını değiştirir; ayrı güvenlik gözden geçirmesi ister.
2. **`/api/junior*` + `/api/junior-pilot*` + `/api/v1/junior*` aynı uygulamada kalabilir** — subdomain same-origin istek attığı için CORS gerekmez. rail-is Bearer akışı API'nin `yetkin.ai`'de kalmasıyla da çalışır; API'yi subdomain'e taşımak isterseniz `applyRailV1Cors` ve hop sicili (`lib/kernel/http/api-v1`, `route-auth-map`) host farkındalığı ister.
3. **SEO:** `/junior` zaten `noindex` + sitemap dışı (`seo.ts:324,375-376`). Subdomain'de `robots.ts`'in host'a göre davranması ve `PAGE_SEO.junior.path`/canonical'ların `https://junior.yetkin.ai/...`'e çekilmesi gerekir. `CANONICAL_SITE_ORIGIN` tek sabit (`seo.ts:9`); Junior için ayrı origin sabiti eklenmeli.
4. **PayTR dönüşleri** `/kasa/donus` ve webhook'lar ana domainde kalmalı; Junior checkout dönüş URL'leri (`lib/junior/checkout-paytr.ts`) subdomain'den `yetkin.ai/kasa/donus`'a işaret etmeli — mevcut mutlak/relative URL'lerin kontrolü gerekir.
5. **`/legal/junior-veli`** zorunlu yasal yüzey: subdomain altına taşınırsa `LEGAL_*`/sitemap kayıtları ve veli onay ekranındaki `JUNIOR_GUARDIAN_NOTICE_HREF` bağlantısı güncellenmeli; `yetkin.ai`'de 301 ile tutulabilir.

**Risk notu:** Junior şu an `kapali: false` + `DRON_JUNIOR_ROOM_OPEN` bayrağıyla vitrin intent'inde herkese açık (`edge-guard.ts:326-328`), ders/ödeme tarafı `canEnterJunior` + `isJuniorCheckoutLocked` ile kapalı. Subdomain ayrımı bu kapıların **üzerine** host katmanı ekler; mevcut izin listesi (`JUNIOR_ALLOWED_EMAILS`, `JUNIOR_BETA_ALLOWLIST`) aynen taşınır.

---

## T-3 — Ana Sayfa Yapısı

`app/(public)/page.tsx` + `lib/copy/sen-voice/public.ts` (`PUBLIC_SEN.home`).

**Şu an gösterilenler:**
- **Hero:** "KOBİ ve e-ticaret için akıllı iş araçları" (`public.ts:62`), iki CTA: Web Site Analizi (`/tezgah?tool=tetkik`) + Web Sitesi Oluştur (`/tezgah?tool=dukkan`).
- **Sosyal kanıt şeridi:** `HomeSocialProofStrip` (Suspense, `page.tsx:69-72,294-296`).
- **"Ne yapmak istiyorsun?" — 4 hızlı giriş kartı** (`public.ts:188-222`):
  1. Ürünümü Satışa Hazırla → Tezgâh (`PRODUCT_DESCRIPTION_HREF`)
  2. Pazaryerlerimi yönet → `/e-ticaret` (Commerce)
  3. Hibe Uygunluğumu Kontrol Et → `/hibe#home-grant` (YetkinHibe)
  4. Aday Ele ve Ekibini Kur → `/kurumsal` (Kurumsal İK / YetkinCV)
- **Değer zinciri:** 3 adım "Ücretsiz dene → Sonucu gör → Paket seç" (`public.ts:163-185`).
- **Tezgâh ızgarası:** 8 istasyon (`HOME_BENCH_TOOL_IDS`, `public.ts:12-21`) — tamamı Tezgâh aracı.
- **GrantEligibilityWidget:** `#home-grant` hibe ön taraması.
- **Kaynaklar:** Sözlük, Tetkik, Rehber, Yetenek Vitrini, 3 hesaplayıcı (`public.ts:244-294`).
- **SSS:** `HOME_LANDING_FAQ`.

**Akademi/Junior durumu:** Ana sayfa **zaten basmıyor** — yorum satırı `page.tsx:56` bunu belgeliyor; `tracks`, `bench`, `resources` dizilerinde Akademi/Junior girdisi yok. Ek iş gerekmez; sadece karar metniyle uyum notu düşülür.

**3 ana kapıya sadeleştirme:**
- CEO'nun 3 kapısı = **Commerce (`/e-ticaret`) / Tezgâh (`/tezgah`) / Hibe (`/hibe`)**.
- Mevcut 4. kart "Aday Ele ve Ekibini Kur" (`/kurumsal`) bu üçlüye girmiyor. Seçenekler: (a) kartı kaldırıp Kurumsal'ı footer/üst menüde bırakmak; (b) Kurumsal'ı Commerce kartının altına "işletme büyütme" alt satırı olarak indirmek; (c) YetkinCV'yi Kariyer (`/career`) altında ikinci kademe ürün olarak konumlandırıp vitrine çıkarmamak.
- Hero zaten Tezgâh'a dönük; "3 kapı" modeli hero'yu değiştirmeden "Hızlı giriş" bölümünü 3 karta indirmekle kurulabilir. Tezgâh 8 istasyonu ve hibe widget'ı aynen kalır.
- `TRACK_TONE_BY_HREF` (`page.tsx:107-126`) 4 ton tanımlı; 3 karta inince unused ton temizlenir. `RESOURCE_ICON_BY_HREF` `/career/vitrin` girdisi (satır 135) platform rehberi grubunda kalabilir.

---

## T-4 — Fiyatlandırma Sayfası (`/fiyatlandirma`)

Kaynak: `app/(public)/fiyatlandirma/page.tsx` + `lib/pricing/public-vitrine.ts` (`loadPublicPricingVitrine`) + `lib/pricing/trial-copy.ts` + `lib/commerce/plan-gates.ts`.

### Sayfadaki tüm paketler ve ödeme modelleri

| # | Ürün | Kod/kart | Ödeme modeli | Fiyat kaynağı |
|---|---|---|---|---|
| 1 | **Ücretsiz Başlangıç** | `free-start` (VitrineCard, satır 613-618) | Ücretsiz; Tezgâh ay içi kota | `ZERO`, `public-vitrine.ts:288-308` |
| 2 | **Tezgâh Pro** | `tezgah:pro` (satır 626-631) | **Tek seferlik 30 gün**, otomatik yenileme yok | `catalog.findActiveEntry("tezgah","pro")`, `public-vitrine.ts:309-335` |
| 3 | **Tezgâh Üretim Kredisi** | `tezgah:credit-pack` → `CreditPackBlock` tam genişlik (satır 620-624, 409-465) | **Tek seferlik** kredi paketi, yenilenmez | `readTezgahPackAmount()`, `public-vitrine.ts:234-248,336-343` |
| 4-6 | **Hosted site yayın paketleri** ×3 | `tezgah:hosted-basit|standart|kurumsal` (`hostedPlans`, satır 633-646) | **Tek seferlik 30 gün** canlı yayın; Pro/kredi açmaz | `catalog.findActiveEntry("tezgah","hosted-*")`, `public-vitrine.ts:199-221` |
| 7-9 | **Aylık e-ticaret lisansları** ×3 | `commerce:starter|growth|scale` → `PlanCard` (satır 648-658); Başlangıç 1.990, Büyüme 3.990, E-Ticaret Kurumsal 7.990 TL/ay liste (`plan-gates.ts:49-110`, `listPriceMinor`) | **Aylık abonelik + otomatik yenileme**; ilk 30 gün deneme | `resolveCommercePlanOffer` / katalog, `public-vitrine.ts:249-279,453` |
| 10 | **YetkinHibe Tam Proje Dosyası** | `tezgah:grant-dossier` / `HIBE-DOSYA` (satır 663-667) | **Tek seferlik** | `resolveHibeDossierPrice()`, `public-vitrine.ts:344-365` |
| 11 | **YetkinHibe Ajans Paketi** | `hibe:agency` / `HIBE-AJANS` (satır 668-672, yalnız `live` ise) | **Tek seferlik**, panelden satın alma | `readHibeCatalogAmount("agency")`, `public-vitrine.ts:366-388` |
| 12 | **YetkinCV Doğrulama Kartı Yayını** | `career:yetkincv-exam` (satır 673-675) | Sınav **ücretsiz**; kamu kartı yayını isteğe bağlı **tek seferlik** | `catalog.findActiveEntry("career","yetkincv-exam")`, `public-vitrine.ts:280-285,389-420` |
| 13 | **Kurumsal İlan ve Aday Eleme** | `kurumsal` (satır 676-685) | Tek seferlik eleme paketi **veya** teklif | `loadKurumsalOfferPrices()`, `public-vitrine.ts:455-478` |

### 1 TL doğrulama + otomatik yenileme uyarısının konumu

- **SSOT:** `lib/pricing/trial-copy.ts` — `TRIAL_HEADLINE` ("İlk 30 gün ücretsiz (1 TL sembolik kart doğrulama)"), `TRIAL_VERIFY_LINE`, `trialRenewalLine` ("30 gün sonra X / Ay otomatik yenilenir"), `TRIAL_CANCEL_LINE`, `TRIAL_PLAN_NOTE`, `TRIAL_CARD_MICRO`.
- **Fiyat sayfasında:** her `commercePlans` kartının `facts` dizisine 4 satır olarak basılır (`public-vitrine.ts:264-271`) → `PlanCard`'da fiyatın hemen altında `DecisionFacts` (satır 215-228) ve kart altında `TRIAL_PLAN_NOTE` (satır 303-312). Sayfa sonunda `TRIAL_CARD_MICRO` mikro-metin (satır 769-771) + `/legal/mesafeli-satis` bağlantısı.
- **Checkout'ta:** `LEGAL_CHECKOUT_CONSENT_COPY.autoRenewalLabel` (`legal-launch.ts:498-499`) — "Yalnız otomatik yenilemeli planlarda gösterilir; kutu önceden işaretli gelmez" → `CheckoutConsentFields` üzerinden ödeme anında onay kutusu.
- **Misafir Pro kartı** (`components/tezgah/guest-checkout-card.tsx:143`): Tezgâh Pro için "(otomatik yenileme yok)" yazar; 1 TL doğrulama yalnız e-ticaret lisansında.
- Analiz1412'nin "ödeme butonunun hemen yanında" talebi büyük ölçüde karşılanmış: yenileme tutarı `facts`'in 3. satırı olarak fiyatın altında; deneme notu buton üstünde. Kalan iyileştirme: `TRIAL_RENEWAL_FLOOR_LINE` (trial-copy.ts:123-130) tanımlı ama fiyat sayfasında basılmıyor — istersen CTA altına eklenebilir.

### Karmaşıklık notu (Analiz1412 §5.2 ile uyum)

Sayfa hâlâ **7 karşılaştırma kolonu** ve 4 ayrı başlık grubunda 13 kart basıyor (`COMPARE_COLUMNS`, satır 83-91; bölümler satır 613-686). CEO'nun 3 kapı kararıyla hizalamak için: `/fiyatlandirma` ya "3 ürünün fiyatı" vitrinine indirgenip Tezgâh kredi/hosted/YetkinCV detayları kendi ürün sayfalarına (`/tezgah`, `/e-ticaret`, `/hibe`, `/career`, `/kurumsal`) taşınmalı — Analiz1412'nin önerdiği tabloyla birebir örtüşür.

---

## T-5 — YetkinHibe Güven Alanları

Soru: katalog/sonuç UI'ında **resmî kaynak URL'si, son güncelleme/doğrulama tarihi, başvuru dönemi, uygunluk/uygunsuzluk gerekçesi** görünüyor mu?

### Veri katmanı (mevcut)

- `YetkinhibeGrantCatalogEntry` → `GrantBriefCall` alanları: `officialInfoUrl`, `applicationDeadline`, `sourceVerifiedAt`, `eligibility` (`lib/yetkinhibe/os-load.ts:116-135`).
- Tazelik kapısı: `isGrantVerificationFresh` / `grantVerificationAgeDays` — eski `sourceVerifiedAt` açık çağrı sayılmaz (`lib/yetkinhibe/grant-catalog-core.ts:26,40-110`).
- Uygunluk gerekçesi: `grantBriefCriteria` → `matchGrantProgramsForBrief` → `rankGrantProgramFits` `reasons` + `missingLabels` üretir (`lib/yetkinhibe/program-fit.ts:106-174`); `grantFitGapLine` "N şart eksik: …" etiketi (`program-fit.ts:93-104`).
- Doğrulama etiketi: `formatCatalogCheckLabel` → "Son program listesi kontrolü: {tarih}" (`program-fit.ts:85-91`).

### UI'da görünenler

| Yüzey | Resmî kaynak URL | Son kontrol tarihi | Başvuru dönemi/son tarih | Uygunluk gerekçesi | Uygunsuzluk gerekçesi |
|---|---|---|---|---|---|
| **Anonim widget** (`components/hibe/grant-eligibility-widget.tsx`, `/` ve `/hibe`) | ❌ | ❌ | ❌ (sonuçta `openCallCount` + `supportBand` + "Yakın program" adı var, tarih yok) | ⚠️ Kısmen — "Geçen Kısıt: X/Y" + kısıt etiketleri (`constraintLabel`, `constraintLabels`, satır 263-283) | ❌ "Bu profil için açık çağrı eşleşmedi" genel cümlesi (`public-eligibility.ts:52`) |
| **Panel — Analiz sekmesi** (`components/hibe/os-cockpit.tsx:437-470`) | ❌ `row.officialInfoUrl` taşınıyor ama **basılmıyor** (kartta yalnız "Bu Çağrıya Proje Hazırla" linki) | ✅ `catalogCheckedLabel` (satır 456) | ✅ `deadlineLabel` "Son başvuru: … · N gün" (satır 455) + `windowLabel` | ✅ `fitPct` + `reasons` listesi (satır 460-464) + `grantFitGapLine` | ✅ `reasons` içinde geçmeyen kısıt adları + pencere/doğrulama notları (`GRANT_CLOSED_WINDOW_NOTE`, `GRANT_UNVERIFIED_NOTE`) |
| **Panel — Programlar sekmesi** (`os-cockpit.tsx:499-528`) | ✅ "Resmî ilan" linki (`officialInfoUrl`, satır 518-521) | ✅ `catalogCheckedLabel` (satır 507) | ✅ `windowLabel` (satır 506) | ⚠️ `who` (kimler) + `documents` var; puan/eşleşme gerekçesi yok | ⚠️ Kapalı pencere `windowLabel`'da yazıyor; ayrı "uygunsuz" listesi yok |
| **Ajans masası** (`agency-desk.tsx:99,195,273-277`) | ❌ | ❌ | ❌ | ⚠️ müşteri–çağrı matrisi `eligible` listesi | ⚠️ "uygun olmayan çağrılar listede tek tek görünür" metni var (satır 99) — gerekçe detayı matriste sınırlı |

### T-5 sonucu

- **Panel tarafı güçlü:** resmî URL + kontrol tarihi + son tarih + uygunluk/uygunsuzluk gerekçeleri analiz ve programlar sekmelerinde mevcut. Tek eksik: analiz kartında `officialInfoUrl`'nin link olarak basılmaması (veri geliyor, UI basmıyor — `os-cockpit.tsx:465` civarına küçük ekleme yeter).
- **Kamu/vitrin tarafı zayıf:** `GrantEligibilityWidget` sonuç kartı Anonim kullanıcıya ne kaynak URL'si, ne doğrulama tarihi, ne başvuru dönemi, ne de çağrı bazında uygunluk gerekçesi gösteriyor; yalnız kısıt sayacı + program adı + üst limit var. Analiz1412'nin 5 maddelik güven listesinin ilk 3'ü (resmî kaynak, güncelleme tarihi, başvuru dönemi) vitrin sonucunda yok.
- Öneri (sonraki tur): widget sonucuna "En yakın çağrı" kartı eklenip `sourceLabel`, `officialInfoUrl` ("Resmî ilan"), `catalogCheckedLabel`, `deadlineLabel` ve `constraintLabels` basılabilir — `matchPublicGrantEligibility` bugün bu alanların çoğunu zaten hesaplıyor (`public-eligibility.ts:228-240`), `rankGrantProgramFits` çıktısı `best` satırında mevcut; API yanıtına taşınıp widget'ta render edilmesi yeterli.

---

## Ek notlar

- **Çalışma komutları** bu turda çalıştırılmadı (salt-okunur tespit). Uygulama turunda `.windsurfrules` §4'teki `npx tsc --noEmit`, `npx vitest run`, `npm run verify:api-auth -- --check` kapıları geçerli.
- **Dokunulmazlar:** `ANAYASA.md` A katmanı, `AKADEMI_URETIM_ANAYASASI.md`, `lib/kernel/ai/model-roles.ts` bu tespitte değiştirilmedi; rapor yalnız `docs/` altına yazıldı.
- **Kapsam dışı bırakılanlar:** `archived/`, `yetkin_muze/`, `node_modules/`, `public/media/` taranmadı (kural §1). `lib/` altı tarama, kamuya render edilen kopyanın gerçek evi olduğu için T-1'de referans olarak kullanıldı.
