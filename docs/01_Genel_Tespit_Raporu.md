# yetkin.ai — Kapsamlı Genel Tespit Raporu (Faz 1: Tespit)

**Tarih:** 22.12.2026 · **Kapsam:** Canlı site (https://yetkin.ai) + depo kaynak kodu · **Yöntem:** Statik analiz, `tsc`, `eslint`, `vitest`, `verify:api-auth`, canlı HTTP başlık/içerik incelemesi, erişilebilirlik ağacı taraması. Kod değişikliği yapılmamıştır.

---

## 1. Yönetici Özeti

**Genel durum: Sağlam teknik temel, erken dönem ticari boşluk.**

Kod tabanı olağandışı olgun: 225 API rotasının tamamı auth haritasında mühürlü (`verify:api-auth --check` OK), TypeScript temiz, 3.156 testin 3.156'sı geçiyor (1 başarısız), SEO altyapısı (canonical, OG, JSON-LD, sitemap, robots, llms.txt) sektör standardının üzerinde. Ancak **ticari olarak site "açık ama boş"**: iki taraflı pazar modüllerinin (iş ilanları, yetenek vitrini, mağaza vitrinleri) hiçbirinde arz yok; ana sayfada sayısal sosyal kanıt eşik altında kaldığı için hiç basılmıyor; tüm HTML `no-store` ile sunuluyor.

| Alan | Durum |
|---|---|
| Tip güvenliği | ✅ `tsc --noEmit` temiz (exit 0) |
| Testler | ⚠️ 489 dosya / 3.157 test → **1 başarısız** (`grant-match-route`) |
| Lint | ❌ **5 hata** (kullanılmayan import/değişken + render'da `Date.now()`) |
| API auth haritası | ✅ 225 rota doğrulandı |
| SEO teknik | ✅ Güçlü (canonical/OG/JSON-LD/sitemap/llms.txt) |
| Performans | ⚠️ Tüm sayfalar `no-store`; ~930 KB JS (sıkıştırılmamış) |
| Dönüşüm hunisi | ⚠️ Değer önerisi net ama arz/sosyal kanıt boş |

### En kritik 5 bulgu

1. **Kiralık boş pazar yüzeyleri** — `/ilan` "ilan yok", `/career/vitrin` k-anonimlik eşiği dolmadığı için boş, `/magaza/*` sitemap'te hiç yok. İlan/vitrin arayan ilk müşteri "ölü site" hissi alır. `[Yüksek]`
2. **Ana sayfada sıfır sayısal sosyal kanıt** — `HomeSocialProofStrip` eşik (≥10) altında veri olmadığı için hiç render edilmiyor; referans/vaka/istatistik yok. `[Yüksek]`
3. **Tüm HTML `private, no-store`** — kök layout'taki `connection()` + `cookies()` her sayfayı dinamik yapıyor; `x-vercel-cache: MISS` her istekte. CDN/edge HTML cache'i yok, ölçeklenme ve TTFB riski. `[Yüksek]`
4. **Lint 5 hata** — `react-hooks/purity` ihlali (`Date.now()` render'da) ve 4 kullanılmayan sembol; CI hijyeni bozuk. `[Orta]`
5. **1 başarısız test** — `tests/yetkinhibe-core/grant-match-route.test.ts`: hibe eşleştirme rotası 1 eşleşme beklerken 0 dönüyor; katalog/seed sapması veya gerçek regresyon. `[Yüksek]`

---

## 2. Kategori Bazlı Bulgular

### 2.1 Teknik Sağlık, Hata ve Stabilite

| # | Öncelik | Konum / Kanıt | Sorun | Etki |
|---|---|---|---|---|
| T1 | Yüksek | `tests/yetkinhibe-core/grant-match-route.test.ts:92` — vitest çıktısı: `expected [] to have a length of 1 but got +0`; toplam **1 failed / 3.156 passed** | YetkinHibe ücretsiz eşleştirme rotası (`POST`) oturumlu geçerli profilde boş `matches` dönüyor. Test verisi (`route-match-a`) ya katalog senkronundan düşmüş ya rota gerçek regresyon yaşıyor. | Hibe hunisinin kalbi (ücretsiz tarama → ücretli dosya) sessizce boş sonuç üretebilir; kullanıcı "uygun hiben yok" der ve ayrılır. Ayrıca CI'da kırmızı test "verify:all" kapısını tıkar. |
| T2 | Orta | `eslint .` çıktısı — 5 hata: `app/api/commerce/storefront/[slug]/checkout/route.ts:4` (`jsonOk` unused), `components/tezgah/workbench.tsx:378` (`lines` unused), `lib/tezgah/guest-claim.ts:6-7` (`CLAIM_TOKEN_TTL_MS`, `createClaimToken` unused), `components/tezgah/hosted-sites-panel.tsx:186` (`Date.now()` render'da — `react-hooks/purity`) | Lint kapısı kırmızı. `Date.now()` render içinde abonelik tazeliği hesaplıyor; React 19 purity kuralı ihlali, potansiyel tutarsız render. Kullanılmayan `createClaimToken` misafir→üye claim akışının yarım kaldığını düşündürüyor. | `npm run verify:all` ve prebuild hijyeni bozulur; claim token altyapısı ölü kod olarak duruyor (modül ahengi bulgusu M3 ile bağlantılı). |
| T3 | Düşük | `app/(public)/uzmanlar/page.tsx` — `permanentRedirect("/career/vitrin")`; canlı `308` doğrulandı | İyi çalışıyor; ancak sayfa diskte dururken `next.config.ts` redirect bloğunda da aynı kural var — çift tanım (config + sayfa). Zararsız ama bakım ikizliği. | Tek doğruluk kaynağı belirsizleşir; biri değişirse diğeri sessizce eski hedefe gitmeye devam eder. |
| T4 | Bilgi | `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`, `app/tezgah/error.tsx` mevcut | Hata sınırları yerinde. Canlı `/ibe` → temiz 404 + kök metadata fallback. | — |

**Doğrulanan sağlıklılar:** `npx tsc --noEmit` exit 0 · `verify:api-auth --check` → 225 rota (`session:140, public:36, closed:11, cron:2, admin:24, webhook:12`) · `/api/health` ve `/api/health/live` → 200 · `www.yetkin.ai` → 308 apex · `/academy`, `/freelancer`, `/young` → 410 · `/giris`,`/kayit` → 308 · `/kariyer` → 307 `/career`.

### 2.2 Modül Ahengi, Senkronizasyon ve "Taş Yerinde Ağırdır"

Modül haritası (canlı yüzey):

- **Kamu pazarlama:** `/` (ana sayfa), `/e-ticaret`, `/hibe`, `/tezgah`, `/fiyatlandirma`, `/career`, `/kurumsal`, `/rehber[/*]`, `/sozluk[/*]`, `/tetkik`, 3 hesaplayıcı, `/vize[/*]`, `/magaza/[slug]`, `/ilan[/*]`, `/career/vitrin`, `/hakkimizda`, `/iletisim`, `/legal/*`
- **Kimlik:** `(auth)` login/register/şifre · `proxy.ts` kenar guard
- **Kokpit:** `/dashboard`, `/admin/*`, `/cuzdan`, `/magazam/*`, `/panel/e-ticaret`, `/panel/hibe`, `/pasaport`, `/profil`, `/kurumsal/ilanlar`, `/tezgah/sitelerim`
- **Kapalı/taşınmış:** `/academy` (410), `/freelancer` (410), `/young` (410), `/junior*` → `junior.yetkin.ai`
- **Native istemci:** `apps/rail-is` (ayrı deploy değil, aynı `/api/v1` hop sicili)

| # | Öncelik | Konum / Kanıt | Sorun | Etki |
|---|---|---|---|---|
| M1 | Orta | `next.config.ts:114` yorumu: "`/ogren` … kenar onu `frozen-410` ile kesiyordu … kenar 410 basar" — canlı `https://yetkin.ai/ogren` → **404** (410 değil) | Yorum ile canlı davranış çelişiyor: `/ogren` donmuş oda sicilinde olmadığı için Next 404'e düşüyor. `/academy/xyz` 410 alırken `/ogren` 404 alıyor — iki "ölü yüzey" iki farklı sinyal. | SEO'da 404 de 410 da "git" der ama Search Console'da farklı kovada toplanır; dokümantasyon güvenilirliği zedelenir. |
| M2 | Orta | `app/(public)/legal/junior-veli/page.tsx:12` — `pageMetadata` ile indexlenebilir canonical basıyor; `app/sitemap.ts:42-43` yorumu "ana vitrin sitemap'inden çıkarıldı … ayrı alan adına taşınacak" | Sayfa indexlenebilir + canonical'lı ama sitemap dışı ve hiçbir kamu navigasyonunda linki yok (footer'da yok). `/junior` artık `junior.yetkin.ai`'ye 308 atarken bu sayfa hâlâ yetkin.ai kanoniğinde. | Yetim (orphan) indexlenebilir sayfa: Google bulursa "kök alanda Junior içeriği" sinyali alır; taşıma planı tamamlanana kadar tutarsız yüzey. |
| M3 | Orta | `lib/tezgah/guest-claim.ts:6-7` — `CLAIM_TOKEN_TTL_MS` ve `createClaimToken` tanımlı ama hiç kullanılmıyor (lint kanıtı) | Misafir çıktıyı hesaba claim etme altyapısı yazılmış ama bağlanmamış. Tezgâh huni adımı "Sonucu gör → kaydet" diyor; kayıt sonrası çıktının gerçekten hesaba geçtiği yol ölü kodda kalmış olabilir. | "Ücretsiz dene → kayıt → sahiplenme" hunisinde kopukluk riski; henüz bağlanmamış bir modül = taş yerinde ağır. |
| M4 | Düşük | `app/dashboard/page.tsx:22-24` — oturumsuz istek `PublicHomePanel` basıyor; canlı `/dashboard` → 200, `<title>yetkin.ai</title>`, robots meta yok | Anonim kullanıcıya 200 + panel içeriği dönüyor (robots.txt `Disallow: /dashboard` ile tarama engelli ama meta noindex yok). | Düşük risk; ama "giriş duvarı" yerine içerik sunan tek korumalı sayfa — tutarlılık için ya noindex ya da 307 login daha temiz olur. |
| M5 | Düşük | `app/(kernel)` altındaki `admin`, `cuzdan`, `magazam`, `pasaport`, `profil` sayfalarında `metadata` yok → kök varsayılanı (`yetkin.ai` jenerik title) basılıyor | Oturum duvarı arkası sayfalar SEO'dan zaten kapalı; jenerik title paylaşım/sekme deneyiminde markasız kalır. | Kozmetik; sekme başlığı "yetkin.ai"te kalır, ürün adı görünmez. |

**Senkronize bulunanlar:** Üst menü tek kaynak (`PublicTopBar` + `PUBLIC_TOP_BAR_PATHS`), footer tek kaynak (`LegalSiteFooter`), metadata tek fabrika (`pageMetadata`), fiyat tek kaynak (canlı `PriceCatalogEntry` vitrini + `lib/copy` dürüstlük kuralları), nav etiketleri `platform-discovery.ts` sabitlerinden. Tasarım token'ları `globals.css` CSS değişkenlerinde toplanmış; renk/boşluk dili sayfalar arasında tutarlı.

### 2.3 Performans ve Hız

| # | Öncelik | Konum / Kanıt | Sorun | Etki |
|---|---|---|---|---|
| P1 | Yüksek | `app/layout.tsx:79-82` (`RequestBoundCsp` → `await connection()`) + `:91` (`await cookies()`); canlı başlıklar: **her sayfada** `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `x-vercel-cache: MISS` | Kök layout istek-bağımlı (nonce CSP + çerez onayı) olduğu için **tüm** HTML dinamik ve cache'siz. `/`, `/fiyatlandirma`, `/sozluk/kosgeb` dahil hiçbir kamu sayfası edge'de saklanamıyor. | Her ziyaretçi fra1 origin'e tam SSR öder; ölçeklenmede TTFB doğrusal büyür, bot trafiği (sitemap'te 69 URL) origin'i yorar. Ölçülen TTFB ~225-390 ms (benim konumumdan) — bugün iyi, trafik artınca kırılgan. Nonce-CSP gereksinimi bilinçli bir trade-off ama kamu sayfaları için ayrı statik/ISR katmanı yok. |
| P2 | Orta | Ana sayfa HTML'sinden ölçülen script'ler: **15 chunk, ~933 KB** sıkıştırılmamış (en büyük `42xfeypmuyz-o.js` 283 KB, `09sa47hhlsvmd.js` 234 KB, `278dqruiu8j3f.js` 156 KB); br/gzip sonrası ~%60-70 düşer ama yine de ağır | Kamu iniş sayfası tek bir ürün vitrininden fazlasını yüklüyor; `dynamic()` ile yalnız `GrantEligibilityWidget` ertelenmiş, `HomeAccountNav`/`Ga4Bootstrap`/`NavigationProgressBar` hepsi initial JS'te. | Mobil LCP/INP üzerinde orta risk; CWV sahada izlenmeli. 283 KB'lık chunk muhtemelen paylaşılan kernel/UI yığını — route bazlı code-splitting sınırı araştırılmalı. |
| P3 | Düşük | `app/(public)/page.tsx:345` — `unoptimized` SVG (`/home-showcase.svg`); fontlar sistem yığını (`globals.css:17-22`); `public/media` 1.6 GB diskte ama kamu sayfalarından referans yok (grep temiz) | Olumlu: webfont yok (FOIT/FOUT riski sıfır), LCP görseli SVG inline-ağırlıklı, medyalar CDN'e taşınmış. Tek risk: `unoptimized` SVG grow ederse optimize edilmez. | — |
| P4 | Bilgi | `sitemap.ts:78` `force-dynamic`, `llms.txt/route.ts` `force-dynamic` | Doğru tercih (canlı katalog fiyatı); maliyeti P1 ile aynı. | — |

### 2.4 Teknik SEO ve Keşfedilebilirlik

| # | Öncelik | Konum / Kanıt | Sorun | Etki |
|---|---|---|---|---|
| S1 | Orta | Canlı `/career` → H1: "Yapay Zekâ CV Stüdyosu ve Doğrulanmış Yetkinlik Kartı"; `<title>`: "YetkinCV — kariyer, doğrulanmış rozet ve açık ilanlar". Canlı `/tezgah` → H1: "Dakikalar içinde kullanıma hazır çıktı"; `<title>`: "Tezgâh — ürün kartı, teklif ve proje dosyası" | İki ürün sayfasında H1 ile title anahtar kelimesi uyuşmuyor: `/career` H1'inde "YetkinCV" marka terimi yok; `/tezgah` H1'i jenerik bir vaat cümlesi, "Tezgâh" kelimesi H1'de hiç geçmiyor (eyebrow'da var). | Google H1'i güçlü sinyal sayar; "tezgah" ve "yetkincv" aramalarında sayfa kendi adıyla yarışmıyor. Diğer sayfalarda (`/e-ticaret`, `/fiyatlandirma`, `/kurumsal`) H1/title uyumu iyi. |
| S2 | Orta | Canlı boş durumlar: `/ilan` → "İş ilanı dizini … ilan yok"; `/career/vitrin` → "Bu uzmanlık ve şehir grubunda henüz 5 onaylı profil eşiği dolmadı"; sitemap.xml (69 URL) içinde `/magaza/*` ve `/ilan/[slug]` **sıfır** kayıt | Sitemap'teki indexlenebilir sayfaların bir kısmı içeriksiz boş durum basıyor. `/magaza/[slug]` mekanizması canlı ama hiç aktif mağaza yok (`listPublicStorefrontSlugs` boş dönüyor). | Thin/empty indexable pages + "site ölü mü?" sinyali. Boş durum dürüstçe yazılmış (iyi) ama ticari olarak arz yokluğunu SEO'ya da yansıtıyor. |
| S3 | Düşük | `app/(public)/legal/junior-veli` — M2 ile aynı bulgu | Indexlenebilir yetim sayfa. | Yukarıdaki gibi. |
| S4 | Düşük | `lib/copy/seo.ts:370-373` yorumu "/ogren, /verify, /p … tek hop ile 200" diyor; canlı `/ogren` → 404, `/verify` → 301 `/vize`, `/p` → 301 `/vize`. `/ogren` canlıda ölü. | Yorum güncel değil; `/ogren` ya 410'a alınmalı ya da kaldırılmalı. | M1 ile aynı aile. |
| S5 | Bilgi | Doğrulananlar: `robots.ts` + canlı robots.txt (Cloudflare Managed content prepended, arkasında uygulama kuralları), `sitemap.xml` 69 URL canlı 200, canonical tüm sayfalarda, OG/Twitter card, JSON-LD (`Organization`, `WebSite`, `FAQPage`, `Article`, `BreadcrumbList`), `llms.txt` 200, `/sozluk/[terim]` ve `/rehber/[slug]` Article+Breadcrumb şemalı, noindex doğru yerlerde (`/login`, `/register`, `/tezgah/sitelerim`), title template `%s · yetkin.ai`, `SITE_CONTENT_REVISED_AT` sabit lastmod. | — | Teknik SEO olgunluk seviyesi yüksek; eksik kalan tek şey içerik/arz. |

### 2.5 UX, Dil ve Ticari Mantık

**İlk 5 saniye testi (canlı, erişilebilirlik ağacı + HTML):** Ziyaretçi "Pazaryeri işletmen yalnızca siparişlerini değil, kârlılığını da yönet." H1'i + "Trendyol, Hepsiburada, Amazon TR ve N11 … tek panelde" alt metni + "Ücretsiz dene" / "Nasıl çalışır?" çift CTA görüyor. **E-ticaret satıcısı için net cevap var.** Ancak site 4 ürünlü bir ekosistem; Tezgâh/CV/Hibe arayan ziyaretçi hero'da kendini görmez, "Ne yapmak istiyorsun?" bölümüne kadar inmek zorunda. Değer önerisi güçlü ama **tek kitleye (satıcı) konuşuyor**.

| # | Öncelik | Konum / Kanıt | Sorun | Etki |
|---|---|---|---|---|
| C1 | Yüksek | `app/(public)/page.tsx:71-74` + `lib/pricing/home-social-proof.ts:38-40` (`HOME_PROOF_MIN_COUNT = 10`); canlı HTML'de `data-home-proof` yok | Sosyal kanıt şeridi eşik altı veride **hiç basılmıyor**; sitede referans, vaka analizi, müşteri logosu, yorum, istatistik yok. Pilot programı "İlk 5 satıcı" diyor — yani müşteri henüz yok. | En kritik CRO açığı: güven unsuru sıfır. "₺1,00 kart doğrulama" isteyen bir ürün, kanıtsız sayfada dönüşüm üretmez. |
| C2 | Yüksek | `lib/copy/sen-voice/public.ts` track kartı + canlı sayfa: "₺1,00 kart doğrulama bedelidir. Deneme, vergi kimliği (VKN veya TCKN) başına bir kez açılır." | E-ticaret "Ücretsiz dene" vaadi gerçekte **kart doğrulaması + VKN/TCKN** istiyor — B2B'de normal ama hero'daki "İlk 30 Gün Ücretsiz" rozetiyle yan yana konunca sürtünme sürpriz gibi algılanabilir. Karşılığında Tezgâh misafir kotası (günde 3) gerçekten kayıtsız — iyi. | Huni seçimi: satıcı niyeti en yüksek segment en yüksek sürtünmeli kapıya yönlendiriliyor; "ücretsiz" beklentisiyle gelen kayıt olabilir ama deneme başlatmada terk edebilir. |
| C3 | Orta | Pilot programı bölümü (`page.tsx:541-581`): CTA'lar yalnız `mailto:` ve `wa.me` — form yok | "İlk 5 satıcı" kampanyasının tek akışı e-posta/WhatsApp. Başvuru formu, slot sayacı, durum takibi yok. | Manuel operasyon ölçeklenmez; 5 kişilik pilot için yeterli ama kanıt/topluluk motoru değil. |
| C4 | Orta | `/career/vitrin` ve `/ilan` boş durumları (S2) + `/vize` "Kariyer Kartı" | İki taraflı modelin arz tarafı (uzman, işveren ilanı) boş; talep tarafı araçları (Tezgâh, hesaplayıcılar) dolu. | Ağ etkisi başlamadan tek taraflı değerle yetinmek gerekiyor; vitrin/ilan sayfaları şu an "yakında" vitrini işlevi görüyor. |
| C5 | Düşük | Dil kalitesi: `sen-voice` kütüphanesi bilinçli "sen" aksında, kısa cümleler; ör. "Kartın platformda saklanmaz; ödeme PayTR üzerinden işlenir." Doğal, güven verici Türkçe. Jargon dengeli ("desi", "VKN/TCKN" açıklanmış). | Çeviri kokan/uygunsuz ifade **tespit edilmedi**. Küçük not: "tezgâh" mecazı ilk kez gören KOBİ kullanıcısına yabancı gelebilir ama sayfa içi açıklama taşıyor. | Olumlu bulgu. |

---

## 3. Ticari Mantık & İlk Müşteri Kazanımı İçin Öncelikli Fırsatlar

Sıralama: ilk 10 müşteriyi (satıcı pilotu) kazanma olasılığı × efor.

1. **Sosyal kanıtı "eşik beklemeden" basacak ara katman ekle** `[Yüksek etki / Orta efor]` — `HOME_PROOF_MIN_COUNT=10` altında kalan gerçek veriyi (örn. "3 doğrulanmış mühür", "12 üretilen belge") küçük rozetlerle göstermek veya pilot başvurularını anonimleştirip "başvuru aldık" sinyali vermek, tamamen boş şeritten daha güçlü. Veri yoksa statik "nasıl çalışır" kanıtı (hesap görseli, çıktı örneği) konabilir — uydurma yasak, gerçek çıktı ekran görüntüsü yeterli.
2. **Ücretsiz araçları acquisition motoru olarak huninin tepesine sabitle** `[Yüksek etki / Düşük efor]` — 4 açık araç (kâr hesaplama, POS, desi, tetkik) zaten kayıt istemeden çalışıyor ve sitemap'te. Her aracın sonuç ekranına "bu çıktıyı Tezgâh'da üret" CTA'sı eklemek organic trafiği ürüne bağlar. (Mevcut yapıda CTA'lar var; yoğunluk/konum analizi Faz 2'de.)
3. **Boş arz yüzeylerini ya doldur ya noindex'le** `[Yüksek etki / Düşük efor]` — `/ilan` boşken indexlenebilir kalması ince içerik riski; ya pilot işverenle 1-2 gerçek ilan açılmalı ya da boş durum `noindex` + sitemap'ten çıkarma kararı değerlendirilmeli. Aynısı `/career/vitrin` için: k-eşiği dolana kadar sayfa "Yakında" diline çekilebilir.
4. **E-ticaret deneme sürtünmesini parçalara böl** `[Orta etki / Orta efor]` — "Ücretsiz dene"ye tıklayan satıcıya VKN+kart tek adımda değil, sihirbaz adımlarıyla sunulmalı; ilk adımda yalnız e-posta/pazaryeri seçimi, kart doğrulaması son adımda. ₺1 şeffaflığı zaten var — iyi, korunmalı.
5. **Hibe eşleştirme testini yeşile çek** `[Yüksek etki / Düşük efor]` — T1'deki başarısız test giderilmeden "ücretsiz tarama" vaadi kanıtlanamaz; pilot başvurularının ilk değeri buradan gelecek.
6. **Performans: kamu sayfalarına statik/ISR katmanı** `[Orta etki / Yüksek efor]` — P1'deki `no-store` kararını bozmadan, nonce-CSP'yi yalnız interaktif sayfalara indirgeyip `/`, `/fiyatlandirma`, `/sozluk/*`, `/rehber/*` gibi içerik sayfalarını edge-cache'lenebilir yapmak. Bugünkü TTFB iyi ama bu, tek darboğazın önünü açar.

---

## 4. Sonraki Adım Önerisi (Detay İnceleme Listesi)

Faz 2'de modül bazlı derinlemesine incelenmesi önerilen alanlar:

| Modül | Neden detay gerekli |
|---|---|
| **YetkinHibe hunisi** (`/hibe`, `GrantEligibilityWidget`, eşleştirme rotası, `grant-project-report`) | T1 testi kırmızı; ücretsiz tarama → ücretli dosya dönüşümü ürünün en net monetizasyonu. Eşleştirme motoru (`lib/yetkinhibe`), program kataloğu ve fiyatlandırma birlikte incelenmeli. |
| **E-Ticaret / Yetkin Commerce** (`/e-ticaret`, `/magazam/*`, `/panel/e-ticaret`, `lib/commerce/*`, PayTR lisans akışı) | Ana gelir kalemi; VKN+kart doğrulama hunisi, kanal entegrasyonları (Trendyol/Hepsiburada/Amazon/N11) ve "₺1 doğrulama" ücret iadesi akışı uçtan uca test edilmeli. |
| **Tezgâh** (`/tezgah`, `workbench.tsx` 3.483 satır, misafir kotası, `guest-claim.ts` ölü kodu) | En büyük istemci bileşeni; misafir→üye claim kopukluğu (M3) ve 5 lint hatasının 3'ü burada. Performans (P2) ve huni sürekliliği için ayrı tur gerek. |
| **YetkinCV / Kariyer** (`/career`, `/career/vitrin`, `/vize/*`, `lib/career/*`) | İki taraflı modelin arz tarafı boş; sınav → puan → kamu kartı → işveren eşleşmesi zincirinin hangi halkada tıkandığı (kayıt, sınav tamamlama, k-eşiği) veriye bakılarak analiz edilmeli. |
| **Kurumsal İK** (`/kurumsal`, `/ilan/*`, `/api/lead`, `kurumsalOfferRequest`) | Tek çalışan B2B lead formu; honeypot+mükerrer kilit iyi yazılmış ama lead→teklif→kapanış akışı operasyonel olarak doğrulanmalı. |
| **Performans/edge mimarisi** (`app/layout.tsx`, `proxy.ts`, `next.config.ts`, `vercel.json`) | `no-store` kararının nonce-CSP ve çerez onayıyla ilişkisi; hangi sayfaların statikleşebileceğinin envanteri. |
| **Junior alt alanı** (`junior.yetkin.ai`, `junior-subdomain.ts`, `/legal/junior-veli` yetimi) | Subdomain geçişi yarım: kanonik taşıma, veli aydınlatması ve sitemap politikası tutarlı hale getirilmeli. |
| **`apps/rail-is` native istemci** | Aynı `/api/v1` sicrini tüketen ikinci yüzey; OpenAPI sözleşmesi (`verify:v1-contract-artifacts`) sağlam ama istemci tarafı hiç incelenmedi. |

---

### Ek: Çalıştırılan doğrulama komutları ve sonuçları

```text
npx tsc --noEmit -p tsconfig.json     → exit 0 (temiz)
npm run lint (eslint .)               → 5 hata, 0 uyarı
npx vitest run                        → 489 dosya / 3.157 test: 1 failed, 3.156 passed (363s)
npm run verify:api-auth -- --check    → OK, 225 rota
curl https://yetkin.ai/{robots.txt,sitemap.xml,llms.txt} → 200
Canlı başlık ölçümü (/, /fiyatlandirma, /tezgah, /sozluk/kosgeb) → tümü Cache-Control: no-store, x-vercel-cache: MISS
TTFB (3 örnek, /) → 0,39 / 0,23 / 0,25 sn
```
