# E-Ticaret "API Ekle → Sonucu Gör → Bağla" — Fizibilite & Tasarım Tespit Raporu

**Kapsam:** Trendyol, Hepsiburada, Amazon TR ve N11 bağlantılarını tek ekrana indirme fizibilitesi.
**Yöntem:** Salt-okunur kod incelemesi. Kod değişikliği yapılmadı.

---

## 1. Yönetici Özeti

Önerilen akışın çekirdeği **zaten mevcut ve canlı**: `POST /api/commerce/stores/[storeId]/setup` üzerinde `action: "scan"` (kuru çalışma) ve `action: "activate"` (mühürlü bağlama) iki ayrı adım olarak çalışıyor. Kimlikler scan sırasında **hiçbir yere yazılmıyor** — yalnız istek gövdesinde bellekte taşınıp pazaryeri GET'ine gidiyor.

Eksik olan tek parça: "Sonucu Gör" adımında **uzaktan örnek veri** (3–5 ürün / son sipariş) gösterilmiyor. `verify*Connection` fonksiyonları tek kayıtlık GET atıp gövdeyi **atarak** `{ ok: true }` döndürüyor; önizleme satırı üretmiyor.

| Kanal | Zorunlu alan sayısı | Biçim kuralı (kaynak) | Mevcut salt-okunur test çağrısı | Örnek veri dönüyor mu? |
|---|---|---|---|---|
| Trendyol | 3: `supplierId`, `apiKey`, `apiSecret` | supplierId `^\d{4,20}$` — `channel-credentials.ts:50` | `verifyTrendyolConnection` → `GET /integration/order/sellers/{id}/v2/orders?size=1` (`trendyol-client.ts:263-298`) | Hayır — yalnız `verified: bool` |
| Hepsiburada | 3: `supplierId`, `apiKey`, `apiSecret` | `^[A-Za-z0-9]{4,40}$` + `\d{4}$` sonu — `channel-credentials.ts:42` | `verifyHepsiburadaConnection` → `GET /orders/merchantid/{id}?limit=1` (`hepsiburada-client.ts:231-264`) | Hayır |
| Amazon TR | 4: `sellerId`, `clientId`, `clientSecret`, `refreshToken` (+ sabit `marketplaceId=A33AVAJ2PDY3EV`) | sellerId `^[A-Z0-9]{10,16}$`, clientId `amzn1.application-oa2-client.*` — `channel-credentials.ts:64-66,123-145` | `verifyAmazonConnection` → LWA token + `GET /sellers/v1/marketplaceParticipations` (`amazon-client.ts:299-347`) | Hayır |
| N11 | 2 zorunlu: `appKey`, `appSecret`; `storeId` opsiyonel | appKey/appSecret 4–256 karakter — `channel-credentials.ts:108-122` | `verifyN11Connection` → `GET /ms/product-query?page=0&size=1` (`n11-client.ts:218-243`) | Hayır |

**Sonuç:** "Bilgileri Gir → Canlı Veriyi Gör" akışı fizibil; "Sonucu Gör"e örnek ürün/sipariş satırları eklemek için verify fonksiyonlarına hafif bir `preview` genişletmesi gerekir. Bağlama tarafı (`activate` → `connectChannel` → AES-256-GCM mühür) zaten tek adımda ve onaylı çalışıyor.

---

## 2. Mevcut Sürtünme ve Güvenlik Sınırları

### 2.1 Kimlik alanları ve kabul kuralı — TEK KAYNAK

- `lib/commerce/channel-credentials.ts` üç kanala (TY/HB/AMZ/N11) ait tüm alan doğrulamasını `credentialFieldErrors` içinde topluyor (satır 101–166). Sihirbaz, klasik kimlik masası (`os-service.ts:400-481 readChannelCredential`) ve setup servisi (`setup-service.ts:68-136 readSetupCredentials`) **aynı** kuralları çağırıyor — alan sayısı ve format değişikliği tek dosyada.
- N11'de `storeId` opsiyonel (`channel-credentials.ts:118-120`), Amazon'da `marketplaceId` kullanıcıdan alınmaz, sabit TR kimliğine zorlanır (`amazon-client.ts:93-96`).

### 2.2 Mevcut kayıt / lisans kapıları

Bir satıcının `/panel/e-ticaret` veya `/magazam/[storeId]/kurulum` üzerinden kanala bağlanması için:

