# Tespit Raporu — Faz 3: Performans, Hız, Teknik SEO ve Kayıt/UX Cilası

**Kapsam:** Kod değişikliği yapılmadan ölçüm ve inceleme. HTML boyutları ve TTFB
`next start` (production build, yerel) üzerinde `curl` ile ölçüldü; gzip boyutu
`Accept-Encoding: gzip` ile alındı. Sunucu tarafı veri kaynakları (Prisma katalog,
Supabase oturum) canlı ortama bağlı olmadığı için mutlak TTFB değerleri temsili
değil, **göreli maliyet** temsili.

**Ölçüm ortamı:** Windows, `next start -p 3100`, sıcak istekler. İlk istek
(function cold start) `/` için ~1,38 sn; sonrasında TTFB ~25–155 ms.

---

## 1. Performans & SEO Özeti

| Sayfa | HTML (ham / gzip) | JS chunk (gzip, sayfa başına) | Ana darboğaz | Önerilen hamle |
|---|---|---|---|---|
| `/` | 172,5 KB / 48 KB | 15 script, ~240 KB gzip | `connection()` + `cookies()` → `no-store`; Prisma sayaçları (`home-social-proof`) | Veri katmanını cache'le; consent'i client island'a taşı |
| `/fiyatlandirma` | 256 KB / 58 KB | 16 script, ~250 KB gzip | En ağır HTML; vitrin Prisma sorgusu + `getSession` + `searchParams` | Vitrini `unstable_cache`'le; alt-bölümleri `next/dynamic`'e bölmek sınırlı kazanç (aşağıda) |
| `/e-ticaret` | 134 KB / 35 KB | paylaşımlı set | `force-dynamic` + Prisma vitrin + session | Aynı vitrin cache'i tek hamlede üç sayfayı hızlandırır |
| `/hibe` | 79 KB / ~22 KB | paylaşımlı set | `force-dynamic` + vitrin `.catch(() => null)` | Aynı |
| `/vize` | 74 KB | paylaşımlı set | `getSession` çağırmıyor (liste); `[id]` kart başına DB | Liste sayfası statik aday |
| `/tezgah` | 68 KB | workbench client bundle ağır | `TezgahWorkbench` "use client" + `getSession` + `loadIdentityBoard` | Workbench zaten Suspense'li; oturumlu dal kişiselleşir — anon için iskelet varyantı düşünülebilir |
| `/register` | 40 KB / 13 KB | 16 script | Form SSR'de tam basılıyor (doğrulandı) | CLS riski düşük; P2 iyileştirmeler aşağıda |
| `/rehber` | 144 KB / 38 KB | paylaşımlı set | `getSession` + `readWorkflowProgress` her istekte | Progress okuması cookie'sizse atlanabilir |
| `/sozluk` | 117 KB | paylaşımlı set | `loadGlossaryTerms` (cache'li içerik) | İyi durumda; statik üretime en yakın sayfa |
| `/tetkik` | 57 KB | `PublicTetkikForm` client | Tek client ada | İyi durumda |

**Ortak bulgu:** Tüm kamu HTML'i `Cache-Control: private, no-cache, no-store`
ile dönüyor. Sebep zinciri: `proxy.ts` her istekte nonce üretip CSP başlığı
basıyor + `app/layout.tsx` içindeki `RequestBoundCsp` `connection()` çağırıyor +
kök layout `cookies()` ile consent okuyor. Üçü de rotayı dinamik yapar; Vercel
CDN HTML'i önbellekleyemez. Her anonim ziyaretçi Node fonksiyonuna + (vitrin
kullanan sayfalarda) Prisma'ya düşer.

---

## 2. P0 / P1 / P2 Bulguları

### P0 — Gelir sayfalarının her istekte DB'ye gitmesi

`loadPublicPricingVitrine()` `createPrismaPriceCatalogStore` üzerinden katalog
satırlarını **her render'da** okur (`lib/pricing/public-vitrine.ts:6`,
çağıranlar: `app/(public)/fiyatlandirma/page.tsx:562`,
`app/(public)/e-ticaret/page.tsx:85,102`, `app/(public)/hibe/page.tsx:58`).
`/kurumsal` da `loadKurumsalOfferPrices()` ile aynı desende
(`app/(public)/kurumsal/page.tsx:57`). Katalog satırları insan hızında değişen
veridir; istek başına SELECT gereksizdir. `unstable_cache` / `revalidateTag` ile
60–300 sn'lik bir katman TTFB'yi doğrudan düşürür ve üç sayfayı tek seferde
düzeltir. (Projede `lib/content/cache.ts`'te `createContentCache` deseni zaten
var — `sozluk` sayfası bunu kullanıyor.)

