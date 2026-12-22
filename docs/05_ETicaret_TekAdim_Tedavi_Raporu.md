# E-Ticaret "API Ekle → Sonucu Gör → Bağla" — Tedavi Raporu

**Referans:** `docs/05_ETicaret_TekAdim_Tespit_Raporu.md`
**Kapsam:** Yalnız rapordaki 3 madde. Yeni API rotası açılmadı; `POST /api/commerce/stores/[storeId]/setup` üzerindeki `action: "scan"` / `action: "activate"` sözleşmesi geriye uyumlu genişletildi (`remote.verified` korundu).

---

## 1. Tedavi Özeti

### Madde 1 — [Güvenlik] Kurulum endpoint'i için rate-limit kovası — TAMAM

- **Durum:** Uygulandı.
- **Değiştirilen dosyalar:**
  - `lib/kernel/security/http-rate-limit.ts` — `HTTP_RATE_LIMITS.commerceSetupScanUser` (`commerce-setup-scan-user`, 10 istek / 10 dk) eklendi; `matchEdgeRateLimit` içine `POST /api/commerce/stores/*/setup` (canonical `/api/v1` öneki dahil) eşlemesi bağlandı → kenar **IP başına** tavan.
  - `lib/commerce/setup-handlers.ts` — `postSetupRoute` içinde `action === "scan" || "activate"` iken `applyHttpRateLimit(request, commerceSetupScanUser, user.id)` ile **kullanıcı başına** ikinci sayım; aşımda `rateLimitedJsonResponse` → 429. `pause`/`resume`/`GET` bu kovayı tüketmez.
- **Çözüm:** Scan/activate her çağrıda pazaryerine gerçek GET (Amazon'da ek LWA token POST) attığı için hem IP hem kullanıcı kimliğiyle sayılan tek kova eklendi. Credential brute-force ve marketplace kota suistimali kesildi.

### Madde 2 — [Backend] `scan` yanıtına `remote.samples` (allowlist önizleme) — TAMAM

- **Durum:** Uygulandı.
- **Değiştirilen dosyalar:**
  - `lib/commerce/marketplace-types.ts` — `SetupOrderSample`, `SetupListingSample`, `SetupRemoteSamples`, `ConnectionVerifyResult` tipleri eklendi. Bu tipler yalnız allowlist alanı taşır (`orderNumber/status/placedAt`, `name/barcode/priceMinor/stock`).
  - `lib/commerce/trendyol-client.ts` — `verifyTrendyolConnection` opsiyonel `preview` aldı; preview'da `size=5` çekip `readTrendyolOrderPackages` ile parse eder, ilk 3 siparişi `sampleOrders` olarak döner.
  - `lib/commerce/hepsiburada-client.ts` — aynı desen; `limit=5` + `readHepsiburadaOrderPackages` → `sampleOrders`.
  - `lib/commerce/amazon-client.ts` — `verifyAmazonConnection` preview'da katılımcılık doğrulamasından sonra ikinci bir GET `/orders/v0/orders` (`MaxResultsPerPage=5`, 14 gün pencere) atar; `readAmazonOrderPage` → ilk 3 `sampleOrders`. Örnek çekimi hata verse bile doğrulama `ok:true` kalır (samples'sız).
  - `lib/commerce/n11-client.ts` — `verifyN11Connection` preview'da `size=5` + yeni `readN11ProductSamples` allowlist parser → `sampleListings` (ad, barkod, fiyat→kuruş, stok). Bilinmeyen iç içe alanlar toleranslı düşürülür, en fazla 5 satır.
  - `lib/commerce/setup-service.ts` — `verifySetupCredentials` 4. parametre `options.preview` aldı; `scanChannelSetup` `{ preview: true }` ile çağırıp `remote.verified === true` iken `remote.samples`'ı yanıt gövdesine ekler. `activateChannelSetup` preview'sız kalır (mühürleme yolu değişmedi).
- **Güvenlik invariant'ı korundu:** Scan'de `sealCommerceCredential`/`upsert`/`findCredential` yazması yok; `samples` parser'ları sabit alan listesi dışında hiçbir şey geçirmez — token/secret/kimlik verisi yanıta giremez. Testler `JSON.stringify(result.data)` üzerinde sır sızıntısı assert eder.

### Madde 3 — [UI] Tek ekran akışı — TAMAM