1. **Oturum:** `requirePageSession()` sayfa katmanında (`kurulum/page.tsx:11`, `panel/e-ticaret/page.tsx:17`); API'de `requireSession` (`setup-handlers.ts:50,60`).
2. **Mağaza sahipliği:** `ownedStore → commerce.findStoreForOwner(userId, storeId)` (`setup-service.ts:216-218,269`). StoreId'siz akış yok — havuz mağazası bile önce `ensurePoolStore` ile açılır (`os-service.ts:554,530`).
3. **Lisans — yalnız BAĞLAMA'da:** `connectChannel` içinde `commerceLicenseActive` kontrolü 403 döner (`os-service.ts:589-593`). `TRIALING`, `ACTIVE`, `PAST_DUE` (grace) aktif sayılır (`subscription.ts:40-58`). **`scan` aksiyonunda lisans kontrolü YOK** — `scanChannelSetup` yalnızca sonucu `licensed` bayrağı olarak raporluyor (`setup-service.ts:282,300`). Bu, "trial öncesi canlı önizleme" fikriyle **doğrudan uyumlu**.
4. **Klasik kimlik masası da lisanslı:** `putTrendyolCredential` → `marketplace-service.ts:94-105` aynı kapıyı uygular (P0.4).

### 2.3 Trial / kart doğrulaması öncesi salt-okunur önizleme çelişir mi?

**Hayır — mevcut mimariyle çelişmez**, koşullarla:

- `scanChannelSetup` zaten lisanssız çalışıyor ve uzak doğrulama yalnız GET yapıyor (`setup-service.ts:253-303`, `verifySetupCredentials` yorumu satır 138: "Yalnız GET; hiçbir pazaryeri yazması yapılmaz").
- Kimlik DB'ye yazılmıyor; scan yanıtında sır hiçbir yerde saklanmıyor — istek gövdesi `credentials` alanı request ömrüyle sınırlı.
- **Ancak** iki sınır var:
  - StoreId şart: önizleme için satıcının önce bir mağazası (havuz dahil) olmalı. "Mağazasız tek ekran" vizyonu `ensurePoolStore` yolunu kullanabilir (`os-service.ts:518-534`).
  - **Rate-limit yok:** `/api/commerce/stores/[storeId]/setup` şu an `matchEdgeRateLimit` (`http-rate-limit.ts:226-287`) kapsamında değil; scan her çağrıda pazaryerine giden gerçek HTTP yapıyor → credential brute-force / kota suistimali için `HTTP_RATE_LIMITS`'a yeni bir kova (örn. `commerceSetupScanUser` ~10/10dk) eklenmesi gerekir.
- Mühürleme: `activate` → `connectChannel` → `broadcastKey` düz metni `sealCommerceCredential(..., "apiKey", storeId, env, kind)` ile AES-256-GCM mühürlenir (`os-service.ts:628-642`) ve `commerceMarketplaceCredential` satırına `supplierSeal/apiKeySeal/apiSecretSeal/refreshTokenSeal` olarak yazılır (`os-service.ts:663-702`). AAD `field:storeId:channel`'a bağlı (`credential-seal.ts:34-40`) — kanal değiştirme saldırısına kapalı.

### 2.4 UI mevcut durumu

- `setup-wizard.tsx` (`/magazam/[storeId]/kurulum`): kanal sekmesi → alanlar → **"Tara" (scan)** → sonuç kartı (`dryRun` rozeti, `setup-wizard.tsx:263`) → **"Bağla" (activate, `confirm:true` + `window.confirm`)**. Yani 3 adım (gir → gör → bağla) zaten kurulu; "tek ekran" hedefi esas olarak os-cockpit tarafında.
- `os-cockpit.tsx` `ChannelTab` (satır 826+): her kanal kartında doğrudan input + Bağla/Kes butonları; lisans yoksa amber uyarı bandı (`licenseBlock`, satır 861-875) ve **hiçbir credential alanı gönderilmeden** bağlantı 403 alır. Burada scan/önizleme adımı **yok** — "Bağla" tek tıkta mühürlüyor, hata ancak sunucu 422'siyle dönüyor. `POST /api/commerce/os` → `postOsCockpit` → `connectChannel` (`os-handlers.ts`, `os-service.ts`).

---

## 3. Önerilen Teknik Mimari

### 3.1 API kontratı — yeni rota GEREKMEZ, mevcut `setup` genişletilir

`POST /api/commerce/stores/[storeId]/setup` zaten `action`-tabanlı. Öneri:

