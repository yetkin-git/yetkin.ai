# 15. V2 Halka 2 — Tezgâh & Canlı Site Barındırma — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (uygulandı) — **İkinci Dövme / V2 Muhkemleştirme · Halka 2**  
**Tarih:** 2026-12-14  
**Önceki belge:** `docs/15-v2-halka2-tezgah-sitelerim-tespit.md`  
**Kapsam:** H2-P0-1, H2-P0-2, H2-P0-3, H2-P1-1, H2-P1-2, H2-P1-3, H2-P1-4, H2-P1-6, H2-P1-7, H2-P1-8, H2-P1-10.  
**Korunanlar:** iframe XSS sandbox, IDOR/kota, PayTR abonelik/hak iade, `verify:sen-axis` / `verify:copy-tone`.

---

## 1. Tedavi özeti

| ID | Zayıf halka | Tedavi | Sonuç |
|---|---|---|---|
| **H2-P0-1** | «Yayına Al» ≠ canlı yayın | CTA → «Sitelerime Ekle ve Yayına Hazırla»; busy → «Taslak Olarak Kaydediliyor...»; ekle → «1. Taslağı Ekle → 2. Yayın Paketini Başlat» | Dil draft + ödeme gerçeğiyle hizalı |
| **H2-P0-2** | 30 gün bitişinde uyarı yok | Kalan gün sayacı + ≤7 gün rozeti + «30 Gün Daha Uzat» yenile kartı | Sessiz kapanma riski UI’da görünür |
| **H2-P0-3** | iframe vs SEO/Schema | Üst HTML’de JSON-LD (`LocalBusiness`); metadata korunur; sandbox bozulmaz | Arama motoru görünürlüğü üst katmanda |
| **H2-P1-1** | DNS rehberi geç/sığ; provider hata gizli | Bağlamadan önce A/CNAME rehberi; `providerError` gösterimi | KOBİ DNS adımları önceden net |
| **H2-P1-2** | SEO title/description yok | Site kartı formu + `POST /api/tezgah/dukkan/site-meta` | `site_meta` yazılır |
| **H2-P1-3** | Revizyon hakkı bitince CTA yok | «30 Gün Daha Uzat — Paket Yenile» → paket bölümüne kaydır | Yenileme yolu tek tık |
| **H2-P1-4** | Pazaryeri `\|` textarea | Satır editörü → arka planda boru formatı | Parser/CSV %100 uyumlu |
| **H2-P1-6** | Reklam karakter sayacı yok | Google 30/90, Meta 40/125 canlı rozetler | Limit görünür |
| **H2-P1-7** | Google CSV Final URL yok | `Final URL` sütunu eklendi | Ads Editor uyumu güçlendi |
| **H2-P1-8** | studio-photo 9:16 / 16:9 yok | `reels-story` (1080×1920), `web-banner` (1920×1080) | Sahne listesi genişledi |
| **H2-P1-10** | mobil QR / kopyala yok | `ShareLinkQr` + önerilen `/v/{slug}` | Anında tarama + kopyala |

---

## 2. Kod değişiklikleri

### 2.1 Yayın dili (`dukkan` / `mobil` / Sitelerim)

- `components/tezgah/dukkan-preview.tsx` — birincil + tam ekran CTA: **Sitelerime Ekle ve Yayına Hazırla**
- `components/tezgah/mobil-preview.tsx` — aynı CTA dili
- `components/tezgah/hosted-sites-panel.tsx` — LatestDraftCard / PublishForm: busy «Taslak Olarak Kaydediliyor...»; birincil «1. Taslağı Ekle → 2. Yayın Paketini Başlat»; adım ipucu güncellendi; paket butonları «Yayın Paketini Başlat» / «30 Gün Daha Uzat»

### 2.2 30 gün yaşam döngüsü

- `lib/tezgah/hosting/site-display.ts` — `hostedSubscriptionDaysRemaining`, `hostedSubscriptionExpiryUrgent`, `HOSTED_SITE_EXPIRY_WARN_DAYS = 7`
- Site kartı: kalan gün, ≤7 gün uyarı rozeti, acil yenile kartı («30 Gün Daha Uzat»)
- Revizyon hakkı 0 iken paket bölümüne kaydıran CTA

### 2.3 SEO + JSON-LD

- `lib/tezgah/hosting/update-site-meta.ts` + `app/api/tezgah/dukkan/site-meta/route.ts` — oturum + sahiplik + rate limit; yalnız `site_meta`
- `OwnerSiteView.seoTitle` / `seoDescription` — panel formu
- `lib/tezgah/hosting/json-ld.ts` + `app/(hosted)/v/[slug]/page.tsx` — üst katmanda `application/ld+json`; iframe `sandbox` aynı (scripts/same-origin yok)