- **Durum:** Uygulandı.
- **Değiştirilen dosyalar:**
  - `components/commerce/setup-wizard.tsx` — `ScanResult.remote.samples` tipi eklendi; doğrulama başarılıysa sonuç kartında **"Canlı veri doğrulandı"** başlığıyla sipariş/ilan mini listesi render edilir. "Bağla" butonu `remote.verified === true` olmadan zaten kilitliydi — korundu.
  - `components/commerce/os-cockpit.tsx` — `ChannelTab`'e `/api/commerce/stores/[storeId]/setup` kullanan akış eklendi:
    - `setupCredentialsPayload` kanal bazında sihirbazla aynı alan eşlemesini yapar (N11 `appKey/appSecret/storeId`, Amazon `sellerId/clientId/clientSecret/refreshToken`, TY/HB `supplierId/apiKey/apiSecret`).
    - Her `needsKey` kanal kartında **"Bağlantıyı Test Et"** butonu (`action:"scan"`) — lisanssız kullanıcıda da aktif; alanlar eksikse veya `storeId` yoksa kilitli.
    - `ChannelScanPreview` doğrulanan `remote.samples`'ı mini liste olarak basar.
    - **"Bağla"** butonu yalnız `scans[kind].verified === true` iken aktif; `license.gate` true ise lisans uyarısı + "Paket seç →" bağlantısıyla kilitli kalır ("görmeden bağlanamaz" + "lisanssızken bağlanamaz" invariant'ları). Tıklayınca `window.confirm` + `action:"activate", confirm:true` → `connectChannel` mühürleme yolu.
    - Kimlik alanı her değiştiğinde ilgili kanalın scan sonucu temizlenir (bayat doğrulama bağlanamaz).
    - `OWN_STORE` ("Vitrini bağla") ve `comingSoon` kartları eski `/api/commerce/os` akışını korur.
  - `lib/copy/sen-voice/magazam.ts` — sihirbaz copy'sine `liveDataTitle`, `sampleOrdersTitle`, `sampleListingsTitle`, `listingBarcode`, `listingStock` anahtarları eklendi.

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | Temiz (exit 0, hata yok) |
| `npm run lint` | Temiz (exit 0) |
| `npx vitest run tests/commerce tests/kernel/http-rate-limit.test.ts` | **52 dosya / 422 test — tamamı geçti** (`setup-wizard.test.ts`: 11 test) |
| `npm run verify:api-auth -- --check` | OK — 225 route, sapma yok |

Eklenen testler (`tests/commerce/setup-wizard.test.ts`):

- Trendyol scan → `remote.samples.sampleOrders` yalnız `{orderNumber, status, placedAt}` allowlist alanları; yanıtta `apiSecret` yok; `findCredential` null (DB'ye yazılmaz).
- N11 scan → `sampleListings` `{name, barcode, priceMinor, stock}`; `appSecret` ve gövdedeki yabancı alanlar yanıta girmez.
- Scan hiçbir koşulda credential satırı oluşturmaz.
- `matchEdgeRateLimit` POST `/setup` → `commerceSetupScanUser`; GET eşleşmez.
- Handler düzeyi: 10 başarılı scan sonrası 11. istek **429** döner.

---

## 3. Kalan / Sonraki Faz Bırakılan Notlar

- **Canlı smoke-test gerekli:** Trendyol/HB/N11 sipariş payload'ları ve Amazon `/orders/v0/orders` alan adları gerçek hesapla doğrulanmadı; parser'lar mevcut `read*OrderPackages`/`readAmazonOrderPage` allowlist'lerine dayanır ve toleranslıdır ama gerçek API sürprizi çıkarsa `placedAt` alanı şu an her kanalda `null` basılır (kanalların order-package tipleri tarih taşımıyor — genişletme istenirse ayrı iş).
- **Trendyol/Hepsiburada `sampleListings`:** Bu turda yalnız sipariş özeti döndü; ürün listeleme uçları (TY `/integration/product/sellers/{id}/products`, HB listing API, Amazon listingsItems) sonraki faza bırakıldı — `sampleOrders` "canlı veri doğrulandı" kanıtı için yeterli.
- **N11 `product-query` zarfı:** `readN11ProductSamples` `products/items/content/data/result` anahtarlarını ve bir seviye iç içeliği tolere eder; gerçek zarfı farklıysa parser genişletilebilir.
- **Rate-limit sayımı:** Kenar IP kovası + handler kullanıcı kovası aynı `keyPrefix`'i paylaşır ama farklı kimlik birleşimiyle (`ip` vs `ip:userId`) — kasıtlı iki katman; tek sayaca indirgeme istenirse `matchEdgeRateLimit` eşlemesi kaldırılıp yalnız handler kalabilir.
- `os-cockpit`'ta `OWN_STORE` ve `comingSoon` kanalları hâlâ `/api/commerce/os` üzerinden bağlanır; setup akışı yalnız `needsKey` kanalları kapsar.
