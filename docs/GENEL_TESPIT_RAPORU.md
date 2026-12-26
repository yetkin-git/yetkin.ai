# GENEL TESPİT RAPORU — yetkin.ai

- **Hedef:** https://yetkin.ai/
- **Tarih:** 2026-12-26
- **Kapsam:** Faz 1 — yalnızca analiz. Kod, yapılandırma, veri ve git geçmişi değiştirilmedi; bu dosya dışında proje dosyası oluşturulmadı veya silinmedi.
- **Kanıt kuralı:** Her bulgu dosya yolu ve satır, canlı HTTP yanıtı, tarayıcı ölçümü veya komut çıktısıyla desteklenmiştir.

---

## Kapsam, Yöntem ve Sınırlar

**Yöntem**
- **Canlı site:** `curl` ile HTTP başlıkları, `robots.txt`, `sitemap.xml` (68 URL), 23 sayfadan toplanan 114 iç bağlantının durum kodları, yönlendirmeler ve hassas yol denetimi (`/.env`, `/.git/HEAD` vb.).
- **Tarayıcı:** Microsoft Edge (headless, playwright-core) ile 21 sayfa × 2 görünüm (masaüstü 1440×900, mobil 390×844 dokunmatik). Ölçülen alanlar: konsol hataları, istek hataları, yatay taşma, dokunma hedefi boyutu, yazı boyutu, sabit öğe konumu, metin dökümü. Ana sayfada DOM ve Performance API ölçümleri.
- **Derleme:** `npx next build` (çıkış kodu 0). `npm run build` kullanılmadı; `prebuild` zinciri (prisma generate, manifest üretimi, doğrulama kapıları) salt-okunur analiz kapsamı dışında bırakıldı.
- **Doğrulama kapıları:** `tsc --noEmit`, `vitest run`, `verify:api-auth --check`, `verify:boundaries`, `verify:sen-axis`, `verify:copy-tone`.
- **Güvenlik:** `npm audit --omit=dev` ve tam `npm audit`. Git geçmişi yalnızca dosya adı ve desen düzeyinde tarandı; bu, güvenlik bölümü için kullanıcı talebi kapsamındadır.
- **Kod okuması:** `rg` ve `fd` ile desen taraması, ilgili dosyaların okunması.

**Proje kurallarıyla dışarıda bırakılanlar**
- `archived/`, `yetkin_muze/`, `public/media/`, `.next/` içeriği, `node_modules/` (yalnızca sürüm sorgusu hariç) ve `.env*` dosyaları okunmadı.
- Bundle boyutu için derleme çıktısı yerine canlı chunk'lar ölçüldü.

**Sınırlar**
- **LCP ölçülemedi:** Her iki tarayıcı ölçümünde `largest-contentful-paint` girdisi boş döndü. LCP değeri raporlanmıyor.
- Kimlikli akışlar (kayıt, ödeme, panel, hosted site yayınlama, iptal) test edilmedi; test hesabı yok.
- Aktif sızma, yük veya kaba kuvvet testi yapılmadı. Yalnızca GET istekleri ve arayüz ölçümü.
- Üretim ortam değişkenleri ve canlıdaki Next.js sürümü dışarıdan doğrulanamadı.
- Alt metin denetimi yalnızca ana sayfada yapıldı.
- `npm run lint` çalıştırılmadı.

**Çalışma ağacı notu (F-17)**
- `git status`, `docs/` altındaki 41 izli önceki raporun commit edilmeden silinmiş olduğunu gösteriyor. Bu rapor `docs/` içine yeni dosya olarak yazıldı. Silinen dosyalara dokunulmadı.

---

## Yönetici Özeti

Site canlıda çalışıyor: 68/68 sitemap URL'si 200 döndürüyor, HSTS preload ve nonce tabanlı CSP mevcut, ana sayfanın istemci paketinde gizli anahtar deseni bulunmadı. `tsc --noEmit` çıkış 0; `vitest run` 499 dosya ve 3243 testin tamamını geçti; mimari sınır ve API yetki kapıları geçti. Buna karşılık üç öncelikli sorun var:

1. **[KRİTİK] F-01 — Kilit dosyasındaki Next.js 16.3.1, kritik güvenlik açıkları kapsamında.** `next/og` ImageResponse ve AVIF görüntü optimizasyonu bu yüzeyleri kullanıyor.
2. **[YÜKSEK] F-02 — Hosted site JSON-LD'si kaçışsız basılıyor.** Kullanıcı tanımlı `site_meta` alanları, kaçış yapılmadan HTML'e yazılıyor; HTML enjeksiyonu riski var.
3. **[YÜKSEK] F-05 — Mobil fiyatlandırma sayfası 310 px yatay taşıyor.** Ticari açıdan en kritik sayfalardan birinde karşılaştırma tablosu ekran dışına çıkıyor.

Bunların yanında ana sayfada gerçek müşteri kanıtı yok (F-06), üretim bağımlılık ağacında 13 yüksek seviyeli zafiyet var (F-03, F-04) ve yasal ile iletişim sayfalarında bir Cloudflare betiği CSP tarafından engelleniyor (F-08).

---

## 1. Mimari Bütünlük, Modül Senkronizasyonu ve Hata Taraması

### 1.1 Klasör haritası

Sayımlar `fd` ile, `.gitignore` uygulanarak alındı.

| Alan | Sayı | Not |
|---|---|---|
| `app/` | 353 TS/TSX; 70 `page.tsx`; 227 `route.ts` | Route grupları: `(public)`, `(kernel)`, `(auth)`, `(hosted)` |
| `components/` | 299 | En büyükleri: junior 55, kernel 45, commerce 36 |
| `lib/` | 1425 | junior 378, kernel 316, academy 235, tezgah 141, commerce 140, yetkinhibe 52, career 48, copy 35 |
| `tests/` | 583 | |
| `scripts/` | 131 | |
| `packages/` | 3 | junior-content, junior-graphic, kernel |
| `apps/` | 1 | rail-is (yerel istemci; bu denetimin kapsamı dışında) |

- `proxy.ts` tek kenar girişidir (Next 16 `proxy` konvansiyonu); kökte `middleware.ts` yok.
- Mimari not (bulgu değil): donmuş ürün yüzeyleri canlı ağaçta duruyor. `/academy` ve `/yetkinx` canlıda 410 döndürüyor; `lib/academy` (235 dosya) ve `lib/junior` (378 dosya) bakım yükünün büyük kısmını oluşturuyor.

### 1.2 Canlı hata taraması

