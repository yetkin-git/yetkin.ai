# GENEL TEDAVİ RAPORU A — Paket A (Güvenlik, Mobil Kırılma, SEO ve UX)

- **Tarih:** 2026-12-26
- **Kaynak:** `docs/GENEL_TESPIT_RAPORU.md`
- **Kapsam:** F-01, F-02, F-03, F-05, F-07, F-11, F-13, F-14, F-18. Kapsam dışı dosyalara ve `docs/` altındaki silinmiş eski raporlara (F-17) dokunulmadı.
- **Ortam:** Windows, Node 26.10.0, Next.js 16.4.5 üretim derlemesi, Playwright + Microsoft Edge (`channel: msedge`), mobil görünüm 390×844 ve 360 px, masaüstü 1440×900. Ölçümler yerel `next start` (port 3100) üzerinde alındı; işlem sonunda sunucu kapatıldı.

---

## 1. Yönetici özeti

| ID | Bulgu | Durum | Kanıt |
|---|---|---|---|
| F-01 | Next.js kritik RCE açıkları | **Kapatıldı** (16.3.1 → 16.4.5) | `npm audit`: `next` kritik kaydı kalktı |
| F-03 | zod / prisma / inngest yüksek açıkları | **Kısmen kapatıldı; kalanlar kullanıcı kararıyla kabul edildi** | zod 4.6.6, prisma 7.10.1; kalan açıklar §2.3 |
| F-02 | Hosted JSON-LD HTML enjeksiyonu | **Kapatıldı** | `serializeJsonLd` + `site_meta` temizliği; 3 regresyon testi |
| F-05 | `/fiyatlandirma` mobil yatay taşma | **Kapatıldı** | 390 px: `scrollWidth` 700 → 390 (= `clientWidth`) |
| F-07 | Sitemap'te `noindex` URL'ler | **Kapatıldı** | Sitemap 68 → 61 URL; `noindex` URL sayısı 7 → 0 |
| F-11 | CSP `frame-src` geniş `https:` | **Değiştirilmedi** (kullanıcı kararı: kabul edilen risk) | §3.4 |
| F-13 | Çerez banner dengesi ve mobil yükseklik | **Kapatıldı** | Mobil 177 px (%21) → 123 px (%14,6); düğmeler eşit |
| F-14 | Dokunma hedefleri ve küçük etiketler | **Kapatıldı** (ana sayfa) | Küçük hedef 15/13 → 0; 12 px altı büyük harf 20/20 → 0 |
| F-18 | Canonical tutarlılığı ve başlık uzunlukları | **Kısmen kapatıldı** | Canonical/`og:url` = sitemap; 60+ başlık 10 → 3 (kalanlar H1 kaynaklı, §3.7) |

---

## 2. Bağımlılık güncellemeleri (F-01, F-03)

### 2.1 Sürümler

| Paket | Önce | Sonra | Gerekçe |
|---|---|---|---|
| `next` | 16.3.1 | **16.4.5** (`^16.4.5`) | Görevdeki en düşük 16.3.8 yetersizdi: `GHSA-2464-fhr4-w9xw` (kritik, SVG Image Optimization RCE) ve `GHSA-673q-mjm6-r5xr` (kritik, `use cache` RCE) `16.0.0 – 16.4.4` aralığını kapsıyor. 16.4.5 en düşük düzeltme sürümü; yayın tarihi 2026-11-03 (7 gün eşiğinin üzerinde). 16.5.3 (2026-12-17) de mevcut ama gereksiz geniş bir geçiş olurdu. |
| `zod` | 4.4.3 | **4.6.6** (`^4.6.6`) | Kök zod artık açıktan etkilenmiyor. |
| `prisma` (dev) | 7.9.1 | **7.10.1** (`^7.10.1`) | Görevdeki minimum sürüm. Açıkları kapatmadı (§2.3). |
| `@prisma/client`, `@prisma/adapter-pg` | 7.9.1 | 7.9.1 (değişmedi) | CLI 7.10.1 ile sürüm farkı var; `generate`, derleme ve testlerde uyumsuzluk gözlenmedi. Hizalama yapılmadı. |
| `inngest` | 4.18.1 | 4.18.1 (değişmedi) | En yeni 4.28.1 de `zod ^3.25.0` bağlıyor (§2.3). |

