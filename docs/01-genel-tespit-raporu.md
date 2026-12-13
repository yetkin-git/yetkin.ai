# Genel İnceleme — Tespit Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** Genel İnceleme — Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** Canlı ürün kodu (`app/`, `components/`, `lib/`, kök konfig). `archived/`, `yetkin_muze/`, `node_modules/`, `.env*`, `public/media/` tarama dışı bırakıldı; yalnız referans gerektirdiğinde adları anıldı.  
**Statik doğrulama:** `npx tsc --noEmit` → **exit 0** (bu denetim oturumunda).

---

## 0. Yöntem ve sınırlar

- Bulgular yalnız diskteki kaynaklara dayanır; canlı üretim ortamı env değerleri okunmadı (`.env.example` anahtar adları ve yorumları kullanıldı).
- “Varsayım” yerine kodun yazdığı davranış (410, `planned` fiyat, `force-dynamic`, sen aksı kapıları) raporlandı.
- Monorepo native istemci: `apps/rail-is` (Next function izinden dışarı; `next.config.ts` satır 7–9).

---

## 1. Modüler Ahenk ve Senkronizasyon

### 1.1 Canlı sayfa / rota envanteri (App Router)

`app/**/page.tsx` (arşiv hariç) — gruplanmış:

| Yüzey | Rotalar |
|---|---|
| **Kamu / pazarlama** | `/` · `/e-ticaret` · `/hibe` · `/kurumsal` · `/fiyatlandirma` · `/tezgah` · `/tezgah/sitelerim` · `/rehber` · `/rehber/[slug]` · `/sozluk` · `/sozluk/[terim]` · `/tetkik` · `/tetkik/[hash]` · `/pazaryeri-kar-hesaplama` · `/sanal-pos-komisyon-hesaplama` · `/kargo-desi-hesaplama` · `/hakkimizda` · `/iletisim` · `/legal` · `/legal/[slug]` · `/legal/junior-veli` · `/career/vitrin` · `/uzmanlar` (308→vitrin) · `/vize` · `/vize/[id]` · `/ilan` · `/ilan/[slug]` · `/ilan/.../aday/[token]` · `/magaza/[slug]` · `/p` · `/p/[id]` · `/claim/[token]` · `/kasa` · `/kasa/donus` |
| **Auth** | `/login` · `/register` · `/sifremi-unuttum` · `/sifre-yenile` |
| **Kernel (oturum)** | `/dashboard` · `/career` · `/cuzdan` · `/profil` · `/pasaport` · `/magazam` (+ alt) · `/panel/e-ticaret` · `/panel/hibe` · `/kurumsal/ilanlar` · `/admin` (+ ops/social/support/outreach/b2b/catalog/…) |
| **Ürün odaları** | `/junior` · `/junior/ders/[lessonKey]` · `/junior/checkout` · `/freelancer` (+ jobs/contracts/new) · `/young` · `/verify` · `/verify/[hash]` |
| **Hosted** | `/v/[slug]` |
| **API** | `app/api/**` — commerce, tezgah, junior, academy, freelancer, career, kernel wallet/paytr/auth, kurumsal, lead, support (~220+ `route.ts`) |

Layout kabukları: `app/layout.tsx` (kök) · `(public)` · `(auth)` · `(kernel)` · `(hosted)` · `career` · `tezgah` · `junior` · `freelancer` · `dashboard`.

### 1.2 Bileşen ve lib modül yoğunluğu