```jsonc
// action: "scan" — mevcut; yanıtı zenginleştir
{
  "channel": "TRENDYOL",
  "dryRun": true,
  "remote": {
    "verified": true,
    "sellerLabel": "...",          // YENİ: kanalın kimlikten döndürdüğü mağaza adı/ID
    "sampleListings": [            // YENİ: en fazla 5 satır
      { "name": "...", "barcode": "...", "priceMinor": 129900, "stock": 7 }
    ],
    "sampleOrders": [              // YENİ: en fazla 3 satır (yoksa boş)
      { "orderNumber": "...", "status": "...", "placedAt": "..." }
    ]
  },
  "catalog": { /* mevcut — yerel özet */ },
  "listings": { /* mevcut */ },
  "licensed": true | null          // mevcut
}
```

**Uygulama:**

- `verifyTrendyolConnection` / `verifyHepsiburadaConnection` / `verifyN11Connection` bugün `size=1/limit=1` ile tek kayıt çekip atıyor. `pullTrendyolOrderPage` / `pullHepsiburadaOrderPage` / `pullN11OrderPage` ve Amazon `pullAmazonOrderPage` zaten parse edilmiş sipariş listesi döndürüyor — scan bunları `size=5` ile çağırıp **yalnız özet alanları** (numara, durum, tarih) yanıta koyabilir. Pazaryeri **ürün** listesi için: Trendyol `GET /integration/product/sellers/{id}/products` (yeni, hafif), HB listing API, Amazon `listingsItems` GET, N11 `product-query` — hepsi GET, yazma yok.
- Amazon'da `verifyAmazonConnection` zaten LWA token + marketplaceParticipations yapıyor; sample için `pullAmazonOrderPage` (`amazon-client.ts:528-555`, `LastUpdatedAfter` 14 gün penceresi) hazır.
- `scanChannelSetup` (`setup-service.ts:258`) yanıtına `remote.samples` eklenir; `verifySetupCredentials` yerine yeni `previewSetupCredentials` dönen zengin tip — **mevcut `ok/error` sözleşmesi korunur**, geriye uyumluluk tam.

### 3.2 UI adımları — tek ekrana iniş

**Hedef ekran:** `/panel/e-ticaret` → `os-cockpit.tsx` `ChannelTab`. Öneri:

