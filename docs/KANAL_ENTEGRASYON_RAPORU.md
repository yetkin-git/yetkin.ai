# Kanal Entegrasyon Raporu: Amazon (TR / SP-API) ve N11

- **Tarih:** 2 Aralık 2026
- **Kapsam:** E-Ticaret `Kanallar & Eşitleme`. Amazon ve N11, Trendyol ve Hepsiburada ile aynı kasa, bağlama ve kuyruk yolu.
- **Durum:** Kod, testler ve doğrulama tamamlandı. Migrasyon dosyası yazıldı; bu oturumda bir veritabanına uygulanmadı.

## 1. Mimari

Bağlama yeni bir kimlik rotası açmaz. Kokpit `POST /api/commerce/os` eylemi `channel` ile `connectChannel` çağırır. Lisans kapısı (403) el sıkışmadan önce durur. Trendyol ve Hepsiburada bu turda ağa çıkmaz; el sıkışma yalnız N11 ve Amazon içindir.

Kimlik kasası `CommerceMarketplaceCredential` satırıdır. Düz anahtar kolonu yoktur. Mühür `ccred1:`, AES-256-GCM, AAD `alan:storeId:KANAL`, anahtar `COMMERCE_CREDENTIAL_ENCRYPTION_KEY`. Satış kanalı satırında mühürlü yayın anahtarı ve son dört hane durur; kokpit sorgusu `apiKeySeal` ve `refreshTokenSeal` seçmez.

`SalesChannelKind` zaten `AMAZON` ve `N11` taşıyordu. Şema değişikliği kasa ve kargo enum’ları ile Amazon’a özel iki kolondur:

- `CommerceChannel` ve `CommerceFulfillmentChannel`: `AMAZON`, `N11`
- `refresh_token_seal` (AAD alanı `refreshToken`; `apiSecret` ile açılmaz)
- `marketplace_id` (gizli değildir; varsayılan Türkiye `A33AVAJ2PDY3EV`)

Dosya: `prisma/migrations/20261202003000_commerce_amazon_n11_channels/migration.sql`. Yeni enum değeri aynı migrasyonda satır yazmaz.

Yayın anahtarı Trendyol ve Hepsiburada’da `satıcı:anahtar:sır` kalır. Amazon ve N11 iki nokta üst üste ile bölünmez; JSON mühürlenir. N11 mağaza kimliği isteğe bağlıdır. Boş düz metin mühür boyu açılmadığı için kasadaki yer tutucu `-` olur ve N11 isteğine yazılmaz.

Stok olayı kanalına göre gider. Hepsiburada olmayan her ilan artık Trendyol sayılmaz. Olaylar: `commerce/n11.stock-push-requested`, `commerce/amazon.stock-push-requested`. Sipariş çekme `Europe/Istanbul` ile her 30 dakikada bir; `DATABASE_URL` yoksa no-op. Bekleyen ilan taraması dört kanalı da görür. Fiyat yeniden fiyatlandırma motoru Trendyol ve Hepsiburada’da kaldı.

## 2. N11

İstemci: `lib/commerce/n11-client.ts`. Taban `https://api.n11.com`. Başlıklar `appkey` ve `appsecret`.

- El sıkışma: `GET /ms/product-query?page=0&size=1`. 401/403 → «N11 API anahtarı veya sırrı geçersiz.» Ağ veya diğer HTTP → «N11 bağlantısı kurulamadı.» / «N11 bağlantısı doğrulanamadı.» Geçersiz anahtar kasaya yazılmaz.
- Stok ve fiyat: `POST /ms/product/tasks/price-stock-update`. Gövde `{ payload: { integrator: "Yetkin", skus: [...] } }`. `salePrice` yoksa fiyat alanı yazılmaz.
- Sipariş: `GET /rest/delivery/v1/shipmentPackages` (sayfa 100, en çok 20 sayfa, 14 gün). Satış durumları: created, picking, shipped, delivered, invoiced. Paket durumu yoksa stok düşmez. Bozuk satır atılır. Yabancı para birimi düşmez.

Kuyruk: `lib/commerce/n11-sync.ts`, `lib/commerce/n11-live.ts`, Inngest `n11-stock-push` (4 deneme) ve `n11-order-pull`.

## 3. Amazon SP-API (EU / TR)

İstemci: `lib/commerce/amazon-client.ts`. Satıcı yüzeyi `https://sellingpartnerapi-eu.amazon.com`. Ekim 2023 sonrası çağrı LWA erişim jetonu ile gider (`x-amz-access-token`). AWS imzası ve ek AWS anahtarı yoktur. Erişim jetonu saklanmaz.