**components/** (tsx/ts dosya sayısı): junior 55 · kernel 44 · commerce 35 · career 26 · tezgah 23 · ui 22 · freelancer 17 · shell 15 · auth/legal/hibe/pricing/public/seo/rehber/showcase/theme…

**lib/**: junior 378 · kernel 306 · academy 234 · commerce 136 · tezgah 133 · yetkinhibe 50 · career 47 · copy 34 · freelancer 26…

Bu dağılım, **kamu vitrininin** (Tezgâh / e-ticaret / hibe) kod kütlesinin büyük kısmının hâlâ Akademi + Junior + Freelancer motorlarında olduğunu gösterir; vitrin kopyası ile mühendislik kütlesi senkron değildir.

### 1.3 Oda bayrakları ve “taş yerinde mi?”

`lib/dronlar/kayit.ts`:

| Oda | `path` | `kapali` (varsayılan) | Not |
|---|---|---|---|
| dashboard | `/dashboard` | false | Nav etiketi **“Anasayfa”** |
| academy | `/academy` | **true** | Diskte `app/academy/**/page.tsx` yok; API rotaları duruyor |
| career | `/career` | false | Açık |
| freelancer | `/freelancer` | true (+ `DRON_FREELANCER_OPEN`) | Ayrıca PayTR B2C kilidi |
| tezgah | `/tezgah` | false | Ana üretim yüzeyi |
| junior | `/junior` | false (+ oda env) | Checkout ayrı kilit |
| young | `/young` | **true** | Raf UI var, içerik yok |
| yetkinhibe | `/panel/hibe` | (kayıt satırı) | Panel |

Donmuş disk odaları (`studio`, `devlabs`, `arena`, `pazaryeri`→`/yetkinilan`, `social`…): `lib/kernel/compliance/circuit-breakers.ts` `FROZEN_DISK_ROOM_CATALOG` — kenar **410**.

Freelancer ek kilit üçlüsü (`circuit-breakers.ts` 166–177):

1. `FREELANCER_PUBLIC_SURFACE_LOCKED = true`
2. `MARKETPLACE_SPLIT_LIVE = false` (`lib/kernel/payments/marketplace-split-live.ts`)
3. Dron `kapali`

Sonuç: `/freelancer*` kenarda **frozen-410** (`isFrozenShellPagePath`). Buna rağmen `app/freelancer/page.tsx` tam UI (iş listesi, CTA’lar) derlenir; ziyaretçi 410 HTML görür — **ölü yüzey / senkron sapması**.

Akademi: `kapali: true` → `/academy*` 410. Ana sayfa bilinçli olarak Akademi basmaz (`app/(public)/page.tsx` satır 54–56 yorumu). API yüzeyi (`app/api/academy/**`) ve `lib/academy` (234 dosya) canlı kalır — doğrulama `/vize` üzerinden.

Young: `app/young/page.tsx` 15–34 — bayrak kapalıysa `notFound()`; açıksa her branşta **“İçerik kartı henüz yok.”**

### 1.4 State yönetimi

- Sunucu oturumu: Supabase (`getSession` — örn. `components/public/home-account-nav.tsx`).
- Fiyat / katalog: Prisma `PriceCatalogEntry` (`lib/pricing/public-vitrine.ts`).
- İstemci state: ağırlıklı React local state + formlar; kök `package.json`’da **zustand / react-query yok**.
- Tezgâh: `components/tezgah/workbench.tsx` büyük client yüzey; çok sayıda `"use client"` dosyası (`components/tezgah/` altında 20+).

### 1.5 Tasarım dili

- Tokenlar: `app/globals.css` + `app/styles/tokens.css` (`--safir-deep`, `--surface`, `--radius-card`…).
- Ortak UI: `components/ui/*` (Card, LinkButton, Badge…).
- Kamu kabuğu tek menü: `PublicTopBar` + `LegalSiteFooter` (`app/(public)/layout.tsx`).
- Tipografi: **sistem yığını** (`Segoe UI`, `ui-sans-serif`…) — `next/font` kullanımı bulunamadı (`app/globals.css` 17–22).

### 1.6 Kullanıcı yolculuğu (kamu → ürün)

Kodun tarif ettiği ana yol:

1. `/` hero → `/tezgah?tool=tetkik` veya `dukkan` (`lib/copy/sen-voice/public.ts` 73–76).
2. Hızlı giriş kartları → ürün açıklaması / e-ticaret / hibe / kurumsal.
3. Ücretli hat → `/fiyatlandirma` veya ürün sayfası → kayıt (`vitrineHref` korumalı yolu `/register?next=…` çevirir — `fiyatlandirma/page.tsx` 127–131).
4. Oturumlu kokpit → `/dashboard` (“Anasayfa” etiketi).

**İsim çatışması (ahenk):**

- Kapak `/` = **“Ön Panel”** (`ON_PANEL_NAV_LABEL`, `lib/copy/platform-discovery.ts` 17).
- `/dashboard` = **“Anasayfa”** (`ANASAYFA_NAV_LABEL` / dron kaydı).
- Kullanıcı TR pazarında “Anasayfa”yı kök bekler; kod tersine çevirmiştir (bilinçli, ama öğrenme maliyeti yüksek).

### 1.7 Yarım / “Yakında” / tekrar

| Kanıt | Konum | Değerlendirme |
|---|---|---|
| `comingSoon` kanal bayrağı + UI “Yakında” | `lib/commerce/os-rules.ts` 26–35; `components/commerce/os-cockpit.tsx` 854–990 | Katalogda **tüm kanallar `comingSoon: false`** (Trendyol/HB/Amazon/N11 canlı bayraklı). Mekanik hazır; şu an boş “yakında” etiketi basılmaz. |
| Young “İçerik kartı henüz yok.” | `app/young/page.tsx` 33 | Boş raf — oda kapalıyken 410/notFound. |
| `freeLessonCta: "Ücretsiz Dersi İzle"` | `public.ts` 87 | Ana sayfa **artık basmıyor** (`tests/ui/public-home-cta-surface.test.ts` 129: `copy.freeLessonCta` page’de yok). Ölü kopya anahtarı. |
| Freelancer sayfa + 410 | `app/freelancer/page.tsx` vs circuit-breaker | Derleme bütünlüğü; kullanıcı yolculuğuna açık değil. |
| `/uzmanlar` → `/career/vitrin` | `app/(public)/uzmanlar/page.tsx` | Temiz 308; SEO path `PAGE_SEO.uzmanlar.path = /career/vitrin`. |

Kırık iç link taraması (kamu href’ler): ana kopya yolları (`/tezgah`, `/e-ticaret`, `/hibe`, `/kurumsal`, hesaplayıcılar, `/career`, `/rehber`, `/sozluk`, `/tetkik`, `/fiyatlandirma`) diskte karşılığı olan canlı sayfalar. `#home-grant` ana sayfa dinamik widget id’sine bağlanır (`page.tsx` 45, `public.ts` 146).

**Tekrarlayan zayıf bölüm riski:** Ana sayfada “Hızlı giriş” + “Beş halka” + “Sekiz iş aracı” + “Kaynaklar” aynı Tezgâh/hibe/kurumsal vaatlerini farklı ızgaralarda tekrarlar — tutarlı ama yoğun; tek odaklı dönüşüm yerine platform kataloğu hissi.

### 1.8 Modüller arası veri akışı (özet)

```
Kamu kopya (lib/copy/sen-voice) 
  → sayfa (app/(public)) 
  → Tezgâh API (app/api/tezgah) / Hibe widget / E-ticaret vitrin
  → Fiyat (PriceCatalog + public-vitrine)
  → PayTR (wallet/top-up, tezgah checkout, junior-pilot checkout)
  → Kernel oturum + cüzdan
```

SEN aksı ve ton kapıları (`verify:sen-axis`, `verify:copy-tone`) copy senkronunu CI’da zorlar — güçlü ahenk mekanizması.

---

## 2. Ticari Mantık ve Dönüşüm Hunisi

### 2.1 Değer önerisi (Hero)

Kaynak: `SEN_VOICE.public.home` / `lib/copy/sen-voice/public.ts` 48–81 + `app/(public)/page.tsx` 247–291.

| Öğe | Metin |
|---|---|
| Badge | `yetkin.ai` |
| H1 | “KOBİ ve e-ticaret için akıllı iş araçları” |
| Alt metin | “Web siteni analiz et, tek tıkla kurumsal siteni oluştur ya da ürün ve teklif metinlerini kayıt olmadan hazırla.” |
| Birincil CTA | “Web Siteni Ücretsiz Analiz Et” → `/tezgah?tool=tetkik` |
| İkincil CTA | “Web Sitesi Oluştur” → `/tezgah?tool=dukkan` |
| Vitrin rozeti | “Web Yıldızları · Öne çıkan araçlar” |

**Değerlendirme:** İlk bakışta net bir **araç** vaadi (analiz + site kurma) vardır; “tek ürün / tek fiyat” vaadi yoktur. Platform çok dikeylidir (e-ticaret lisansı, hibe, YetkinCV, kurumsal İK) — hero bunları ikinci katmanda taşır.

### 2.2 CTA haritası (pazarlama)

| Konum | CTA | Hedef |
|---|---|---|
| Hero | Analiz / Site oluştur | Tezgâh araç query |
| Tracks | Açıklama, e-ticaret paketleri, tarama, ekip | `/tezgah?tool=…`, `/e-ticaret`, `/hibe#…`, `/kurumsal` |
| Üst bar | Giriş / Kayıt | `/login`, `/register` (`home-account-nav.tsx` 36–41) |
| Üst bar ürün | E-Ticaret, YetkinHibe, Tezgâh, Kariyer, Kurumsal, Rehber | `PUBLIC_TOP_BAR_PATHS` |
| Footer keşif | Rehber, **Fiyatlandırma**, Tetkik, Sözlük | `PLATFORM_DISCOVERY_LINKS` |
| Fiyat kartları | Canlı: satın alma yolu · `planned`: “Talebi bırak” | `fiyatlandirma/page.tsx` 248–249 |

**Kritik CRO boşluğu:** `/fiyatlandirma` **üst menüde yoktur**; yalnız footer “Platform & Keşif” satırındadır (`public-top-bar.tsx` 34–41 vs `platform-discovery.ts` 25–45). Ziyaretçi fiyatı görmek için scroll veya ürün sayfası gerekir.

### 2.3 Fiyatlandırma / paket

- Sayfa: `app/(public)/fiyatlandirma/page.tsx` + `loadPublicPricingVitrine()`.
- Ürünler: ücretsiz başlangıç, Tezgâh Pro, kredi paketi, e-ticaret planları (Başlangıç/Büyüme/Kurumsal), hibe dosyası, YetkinCV, kurumsal teklif.
- Dürüstlük modeli: katalog satırı yoksa `honesty: "planned"`, etiket `"Yakında / Listede açılıyor"` (`showcase-price.ts` 17, 95–98); tutar uydurulmaz — doğru mühendislik, **boş katalogda dönüşüm kırılır**.
- E-ticaret deneme kopyası: `lib/pricing/trial-copy.ts` (1 TL doğrulama / 30 gün / iptal) — vitrin `trial` alanı ile bağlanır.
- Güven rozetleri fiyat sayfasında: PayTR 3D Secure, fatura, sürpriz ücret yok (`fiyatlandirma/page.tsx` 25–29).

### 2.4 Formlar

| Form | Dosya / rota | Sürtünme |
|---|---|---|
| Kayıt | AUTH_SEN: e-posta, şifre, ad, 18+, KVKK kutusu | E-posta doğrulama bekletir (`pendingVerification`, `unconfirmed`) |
| Giriş | `/login` | Confirm email zorunluluğu `.env.example` 99–106 |
| Destek | `support-contact-form.tsx` + `/api/support/contact` | Honeypot |
| Lead | `/api/lead` | |
| Tezgâh misafir | guest checkout kartı | Kota: misafir günlük limit (`FREE_QUOTA_PUBLIC_LINE`) |
| Hibe uygunluk | `GrantEligibilityWidget` (dynamic import ana sayfa) | |

### 2.5 Güven unsurları

| Unsur | Kanıt |
|---|---|
| Sosyal kanıt | `lib/pricing/home-social-proof.ts` — DB sayaçları; **eşik &lt; 10 ise şerit basılmaz** (`HOME_PROOF_MIN_COUNT = 10`). Erken üretimde hero altında boşluk = sosyal kanıt yok. |
| SSS | `HOME_LANDING_FAQ` + `LandingFaq` + FAQ JSON-LD |
| Yasal | `/legal/gizlilik`, `/legal/mesafeli-satis`, `/legal/kullanim`, çerez banner (`CookieConsentBanner`) |
| PayTR | Kopya + checkout; webhook/HMAC fail-closed (env şablonu) |
| YetkinCV doğrulama | `/vize/[id]` kamu |

### 2.6 Funnel sürtünme noktaları (kod kanıtlı)

1. **Üst nav’da fiyat yok** → satın alma niyeti keşfedilemez.
2. **Katalog boş / inactive** → CTA “Talebi bırak” / “Hazırlanıyor” (`planned`).
3. **Ücretsiz araç sonrası para** → Web analizi hesap+alan adı başına 1 (`WEB_STARS_RULE_LINE`); sonrası kredi/Pro — mesaj doğru ama “her şey ücretsiz” algısı kırılır.
4. **Kayıt + e-posta onayı** → ücretsiz denemeden ücretliye geçişte `unconfirmed` duvarı.
5. **Junior kasa varsayılan kilitli** → `JUNIOR_CHECKOUT_OPEN` boşken `isJuniorCheckoutLocked` true (`junior-gate.ts` 25–69); B2C Junior satış kapalı.
6. **Akademi / Freelancer 410** → eski trafik veya dış link ölür; ana vitrin bunları basmaz (iyi) ama geri bağlantılar/API dokümantasyonu kafa karıştırır.
7. **Çok ürünlü zincir** (“Üret → Sat → Finanse et → Kanıtla → Ekibini Kur”) karar yorgunluğu yaratır; tek birincil SKU öne çıkmaz (hero iki Web Yıldızı ile sınırlı tutulmuş — olumlu).

---

## 3. Dil Kullanımı, Ton ve Pazar Uyumu (Türkiye)

### 3.1 Hitap (sen/siz)

- Sözleşme: `TONE_ADDRESS = "sen"` (`lib/copy/tone-contract.ts` 14).
- Kapı: `scripts/verify-sen-axis.ts` — `hesabınız`, `yapabilirsiniz`, `Hoş geldiniz` vb. yasak listesi; tarama `app`, `components`, `lib/copy`, `lib/tezgah`, `lib/yetkinhibe`, `lib/commerce`, `lib/career`, `lib/rehber`.
- **Bilinçli siz istisnası:** mühürlü KVKK / yasal gövde (`junior-guardian-notice.ts`, `legal-launch.ts`) — hukuki dil; sen aksına çevrilmez (script yorumları 43–58).

Kamu hero ve auth kopyası sen aksında (“Web siteni…”, “onaylaman gerekir”).

### 3.2 Ton / jargon kapısı

`verify:copy-tone` + `BANNED_JARGON_TERMS`: mühür, vize, sicil, katalog, SHA-256, BPS…  
**Ürün gerçeği:** kamu URL `/vize` ve “Kariyer Kartı” meta’sı jargon kapısından path olarak ayrı; kullanıcıya “vize” kelimesinin sızması kapıyla engellenmeye çalışılır — path adı ile marka dili arasında gerilim vardır.

### 3.3 TR pazar uyumu (kanıt)

**Güçlü:**

- KOBİ / e-ticaret / KOSGEB / Trendyol / Hepsiburada / Amazon TR / N11 / PayTR / KDV-TRY dili.
- Misafir üretim kotası ve “kayıt olmadan dene” vurgusu TR SMB alışkanlığına uygun.
- Yasal metinler TR (`legal-launch.ts`).

**Zayıf / dikkat:**

| Bulgu | Kanıt |
|---|---|
| “Ön Panel” vs “Anasayfa” | TR kullanıcı için alışılmadık; dashboard’a “Anasayfa” demek kafa karıştırır (`platform-discovery.ts` 16–23). |
| “Web Yıldızları” | İç marka adı; dışarıdan anlamı zayıf olabilir (`public.ts` 78–79). |
| “Tezgâh” | Marka terimi — tutarlı kullanılıyor; ilk ziyaretçide açıklama gerekir (nav + blurb var). |
| Ölü “Ücretsiz Dersi İzle” anahtarı | Akademi kapalıyken kopya hâlâ export (`public.ts` 87). |
| Uzun cümleler | `MAX_SENTENCE_WORDS = 25` — kapı uyarı verir; bazı kaynak/track body’leri yoğun. |

Çeviri kokusu: kamu sen-voice Türkçe native yazım; “coming soon” UI’da “Yakında”. Belirgin İngilizce CTA sızıntısı kamu ana akışta görülmedi (Google OAuth metni TR).

---

## 4. Teknik Kusurlar, Buglar ve Derleme Riskleri

### 4.1 Statik kontrol

| Kontrol | Sonuç |
|---|---|
| `npx tsc --noEmit` | **exit 0** |
| Lint (örnek) | PowerShell `app/(public)/…` yolu parantez yüzünden komut kırıldı; proje `npm run lint` / `verify:all` ile CI’da koşuluyor (`package.json`). |

### 4.2 Runtime / edge riskleri

| Risk | Kanıt | Etki |
|---|---|---|
| Kök layout `connection()` | `app/layout.tsx` 79–81, 95–97 | HTML **dinamik / no-store**; kenar cache yok — TTFB bedeli (yorumda açık). |
| CSP nonce | Aynı dosya + `proxy.ts` | Güvenlik doğru; önbellek ile çelişir. |
| Eksik env → dürüst kapalı | `.env.example`: Supabase boşsa form hata; PayTR üçlüsü; `GEMINI_API_KEY`; Junior checkout; GA boşsa etiket yok | Fail-closed tasarım — özellik sessizce ölmez, hata basar. |
| Freelancer UI vs 410 | Sayfa var, kenar keser | Operatör/testçi şaşırabilir; kullanıcı 410 görür. |
| Academy API vs kapalı oda | `app/api/academy/**` + `route-auth-map` | Session/closed karışımı; kamu sayfa yok. |
| `force-dynamic` pazarlama | `/e-ticaret`, `/hibe`, `/kurumsal`, `/ilan*` | Fiyat/DB için zorunlu olabilir; CDN HTML cache yok. |
| Junior ders public / paid-action kilit | `junior-gate.ts` | Edge 410 yapmaz; API plan/login ister — doğru ama UX mesajına bağlı. |
| Next 16 + `typedRoutes` | `next.config.ts` | Yanlış `href` derlemede yakalanır — olumlu. |

### 4.3 Responsive / taşma

- Ana sayfa `overflow-x-hidden` (`page.tsx` 235).
- Üst bar `flex-wrap` + `min-h-11` (`public-top-bar.tsx` 50).
- Footer dokunma hedefi ≥44px (`legal-site-footer.tsx` 12–16) — geçmiş mobil bug’ın tedavisi.
- Çok kolonlu fiyat karşılaştırma (`COMPARE_COLUMNS` 7 sütun) dar ekranda yatay kaydırma riski — mobil için ayrı düzen kontrolü gerekir (kodda `overflow` özel çözümü bu matriste rapor anında doğrulanmadı; masaüstü odaklı grid).

### 4.4 Edge-case

- Sosyal kanıt eşiği altında bölüm yok → layout sıçraması az (Suspense min-height grant’te var).
- `listPublicStorefrontSlugs` hata → sitemap boş dizi (`sitemap.ts` 57–58).
- Hosted custom domain: `proxy.ts` + tezgah hosting edge.

---

## 5. Performans ve Hız Analizi

### 5.1 LCP / TTFB

| Faktör | Kanıt | CWV etkisi |
|---|---|---|
| `await connection()` kök layout | `layout.tsx` 73–76 | **TTFB↑** her sayfa |
| `HomeAccountNav` session Suspense | `home-account-nav.tsx` 6–14 | LCP’yi bloklamama niyeti — olumlu |
| `GrantEligibilityWidget` dynamic | `page.tsx` 37–51 | Ana chunk’tan ayırma — olumlu |
| `force-dynamic` e-ticaret/hibe/kurumsal | ilgili `page.tsx` | HTML cache yok |
| Sosyal kanıt DB | `loadHomeSocialProof` | Alt şerit; hero dışı |

### 5.2 CLS / görseller

- Hero görseli yok; sağda CTA kartı — LCP adayı metin/CTA.
- Zincir SVG: `next/image` + `unoptimized` `/home-showcase.svg` (`page.tsx` 373–379) — SVG için kabul edilebilir; `unoptimized` pipeline’ı baypas eder.
- `images.formats: avif/webp` (`next.config.ts` 88–91).
- Animasyonlar: zincir gradient `motion-safe:animate-…`; `motion-reduce` iptali var — CLS açısından kontrollü.

### 5.3 Fontlar

- `next/font` yok; sistem fontu — **ek network font yok** (LCP lehina), marka tipografisi zayıf.
- `@digabi/noto-sans` trace’ten çıkarılmış (`next.config.ts` 76–80) — soğuk başlangıç kazancı.

### 5.4 Bundle / client

- Bağımlılıklar görece sade: Next 16.3, React 19.2, lucide-react, Prisma, Supabase, inngest, zod, `@google/genai` (sunucu).
- **lucide-react** ana sayfada çok ikon importu (`page.tsx` 7–25) — tree-shake’e bağlı; yine de kamu first-load’a ikon maliyeti.
- Tezgâh client yoğunluğu yüksek → `/tezgah` INP riski (büyük workbench).
- `outputFileTracingExcludes`: archived, apps, media-bake — fonksiyon boyutu disiplini var.
- `verify:public-size`: public/ paket bütçesi 850MB uyarı / 950MB fail.

### 5.5 Bloklayıcı script

- GA4: rıza sonrası `Ga4Bootstrap`; boş `NEXT_PUBLIC_GA_ID` → yüklenmez (`.env.example` 52–54).
- Çerez banner dynamic import.
- JSON-LD `application/ld+json` — CSP script sayılmaz (`components/seo/json-ld.tsx`).

---

## 6. Teknik ve İçerik SEO

### 6.1 Meta / OG / canonical

- Kök: `generateMetadata` + `metadataBase: https://yetkin.ai` (`layout.tsx` / `CANONICAL_SITE_ORIGIN`).
- Sayfa: `pageMetadata(PAGE_SEO.*)` — title, description, path, image (`lib/copy/seo.ts`).
- OG locale `tr_TR`; varsayılan görsel `/opengraph-image` (1200×630 üretilen).
- Kökte **canonical basılmaz** bilerek (çocuk mirası kirliliği önleme — `layout.tsx` 18–22).
- `lang="tr"` html.

### 6.2 robots / sitemap

- `app/robots.ts` → Allow listesi `SITEMAP_STATIC_PATHS` + legal; Disallow dashboard/freelancer/junior/young/academy/api…
- Shutdown modunda yalnız legal/iletişim/hakkımızda.
- `app/sitemap.ts`: statik + sözlük + rehber + mağaza slug + doğrulanmış kurumsal ilan; `courseEntries` **boş dizi** (Akademi sitemap’te yok — bilinçli).
- `lastmod`: istek saati değil, içerik mührü (`SITE_CONTENT_REVISED_AT` / dosya günü).

### 6.3 JSON-LD

- Site graph: kök layout `siteGraphJsonLd()`.
- Ana sayfa FAQ; fiyat `productsJsonLd`; e-ticaret/hibe ürün; rehber breadcrumb+FAQ; legal breadcrumb — `components/seo/json-ld.tsx` + `lib/copy/json-ld`.
- `app/llms.txt/route.ts`: GEO/AEO özeti; fiyat uydurmama kuralı; `force-dynamic`.

### 6.4 Başlık hiyerarşisi / semantik

- Ana sayfa: tek `h1` (hero title); bölümler `h2`/`h3` (`page.tsx` 250–326).
- Kartlarda stretched link + semantik `main` / `section` / `nav` / `footer`.
- Görsel alt metni zincir SVG’de uzun, açıklayıcı `alt` (`page.tsx` 375).

### 6.5 SEO güçlü / zayıf özet

**Güçlü:** kanonik domain sabitliği, robots/sitemap uyumu, FAQ/Product schema, llms.txt, kapalı odaların index dışı bırakılması, meta uzunluk yorumları (P1-08).

**Zayıf / borç:**

- Akademi/Junior indekslenmiyor → organik “kurs/ders” trafiği bilinçli kesilmiş.
- `/fiyatlandirma` sitemap’te var ama iç link üst nav’da zayıf (crawl/keşif).
- `PAGE_SEO` içinde junior meta tanımlı; robots disallow — tutarlı noindex stratejisi.
- Social proof / ince içerik sayfalarına bağımlı E-A-T; sahte testimonial yok (dürüst) ama erken dönemde “boş güven” riski.

---

## 7. İlk Müşteri Kazanımı — Öncelik Matrisi

### Kritik (hemen)

| ID | Bulgu | Kanıt | Neden kritik |
|---|---|---|---|
| K1 | **Fiyatlandırma üst navigasyonda yok** | `public-top-bar.tsx` 34–41; fiyat yalnız `PLATFORM_DISCOVERY_LINKS` | SMB ziyaretçisi fiyat görmeden kayıt/CTA’da kaybolur |
| K2 | **Katalog satırı yoksa satış CTA’sı “Talebi bırak / Yakında”** | `showcase-price.ts` 85–98; `fiyatlandirma/page.tsx` 248 | Canlı PayTR açık olsa bile vitrin planned kalırsa self-serve kırılır |
| K3 | **Kayıt → e-posta doğrulama sürtünmesi ücretli geçişte** | `AUTH_SEN` unconfirmed/pendingVerification; `.env.example` Confirm email | Ücretsiz araçtan ödeme anında duvar |

### Orta (yakın vade)

| ID | Bulgu | Kanıt |
|---|---|---|
| O1 | Kök `connection()` → tüm HTML dinamik TTFB | `app/layout.tsx` 73–81 |
| O2 | “Ön Panel” / “Anasayfa” isim çatışması | `platform-discovery.ts` 16–23 |
| O3 | Ana sayfa çok katmanlı tekrar (tracks + chain + bench + resources) | `public.ts` + `page.tsx` | Karar yorgunluğu |
| O4 | Sosyal kanıt eşiği &lt;10 → şerit yok | `home-social-proof.ts` 47 | Erken güven boşluğu |
| O5 | Freelancer/Akademi ölü yüzey + API kütlesi | dron + circuit-breaker + `app/freelancer` | Bakım ve yanlış beklenti |
| O6 | `force-dynamic` kamu satış sayfaları | e-ticaret/hibe/kurumsal | SEO/TTFB tradeoff gözden geçirilmeli |
| O7 | Junior checkout varsayılan kapalı | `junior-gate.ts` | Junior B2C henüz gelir değil |

### Düşük (kozmetik / borç)

| ID | Bulgu | Kanıt |
|---|---|---|
| D1 | Ölü `freeLessonCta` anahtarı | `public.ts` 87 |
| D2 | Sistem fontu / marka tipografisi yok | `globals.css` 17–22 |
| D3 | Young boş raf metni | `young/page.tsx` 33 |
| D4 | lucide ikon yoğunluğu ana sayfa | `page.tsx` imports |
| D5 | “Web Yıldızları” iç jargon | `public.ts` 78 |
| D6 | Commerce `comingSoon` UI mekaniği (şu an kapalı bayraklar) | `os-rules.ts` |

---

## 8. Envanter notu — API ve native

- **API auth haritası:** `lib/kernel/security/route-auth-map.ts` (academy/freelancer/junior hops).
- **Edge tek giriş:** `proxy.ts` (middleware yok).
- **Native:** `apps/rail-is` — `/api/v1` hop; web vitrin denetiminin dışında ama sözleşme `verify:v1-contract-artifacts` ile kilitli.

---

## 9. Sonuç (tespit özeti)

yetkin.ai kamu yüzeyi **bilinçli olarak** Tezgâh + e-ticaret + hibe + kariyer/kurumsal vitrine indirgenmiş; Akademi/Freelancer/Young kapalı veya boş. SEO, sen aksı, fiyat dürüstlüğü ve yasal yüzey olgun. İlk müşteri kazanımındaki asıl riskler büyüme “özelliği eksikliği” değil: **fiyatın keşfedilememesi**, **katalog/planlı fiyat yüzünden self-serve CTA’nın planned’a düşmesi**, ve **kayıt/e-posta onayı ile ücretsiz→ücretli geçiş sürtünmesi**. Performansta asıl vergi kök layout’un dinamik CSP/`connection()` kararıdır.

---

*Bu belge tespit aşamasıdır; düzeltme / uygulama ayrı sprintte ele alınmalıdır.*