### P0 — `no-store` HTML: anon kullanıcılar için önbellek yok

- `app/layout.tsx:79-82` — `RequestBoundCsp` içindeki `await connection()`
  yorumu bunu açıkça kabul ediyor: *"`connection()` HTML'i `no-store` / dinamik
  tutar — kenar cache yok (TTFB bedeli)."*
- `app/layout.tsx:91` — `cookies()` da layout'u dinamik yapar (consent banner).
- `proxy.ts:117` — her istekte `createEdgeNonce()`; CSP nonce'su yanıta gömülü
  olduğundan aynı HTML farklı başlıkla paylaşılamaz.

**Dürüst değerlendirme:** Anonim sayfaları statik/edge-cache'e açmanın tek yolu
nonce'suz CSP'dir; bu da Next'in inline RSC bootstrap script'leri için
`'unsafe-inline'` ya da hash listesi gerektirir — nonce CSP'nin kapattığı XSS
yüzeyini geri açar. Bu bir "bedava kazanım" değil, güvenlik/performans takasıdır.
Gerçekçi sıralama:

1. **Önce P0-1 (veri cache'i) ve hafifletme:** DB hop'unu kaldırmak + warm
   fonksiyon = TTFB'nin en büyük değişken kısmını siler. Risk sıfır.
2. **Consent'i client island'a taşı:** `CookieConsentBanner` zaten
   `next/dynamic`; banner'ı koşulsuz basıp cookie'yi client'ta okumak
   `cookies()` bağımlılığını kaldırır (consent'siz ilk ziyarette banner zaten
   basılıyor; consent'li kullanıcıda banner'ın kısa flash'ı hydration'da
   kapanır — CLS değil, görünürlük takası).
3. **`connection()`'ı kaldırma seçeneği:** Yukarıdakilerle birlikte
   `RequestBoundCsp` gereksizleşirse nonce'suz statik CSP mümkün olur — ama
   nonce CSP A-katmanı mührüdür (`.windsurfrules` dokunulmaz listesi ruhu);
   bu karar anayasa/ güvenlik incelemesi olmadan alınmamalı. **Öneri:** nonce
   CSP'yi koru, HTML'i dinamik bırak, kazancı veri katmanından ve payload
   küçültmeden al.
4. Varyant farkındalığı: `/fiyatlandirma` ve `/e-ticaret` oturumlu/anonim CTA
   basıyor (`getSession` → `vitrineHref`, `session ? … : …`). Tam sayfa cache
   ancak "anon varyant" anahtarıyla yapılabilir; Vercel bunu cookie'ye göre
   varyantlamaz. Bu yüzden sayfa-cache yerine **veri-cache + PPR/`use cache`**
   daha doğru yön.

### P1 — `/fiyatlandirma` 256 KB HTML: kritik olmayan bloklar

İlk ekranda kritik olmayan, sayfa sonuna itilebilecek bölümler
(`app/(public)/fiyatlandirma/page.tsx`):

- Karşılaştırma tablosu `data-pricing-compare` — satır 849-914. 8 satır × 8
  sütun, `min-w-[46rem]` + `overflow-x-auto`. Tamamı SSR HTML; SEO değeri var
  (tablo içeriği indexlenir) ama LCP'ye girmez. `next/dynamic` **server**
  bileşenlerde HTML'i bölmez — kazanç için client accordion gerekir ve bu SEO
  metnini gizler. **Öneri:** tabloyu olduğu gibi bırak; HTML maliyeti asıl
  RSC payload'undan geliyor, markup değil.
- Pilot bloğu `data-pricing-pilot` — satır 939-964; güven bloğu 916-937; mikro
  not 966-975. Üçü de küçük; toplam ~10 KB. Dinamikleştirmeye değmez.
- Asıl şişkinlik: vitrin kartları (commerce 3 + tezgâh 2 + addon 3 + tek-seferlik
  4 ≈ 12 kart × ~15 feature satırı) + RSC payload. `featureLines` özeti cümle
  cümle bölüp listeye çeviriyor — `item.lines` katalogda tanımlıysa özet
  bölme gereksiz tekrar üretir; satır 182-188, 272-274.

### P1 — `getSession()` her kamu render'ında

`getSession` auth cookie hint'i yoksa Supabase'e **gitmeden** `null` döner
(`lib/kernel/auth/require-session.ts:264` sonrası `hasSupabaseAuthCookieHint`
kontrolü) — anon TTFB'ye ağ maliyeti bindirmez, iyi. Ama oturumlu kullanıcıda her
kamu sayfası Supabase `getUser()` round-trip'i öder. Ayrıca
`app/(public)/rehber/page.tsx:51-54` `readWorkflowProgress()` + `getSession()`'ı
`Promise.all` ile paralel koşuyor — iyi desen; `/iletisim`'teki
`getSession().catch(() => null)` da aynı. Sorun değil, not olarak: oturumlu
kullanıcıda `/`, `/sozluk`, `/tetkik`, `/vize` (liste) session çağırmıyor —
doğru tasarım.

### P1 — Sitemap `lastmod` politikası sağlam ama taban bayat

`lib/copy/sitemap-lastmod.ts` sırası doğru: env `SITE_CONTENT_REVISED_AT` →
içerik dosyası mtime'ları → `SITE_CONTENT_REVISED_AT` tabanı
(`lib/copy/seo.ts:85` = **2026-10-27**). İki risk:

1. `statSync` hedefleri (`seo.ts`, `legal-launch.ts`, `json-ld.ts`,
   `junior/limits.ts`, `academy/pilot-sku.ts`, `sitemap.ts`) sunucusuz/Vercel
   function bundle'ında mevcut olmayabilir — o zaman tek sinyal env ve taban
   kalır. `SITE_CONTENT_REVISED_AT` env'i tanımlı değilse **tüm statik
   URL'lerin lastmod'u 27 Ekim'de donuk** kalır; Faz 2'de değişen `/vize`, `/`,
   `/fiyatlandirma` için Google "içerik değişmedi" sinyali alır.
2. `/ilan/[slug]` doğru şekilde `row.updatedAt` kullanıyor
   (`app/sitemap.ts:75`) — bu desen statik sayfalara genelleştirilebilir
   (sayfa başına revizyon tarihi yerine tek küresel taban, ihtiyatlı ama
   dürüst bir iyileştirme).

**Öneri:** Her içerik fazı sonunda `SITE_CONTENT_REVISED_AT`'i (kod sabiti veya
env) güncelle; istersen `lib/copy/seo.ts` içine sayfa-bazlı `contentRevisedAt`
haritası ekle.