`npm audit fix --force` kullanılmadı; `inngest@0.3.0` (major geri sürüm) uygulanmadı.

### 2.2 `npm audit` karşılaştırması

| Kapsam | Önce | Sonra | Değişim |
|---|---|---|---|
| Üretim (`--omit=dev`) | 19 (2 kritik, 13 yüksek, 4 orta) | **15 (1 kritik, 11 yüksek, 3 orta)** | `next` kritikleri kalktı; `sharp`, `deepmerge-ts`, `semver` kalktı |
| Tam ağaç | 33 (5 kritik, 16 yüksek, 12 orta) | **30 (4 kritik, 14 yüksek, 12 orta)** | — |

### 2.3 Kalan açıklar ve kararlar

| Açık | Kapsam | Neden kapanmadı | Karar |
|---|---|---|---|
| `cross-spawn` 7.0.0–7.1.0 (kritik, üretim) | F-04 (bu pakette değil) | Geçişli bağımlılık; F-04 kapsam dışı | Açık. Ayrı iş olarak planlanmalı; `--force` kullanılmamalı. |
| `zod` `<4.6.6` (yüksek) | `inngest` içindeki iç `zod@3.25.76` | Kök zod 4.6.6 etkilenmiyor. `inngest` 4.28.1 (en yeni) de `zod ^3.25.0` bağlıyor; npm'in önerdiği `inngest@0.3.0` yasak | **Kullanıcı kararı: kabul et, raporla** |
| `prisma`, `@prisma/config`, `mysql2` (yüksek) | Geliştirme aracı ama `@prisma/client` üzerinden üretim ağacında | Açık aralığı `6.13.0-dev.1 – 7.11.0-dev.18` ve `>=8.1.0-dev.1`; tek kararlı düzeltme `prisma 8.0.1` (major) | **Kullanıcı kararı: 7.10.1'de kal, risk kabul** |
| `effect`, `fast-uri`, `ws`, `@grpc/grpc-js`, `source-map-js`, `systeminformation` (yüksek) | F-04 | Geçişli, F-04 kapsamında | Kapsam dışı |

---

## 3. Bulgu bazlı tedavi

### 3.1 F-02 — Hosted site JSON-LD enjeksiyonu

- **Kök neden:** `app/(hosted)/v/[slug]/page.tsx` JSON-LD'yi `JSON.stringify` ile basıyordu; `<` kaçışlanmıyordu. `site_meta` alanlarında karakter kısıtı yoktu.
- **Değişiklikler:**
  - `app/(hosted)/v/[slug]/page.tsx` satır 6 (import), satır 82: `serializeJsonLd(jsonLd)` (`lib/copy/json-ld.ts`, `<` → `\u003c`).
  - `lib/tezgah/hosting/site-meta.ts` satır 8–9 (yeni `plainText` yardımcısı) ve satır 12–16: `title`, `description`, `businessName`, `place`, `phone` alanları `<` ve `>` karakterlerini ayıklar. Okuma (`parseSiteMeta`) ve yayın girdisi (`publishSchema`) aynı şemayı kullanır; eski/türetilmiş değerler meta'yı düşürmez, yalnızca temizlenir.
- **Doğrulama:** yeni `tests/tezgah/hosted-site-json-ld-escape.test.ts` (3 test): `</script><script>alert(1)</script>` yükü JSON-LD çıktısında `<script`/`</script` üretmiyor; şema `<>` karakterlerini ayıklıyor; sayfa kaynağı `serializeJsonLd(jsonLd)` kullanıyor ve `JSON.stringify(jsonLd)` içermiyor. Testler geçti.
- **Bilinen sınır:** `app/api/tezgah/dukkan/site-meta/route.ts` ve `lib/tezgah/hosting/update-site-meta.ts` yazma yolu ham değeri saklıyor. Çıktı güvenli (okuma sanitize eder, JSON-LD kaçışlanır); saklama hijyeni için ayrı bir takip gerekir.

