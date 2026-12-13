# 5. Tezgâh Paketi — Diğer Aktif Araçlar — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (kod uygulandı)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/09-tezgah-diger-araclar-tespit.md`  
**Kapsam:** `mobil`, `studio-photo`, `pazaryeri`, `reklam`, `technical-drawing`, `saas-builder`. P0–P1 maddeleri + P2-2 SaaS e-ticaret köprüsü.  
**Korunan kapılar:** `applyPriceShield` / `inventsMoney` (reklam `sealReklamPackage` + `lineKept`), `sealReklamPackage` zorunlu mühür, XSS/sandbox (`MOBIL_SANDBOX`, dükkan sandbox, stüdyo data URL), kota (`consumeTezgahQuota` `lite` + şablon `openTemplateGate`), `auth = "session"` stüdyo, `auth = "public"` reklam/pazaryeri/mobil, CSV formül kaçışı ve UTF-8 BOM.

---

## 1. Kırık pazaryeri köprüleri ve karakter sınırları (P0-1, P0-2, P0-5, P1-3, P1-4)

Handoff query’si artık `parsePazaryeriProducts` sözleşmesine uyar: `Ad | Marka` (boru en çok 4 parça) + alt satırda `Kategori:` ve isteğe bağlı `Olcu:` / `Malzeme:`. Ortak üretici `formatPazaryeriProductBlock` (`lib/tezgah/pazaryeri/parse.ts`).

| Köprü | Önce | Sonra |
|---|---|---|
| `studioPhotoPazaryeriHandoffHref` | Tek satır, kategori yok | Ad + `Kategori: Genel` + `Olcu:` özellikler |
| `technicalDrawingPazaryeriHandoffHref` | `Ad \| Ölçü: … \| malzeme` (ölçü marka, malzeme fiyat sanılıyordu) | Ad + `Kategori: Genel` + `Olcu:` mm + `Malzeme:` |
| `ecommercePazaryeriHref` (yeni) | Yoktu | Ad \| Marka + kategori (yoksa Genel) + `Olcu:` özellikler; market `n11`/`storefront` → `trendyol` |

`Kategori:` satırı yoksa ürün düşmez; `PAZARYERI_DEFAULT_CATEGORY = "Genel"` basılır. Tek satırlık blok geçerlidir.

İstemci `pazaryeri.products` `maxLength` ve `fieldIssue` sunucu tavanıyla eşit: `PAZARYERI_MAX_INPUT = 14000`. Hatalı satırda genel 400 cümlesi yerine `describePazaryeriProductsIssue` Türkçe uyarısı (fiyatı TL sayısı olarak yaz, en fazla 25 ürün, Anahtar: Değer). Motor aynı metni 400 yanıtında döner; kota **düşmez**.

**Dosyalar:** `lib/tezgah/pazaryeri/parse.ts`, `copy.ts`, `engine.ts`, `studio-photo-bridges.ts`, `technical-drawing-bridges.ts`, `ecommerce/bridges.ts`, `components/tezgah/workbench.tsx`.

---

## 2. Görsel stüdyo limit, kota kimliği, dürüst galeri (P0-3, P0-4, P1-6)

- `studioPhotoGenerateRequestSchema.features` ve `buildStudioPhoto` kırpma tavanı **800** (ecommerce ile aynı). `ecommerceStudioPhotoHref` 800 karakterlik aktarımı sunucu reddetmez.
- `generateStudioPhotoPack` `consumeTezgahQuota` / `peekTezgahQuota` çağrısına `email` + `emailConfirmedAt` geçer. Rota `requireSession` kullanıcısından doldurur. Misafir duvarı (`auth = "session"`) durur.
- Katalog alanı ve önizleme notu: **«Çekim planı kare sayısı (1 ana görsel + plan)»**. Seçenek etiketleri «N karelik çekim planı». Paket hâlâ tek PNG üretir; kılavuz metni değişmedi.

**Dosyalar:** `studio-photo-schema.ts`, `studio-photo.ts`, `studio-photo-engine.ts`, `app/api/tezgah/studio-photo/route.ts`, `catalog.ts`, `options.ts`, `pro-studio-preview.tsx`.

---

## 3. Mobil vitrin birincil yayın CTA (P1-5)

`mobil-preview.tsx` aksiyon şeridinin başında dükkan ile aynı akış: birincil **«Bu Vitrini Yayına Al»** → `/tezgah/sitelerim` (`data-mobil-publish`). Backend `HOSTED_SITE_TOOL_KEYS` zaten `mobil` kabul eder; ZIP/indirme ve sandbox değişmedi.

**Dosyalar:** `components/tezgah/mobil-preview.tsx`.

---

## 4. Reklam CSV ve e-ticaret amacı (P1-1, P1-2, P1-7)

- Google ve Meta CSV sonundaki `# Yetkin teslim imzası` satırı kaldırıldı (Ads Manager yorum reddi). UTF-8 BOM ve `= + - @` formül kaçışı durur.
- Meta `Call To Action` sütunu resmi enum: `whatsapp` → `WHATSAPP_MESSAGE`, `call` → `CALL_NOW`, `visit` → `LEARN_MORE`, `ecommerce` → `SHOP_NOW`. Paket gövdesindeki Türkçe `aimCta` (Word/PDF) aynı kaldı.
- `REKLAM_AIMS` yeni seçenek: `"ecommerce"` / **«E-Ticaret / Ürün Satışı»**, çağrı «Satın al».
- `ecommerceReklamHref`, `pazaryeriReklamHandoffHref`, `studioPhotoReklamHandoffHref` query’ye `aim=ecommerce` yazar. `sealReklamPackage` / `inventsMoney` / sahte metrik kalkanı durur.

**Dosyalar:** `lib/tezgah/reklam/csv.ts`, `copy.ts`, `pazaryeri/bridges.ts`, `ecommerce/bridges.ts`, `studio-photo-bridges.ts`. Katalog `aim` select `REKLAM_AIMS` üzerinden dolar.

---

## 5. Web widget e-ticaret köprüsü (P2-2)

`saasBuilderEcommerceHref` artık `/panel/e-ticaret` (kayıtsız kullanıcıyı kayıt duvarına düşüren kokpit) yerine **`/tezgah?tool=ecommerce`**. İmzada `signedIn` isteğe bağlı durur; yönlendirme oturuma bakmaz.

**Dosyalar:** `lib/tezgah/pro/saas-builder-bridges.ts`.

---

## 6. Bilinçli olarak bu pakette yapılmayanlar

- Google CSV’ye Final URL / Path / RSA 15+4 stoğu (P1-1 kalanı).
- `applyPriceShield` tam markdown sarmalayıcısı reklam motoruna eklenmedi; aynı `inventsMoney` satır süzgeci duruyor.
- Pazaryeri satır editörü ve N11 kanalı.
- Mobil ikon yükleme / SW gömme.
- Stüdyoda N adet `generateImage`.
- `local` hız tavanı, YetkinCV mühür gizleme.

---

## 7. Doğrulama

Tedavi sonrası çalıştırıldı; dördü de **exit 0**:

| Kapı | Sonuç |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run verify:sen-axis` | OK — 1045 dosya |
| `npm run verify:copy-tone` | OK — 584 dosya, 0 hata |
| `npx vitest run tests/tezgah/` | 49 dosya, 351 test geçti |

---

*Son: Tespit dosyası arşiv niteliğindedir; canlı davranış bu tedavi ve ürün kodudur.*