1. `ChannelTab` içine her kanal kartına mevcut `SetupWizard`'ın mini sürümü: alanlar → **"Bağlantıyı Test Et"** (`action:"scan"`) → inline sonuç (✓ mağaza adı + örnek ilan/sipariş) → **"Bağla"** (`action:"activate"`, `confirm:true`).
2. `setup-wizard.tsx` zaten bu akışı `/magazam/[storeId]/kurulum`'da çalıştırıyor — os-cockpit kartları aynı `/setup` endpoint'ini çağıracak şekilde küçük bir `ChannelConnectCard` bileşenine taşınabilir; **yeni state makinesi yazmaya gerek yok** (`busy: "scan" | "activate"` deseni `setup-wizard.tsx:88` aynen kopyalanır).
3. `activate` öncesi UI koşulu: `scan.remote.verified === true` zorunlu (`setup-wizard.tsx:310`'daki `disabled` kuralı aynen taşınır) — "görmeden bağlanamaz" invariant'ı korunur.
4. `os-cockpit`'ta `licenseBlock` bandı (satır 861) **korunur ama yalnız activate'i kilitler**; scan/test butonu lisanssız da aktif kalır → "Trial öncesi canlı önizleme" vaadi UI'da da gerçekleşir. (Sunucu tarafında `scanChannelSetup`'ın lisanssız olduğu zaten doğrulandı — değişiklik yalnız `ChannelTab`'in `disabled` koşulunda.)

### 3.3 Güvenlik / rate-limit kuralları

- **Bellek içi doğrulama:** scan gövdesindeki `credentials` nesnesi `readSetupCredentials` → `verifySetupCredentials` hattından geçer; hiçbir `sealCommerceCredential`/`upsert` çağrılmaz. Bu invariant `scanChannelSetup` içinde yapısal olarak korunuyor — genişletmede de bozulmamalı (test: `tests/commerce/` altına "scan DB'ye yazmaz" iddiası).
- **"Bağla"da mühür:** yalnız `activate` → `connectChannel` (`os-service.ts:628-702`) — değişiklik yok.
- **Rate-limit (YENİ, zorunlu):** `HTTP_RATE_LIMITS`'a örn. `commerceSetupScanUser: { keyPrefix: "commerce-setup-scan-user", limit: 10, windowMs: TEN_MINUTES_MS }` + `matchEdgeRateLimit`'e `/api/commerce/stores/*/setup` POST eşlemesi. Gerekçe: scan pazaryerine gerçek giden HTTP yapar; sınırsız credential denemesi hem marketplace kotasını yer hem brute-force yüzeyi açar. Store-sahipliği zaten `findStoreForOwner` ile var; ek olarak `extraIdentity = user.id` ile kullanıcı başına sayım önerilir.
- **Yanıt hijyeni:** `sampleListings/sampleOrders` alanları allowlist parse'dan geçmeli (`readTrendyolOrderPackages` deseni — bilinmeyen alan düşer, `trendyol-client.ts:148-160`). Sır/token hiçbir yanıt alanına konmaz; Amazon `clientSecret`/`refreshToken` zaten verify içinde kullanılıp atılıyor.
- **Log:** scan'de credential loglanmaz; mevcut `logEvent` disiplini (`os-service.ts:578-585`) korunur.

### 3.4 Etkilenen dosyalar (özet)

| Dosya | Değişiklik |
|---|---|
| `lib/commerce/setup-service.ts` | `scanChannelSetup` yanıtına `remote.samples`; yeni `previewSetupCredentials` (opsiyonel) |
| `lib/commerce/trendyol-client.ts` (+ hb/amazon/n11) | verify fonksiyonlarına opsiyonel `preview` modu veya sample-çekme yardımcıları |
| `components/commerce/os-cockpit.tsx` | `ChannelTab`'e mini test→gör→bağla akışı |
| `components/commerce/setup-wizard.tsx` | sample satırlarını render (küçük ek) |
| `lib/kernel/security/http-rate-limit.ts` | yeni `commerceSetupScanUser` kovası + path eşlemesi |
| `app/api/commerce/stores/[storeId]/setup/route.ts` | değişiklik gerekmeyebilir (action zaten var) |

---

## 4. Tahmini Efor ve Riskler

**Efor (kabaca):**

- Backend preview genişletmesi: 1–2 gün (4 kanal × sample parse + allowlist; testler `tests/commerce/` altında mevcut `fetchImpl` stub deseniyle).
- Rate-limit kovası: ~1 saat.
- UI (`os-cockpit` kart akışı + `setup-wizard` sample görünümü): 1–2 gün.
- Toplam: **~3–5 gün** tek geliştirici; en riskli parça Amazon/N11 sample uçlarının gerçek payload şekillerinin canlı doğrulanması (mock'lar `tests/commerce/channel-amazon-n11.test.ts`'te var ama gerçek API alan adları farklılaşabilir → allowlist parser'lar toleranslı yazılmalı).

**Riskler:**

1. **Pazaryeri rate limitleri:** scan'i agresif kullanmak TY/HB tarafında 429 üretebilir; sample `size=5` sınırı ve kullanıcı başına rate-limit bunu kapatır.
2. **Lisans invariant'ı:** scan'in lisanssız kalması bilinçli bir ürün kararı (trial hunisi); "lisanssızken bile uzak doğrulama" kötüye kullanım riskini rate-limit + store-sahipliği ile dengelemek gerekir. `licensed` bayrağı UI'da "Bağla" öncesi uyarı olarak kalmalı.
3. **Mağazasız önizleme:** tek-ekran vizyonu storeId'siz de çalışmak isterse `ensurePoolStore` otomatik havuz açıyor (`os-service.ts:530`) — ek maliyet düşük ama "hangi mağazaya bağlanacak" belirsizliği UX'te çözülmeli.
4. **Amazon LWA token maliyeti:** her scan LWA token POST'u yapar (`amazon-client.ts:212-251`); Amazon tarafında token uç noktası rate-limit'lidir → aynı rate-limit kovası kritik.
5. **Geriye uyumluluk:** `action:"scan"` yanıtına alan eklemek güvenli; `remote.verified` sözleşmesi korunmalı (eski `setup-wizard` ve testler buna bağlı).

**Özet karar:** Fizibil — çekirdek (credential doğrulama + kuru çalışma + mühürlü bağlama) zaten var ve güvenlik mimarisiyle uyumlu. Gerekli iş esas olarak (a) scan yanıtına örnek uzak veri, (b) `os-cockpit`'a aynı akışın taşınması, (c) eksik olan tek güvenlik parçası olan rate-limit kovası.