### 3.2 F-05 — `/fiyatlandirma` mobil yatay taşma

- **Kök neden (ölçümle):** Karşılaştırma tablosundaki "Kapsam içinde" işaretleri `sr-only` (`position: absolute`) bir yardımcı metin içeriyor. Üst öğe `overflow-x-auto` sarmalayıcı konumlu (`position: relative`) olmadığı için bu öğenin kapsayıcısı sarmalayıcı değil, sayfanın başlangıç kapsayıcısı oluyor; sarmalayıcının kırpması uygulanmıyor ve öğe son sütunlarda ~700 px'e uzanıyor.
- **Hipotezin test sonucu:** Görevde önerilen `min-w-0` / `max-w-full` yaklaşımı tek başına işe yaramadı (varyant: belge genişliği 700). Sarmalayıcıya `position: relative` eklenince 390 oldu. Diğer denemeler (`overflow: hidden`, `display: block` tablo, sticky hücre ve caption konumları) etkisizdi.
- **Değişiklik:** `app/(public)/fiyatlandirma/page.tsx` satır 916: `relative mt-4 overflow-x-auto ...`.
- **Doğrulama:** 390 px `scrollWidth 390 = clientWidth 390` (taban 700). 360 px: 360 = 360. Karşılaştırma tablosu sarmalayıcı içinde kaydırılabilir kalıyor. `tests/ui/pricing-proof-surface.test.ts` satır 108 yeni bağlamı kilitliyor.

### 3.3 F-07 — Sitemap ve `noindex` çelişkisi

- **Karar:** Tek politika: `noindex` olan sayfalar sitemap'ten çıkarıldı (sayfa düzeyindeki `noindex` bilinçli; `sitemapRoutePolicy` yasal sayfaları "uyum yüzeyi" olarak düşük öncelikte tutuyor). Alternatif (güven sayfalarını indekslemek) seçilmedi. `robots.txt` Allow listesi değişmedi; crawler `noindex`'i görmeye devam ediyor.
- **Değişiklikler:**
  - `lib/copy/seo.ts` satır 355: `PAGE_SEO.uzmanlar.path` (`/career/vitrin`) `SITEMAP_STATIC_PATHS`'ten çıkarıldı.
  - `app/sitemap.ts` satır 2: `LEGAL_SITE_PATHS` importu kaldırıldı; satır 44–48: `/legal` ve `LEGAL_SITE_PATHS` kaldırıldı (`/hakkimizda` ve `/iletisim` zaten `SITEMAP_STATIC_PATHS` içinde).