### 2.4 DNS rehberi

- `lib/tezgah/hosting/domain-targets.ts` — istemci-güvenli A/CNAME sabitleri (`76.76.21.21`, `cname.vercel-dns.com`)
- Panelde bağlamadan önce DNS Kurulum Rehberi; `providerError` yansıtılır

### 2.5 Pazaryeri satır editörü

- `components/tezgah/pazaryeri-products-editor.tsx` — Ürün Adı / Marka / Fiyat / Stok + «+ Ürün Satırı Ekle»
- `workbench.tsx` — `pazaryeri` + `products` alanında editör; serialize → `Ad | Marka | Fiyat | Stok`
- Katalog blurb güncellendi (copy-tone: «katalog» jargonundan kaçınıldı)

### 2.6 Reklam

- `reklam-preview.tsx` — varyant bazlı karakter rozetleri (Google/Meta tavanları)
- `lib/tezgah/reklam/csv.ts` — `Final URL` sütunu (`buildGoogleAdsCsv(pack, finalUrl?)`)

### 2.7 Stüdyo + mobil QR

- `lib/tezgah/pro/options.ts` — `reels-story` (9:16), `web-banner` (16:9)
- `components/tezgah/share-link-qr.tsx` — `academyQrSvg` ile QR + kopyala
- `mobil-preview.tsx` — önerilen canlı `/v/{slugify(businessName)}` paylaşımı

### 2.8 Rota / kenar mühürleri

- `lib/kernel/http/web-only-write-routes.ts` — `product-tezgah-dukkan-site-meta`
- `npm run verify:api-auth` — `/api/tezgah/dukkan/site-meta`: session

---

## 3. Bilinçli korunumlar

1. Kamu vitrin iframe: `allow-scripts` / `allow-same-origin` **yok**; JSON-LD yalnız üst sayfada.
2. Publish → hâlâ `draft`; canlı yayın yalnız abonelik + `isHostedSiteLive`.
3. Revizyon hak iadesi, HTML guard, IDOR (`userId` + slug), site kotası dokunulmadı.
4. PayTR subscribe / fulfill / 30 gün grant hesabı aynı.
5. Pazaryeri parser/CSV köprüleri boru formatını okumaya devam eder.
6. Reklam metrik/fiyat uydurma yasağı ve CSV formül kaçışı korunur.

---

## 4. Test ve kapı mühürleri

Güncellenen / eklenen sözleşmeler:

- `tests/tezgah/dukkan-station.test.ts`, `mobil-station.test.ts`, `dukkan-latest-draft.test.ts` — dürüst CTA dili
- `tests/tezgah/hosted-sites-display.test.ts` — kalan gün / 7 gün uyarı
- `tests/tezgah/hosted-sites-subscription.test.ts`, `hosted-sites-publish.test.ts` — site-meta rota, DNS/SEO/JSON-LD
- `tests/tezgah/reklam-station.test.ts` — Final URL
- `tests/tezgah/studio-photo-station.test.ts` — yeni sahneler

Çalıştırılan kapılar (**hepsi exit 0**):

1. `npx tsc --noEmit` — OK  
2. `npm run verify:sen-axis` — OK (1051 dosya)  
3. `npm run verify:copy-tone` — OK (589 dosya, 0 hata)  
4. `npx vitest run tests/tezgah/ tests/ui/` — OK (78 dosya / 524 test)

Ek: `npm run verify:api-auth` — site-meta session kaydı yazıldı.

---

## 5. Bilinçli ertelenenler (tespit P1/P2, bu halkada yok)

- H2-P1-5: Pazaryeri resmî TY/HB şablon sütunları  
- H2-P1-9: Görsel sağlayıcı ikinci deneme / fallback  
- H2-P1-11: saas-builder CDN embed snippet  
- H2-P2-*: bekleyen taslak sil, dukkan/hosting seviye adı çakışması, technical-drawing UX  

---

## 6. Kapanış

**Karar:** V2 Halka 2 tedavi uygulandı. Yayın dili draft gerçeğine çekildi; 30 gün uyarı/yenileme ve SEO/JSON-LD üst katmanı eklendi; DNS rehberi, pazaryeri satır UI, reklam sayaçları/Final URL, 9:16–16:9 sahneler ve mobil QR tamamlandı. Güvenlik ve ödeme mühürleri korundu.

**Sonraki aday:** H2-P1-5/9/11 veya P2 cilâ halkası.