- Jeton: `POST https://api.amazon.com/auth/o2/token`, `grant_type=refresh_token`. `invalid_grant` → «Amazon Refresh Token geçersiz.» `invalid_client` veya 401 → «Amazon Client ID veya Client Secret geçersiz.»
- El sıkışma: jetonun ardından `GET /sellers/v1/marketplaceParticipations`. Başarı, `A33AVAJ2PDY3EV` ve `isParticipating: true` satırı varsa vardır. Boş gövde başarı sayılmaz. Başka pazar «Bu satıcı Türkiye pazarında yetkili görünmüyor.»
- İlan kuyruğu: `PATCH /listings/2021-08-01/items/{sellerId}/{sku}?marketplaceIds=A33AVAJ2PDY3EV`. `productType` değeri `PRODUCT`, SP-API kısmi yama şablonudur; katalog türü uydurulmaz. HTTP başarısızlığı ilanı `FAILED` bırakır. Fiyat yaması yalnız gerçek `salePrice` varken gider.
- Feeds: `submitAmazonListingsFeed` belge oluşturur, dönen `https` adresine koyar ve `JSON_LISTINGS_FEED` gönderir. Tekil ilan kuyruğu bunu çağırmaz; aynı stok iki kez yazılmaz.
- Sipariş: Orders v0, `LastUpdatedAfter` 14 gün, sayfa 100. Sonraki sayfa yalnız `NextToken` ve `MarketplaceIds` taşır. Satırlar `/orders/v0/orders/{id}/orderItems`. Stok, Unshipped, PartiallyShipped, Shipped, InvoiceUnconfirmed için düşer. Durum yoksa düşmez. Pazar veya para birimi varsa ve Türkiye / TRY değilse satır atlanır. Kişisel veri istenmez. SKU 40 karakteri aşarsa kesilmez, satır düşer.

Kuyruk: `lib/commerce/amazon-sync.ts`, `lib/commerce/amazon-live.ts`, Inngest `amazon-stock-push` ve `amazon-order-pull`.

## 4. Arayüz

`OS_CHANNEL_CATALOG` içinde Amazon ve N11 `comingSoon: false`. «Yakında» rozeti ve pasif düğme bu bayrak kapalıyken çizilmez.

- N11: API Key, API Secret, isteğe bağlı Mağaza ID, aktif «Bağla».
- Amazon: Satıcı ID, Client ID, Client Secret, Refresh Token, aktif «Bağla».
- Açıklama: «Trendyol, Hepsiburada, Amazon ve N11 kanallarını aynı kimlikle bağlayıp stok ve siparişlerini tek kuyruktan eşitleyebilirsin.»
- Aynı paragrafta duran iki cümle korundu: ilan fiyatı ve stoğu kuyruğa alınır; mağaza masasının kanal sayfası durur. Ekran yayını «gönderildi» diye anlatmaz.
- Bağlı kanalda boş sır alanı yer tutucusu `••••••••`. Yer tutucu değer değildir; «Bağla» sır yeniden yazılmadan açılmaz. Sır ve yenileme jetonu yanıtta ve kokpit seçiminde yoktur. İpucu son dört hanedir.

Kamu vitrin metni bu turda değişmedi.

## 5. Test ve komutlar

Yeni dosya: `tests/commerce/channel-amazon-n11.test.ts`. Kapsar: N11 401 reddi ve kasa yazılmaması, kısa anahtar, geçerli mühür ve AAD, Amazon `invalid_grant`, Türkiye dışı katılım, yenileme jetonunun `apiSecret` ile açılmaması, lisanssız Amazon’un ağa çıkmaması, Trendyol bağının fetch çağırmaması, fiyatsız stok gövdesi, Feeds adımları, kokpitte mühür alanının seçilmemesi.

| Komut | Sonuç |
|---|---|
| `npx prisma generate` | 0. İstemci `generated/prisma` (7.9.1) |
| `npx tsc --noEmit` | 0 |
| `npx eslint .` | 0 |
| `npx vitest run` | 0. 444 dosya, 2771 test |
| `npm run verify:api-auth -- --check` | 0. 188 rota. Yeni rota eklenmedi |

Migrasyon bu oturumda uygulanmadı. Canlı veritabanına `20261202003000_commerce_amazon_n11_channels` geçmeden Amazon ve N11 kasa satırı yazılamaz.