- **Test güncellemeleri:** `tests/copy/seo-surface.test.ts` (sitemap'te 7 URL yok; statik liste beklentisi), `tests/kernel/legal-launch-surface.test.ts` satır 409 ve 538–542, `tests/ui/home-resources-surface.test.ts` satır 173 ve 180 (`/legal` artık yok; eşik 64 → 61).
- **Doğrulama:** Sitemap 61 URL (önce 68), `noindex` URL'ler: 0 (önce 7).
- **Not:** `/career/vitrin` sayfası `!filtered && directory.status === "listed"` koşuluyla indekslenebilir hale gelebilir. Bu durumda sitemap girişi yeniden eklenmeli (takip maddesi).

### 3.4 F-11 — CSP `frame-src` geniş `https:` izni

- **Karar (kullanıcı):** **Joker kalsın.** `lib/kernel/security/edge-guard.ts` satır 97–102 yorumu, PayTR 3D Secure SMS adımından sonra iframe kaynağının bankanın sanal POS kökenine (ör. `sanalpos.kuveytturk.com.tr`) gittiğini ve bu kökenlerin sabit olmadığını belirtiyor. Joker kaldırılırsa listede olmayan bankalarda 3D Secure ekranı engellenir.
- **Değişiklik:** Yok. Beş test beklentisi (`proxy-edge`, `edge-guard`, `paytr-iframe-embed`, `write-path-edge-surface`, `kayit-alias-surface`) olduğu gibi kaldı.
- **Kayıt:** Kabul edilen risk. İleride banka ACS kökleri PayTR dokümanından çıkarılıp açık listeye geçilebilir.

### 3.5 F-13 — Çerez banner'ı

- **Kök neden:** Kabul düğmesi `primary`, reddetme `outline` varyantındaydı; düğmeler eşit boyut/genişlikte değildi (106 px ve 156 px). Mobilde metin bloğu başlık + gövde olarak yığılıyordu (177 px = ekranın %21'i).
- **Değişiklik:** `components/legal/cookie-consent-banner.tsx` (satır 32–56 arası yeniden yazıldı):
  - İki düğme de `outline` varyantı, `w-full` (mobil, 2 sütun grid) ve `sm:w-44` (masaüstü) ile aynı boyut ve ağırlık.
  - Başlık gövde metnine satır içi eklendi (`text-xs leading-normal` mobil; `sm:text-sm sm:leading-6` masaüstü); dikey boşluklar azaltıldı (`py-1.5`, `gap-1.5`).
  - Politika bağlantısı `inline-flex min-h-6 items-center` (dokunma hedefi ≥24 px).
  - `COOKIE_CONSENT_COPY.accept` ve `.necessaryOnly` anahtarları korundu (`tests/kernel/ga4-funnel.test.ts` kaynak kontrolü geçiyor).
- **Doğrulama:** Mobil 390×844: yükseklik 123 px (%14,6; taban 177 px, %21); iki düğme 175×44 px. Masaüstü 1440×900: yükseklik 73 px (değişmedi); iki düğme 176×32 px.

### 3.6 F-14 — Dokunma hedefleri ve küçük etiketler (ana sayfa)

- **Dokunma hedefleri (taban: mobil 15, masaüstü 13 öğe <24 px):** Hedef bağlantıların (`Pazaryerlerimi yönet`, `Ürünümü Satışa Hazırla`, `Hibe Uygunluğumu Kontrol Et`, `Ücretsiz dene`, ürün ve kaynak kart başlıkları, zincir CTA'ları) sınıflarına `inline-flex min-h-6 items-center` eklendi: `app/(public)/page.tsx` satır 293, 386, 470, 526.
- **Büyük harf etiketler (taban: mobil 20, masaüstü 20 öğe <12 px):** `text-[10px]`/`text-[11px]` → `text-xs` (12 px): `app/(public)/page.tsx` satır 203, 222, 261, 288, 329, 411, 448, 464, 490 (`replace_all` ile üç kicker dahil); `components/public/home-social-proof-strip.tsx` satır 11 (başlık sabiti); `components/pricing/pilot-banner.tsx` satır 29; `components/hibe/grant-eligibility-widget.tsx` satır 165; `components/legal/legal-colophon-strip.tsx` satır 21 (`yetkin.ai` kolofon bağlantısı).
- **Doğrulama:** Mobil ve masaüstü ana sayfada <24 px hedef: 0. <12 px büyük harfli metin: 0.
- **Kapsam notu:** Yalnızca büyük harfli etiketler değiştirildi. Büyük harf olmayan 11 px metin (ör. `home-social-proof-strip.tsx` satır 109) kapsam gereği olduğu gibi bırakıldı.

### 3.7 F-18 — Canonical ve başlık uzunlukları

- **Canonical (taban):** Kök sayfa `canonical` ve `og:url` = `https://yetkin.ai` (Next.js bunu eğik çizgisiz üretiyor), sitemap kökü `https://yetkin.ai/` idi.
- **Değişiklik:** `app/sitemap.ts` satır 21: `path === "/" ? CANONICAL_SITE_ORIGIN : ...`. Sitemap kökü artık canonical ile birebir aynı.
- **Doğrulama:** Kök `canonical` = `og:url` = sitemap kökü = `https://yetkin.ai`; uyuşmazlık: 0.
- **Başlık uzunlukları (taban: 10 sayfa >60 karakter; render sonrası `· yetkin.ai` eki dahil):**
  - Kısaltıldı (7 başlık, `lib/copy/seo.ts`): `/rehber` (satır 94), `/career` (115), `/iletisim` (148), `/hibe` (163), `/kurumsal` (192), `/hakkimizda` (261), `/legal` (270). Hepsi artık ≤60; `tests/copy/seo-surface.test.ts` yeni testi bunu kilitliyor. `/career` başlığı `kariyer` ve `yetkincv` kelimelerini koruyor (mevcut test beklentisi).
  - **Kalan 3 (bilinçli, kullanıcı kararı bekliyor):**
    - `/` (62): Ana sayfa meta başlığı, H1 ile aynı kaynaktan geliyor (`PUBLIC_SEN.home.title`) ve test bu eşitliği kilitliyor. Kısaltmak H1 metnini değiştirir (F-09 kapsamı).
    - `/legal/mesafeli-satis` (63), `/legal/kullanim` (61; ham HTML'de `&amp;`): Meta başlık = `section.title` = H1. Sayfalar `noindex`; SERP etkisi yok. Kısaltma için H1 kopyası değişmeli.

---

## 4. Doğrulama kapıları

| Komut | Sonuç | Kanıt |
|---|---|---|
| `npx tsc --noEmit` | **Çıkış 0** | Son durum; OpenAPI kopyası yeniden üretildikten sonra da çalıştırıldı |
| `npx next build` | **Çıkış 0**, 227 sayfa üretildi | Opengraph rotaları derlendi (`/opengraph-image`, `/junior/opengraph-image`, `/vize/[id]/opengraph-image-*`). AVIF'in çalışma zamanı yolu test edilmedi: `public/` altında raster görsel yok. Derleme, OpenAPI JSON kopyasının yeniden üretilmesinden önce yapıldı; bu JSON uygulama kodunda import edilmiyor (yalnızca `scripts/` ve üretilen tip yorumu), artifact doğrulama ve tam `vitest` koşusu sonrası geçti. |
| `npx vitest run` | **500/500 dosya, 3247/3247 test geçti** (çıkış 0) | Önceki tam koşuda tek başarısızlık vardı: `verify-v1-contract` (aşağıda). |
| `npm run verify:api-auth -- --check` | **OK** — 227 rota (session 140, public 37, closed 11, cron 2, admin 25, webhook 12, hybrid 0, internal 0) | |
| `npm run verify:boundaries` | **OK** | |
| `npm run verify:sen-axis` | **OK** — 1068 dosya | |
| `npm run verify:copy-tone` | **OK** — 600 dosya, 0 hata | |
| `npm run verify:v1-contract-artifacts` | **OK** (openapi, v1 client, kernel paketi) | OpenAPI kopyası yeniden üretildi (aşağıda) |
| `npm audit --omit=dev` | **15** (1 kritik, 11 yüksek, 3 orta) | §2.2 |

**OpenAPI kopyası (zod yükseltmesinin sonucu):** `lib/kernel/http/openapi-v1.json` içindeki `pattern` alanları zod 4.6.6 ile değişti (74 satır). Değişiklik yalnızca `pattern` satırlarında. Etki: `railV1IsoDateTimeSchema = z.iso.datetime()` (`lib/kernel/http/v1-contract.ts` satır 131) saniyeyi isteğe bağlı kabul ediyor; `z.email()` (satır 181, 916) yerel kısımda noktayı kabul ediyor. Bu zod'un yukarı akış davranışı; gevşek yönde. Sıkı saniye gerekiyorsa ayrıca ele alınmalı.

**Test notları:** Tam koşuda `tests/copy/seo-surface.test.ts`, `tests/ui/home-resources-surface.test.ts` (sitemap beklentisi) ve `tests/kernel/legal-launch-surface.test.ts` (sitemap `loc` beklentisi) F-07/F-18 kararına göre güncellendi. Bazı testler `localhost:3000`'e bağlanmaya çalışıp `ECONNREFUSED` logu basıyor; bu ön-koşul değil, testler geçiyor.

**Çalıştırılmayanlar:** `npm run lint` (bu paketin kapısı değil), `verify:paytr-reconciliation-seals` (ödeme mantığına dokunulmadı), `verify:junior-*` (Junior içeriği değişmedi).

---

## 5. Ölçüm karşılaştırması (öncesi / sonrası)

Betik: Playwright + Microsoft Edge, `scrollWidth`, `getBoundingClientRect` ve hesaplanmış stiller. Kaynak: `$TEMP/baseline.json` ve `$TEMP/after2.json`.

| Ölçüm | Öncesi | Sonrası |
|---|---|---|
| `/fiyatlandirma` 390 px `scrollWidth` / `clientWidth` | 700 / 390 | **390 / 390** |
| `/fiyatlandirma` 360 px `scrollWidth` / `clientWidth` | 700 / 360 | **360 / 360** |
| Ana sayfa mobil <24 px hedef | 15 | **0** |
| Ana sayfa masaüstü <24 px hedef | 13 | **0** |
| Ana sayfa mobil <12 px büyük harf metin | 20 | **0** |
| Ana sayfa masaüstü <12 px büyük harf metin | 20 | **0** |
| Çerez banner mobil yükseklik (oran) | 177 px (0,21) | **123 px (0,146)** |
| Çerez banner mobil düğmeler | 106×44 ve 156×44 | **175×44 ve 175×44** |
| Çerez banner masaüstü yükseklik / düğmeler | 73 px; 106×32 ve 156×32 | **73 px; 176×32 ve 176×32** |
| Sitemap URL sayısı / `noindex` URL | 68 / 7 | **61 / 0** |
| Kök `canonical` = `og:url` = sitemap kökü | Uyuşmuyor (`…/` vs ``) | **Eşit: `https://yetkin.ai`** |
| 60+ karakter başlık (render, `· yetkin.ai` dahil) | 10 | **3** (§3.7) |
| `npm audit --omit=dev` | 19 (2K/13Y/4O) | **15 (1K/11Y/3O)** |

---

## 6. Değişen dosyalar

| Dosya | Satır(lar) | Bulgu |
|---|---|---|
| `package.json` | 136 (`next`), 141 (`zod`), 155 (`prisma`) | F-01, F-03 |
| `package-lock.json` | — | F-01, F-03 |
| `lib/kernel/http/openapi-v1.json` | 74 `pattern` satırı | zod sonucu (§4) |
| `app/(hosted)/v/[slug]/page.tsx` | 6 (import), 82 | F-02 |
| `lib/tezgah/hosting/site-meta.ts` | 8–16 | F-02 |
| `app/(public)/fiyatlandirma/page.tsx` | 916 | F-05 |
| `app/sitemap.ts` | 2, 21, 44–48 | F-07, F-18 |
| `lib/copy/seo.ts` | 94, 115, 148, 163, 192, 261, 270; 355 (kaldırıldı) | F-07, F-18 |
| `components/legal/cookie-consent-banner.tsx` | 32–56 (yeniden yazıldı) | F-13 |
| `components/legal/legal-colophon-strip.tsx` | 21 | F-14 |
| `components/pricing/pilot-banner.tsx` | 29 | F-14 |
| `components/hibe/grant-eligibility-widget.tsx` | 165 | F-14 |
| `components/public/home-social-proof-strip.tsx` | 11 | F-14 |
| `app/(public)/page.tsx` | 203, 222, 261, 288, 293, 329, 386, 411, 448, 464, 470, 490, 526 | F-14 |
| `tests/copy/seo-surface.test.ts` | 226–231, 333–338 (yeni başlık testi), 354 | F-07, F-18 |
| `tests/kernel/legal-launch-surface.test.ts` | 409, 538–542 | F-07 |
| `tests/ui/home-resources-surface.test.ts` | 173, 180 | F-07 |
| `tests/ui/pricing-proof-surface.test.ts` | 108 | F-05 |
| `tests/tezgah/hosted-site-json-ld-escape.test.ts` | yeni dosya (3 test) | F-02 |

Değişmeyen önemli dosyalar: `lib/kernel/security/edge-guard.ts` (F-11 kararı), `.system_docs/` (ANAYASA ve model haritası), `lib/kernel/ai/model-roles.ts`.

Yorumlar kuralı gereği değiştirilmedi. Bazı yorumlar (ör. `seo.ts` içindeki "SEO-03: … karakter" notları ve `home-resources-surface` içindeki "yasal" ifadesi) artık eski sayıları ya da kapsamı anlatıyor; düzeltme ayrı bir temizlik işi olabilir.

---

## 7. Açık konular ve takip maddeleri

1. **F-04 (kapsam dışı):** `cross-spawn` 7.0.0–7.1.0 kritik açığı üretim ağacında duruyor. npm'in `fixAvailable` bildirdiği sürüm var; `--force` kullanılmamalı.
2. **zod / inngest:** İç `zod@3.25.76` yüksek açık. Seçenekler: inngest'in değiştirilmesi (ayrı iş) veya `overrides` (zod v3 API riski; test gerektirir).
3. **prisma 8.0.1 (major):** Yüksek açıkların tek kararlı düzeltmesi. Ayrı iş olarak planlanmalı; kod tabanı (generator, adapter, test) uyarlanmalı.
4. **F-11:** `https:` joker kalıyor. Banka ACS kökleri listelenirse daraltma yapılabilir.
5. **F-18 ana sayfa başlığı:** Kısaltma için H1 ve meta başlık kaynaklarının ayrılması ve ürün kararı gerekiyor (`PUBLIC_SEN.home.title`). Yasal alt sayfalar için de aynı durum (noindex).
6. **F-07 / `/career/vitrin`:** Dizin "listed" olduğunda sayfa indekslenebilir hale geliyor; sitemap'e koşullu giriş düşünülebilir.
7. **F-02 saklama hijyeni:** `site-meta` yazma yolu ham değeri saklıyor (okuma sanitize ediyor).
8. **OpenAPI zod gevşemesi:** `date-time` saniye zorunluluğu ve e-posta regex'i (§4). Gerekiyorsa sıkılaştırma kararı.
9. **Prisma istemci sürümü:** `@prisma/client` 7.9.1, CLI 7.10.1. Hizalama tercih edilebilir; bu pakette gereksiz görüldü.
10. **`next-env.d.ts`:** Paket A öncesinden değiştirilmiş durumda; otomatik üretilen dosya, bu pakette elle değiştirilmedi.
11. **`docs/` silmeleri (F-17):** Önceki raporların silinmiş olması bu pakete dokunulmadan bırakıldı.
12. **AVIF / raster görsel yolu:** Çalışma zamanında test edilmedi (`public/` altında raster görsel yok).

---

## 8. Kullanıcı kararları (bu pakette alınan)

| Konu | Karar | Sonuç |
|---|---|---|
| F-11 `frame-src` joker | Joker kalsın | Değişiklik yok, kabul edilen risk |
| zod / inngest yüksek açığı | Kabul et, raporla | Açık, raporda |
| prisma 7.10.1 yüksek açıkları | 7.10.1'de kal | Açık, raporda; 8.0.1 ayrı iş |
| next sürümü (mühendislik kararı) | 16.4.5 (en düşük kritik düzeltme) | Kullanıcı "en az 16.3.8" demişti; audit 16.4.5 gerektirdi |
</content>
