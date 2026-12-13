# 4. Tezgâh — E-Ticaret Ürün Kartı (`ecommerce`) — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (kod uygulandı)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/08-tezgah-ecommerce-tespit.md`  
**Kapsam:** P0 satış kanalı ve satıcı alanları, P0/P2 kanal bazlı prompt, P0 fiyat/garanti kalkanı, P1 CSV soru-cevap ve kategori, P1 komşu tezgâh köprüleri.  
**Korunan kapılar:** `auth = "public"` üretim ucu, yaprak kategori (`Kategori:` satırı), `/panel/e-ticaret` havuz aktarımı (`EcommerceDraftTransfer`), `cta: null`, Tezgâh’ta kategori çipi yok (`data-ecommerce-category-chips`), CSV UTF-8 BOM ve formül enjeksiyon kalkanı.

---

## 1. Satış kanalı seçici ve satıcı alanları (P0)

Katalog `ecommerce` formu artık üç kutudan altı alana çıktı:

| Alan | Tür | Kural |
|---|---|---|
| `productName` | text | 2–80 |
| `market` | select | `trendyol` (varsayılan), `hepsiburada`, `amazon`, `n11`, `storefront` |
| `brand` | text | opsiyonel, en fazla 60 |
| `category` | text | opsiyonel, en fazla 80; boş veya sığ ipucunda yaprak kategori üretimi durur |
| `targetAudience` | text | opsiyonel, en fazla 100 |
| `features` | textarea | 2–800 |

Kanal sözlüğü `lib/tezgah/ecommerce/copy.ts` içindedir. Şema `TEZGAH_ECOMMERCE_FIELD_LIMITS` ile istemci `maxLength` / `fieldIssue` birebir. `market` yoksa sunucu `"trendyol"` basar; panel `ProductCardStudio` eski gövdeyle çalışır.

«Örnekle doldur»: Trendyol, SoftHome, 0–3 yaş kitle, daha ayrıntılı pamuk battaniye özellikleri. Kategori hâlâ `"Anne ve bebek"` — yaprak yolunu model üretir.

**Dosyalar:** `lib/tezgah/ecommerce/copy.ts`, `lib/tezgah/catalog.ts`, `lib/tezgah/schema.ts`, `lib/tezgah/examples.ts`, `components/tezgah/workbench.tsx`.

---

## 2. Kanal bazlı pazaryeri SEO promptu (P0 & P2)

Sistem metni hedef kanalı bilir. Başlık karakter sınırı kanalın `titleCap` değerine kilitlenir:

| Kanal | Başlık | Açıklama / SEO |
|---|---|---|
| Trendyol | Marka + ürün tipi + ayırt edici özellik, ≤100 | madde işaretli ikna |
| Hepsiburada | ≤150 | teknik ve kullanım avantajı maddeleri |
| Amazon Türkiye | ≤200 | 5 özellik maddesi + arka plan arama terimleri |
| N11 / kendi site | ≤150 | temiz, dönüşüm odaklı SEO |

Yasak sıfatlar promptta yazılıdır: «en ucuz», «en iyi», «%100 orijinal», «mucizevi» vb. `## Müşteri sorusu yanıtı` artık **2** gerçekçi soru ve net yanıt ister. Dört markdown başlığı değişmedi; yaprak `Kategori:` kuralı durur. Marka yoksa başlıkta marka uydurulmaz.

**Dosyalar:** `lib/tezgah/prompts.ts`.

---

## 3. Fiyat ve garanti kalkanı (P0)

`generateTezgahOutput` ecommerce markdown’ını teslim etmeden `applyPriceShield` çalıştırır. İzinli kaynak yalnız kullanıcının yazdığı `productName`, `category`, `brand`, `targetAudience`, `features` satırlarıdır. Aktarım fiyatı üretim kaynağına girmez. Kullanıcının yazmadığı tutar ve garanti/getiri satırı düşer; `##` başlıkları korunur.

**Dosyalar:** `lib/tezgah/engine.ts`.

---

## 4. CSV — soru-cevap ve kategori (P1)

`ECOMMERCE_CSV_COLUMNS` yedi sütundan dokuza çıktı. Eklenenler: **Kategori**, **Müşteri Soru-Cevap**. Parse `Kategori:` satırını ve `## Müşteri sorusu yanıtı` gövdesini okur; satır yoksa form kategorisi yedektir. UTF-8 BOM ve `=` `+` `-` `@` formül kalkanı durur. SEO başlık 60 karakter kesimi bilinçli olarak ürün adı sütunundan ayrı kalır.

**Dosyalar:** `lib/tezgah/ecommerce/csv.ts`, `tests/tezgah/conversion-exports-feedback.test.ts`.

---

## 5. Komşu tezgâh köprüleri (P1)

Ecommerce çıktı şeridinde havuz aktarımı ve CSV’nin yanında:

- **Ürün Görseli Hazırla** → `/tezgah?tool=studio-photo` (`productName`, `features`)
- **Reklam Metni Yaz** → `/tezgah?tool=reklam` (`businessName` ← ürün adı, `offer` ← özellikler, sektör `eticaret`)

Katalog `cta` hâlâ `null`. Workbench `data-ecommerce-category-chips` ve `ECOMMERCE_CATEGORY_CHIPS` basmaz.

**Dosyalar:** `lib/tezgah/ecommerce/bridges.ts`, `components/tezgah/workbench.tsx`, `tests/tezgah/surface.test.ts`.

---

## 6. Doğrulama

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run verify:sen-axis` | exit 0 — 1045 dosya |
| `npm run verify:copy-tone` | exit 0 — 584 dosya, 0 hata |
| `npx vitest run tests/tezgah/` | exit 0 — 49 dosya, 351 test |

Bilinçli olarak dokunulmayanlar: misafir kayıt linkinin kart gövdesini taşımaması, panel stüdyosunun ham markdown kaydı, `LITE_STREAM` + 900 token tavanı, resmi Trendyol/HB şablon kolonları (barkod, KDV, desi).