### P2 — `/register` ve ilk kullanım

- **SSR'de iskelet değil, tam form basılıyor** — doğrulandı: üretim HTML'inde
  `register-email`, `register-password`, `register-age-confirm`,
  `register-terms-confirm` input'ları mevcut (`/tmp` ölçümünde 40 KB HTML).
  `app/(auth)/loading.tsx` → `AuthPageSkeleton` yalnız streaming fallback'tir;
  CLS koruması için boyut-izomorf tasarlanmış — iyi.
- `RegisterForm` `"use client"` ama SSR'de render edilir; hidrasyon maliyeti
  ~küçük. `GoogleContinueButton` Supabase browser client'ı çeker — ilk
  etkileşimden önce JS ağırlığı bindirir; `next/dynamic` ile ertelemek
  LCP'yi (form zaten görünür) iyileştirebilir ama OAuth butonunun geç
  belirmesi dönüşümü baskılayabilir — **öncelik düşük, A/B kararı**.
- `h-dvh` + `overflow-y-auto` iç scroll alanı (register-form.tsx:187-188):
  390px mobilde klavye açılınca görünüm alanı küçülür; `dvh` kullandıkları için
  doğru davranır. İki checkbox + KVKK linkleri `target="_blank"` — yeni sekmede
  açılır, form state'i korunur; bilinçli tercih.
- **CLS riski düşük:** skeleton iskeleti gerçek kartla aynı kutuları kaplar;
  hata/mesaj blokları form altında `mt-2` alanda basılır ve layout shift
  yaratabilir ama yalnız etkileşim sonrası.

### P2 — Mobil (390px) risk taraması

