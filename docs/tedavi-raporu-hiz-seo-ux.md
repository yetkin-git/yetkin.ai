# Tedavi Raporu — Faz 3: Performans, Veri Cache ve Teknik SEO Cilası

**Referans:** `docs/tespit-raporu-hiz-seo-ux.md`
**Kapsam:** Güvenlik mühürleri (nonce CSP, auth) dokunulmadan; düşük efor / yüksek
kazançlı performans ve SEO iyileştirmeleri.

---

## 1. Özet Tablo

| Madde | Durum | Değişen Dosyalar | Kısa Açıklama |
|---|---|---|---|
| P0 — Fiyat/Vitrin veri katmanı cache | Uygulandı | `lib/pricing/public-vitrine.ts`, `lib/sales/kurumsal-offers.ts`, `lib/kernel/pricing/catalog.ts`, `app/api/(kernel)/admin/catalog/route.ts` | `loadPublicPricingVitrine()` ve `loadKurumsalOfferPrices()` `unstable_cache` (180 sn, tag `pricing-vitrine`) arkasına alındı; istek başına ~14 Prisma SELECT `/fiyatlandirma`, `/e-ticaret`, `/hibe`, `/kurumsal`, `/kurumsal/ilanlar`, `/llms.txt` TTFB'sinden düştü. Admin katalog PATCH'i başarılı yazımda `revalidateTag("pricing-vitrine", "max")` çağırır. |
| P1 — Sitemap `lastmod` tazeliği | Uygulandı (gün düzeltmesiyle) | `lib/copy/seo.ts` | `SITE_CONTENT_REVISED_AT` `2026-10-27` → `2026-12-23` (UTC). Görev metni `2026-12-24` diyordu; UTC günü henüz 23 Aralık'ta olduğu için 24 Aralık "gelecek mühür" sayılıp `nowDay`'e kırpılıyor ve `seo-surface` kapısı düşüyordu — doğru taban mevcut UTC günüdür. |
| P2 — Rehber → ürün iç linklemesi | Uygulandı | `lib/copy/guides.ts`, `app/(public)/rehber/[slug]/page.tsx` | Her rehber sonuna konuya göre "İlgili ürün" satırı: pazaryeri/e-ticaret → `/e-ticaret`, hibe → `/hibe`, site analizi → `/tetkik`, genel/dijital dükkân → `/fiyatlandirma`. `toolHref`'ten (Tezgâh hunisi) ayrı, ürün sayfasına tek adım. |
| P2 — `/fiyatlandirma` hafif istemci optimizasyonu | Uygulandı | `app/(public)/fiyatlandirma/page.tsx` | `PricingCheckoutTracker` ve `TezgahGuestCheckoutCard` `next/dynamic` + `loading: () => null` ile ayrı chunk'a bölündü. `ssr:false` **kullanılmadı**: sayfa sunucu bileşeni, Next 16'da `ssr:false` yalnız istemci bileşenlerinde geçerli; SSR metni korundu, `data-pricing-compare` tablosuna dokunulmadı. |

**Dokunulmayanlar:** `app/layout.tsx` nonce CSP + `connection()` mührü, `proxy.ts`,
karşılaştırma tablosu (`data-pricing-compare`), tüm vitrin kartları — aynen durur.

---

## 2. Cache Mimarisi & Invalidation Notu

### Etiket ve TTL

- **Etiket:** `PRICING_VITRINE_CACHE_TAG = "pricing-vitrine"`
  (`lib/kernel/pricing/catalog.ts` — iki tüketici modül de buradan okur,
  döngüsel import yok).
- **TTL:** `revalidate: 180` sn (görev aralığı 120–300 sn).
- **Kayıtlar:** `unstable_cache(fn, [keyParts], { revalidate: 180, tags: ["pricing-vitrine"] })`
  — `public-pricing-vitrine` ve `kurumsal-offer-prices` anahtar parçaları.

### Invalidation noktası

- **Birincil:** `PATCH /api/(kernel)/admin/catalog` — `runCatalogPatch`
  200 döndüğünde `revalidateTag("pricing-vitrine", "max")`. Yalnız başarılı
  yazım düşürür; 4xx gövde cache'i boşuna yenilemez. `"max"` profili
  stale-while-revalidate semantiği verir (Next 16 önerilen imza).
- **Sigorta:** TTL 180 sn. `revalidateTag`'in ulaşmadığı yazım yolları
  (örn. `ops:seed-public-vitrine-catalog`, `ops:publish-vitrine-catalog`,
  `ops:market-pricing-catalog-sync` gibi `tsx` script'leri — deployed
  incremental cache'e erişmezler) en geç 3 dakikada tazelenir.

### İstek bağlamı dışı davranış

`unstable_cache` incremental cache ister; vitest ve `tsx` ops ortamında
`incrementalCache missing` invariant'ı fırlatır. Her iki yükleyici de bu
durumu yakalayıp doğrudan uncached fonksiyona düşer — testlerde katalog
mock'ları çağrılar arası değişebildiği için bu fallback doğruluğu korur,
hız kazancı yalnız Next çalışma zamanında geçerlidir.

### Bilinen sınır

`unstable_cache` Next 16'da deprecated (`use cache` önerilir) ama çalışır;
`use cache` `cacheComponents` ister ve bu repoda nonce CSP kararıyla kapalı
(`lib/content/cache.ts` notu). Sayfa düzeyi `no-store` HTML değişmedi —
kazanç veri katmanındadır, tespit raporunun önerdiği gibi.

---

## 3. Doğrulama Çıktıları

| Kapı | Sonuç |
|---|---|
| `npm run lint` | Temiz (çıkış 0, uyarı yok) |
| `npx tsc --noEmit` | Temiz (çıkış 0) |
| `npm run verify:copy-tone` | OK — 596 dosya, 0 hata |
| `npm run verify:sen-axis` | OK — 1059 dosya tarandı |
| `npm run verify:boundaries` | OK — kernel↛dikey dahil tüm kapılar |
| `npm run verify:api-auth -- --check` | OK — 225 route, admin sayısı değişmedi |
| `npx vitest run` (ilgili paket) | `tests/ui` + `tests/copy` + catalog/admin/boundaries yüzey testleri: **34 dosya, 221 test geçti**; ayrıca `public-purchase-next-step`, `pricing-proof-surface`, `treatment-surface`, `catalog-write`, `admin-catalog-surface` (58 test) yeşil |
| `npm run build` | Başarılı — `verify:prebuild` zinciri + `next build` tamamlandı, `/fiyatlandirma`, `/e-ticaret`, `/hibe`, `/kurumsal`, `/rehber/[slug]` dinamik rotalar listede |

### Test notu

`seo-surface.test.ts` ilk koşuda düştü: taban `2026-12-24` yazıldığı için UTC
saat 23 Aralık'tayken "gelecek mühür" `nowDay`'e kırpıldı
(`revised=2026-12-23 < floor=2026-12-24`). Taban `2026-12-23`'e çekilince kapı
yeşile döndü; UTC 24 Aralık'a geçince istenirse `2026-12-24` yazılabilir —
mekanik olarak her iki değer de `lastmod`'u aynı UTC gününe çözer.