- **Sitemap:** 68 URL, tamamı 200.
- **İç bağlantılar:** 23 sayfadan 114 benzersiz bağlantı. Sonuç: 112 × 200; 1 × 307 (`/kurumsal/ilanlar`, oturum kapısına yönlendirme, beklenen davranış); 1 × 404 (`/cdn-cgi/l/email-protection`, Cloudflare e-posta koruma bağlantısının fragment'sız isteği; gerçek kırık link değil, bkz. F-08).
- **Yönlendirmeler:** `http://` → 308 https; `www.` → 308 apex; `junior.yetkin.ai` → 308 `/junior`.
- **Bilinmeyen yol:** `/nonexistent-page-xyz` → 404. Donmuş odalar `/academy`, `/yetkinx` → 410.
- **Hassas yollar:** `/.env`, `/.env.local`, `/.git/HEAD`, `/package.json` → 404.
- **Tarayıcı:** 42 ölçümün hiçbirinde HTTP 4xx/5xx yok.
- **Konsol:** Tüm sayfalarda "Deprecated API for given entry type" uyarısı (F-23). Yasal ve iletişim sayfalarında CSP ihlali ve React #418 hidrasyon hatası (F-08).

### 1.3 Kod taraması

- **İşaretçiler:** `TODO`, `FIXME`, `lorem`, `ipsum`, `coming soon`, `TBD` için `app/`, `components/`, `lib/` içinde eşleşme yok. Tek eşleşme `lib/academy/lesson-body.ts:764` içindeki düzenli ifade. Olumlu.
- **"Yakında" rozetleri:** `app/junior/checkout/page.tsx:96` ve `lib/academy/course-cover.ts:4` kasıtlı ve dürüst yer tutucular; hata değil.
- **`dangerouslySetInnerHTML` (6 yer):**
  - `components/commerce/shipping-label-sheet.tsx:50`, `components/tezgah/share-link-qr.tsx:58`, `components/academy/certificate-verify-qr.tsx:17`: üretilmiş SVG/QR çıktıları. Girdi kaynakları bu denetimde tek tek izlenmedi.
  - `components/legal/obfuscated-email.tsx:17`: sabit `&#64;`.
  - `components/seo/json-ld.tsx:8`: `serializeJsonLd` ile kaçışlı (doğru).
  - `app/(hosted)/v/[slug]/page.tsx:81`: **kaçışsız**, bkz. F-02.

**[YÜKSEK] F-02 — Hosted site JSON-LD'si kaçışsız basılıyor (HTML enjeksiyonu)**
- `app/(hosted)/v/[slug]/page.tsx:75-81`: `buildHostedSiteJsonLd(meta, slug)` çıktısı `JSON.stringify(jsonLd)` ile `<script type="application/ld+json">` içine basılıyor. `<` karakteri `\u003c` olarak kaçışlanmıyor.
- `lib/tezgah/hosting/json-ld.ts:12-31`: `name`, `description`, `telephone` ve `addressLocality` alanları doğrudan `site_meta`'dan geliyor.
- `lib/tezgah/hosting/site-meta.ts:8-14`: zod şeması yalnızca uzunluk sınırı koyuyor (`title` 120, `description` 300, `phone` 32). Karakter kısıtı yok.
- Yazma yolları: `app/api/tezgah/dukkan/publish/route.ts:32,58`, `app/api/tezgah/dukkan/site-meta/route.ts:19`, `lib/tezgah/hosting/update-site-meta.ts:47-67`.
- Aynı kod tabanında doğru bir kaçışlayıcı mevcut: `lib/copy/json-ld.ts:57-60` (`serializeJsonLd`, `<` → `\u003c`). Ana sayfa bunu kullanıyor (`components/seo/json-ld.tsx:8`); hosted sayfa kullanmıyor.
- **Etki:** Ana sayfanın CSP'sinde `script-src` nonce ve `strict-dynamic` ile çalışıyor, `'unsafe-inline'` yok (canlı başlık). Hosted yol için canlı CSP doğrulanmadı; proxy matcher'ı bu yolu kapsıyor görünüyor. Bu nedenle enjekte edilen satır içi betiklerin çalışmaması beklenir. Kalan risk HTML/CSS enjeksiyonudur: sahte metin, sahte form görünümü, `<style>` ile yerleşim bozma. Bu, ana origin ve özel alan adlarında gerçekleşir. Hosted yayın hesabı olmadığı için canlı istismar denenmedi.
- **Tedavi:** `serializeJsonLd` kullanılmalı; `site_meta` alanlarına `<` ve `>` kısıtı eklenmeli; hosted yanıtı için enjeksiyon regresyon testi yazılmalı.

### 1.4 Modül senkronizasyonu ve derleme

- `verify:boundaries` geçti: kernel↛dikey, UI↛prisma ve oda↛oda motoru yasakları sağlanıyor.
- `verify:api-auth --check` geçti: 227 route sınıflandırıldı (session 140, public 37, closed 11, cron 2, admin 25, webhook 12, hybrid 0, internal 0).
- `npx next build` çıkış 0 (`Compiled successfully in 2.2min`). İlk deneme `.next/server/pages-manifest.json` ENOENT hatasıyla düştü; ikinci denemede tamamlandı. Kök neden belirlenmedi (yerel `.next` durumu olası); CI'da yeniden doğrulanmalı.
- Derleme günlüğünde `ops.rate_limit.store_not_shared` uyarısı var (bkz. F-10).

---

## 2. Performans ve Hız Analizi

### 2.1 İstemci paket boyutları (canlı ana sayfa)
- 56 kaynak; toplam aktarım ≈ 286 KB (sıkıştırılmış).
- JavaScript aktarımı 223,3 KB; CSS 34,2 KB; RSC getirmeleri 27,8 KB.
- Ana sayfanın yüklediği 16 chunk'ın çözülmüş toplamı 1.248.627 bayt (≈ 1,19 MiB). En büyük chunk `2lqt-n-nkeypq.js`: 73,3 KB aktarım, 228 KB çözülmüş.
- Ana sayfada 29 `<script src>` etiketi ve 1 stylesheet.
- **[ORTA] F-24 — Landing sayfası için yüksek JS tabanı:** 223 KB aktarım ve 29 betik etiketi, ana sayfa için yüksek bir taban. Client bileşen sınırları gözden geçirilmeli; bu denetim bileşen düzeyinde boyut ölçmedi.
- Üçüncü taraf: `static.cloudflareinsights.com` (Cloudflare Web Analytics). GA4, çerez onayı olmadan yüklenmedi (ana sayfa kaynak listesinde GA host'u yok).
- Not: Bu Next sürümünün derleme çıktısı route başına "First Load JS" yazmıyor; `.next/` kuralı gereği okunmadı, bu yüzden canlı chunk ölçümü kullanıldı.

### 2.2 Zamanlama

| Ölçüm | Değer | Kaynak |
|---|---|---|
| TTFB, ana sayfa (tek oturum) | 430 ms | Performance API |
| FCP | 1136 ms | Performance API |
| DOMContentLoaded / load | 1021 / 1220 ms | Performance API |
| CLS | 0 | layout-shift girdileri |
| LCP | ölçülemedi | girdi boş |
| TTFB, Playwright masaüstü (21 sayfa) | 112–350 ms | `report.json` |
| TTFB, Playwright mobil (21 sayfa) | 111–747 ms (ana sayfa 747 ms) | `report.json` |

### 2.3 Önbellek ve dinamik render
- Kamu HTML'i her istekte yeniden render ediliyor: `/`, `/login`, `/legal/iade` için `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`; `x-vercel-cache: MISS`, `cf-cache-status: DYNAMIC`.
- Sebep: `app/layout.tsx:79-82`, `connection()` (nonce tabanlı CSP için istek bazlı render). Kod yorumu bu durumun kenar önbelleği pahasına bilinçli seçildiğini yazıyor.
- **[ORTA] F-12** (bkz. Tablo).
- Statik chunk'lar `Cache-Control: public, max-age=31536000, immutable` ile sunuluyor (olumlu).

### 2.4 Görseller ve yazı tipleri
- Ana sayfada tek `<img>` var (`/home-showcase.svg`, `unoptimized`); raster görsel yok.
- `next.config.ts:88-92`: `images.formats` AVIF ve WebP; `minimumCacheTTL` 1 yıl.
- Yazı tipleri: `next.config.ts:76-80` yorumu sistem yazı tiplerine dayanıldığını belirtiyor (`app/globals.css` okunmadı).

### 2.5 Darboğazlar
- Ana sayfada dinamik HTML, ≈223 KB JS ve hidrasyon birlikte ilk görüntülemeyi sınırlıyor (FCP 1,14 sn). LCP ölçülemediği için önceliklendirme bir sonraki denetimde yapılmalı.

---

## 3. Teknik SEO ve Görünürlük Analizi

### 3.1 robots.txt
- Googlebot ve genel botlara izin var. `Disallow`: `/api/`, `/login`, `/register`, `/kasa`, `/cuzdan`, `/admin`, `/dashboard`, `/junior/checkout` vb. (`app/robots.ts:10,24-33`).
- Cloudflare içerik sinyali `ai-train=no`; GPTBot, ClaudeBot, CCBot, Google-Extended gibi eğitim botlarına `Disallow: /`. Olumlu.
- `User-agent: *` grubu iki kez yazılıyor (Cloudflare bloğu ve uygulama). RFC 9309 gereği birleştirilir; zararsız.

### 3.2 sitemap.xml
- 68 URL, tamamı 200. İçerik: 30 sözlük terimi ve index, 15 rehber yazısı ve index, 20 ürün, yasal ve kurumsal sayfa, ana sayfa.
- Tüm `lastmod` değerleri aynı: `2026-12-23T00:00:00.000Z` (68/68). Kaynak: `lib/copy/seo.ts:85` (`SITE_CONTENT_REVISED_AT`), `app/sitemap.ts:82-83`. Sayfa bazlı gerçek değişiklik tarihi yok (F-18).
- Sitemap `force-dynamic` ile çalışıyor ve DB sorguları yapıyor (`app/sitemap.ts:59-62, 68-77`). DB hatasında statik listeye düşüyor (`:113-115`): dayanıklı, ama her crawl'da DB sorgusu.

**[ORTA] F-07 — Sitemap'te olup `noindex` işaretli 7 URL**
- Canlı robots meta `noindex, follow`: `/career/vitrin`, `/legal`, `/legal/gizlilik`, `/legal/cerez`, `/legal/iade`, `/legal/mesafeli-satis`, `/legal/kullanim`.
- Kaynak: `app/(public)/legal/[slug]/page.tsx:50` ve `app/(public)/legal/page.tsx:22` (`robots: { index: false, follow: true }`); `app/(public)/career/vitrin/page.tsx:55` (koşullu `indexable`).
- Sitemap girişi: `app/sitemap.ts:44-48` (`SITEMAP_STATIC_PATHS` + `LEGAL_SITE_PATHS`) bu URL'leri koşulsuz ekliyor.
- **Etki:** Arama motoruna çelişkili sinyal (sitemap "tara", sayfa "indeksleme"); tarama bütçesi israfı ve yasal sayfaların güven sorgularında görünmemesi.
- **Tedavi:** Tek politika belirlenmeli: ya yasal sayfalar indekslenebilir yapılır ya da sitemap'ten çıkarılır.

### 3.3 Sayfa meta etiketleri (68 URL, canlı HTML)
- Tüm sayfalarda tek `<h1>` (68/68).
- Başlık tekrarı yok (`uniq -d` boş).
- Canonical: 67/68 sitemap URL'siyle eşleşiyor. Kök sayfada canonical `https://yetkin.ai` (eğik çizgisiz), sitemap `https://yetkin.ai/` (eğik çizgili); `og:url` de eğik çizgisiz (F-18).
- Başlık uzunluğu (kod noktası): 10/68 başlık 60 karakteri aşıyor; en uzunu `/legal` (70): "Yasal metinler — KVKK, mesafeli satış ve kullanım şartları · yetkin.ai".
- Açıklama uzunluğu: `/sozluk/baraj` (69), `/sozluk/liyakat-karnesi` (65), `/sozluk/liyakat-pasaportu` (68). 70 karakterin altında (yaklaşık ölçüm).
- Ana sayfa: title 62 karakter; meta description yaklaşık 140 karakter; `og:title`, `og:description`, `og:image` (`/opengraph-image` → 200 `image/png`), `og:image:alt` ve Twitter kartı mevcut.
- `<html lang="tr">` (`app/layout.tsx:93`).
- `keywords` meta etiketi `app/layout.tsx:33` (`SEM_LANDING_KEYWORDS`). Google yok sayar; zararsız ama gereksiz.

### 3.4 Yapılandırılmış veri
- Ana sayfada üç JSON-LD grafiği: Organization (`legalName`: "Yapınet Gayrimenkul ve E-Ticaret Limited Şirketi"), WebSite, FAQPage. Kaynak: `app/layout.tsx:98`, `app/(public)/page.tsx:196`, `lib/copy/json-ld.ts:70-101`.
- FAQ yanıtları ana sayfadaki görünür metinle eşleşiyor (canlı metin dökümü).
- Kurum adı yasal metinlerle (gizlilik, iletişim, hakkımızda) tutarlı.
- Hosted site JSON-LD'si kaçışsız (F-02).

### 3.5 Görsel alt metinleri
- Ana sayfadaki tek görselin `alt` metni dolu (`app/(public)/page.tsx:340-341`). Diğer sayfalarda sayım yapılmadı (sınır).

---

## 4. Güvenlik Analizi

### 4.1 HTTP güvenlik başlıkları (ana sayfa, canlı)

| Başlık | Değer | Durum |
|---|---|---|
| Strict-Transport-Security | `max-age=63072000; includeSubDomains; preload` | Olumlu |
| Content-Security-Policy | nonce + `strict-dynamic`; `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` | Olumlu; zayıflıklar F-11 |
| X-Frame-Options | `DENY` | Olumlu |
| X-Content-Type-Options | `nosniff` | Olumlu |
| Referrer-Policy | `strict-origin-when-cross-origin` | Olumlu |
| Permissions-Policy | `camera=(), microphone=(), geolocation=(), payment=(self "https://www.paytr.com" "https://*.paytr.com")` | Olumlu |
| Cross-Origin-Opener-Policy / Cross-Origin-Resource-Policy | yok | F-20 |
| X-Powered-By | yok (`next.config.ts:50`, `poweredByHeader: false`) | Olumlu |

**[ORTA] F-11 — CSP'de geniş izinler**
- `frame-src https://www.paytr.com https://*.paytr.com https://*.bkm.com.tr https:`: şema joker `https:` herhangi bir HTTPS çerçevesine izin veriyor.
- `style-src 'self' 'unsafe-inline'` ve `style-src-attr 'unsafe-inline'`.
- **Tedavi:** `frame-src` PayTR ve BKM köklerine daraltılmalı; stil için nonce veya hash değerlendirilmeli.

### 4.2 Gizli bilgi sızıntısı
- **İstemci paketi** (16 chunk, 1,25 MB): `service_role`, `SUPABASE_SERVICE`, `SUPABASE_JWT_SECRET`, `sk_live_`, `sk_test_`, `PAYTR_MERCHANT_KEY`, `PAYTR_MERCHANT_SALT`, AWS erişim anahtarı deseni, özel anahtar başlığı, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `INNGEST_SIGNING_KEY`, `AUTH_RESEND_API_KEY`, `GOOGLE_SERVICE_ACCOUNT`, `META_APP_SECRET`: **0 eşleşme**. JWT biçimli dize: **0** (çözümleme ile doğrulandı).
  - Kapsam notu: yalnızca ana sayfanın yüklediği chunk'lar tarandı; diğer rotaların chunk'ları tarama dışında.
- **Kaynak haritaları:** `*.js.map` → 403 (3/3 örnek). Olumlu.
- **Git geçmişi** (333 commit):
  - Hiçbir `.env` dosyası commit edilmemiş (`.env.example` hariç).
  - Anahtar desenleri (AKIA, `sk_live_`, özel anahtar başlığı) yalnızca 1 commit'te eşleşti: `a499a54204`.
  - `lib/kernel/telemetry/ga4-data-client.ts:192,200`: yalnızca doğrulama sabitleri (`"BEGIN PRIVATE KEY"` metin kontrolü). Dosyada uzun base64 dizisi yok (0).
  - Commit'in `package-lock.json` eklemelerindeki 14 uzun dizi büyük olasılıkla sha512 bütünlük hash'leri; hiçbiri hizmet hesabı olarak çözülmedi.
  - Sonuç: gerçek sır sızıntısı tespit edilmedi.
- `.env.example`: anahtar değerleri boş veya yer tutucu.

### 4.3 Yüzey ve kenar kapıları
- `/api/health` ve `/api/v1/health`: 200 JSON; `checks` alanında `db: ok` ve `supabaseAuth/inngest/payments/examSitting: configured`. **F-19.**
- CORS: `Origin: https://evil.example` ile `/api/v1/health` isteğinde `Access-Control-Allow-Origin` dönmedi (olumlu).
- Kenar kapıları (`proxy.ts`): oturum JWT doğrulama, Origin ve Sec-Fetch-Site kapısı, hız sınırı, API yetki haritası. `verify:api-auth` ve `verify:boundaries` geçti.
- Hosted iframe sandbox'ı: `allow-scripts` ve `allow-same-origin` yok (`app/(hosted)/v/[slug]/page.tsx:29,85`). Olumlu.

### 4.4 Hız sınırı
- Derleme günlüğünde (`/tmp/next-build.log`, 11–17. satırlar) `ops.rate_limit.store_not_shared`: "RATE_LIMIT_REDIS_REST_* ve KV_REST_API_* boş; sayaç süreç-içi, çok örnekte limit × örnek".
- **[ORTA] F-10:** Paylaşımlı depo yoksa sayaç her sunucusuz örnekte ayrı tutulur; etkin limit örnek sayısıyla çarpılır. Derleme ortamında değişkenler boştu; üretimde dolu olup olmadığı doğrulanamadı.

### 4.5 Bağımlılık zafiyetleri (npm audit)

| Kapsam | Toplam | Kritik | Yüksek | Orta |
|---|---|---|---|---|
| Üretim ağacı (`--omit=dev`) | 19 | 2 | 13 | 4 |
| Tam ağaç | 33 | 5 | 16 | 12 |

Bağımlılık sayıları: üretim 406, geliştirme 465, isteğe bağlı 143, toplam 910.

**Doğrudan bağımlılıklar ve kurulu sürümler (`npm ls`):** `next@16.3.1` (`package.json`: `^16.3.0`), `zod@4.4.3` (`^4.4.3`), `prisma@7.9.1` (`^7.8.0`, devDependencies), `inngest@4.18.1` (`^4.11.0`).

**[KRİTİK] F-01 — Next.js 16.3.1: kritik güvenlik açıkları**

| GHSA | Seviye | Açıklama | Etkilenen aralık |
|---|---|---|---|
| GHSA-p293-qw3h-jr36 | Kritik | Kimlik doğrulamasız RCE (Windows'ta barındırılan sunucular) | ≥16.0.0 <16.3.3 |
| GHSA-2xp9-vwfh-vxw4 | Kritik | Image Optimization API'de AVIF dosyalarıyla kimlik doğrulamasız RCE | ≥16.0.0 <16.3.3 |
| GHSA-vcvr-r3jv-pc5j | Kritik | `next/og` ImageResponse içinde RCE | ≥16.2.0 <16.3.6 |
| GHSA-3w37-wq28-93x7 | Orta | Bekleyen `use cache` doldurması Draft Mode içeriğini sızdırabilir | ≥16.3.0 <16.3.8 |

- **Kullanım yüzeyi:** `next.config.ts:88-92` içinde `images.formats` `image/avif` içeriyor. `ImageResponse` kullanan üç yol var: `app/opengraph-image.tsx`, `app/junior/opengraph-image.tsx` ve `app/(public)/vize/[id]/opengraph-image.tsx` (ikincisi URL'deki `id` ile parametrik).
- **Dağıtım notu:** İlk kayıt Windows barındırmaya özgü. Üretim Vercel (Linux, `vercel.json` `regions: fra1`) için doğrudan geçerli görünmüyor. AVIF ve `next/og` kayıtları ise bu projedeki yüzeylere karşılık geliyor. Canlıdaki sürüm dışarıdan doğrulanamadı; repodaki kilit sürümü etkilenen aralıkta.
- **Tedavi:** `next` ≥ 16.3.8'e yükseltilmeli (listelenen tüm aralıkları kapatır). Ardından `npm audit`, `next build`, `opengraph-image` ve AVIF yollarının yeniden testi yapılmalı.

**[YÜKSEK] F-03 — Doğrudan bağımlılıklar: zod, prisma, inngest**
- **zod 4.4.3:** GHSA-mrhx-c7xc-m3w5 (yüksek). Büyük kısıtlı koleksiyonları doğrularken bellek tükenmesi; aralık <4.6.6. **Tedavi:** `zod` ≥ 4.6.6 (`^4.4.3` ile uyumlu, major değişim yok).
- **prisma 7.9.1:** yüksek; aralık 6.13.0-dev.1 – 7.10.0. Zafiyet `@prisma/config` (yüksek) ve `mysql2` (yüksek) üzerinden. **Tedavi:** `prisma` ve `@prisma/config` en az 7.10.1'e güncellenmeli (npm düzeltme öneriyor).
- **inngest 4.18.1:** yüksek; zincirde `zod`'a bağlı (`via: ["zod"]`). npm'in önerdiği `inngest@0.3.0` (major geri sürüm) uygulanmamalı; zod yükseltmesi zinciri kapatır.

**[YÜKSEK] F-04 — Üretim ağacında geçişli yüksek ve kritik zafiyetler**
- **Kritik:** `cross-spawn` 7.0.0–7.1.0 (GHSA-ghv9-86vm-4v8m; Windows'ta batch dosyası komut enjeksiyonu). Linux üretimde dolaylı; geliştirici makinesi ve Windows sunucular için doğrudan.
- **Yüksek:** `@grpc/grpc-js` (GHSA-m9gg-hp2v-232j, sertifika yetkilendirmesi; `@google-analytics/data` üzerinden), `sharp` (libheif ve librsvg CVE'leri; görüntü işleme), `ws` (sınırsız pong DoS), `fast-uri` (ana makine karışıklığı), `mysql2` (kimlik düşürme), `systeminformation` (sembolik bağ ile dosya ifşası), `effect` (ReDoS), `deepmerge-ts` (yığın tükenmesi), `source-map-js` (olay döngüsü DoS).
- **Orta:** `semver` (ReDoS), `protobufjs`, OpenTelemetry enstrümantasyon paketleri.
- **Tedavi:** Düzeltme sürümleri bilinçli seçilerek uygulanmalı; major sürüm gerektirenler ayrı iş olarak planlanmalı.

**[DÜŞÜK] F-21 — Geliştirme bağımlılıkları (üretimde yok):** `vite`, `vitest`, `tinypool` (kritik); `happy-dom`, `js-yaml`, `brace-expansion` (yüksek). Üretim paketine girmiyor; geliştirme sunucusu ve CI yüzeyi için güncellenmeli.

---

## 5. Kullanıcı Gözüyle UX, Dağınıklık ve Dil Kullanımı

### 5.1 İlk beş saniye
- Ana sayfa H1: "Pazaryeri siparişini ve kârını tek panelden yönet." Alt metin: "Trendyol, Hepsiburada, Amazon TR ve N11 siparişlerini ve stoklarını tek panelden yönet…". Değer önerisi pazaryeri satıcısı için net.
- Ancak sayfa dört ürün satıyor: Yetkin Commerce, AI Tezgâh, YetkinHibe, YetkinCV ("Dört ürün, siparişten kanıta tek hesap"). **[ORTA] F-09.**

### 5.2 Yatay taşma ve responsive (390×844 mobil)

**[YÜKSEK] F-05 — Mobil fiyatlandırma sayfasında yatay taşma**
- `/fiyatlandirma` mobil görünümde `scrollWidth` 700 px, `clientWidth` 390 px: taşma **310 px**. 101 öğe görünüm dışına uzanıyor.
- **Neden:** Karşılaştırma tablosu `app/(public)/fiyatlandirma/page.tsx:916-917` içinde `overflow-x-auto` sarmalayıcıya sahip; tablo `min-w-[46rem]` (736 px). Ancak üst kapsayıcılarda (ölçülen `DIV` sağ kenarı 700 px) genişliği sınırlayan `min-w-0` veya `max-w-full` yok; sarmalayıcı kaydırma yerine sayfayı genişletiyor.
- **Ölçüm:** `report.json` → `mobile /fiyatlandirma` (`wideSample`: TABLE right=761, THEAD ve TR right=761).
- Diğer mobil sayfalarda yatay taşma 0 (bir dekoratif öğe kırpılıyor).
- **Tedavi:** Tablo kapsayıcısının ata öğelerine `min-w-0` / `max-w-full` eklenmeli; mobilde karşılaştırma kart görünümüne dönüştürülmeli.

**[ORTA] F-14 — Dokunma hedefleri 24 px altında; büyük harfli küçük etiketler**
- Ana sayfa masaüstü: 13 öğe; mobil: 15 öğe 24×24 px altında. Örnekler (`report.json` `smallSample`): "Pazaryerlerimi yönet" 145×21, "Ürünümü Satışa Hazırla" 166×21, "Hibe Uygunluğumu Kontrol Et" 214×21, "Ücretsiz dene" 83×20.
- 10–11 px büyük harfli etiketler: "YETKİN COMMERCE · İLK 30 GÜN ÜCRETSİZ" (10 px), "GÜVEN VE ŞEFFAFLIK" ve "PAZARYERİ KANALLARI" (11 px). Okunabilirliği düşürüyor.
- **Tedavi:** Bağlantılara dikey dolgu ile en az 24×24 px hedef; etiketler en az 12 px.

### 5.3 Çerez banner'ı

**[ORTA] F-13 — Çerez tercihinde görsel asimetri ve mobilde yoğun kaplama**
- Düğmeler (`lib/copy/legal-launch.ts:129-130`): "Analitik Çerezleri Kabul Et" dolu mavi gradyan, beyaz yazı; "Sadece Zorunlu" açık gri, koyu yazı. Yazı boyutu 12 px (`cookieBtns` ölçümü).
- Mobil: sabit banner `top 667 px`, `height 177 px`; ekranın alt %21'ini kaplıyor (844 px viewport). Masaüstünde 73 px.
- İki seçenek de tek tıkla verilebiliyor; bu hukuki açıdan değerlendirilmeli. Teknik olarak görsel ağırlık reddetme seçeneğini zayıflatıyor (karanlık örüntü riski).
- **Tedavi:** İki düğmeye eşit boyut ve stil verilmeli; mobilde banner daha küçük olmalı.

### 5.4 Dil ve metin
Metin dökümleri (19 sayfa, masaüstü `innerText`) incelendi.

- **Marka yazımı:** Görünür metinde "Tezgâh" tutarlı (ASCII "Tezgah": 0 eşleşme). URL'ler ASCII (`/tezgah`); bilinçli, sorun değil.
- **İngilizce sızıntısı:** dashboard, login, logout, submit, feature, pricing, free, demo, coming soon, get started: 0 eşleşme. Olumlu.
- **Hitap:** Ürün metinleri "sen" ekseninde (`verify:sen-axis` geçti, 1068 dosya). Yasal metinlerde "-nız" ekli ifadeler var (ör. "Kredi kartı numaranız", `lib/copy/legal-launch.ts:243`). Yasal dil için bilinçli bir ayrım olabilir; tutarlılık kararı gerekiyor.
- **Belirsiz veya yapay ifadeler (ana sayfa):**
  - "Yerli altyapı — TRY, KDV ve Türkiye pazaryeri diliyle çalışır." ("pazaryeri diliyle" yapay; "yerli altyapı" ne anlama geldiği belirsiz).
  - "Sonuç açık çağrılarla kural tabanlı eşlemeden gelir." (teknik jargon).
  - "tahmini katkı kârını ve başabaş fiyatını" (muhasebe terimi, açıklama yok).
  - "Sitenin SEO, ikna ve dönüşüm karnesini ölç" ("ikna karnesi" doğal değil).
- **Tekrar:** Pazaryeri adları (Trendyol, Hepsiburada, Amazon TR, N11) ana sayfada en az 5 yerde; "PayTR 3D Secure" 2 kez; "Yerli altyapı" 2 kez; "tarama ücretsizdir" en az 2 kez. Kaynaklar: `lib/copy/sen-voice/public.ts:53-93, 151-201` ve `components/public/home-social-proof-strip.tsx:33-82, 127-141` (güven rozetleri, ticari güven satırları ve yedek kanıt satırları aynı konuları tekrarlıyor). **[ORTA] F-09.**
- **Tedavi:** Tekrarlar tek bir güven bloğunda birleştirilmeli; jargon açıklayıcı dille değiştirilmeli; "Türkiye pazaryeri diliyle" gibi ifadeler kaldırılmalı.

### 5.5 Konsol ve istemci hataları

**[ORTA] F-08 — Yasal ve iletişim sayfalarında Cloudflare e-posta betiği CSP tarafından engelleniyor; React #418**
- **Etkilenen sayfalar** (masaüstü ve mobil): `/iletisim`, `/legal`, `/legal/gizlilik`, `/legal/cerez`, `/legal/iade`, `/legal/kullanim`, `/legal/mesafeli-satis`. `/hakkimizda` yalnızca CSP ihlali gösteriyor.
- **Konsol:** CSP ihlali: `https://yetkin.ai/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js` engellendi (istek kaydı: `csp`). React "Minified error #418" (hidrasyon uyuşmazlığı).
- **Neden:** Cloudflare Email Address Obfuscation e-postaları işaretleyip `email-decode.min.js` enjekte ediyor; uygulamanın nonce CSP'si bu betiği engelliyor. Uygulama durumu biliyor (`components/legal/obfuscated-email.tsx:1-6`: "Nonce CSP bu script'i keser; kenar HTML'i React ağacından saptırır (#418)"; ayrıca `lib/copy/json-ld.ts:61-62` ve `lib/kernel/security/edge-guard.ts:387`), ancak hata canlıda sürüyor.
- **Etki:** Metin sunucu tarafında görünür kalıyor (dökümde `destek@yetkin.ai` okundu). Ancak hidrasyon hatası etkileşimli bileşenlerin yeniden kurulmasına yol açabilir. Yasal sayfalardaki konsol hatası güveni zayıflatır.
- **Tedavi:** Cloudflare panelinde Email Address Obfuscation kapatılmalı; uygulama kendi koruma mekanizmasını kullanmaya devam etmeli (çift mekanizma gereksiz). Ardından `/iletisim` ve yasal sayfalar yeniden ölçülmeli.

**[DÜŞÜK] F-23:** Tüm sayfalarda iki adet "Deprecated API for given entry type" uyarısı. Kaynağı ayrıştırılmadı; üçüncü taraf betiği veya PerformanceObserver kullanımı olası.

---

## 6. Ticari Mantık, Değer Önerisi ve İlk Müşteri Kazanımı (CRO)

### 6.1 Huni akışı
Landing → değer önerisi → güven → fiyatlandırma → CTA.

1. **Birincil CTA:** "30 gün denemeyi incele" → `/e-ticaret#eticaret-planlar` (`lib/copy/sen-voice/public.ts:66-67`).
2. **İkincil CTA:** "Nasıl çalışır?" → `/rehber` (`public.ts:68-69`). Rehber sayfası bir **indeks** (15 yazılık liste); adım adım gösterim (video, demo, ekran görüntüsü) yok. **[ORTA] F-15.**
3. **Kayıtsız giriş:** "Kayıt olmadan hemen dene: Ücretsiz Pazaryeri Kâr Hesaplama" (`public.ts:27-28, 161-164`). Olumlu: kayıt sürtünmesi olmadan değer gösteriyor.
4. **Üç adım:** "Ücretsiz dene → Sonucu gör → Paket seç" (`public.ts:126-127`). Akışın doğru anlatımı.
5. **Pilot:** "Başvuru formunu aç" ve WhatsApp `0551 675 16 74` (ana sayfa ve iletişim).

### 6.2 Fiyatlandırma netliği (canlı `/fiyatlandirma` ve `/e-ticaret` metinleri)
- Aylık planlar: ₺1.990 / Ay, ₺3.990 / Ay, ₺7.990 / Ay. "30 gün sonra ₺1.990 / Ay otomatik yenilenir" (yenileme açıkça yazılı).
- "İlk 30 gün ücretsiz · ₺1 kart doğrulama (TCKN/VKN) · tek tıkla iptal"; "KDV dahil · Fatura tahsilatta".
- Tek seferlik: ₺590 / 30 Günlük Erişim Paketi.
- **Olumlu:** Deneme, doğrulama bedeli, yenileme tutarı ve iptal koşulu aynı yerde ve açık.
- **Doğrulama notu:** "tek tıkla iptal" iddiası kodda karşılık buluyor (`lib/pricing/trial-copy.ts:69-71`: "Dönem sonu iptali tek tıkla mağaza panelinden yapılır; erken iptal cezası yok."; `lib/commerce/cockpit-load.ts:382`: `cancelAtPeriodEnd`). Canlı iptal akışı test edilmedi.

### 6.3 Güven unsurları
- **Olumlu:** Tam tüzel kimlik ve iletişim bilgisi iletişim, hakkımızda ve gizlilik sayfalarında tutarlı: Yapınet Gayrimenkul ve E-Ticaret Limited Şirketi, VKN 9370683361 (Akhisar V.D.), MERSİS 937068336100017, adres, `destek@yetkin.ai`, WhatsApp. Yasal set: KVKK ve gizlilik, çerez, iade, mesafeli satış ön bilgilendirme ve sözleşme, kullanım şartları. Ödeme sağlayıcısı PayTR ve "kart numarası platformda saklanmaz" beyanı; e-Arşiv fatura.
- **Eksik: gerçek müşteri kanıtı (F-06).** Ana sayfada müşteri yorumu, logo, vaka çalışması veya ölçülmüş kullanıcı sayısı yok. Sosyal kanıt şeridi `HOME_PROOF_MIN_COUNT = 10` eşiğinin altında kalıp ürün iddialarını içeren yedek satırları gösteriyor (`lib/pricing/home-social-proof.ts:47`; `components/public/home-social-proof-strip.tsx:127-141`). Uydurma sayılardan kaçınmak açısından doğru bir tasarım; ancak satın alma kararı için gerçek kanıt boşluğu bırakıyor.
- **Kıtlık iddiası (F-16):** "Pilot kontenjanı sınırlı." Kontenjan sayısı veya kalan sayı gösterilmiyor.

### 6.4 Değer önerisi ve odak
- Birincil ürün (Commerce) hero bölümünde; diğer üç ürün eşit ağırlıkta yan sırada. Kullanıcı "hangi ürün benim için?" sorusunu üç ayrı yoldan (hızlı giriş, ürün kartları, SSS) yanıtlamak zorunda. **[ORTA] F-09.**

### 6.5 Yasal sayfalar
- Yasal sayfalar canlıda 200 döndürüyor ve sitemap'te yer alıyor. Ancak 7 yasal ve kurumsal sayfa `noindex` taşıyor (F-07) ve iletişim/yasal sayfalar konsol hatası üretiyor (F-08).

---

## 7. Özet Aksiyon Tablosu

| ID | Kategori | Öncelik | Konum (Dosya/URL) | Kısa Sorun Tanımı | Önerilen Tedavi Yaklaşımı |
|---|---|---|---|---|---|
| F-01 | Güvenlik / Bağımlılık | [KRİTİK] | `package.json` (`next ^16.3.0`), kilit 16.3.1; `next.config.ts:88-92`; `app/opengraph-image.tsx`; `app/(public)/vize/[id]/opengraph-image.tsx` | Next 16.3.1: 3 kritik RCE kaydı + 1 orta GHSA | `next` ≥16.3.8; yeniden build, `npm audit`; OG ve AVIF yollarını test et |
| F-02 | Güvenlik / HTML enjeksiyonu | [YÜKSEK] | `app/(hosted)/v/[slug]/page.tsx:81`; `lib/tezgah/hosting/json-ld.ts:12-31`; `lib/tezgah/hosting/site-meta.ts:8-14` | `site_meta` kaçışsız JSON-LD'de basılıyor; HTML enjeksiyonu riski | `serializeJsonLd` kullan (`lib/copy/json-ld.ts:57-60`); `site_meta`'ya `<`/`>` kısıtı; regresyon testi |
| F-03 | Güvenlik / Bağımlılık | [YÜKSEK] | `package.json` (zod `^4.4.3`, prisma `^7.8.0`, inngest `^4.11.0`) | zod <4.6.6 bellek tükenmesi; prisma / @prisma/config ≤7.10.0; inngest zod'a bağlı | `zod` ≥4.6.6; `prisma` ve `@prisma/config` güncelle; npm'in `inngest@0.3.0` önerisini uygulama |
| F-04 | Güvenlik / Geçişli bağımlılık | [YÜKSEK] | `npm audit --omit=dev`: cross-spawn (kritik), @grpc/grpc-js, sharp, ws, fast-uri, mysql2, systeminformation, effect, deepmerge-ts, source-map-js | Üretim ağacında 13 yüksek, 2 kritik (çoğu geçişli) | Düzeltme sürümlerine bilinçli yükseltme; major gerektirenleri ayrı iş; Windows'a özgü cross-spawn'ı geliştirici makinesinde kapat |
| F-05 | UX / Responsive | [YÜKSEK] | `app/(public)/fiyatlandirma/page.tsx:916-917` | Mobil 390 px'te sayfa 310 px yatay taşıyor; karşılaştırma tablosu ekran dışında | Üst kapsayıcılara `min-w-0` / `max-w-full`; mobilde kart görünümü |
| F-06 | CRO / Güven | [YÜKSEK] | `components/public/home-social-proof-strip.tsx:84-143`; `lib/pricing/home-social-proof.ts:47,151-160` | Ana sayfada gerçek müşteri kanıtı yok; sayaçlar eşik altında; yalnızca ürün iddiaları | 2–3 doğrulanabilir referans veya vaka; kanıt gelene kadar dürüst "pilot" etiketi |
| F-07 | SEO | [ORTA] | `app/sitemap.ts:44-48`; `app/(public)/legal/[slug]/page.tsx:50`; `app/(public)/legal/page.tsx:22`; `app/(public)/career/vitrin/page.tsx:55` | Sitemap'te olup `noindex` işaretli 7 URL | Tek politika: ya indekslenebilir yap ya sitemap'ten çıkar |
| F-08 | Teknik / Hidrasyon | [ORTA] | `components/legal/obfuscated-email.tsx`; `lib/kernel/security/edge-guard.ts:387`; `proxy.ts` CSP; `/iletisim`, `/legal*` | Cloudflare email-decode betiği CSP ile engelli; React #418 | Cloudflare'de Email Address Obfuscation kapat; tek koruma mekanizması; yeniden ölçüm |
| F-09 | UX / CRO / İçerik | [ORTA] | `lib/copy/sen-voice/public.ts:53,93,151-201`; `components/public/home-social-proof-strip.tsx:33-82,127-141` | H1 pazaryeri odaklı, sayfa 4 ürün satıyor; pazaryeri adları ≥5 kez, "PayTR 3D Secure" 2 kez; jargon | H1'i birincil ürünle hizala; tekrarları tek güven bloğunda birleştir; jargonu sadeleştir |
| F-10 | Güvenlik / Hız sınırı | [ORTA] | Derleme günlüğü `ops.rate_limit.store_not_shared`; `proxy.ts` (`applyHttpRateLimit`) | Paylaşımlı depo değişkenleri boş olduğunda sayaç süreç-içi; etkin limit örnek sayısıyla çarpılıyor | Üretimde `RATE_LIMIT_REDIS_REST_*` / `KV_REST_API_*` dolu mu doğrula; değilse paylaşımlı depo ekle |
| F-11 | Güvenlik / CSP | [ORTA] | Canlı CSP: `frame-src … https:`, `style-src 'unsafe-inline'` | Şema joker `frame-src`; satır içi stile izin | `frame-src`'yi PayTR/BKM köklerine daralt; stil için nonce veya hash değerlendir |
| F-12 | Performans | [ORTA] | `app/layout.tsx:79-82` (`connection()`); canlı `Cache-Control: no-store` | Kamu HTML'i istek başına render ediliyor; kenar önbelleği yok; TTFB | Pazarlama sayfaları için kısmi veya statik önbellek; nonce gerektirmeyen kamu kabuğu değerlendirmesi |
| F-13 | UX / Yasal-KVKK | [ORTA] | `lib/copy/legal-launch.ts:129-130`; çerez banner'ı (mobil `top 667`, `height 177`) | Kabul düğmesi baskın; reddetme zayıf; mobilde banner ekranın %21'ini kaplıyor | İki düğmeye eşit stil; mobilde daha küçük banner; hukuki değerlendirme |
| F-14 | Erişilebilirlik | [ORTA] | Ana sayfa bağlantı kümeleri (`smallSample`); 10–11 px büyük harf etiketler | 13 (masaüstü) / 15 (mobil) dokunma hedefi 24 px altında | Bağlantılara 24×24 px dokunma alanı; etiket boyutunu en az 12 px yap |
| F-15 | CRO | [ORTA] | `lib/copy/sen-voice/public.ts:68-69` | "Nasıl çalışır?" indeks sayfasına gidiyor; gösterim yok | Kısa demo veya adım görseli; doğrudan kurulum akışı |
| F-16 | CRO / Güven | [ORTA] | Ana sayfa: "Pilot kontenjanı sınırlı." (`components/pricing/pilot-banner`) | Kıtlık iddiası sayısal değil, doğrulanamıyor | Kalan kontenjanı gerçek veriyle göster veya ifadeyi kaldır |
| F-17 | Süreç / Çalışma ağacı | [ORTA] | `git status`: `docs/` altında 41 izli rapor commit edilmeden silinmiş | Önceki raporların kayıp riski | Kullanıcı kararı: `git checkout -- docs/` ile geri al, ya da bilinçli sil ve commit et |
| F-18 | SEO / Teknik | [DÜŞÜK] | `lib/copy/seo.ts:85`; `app/sitemap.ts:82-83`; kök canonical; başlık ve açıklama uzunlukları | Tüm `lastmod` sabit; kök canonical eğik çizgisiz, sitemap eğik çizgili; 10/68 başlık >60; 3 açıklama <70 | Sayfa bazlı gerçek `lastmod`; canonical–sitemap normalizasyonu; başlık kısaltma |
| F-19 | Güvenlik / Bilgi ifşası | [DÜŞÜK] | Canlı `/api/health`, `/api/v1/health` | Herkese açık hazır olma çıktısı iç bağımlılık durumlarını gösteriyor | Ayrıntıyı yetkisiz isteklerde gizle; yalnızca `status` döndür |
| F-20 | Güvenlik / Başlıklar | [DÜŞÜK] | Canlı yanıt başlıkları | COOP ve CORP başlıkları yok | `Cross-Origin-Opener-Policy: same-origin-allow-popups`; CORP için uyumluluk testi |
| F-21 | Güvenlik / Geliştirme zinciri | [DÜŞÜK] | `npm audit` (tam): vite, vitest, tinypool (kritik); happy-dom, js-yaml, brace-expansion (yüksek) | Üretimde yok; geliştirme sunucusu ve CI yüzeyi | Dev bağımlılıklarını güncelle; CI'da izole çalıştır |
| F-22 | Hijyen | [DÜŞÜK] | Kök dizin `nul` dosyası | Windows aygıt adı artefaktı; izlenmiyor (`.gitignore:6`) | Tek seferlik elle temizlik (uzun yol öneki gerekebilir) |
| F-23 | Konsol | [DÜŞÜK] | Tüm sayfalar: "Deprecated API for given entry type" | Kaynağı ayrıştırılmadı; geliştirici gürültüsü | Üçüncü taraf betiklerini (Cloudflare Insights) ve PerformanceObserver girişlerini incele |
| F-24 | Performans / JS tabanı | [ORTA] | Canlı ana sayfa: 29 `script[src]`, 223 KB JS aktarımı, en büyük chunk 228 KB çözülmüş | Landing sayfası için yüksek JS tabanı; FCP 1,14 sn | Client bileşen sınırlarını gözden geçir; ana sayfada kullanılmayan istemci kodunu ayır |

---

## Ek A — Doğrulama Kapıları ve Sonuçları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | Çıkış 0 |
| `npx vitest run` | 499 dosya, 3243 test: hepsi geçti (çıkış 0; süre 383,87 sn) |
| `npm run verify:api-auth -- --check` | OK: 227 route |
| `npm run verify:boundaries` | OK |
| `npm run verify:sen-axis` | OK: 1068 dosya |
| `npm run verify:copy-tone` | OK: 600 dosya, 0 hata |
| `npx next build` | Çıkış 0 (ikinci denemede; ilk deneme ENOENT ile düştü) |
| `npm audit --omit=dev` | 19 (2 kritik, 13 yüksek, 4 orta) |
| `npm audit` (tam) | 33 (5 kritik, 16 yüksek, 12 orta) |
| Derleme öncesi ve sonrası `git status` | Aynı. `tsconfig.json`, `next-env.d.ts`, `AGENTS.md` değişmedi |
| `npm run lint` | Çalıştırılmadı |

Yerel derleme ve test çıktıları (`.next/`, `tsconfig.tsbuildinfo`) git tarafından yok sayılan artefaktlardır.

---

## Ek B — Olumlu Bulgular (korunmalı)

- Nonce tabanlı CSP ve `strict-dynamic`; HSTS preload; `nosniff`; `X-Frame-Options: DENY`; kısıtlayıcı Permissions-Policy; `X-Powered-By` yok.
- İstemci paketinde gizli anahtar deseni ve JWT yok; kaynak haritaları 403.
- `.env` dosyaları git geçmişinde yok.
- 227 API route'u yetki haritasında sınıflandırılmış (`verify:api-auth`); sınır kapıları geçiyor.
- Sahte sayaç yok: eşik altı sayaçlar gösterilmiyor.
- Tam tüzel kimlik ve eksiksiz yasal sayfa seti (KVKK, iade, mesafeli satış, çerez, kullanım).
- Fiyat ve yenileme koşulları açıkça yazılmış.
- Statik varlıklar `immutable` önbellek; sitemap 68/68 URL 200; yönlendirmeler tek hop.
- robots.txt: AI eğitim botları engelli.
- Hosted iframe sandbox'ı: script yok, same-origin yok.
- Dil: İngilizce UI sızıntısı yok; "Tezgâh" yazımı tutarlı.
- Kod yorumları bilinen riskleri (Cloudflare e-posta koruması, #418, kenar CSP'si) açıkça belgeliyor.

---

## Ek C — Açık Konular ve Kanıt Dosyaları

**Açık konular (doğrulanamadı)**
- LCP ölçülemedi.
- Hosted site enjeksiyonu (F-02) canlıda test edilmedi; hosted yol için canlı CSP doğrulanmadı.
- Canlı Next.js sürümü ve üretim rate-limit ortam değişkenleri dışarıdan doğrulanamadı (F-01, F-10).
- Kimlikli akışlar (kayıt, ödeme, panel, iptal) test edilmedi.
- Alt metinler yalnızca ana sayfada denetlendi.
- `npm run lint` çalıştırılmadı.

**Kanıt dosyaları (repo dışı, `%TEMP%\yetkin-audit\`)**
- `report.json`: 42 ölçüm (21 sayfa × 2 görünüm).
- `text-*.txt`: 19 sayfanın masaüstü metin dökümü.
- `desktop-home-fold.png`, `mobile-home-fold.png`: ilk ekran görüntüleri.
- `pw-run.log`: tarayıcı denetimi çıktısı.

**Kanıt dosyaları (`/tmp` = Git Bash `%TEMP%`)**
- `seo.tsv` (68 URL meta tablosu), `links-status.txt` (114 bağlantı), `audit-prod.json`, `audit-all.json`, `next-build.log`, `tsc.log`, `vitest.log`, `chunks/` (16 chunk).