- `/fiyatlandirma` karşılaştırma tablosu `min-w-[46rem]` → `overflow-x-auto`
  içinde yatay kayar; sayfa gövdesi taşmaz (`overflow-x-hidden` ana
  `main`'de). Kabul edilebilir; `sticky left-0` ilk sütun iyi.
- Dokunma alanları: `LinkButton size="sm"` ve `size="md"` varyantları
  mevcut; pricing CTA'ları `!w-full` — mobilde ≥40px yükseklik varsayımı
  `button.tsx` token'larına bağlı (doğrulanmadı, P2 doğrulama maddesi).
- Kontrast: `text-[var(--muted)]` küçük meta satırlarda (11-12px) kullanılıyor;
  `--muted` token değeri ölçülmedi — axe/Lighthouse mobil koşusunda tek gerçek
  kontrol maddesi olarak kalıyor.
- Yatay taşma: ana sayfa `overflow-x-hidden` + hero `min-w-0` zinciri bilinçli;
  kod incelemesinde taşma üretecek sabit genişlik görülmedi.

### P2 — Teknik SEO ince ayarları

- **Meta/OG/JSON-LD:** `pageMetadata` her kamu sayfasında canonical + OG
  (tr_TR) + Twitter basıyor (`lib/copy/seo.ts:540-594`); OG image ölçüsü yalnız
  `next/og` rotalarında yazılıyor — doğru incelik. `/` FAQPage, `/fiyatlandirma`
  Product/Offer + Breadcrumb, `/sozluk` ItemList, `/rehber` FAQ + Breadcrumb,
  `/vize/[id]` Credential JSON-LD + kart başına OG image taşıyor. Sağlam.
- `/register` `AUTH_ROBOTS` noindex — doğru. `/vize/[id]` bulunamayan kart
  `noindex, follow` — doğru (satır 96, 113, 141).
- **Internal linking:** `/rehber/[slug]` ve `/sozluk/[terim]` girişleri
  `toolHref` ile çoğunlukla `/tezgah?tool=…`'e ve `/panel/hibe`'ye (register
  köprülü) gidiyor (`lib/copy/guides.ts:70-297`). Ana ürün sayfalarına
  (`/e-ticaret`, `/fiyatlandirma`, `/vize`, `/tetkik`) editorial içerikten
  doğrudan link zayıf — ana sayfa `resources` bloğu araçları bağlıyor ama rehber
  makaleleri huni olarak yalnız Tezgâh'a akıtıyor. **P2 öneri:** her rehber
  sonuna "ilgili ürün" satırı (örn. e-ticaret rehberi → `/e-ticaret`,
  hibe rehberi → `/hibe#home-grant`).
- `robots.txt`/`sitemap.ts` ayrışması temiz: `isRobotsDisallowedPath` sitemap
  filtresinde de uygulanıyor (`app/sitemap.ts:106`) — çifte koruma.

---

## 3. Düşük Efor / Yüksek Kazançlı 3 Tedavi

1. **`loadPublicPricingVitrine` + `loadKurumsalOfferPrices` için `unstable_cache`
   (revalidate 60–300 sn, tag'li).** Tek dosya değişikliği, `/fiyatlandirma` +
   `/e-ticaret` + `/hibe` (+`/kurumsal`) TTFB'sinden Prisma hop'unu siler.
   En yüksek kazanç/emek oranı; davranış değişmez (katalog zaten insan hızında
   güncelleniyor, admin invalidate eder).

2. **`SITE_CONTENT_REVISED_AT` tazeleme + env disiplini.** Kod sabitini veya
   `SITE_CONTENT_REVISED_AT` env'ini her içerik fazında güncelle; yoksa tüm
   statik sitemap `lastmod`'ları 27 Ekim'de donuk kalır ve Google freshness
   sinyalini kaybederiz. Beş dakikalık iş, SEO hijyeni.

3. **`/fiyatlandirma` alt-bölümlerini `next/dynamic`'e bölme denemesi yerine
   ölçüm:** Önce Lighthouse/CrUX ile LCP elementinin ne olduğunu doğrula
   (büyük olasılıkla hero H1 veya vitrin kartı). Sonra `TezgahGuestCheckoutCard`
   ve `PricingCheckoutTracker`'ı `dynamic()`'e almak ~küçük JS kazancı sağlar;
   karşılaştırma tablosunu client accordion'a çevirmek **yapma** — SEO
   metnini gizler, kazanç şüpheli. Bu madde "tedavi" değil "önce ölç" olarak
   bilinçli yazıldı: tek gerçek düşük-efor adım tracker + checkout card'ın
   dynamic'e alınmasıdır.

---

## Ek — Doğrulama Komutları (tekrar üretilebilirlik)

```bash
npm run build && npx next start -p 3100
for p in / /fiyatlandirma /e-ticaret /hibe /vize /register /rehber /sozluk /tetkik /tezgah; do
  curl -s -o /dev/null -w "$p %{http_code} %{size_download}B ttfb=%{time_starttransfer}s\n" "http://localhost:3100$p"
done
curl -sI http://localhost:3100/ | grep -i cache-control   # no-store kanıtı
```
