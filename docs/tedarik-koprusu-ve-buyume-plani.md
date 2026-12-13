# Tedarik Köprüsü & Büyüme Paketi — Teknik Tasarım ve Sprint Planı

**Tarih:** 13 Aralık 2026  
**Durum:** Uygulamaya hazır tasarım (kod değişikliği yok)  
**Dayanak tarama:** `prisma/schema/commerce.prisma`, `lib/commerce/*`, `components/commerce/*`, `lib/tezgah/*`, `components/tezgah/*`, `app/api/commerce/*`, `/magaza/[slug]`, `/pazaryeri-kar-hesaplama`, `docs/e-ticaret-modul-raporu.md`

---

## 0. Mimari bağlama (mevcut gerçek)

| Katman | Bugün | Bu planda |
|---|---|---|
| Katalog kaynağı | `CommerceCatalogSource`: `MANUAL` \| `MANUAL_CSV` \| `TEZGAH_PAZARYERI` | `SUPPLIER_FEED` eklenir |
| Stok | Append-only `StockLedger` + `approvedStockQty`; uzak stok `on_hand_qty` üzerine yazılmaz | Tedarikçi stok **aynalanır**, merkez stok yalnız satıcı onayıyla yükselir |
| Kâr / taban | `CommerceUnitEconomics` + `CommerceChannelPriceRule.manualFloorMinor` / `minMarginBps` + `repricer.ts` | Tedarikçi taban fiyatı `manualFloorMinor` kaynağı olur |
| Vitrin | `/magaza/[slug]` → WhatsApp sipariş linki; kart tahsilatı yok | Pixel + kupon + BYO-POS (satıcı kendi POS’u) |
| Platform kasası | PayTR **Merchant ≠ Split**; lisans/cüzdan Yetkin merchant OID | Tedarik ve BYO-POS’ta Yetkin **ödemeye aracılık etmez** |
| Lead magnet | `/pazaryeri-kar-hesaplama` + `MarketplaceProfitAuditForm` (istemci-side, kayıt yok) | Aynı desen: sanal POS + desi hesaplayıcılar |
| Kimlik mühürü | `ccred1:` + AAD `alan:storeId:KANAL` (`credential-seal.ts`) | BYO-POS anahtarları aynı mühür ailesi (`OWN_STORE` / `PAYTR` / `IYZICO`) |
| Auth haritası | Her `route.ts` → `ROUTE_AUTH_MAP` + `web-only-write-routes` | Yeni rotalar aynı üçlüye yazılır; `verify:api-auth -- --check` |

**Sıfır finansal risk (Modül 1):** Yetkin; tedarikçi ↔ satıcı arasında para tutmaz, escrow açmaz, komisyon kesmez, PayTR split kullanmaz. Köprü yalnız katalog + AI içerik + sipariş **iletisi** + stok/kargo **senkron görünürlüğüdür**. Para akışı satıcı ↔ tedarikçi (havale/EFT veya kendi anlaşmaları) ve müşteri ↔ satıcı (WhatsApp veya BYO-POS) hattındadır.

---

## 1. Modül 1 — Üreticiden Mağazaya AI Destekli Tedarik & İçerik Köprüsü

### 1.1 Çalışma modeli (sıfır finansal risk)

```
[Tedarikçi]  --XML/CSV/manuel-->  SupplierCatalogItem
                                      |
                                      v
[Satıcı]  --"Mağazama Aktar & AI ile Özgünleştir"-->  CommerceProduct (source=SUPPLIER_FEED)
                                      |
                                      +--> CommerceUnitEconomics.costMinor = tedarikçi taban
                                      +--> ChannelPriceRule.manualFloorMinor (kilit)
                                      |
[Müşteri siparişi] --> CommerceFulfillmentOrder (OWN_STORE / kanal)
                                      |
                                      v
                          SupplierOrderForward (ileti / webhook / e-posta)
                                      |
                                      v
                               [Tedarikçi sevkiyat]
                                      |
                                      v
                          StockLedger + cargo tracking sync (salt görünürlük)
```

**Yetkin yapmaz:** tahsilat, iade kasası, tedarikçi ödemesi, stok finansmanı, dropship komisyonu.  
**Yetkin yapar:** feed parse, AI özgünleştirme, taban fiyat kilidi, sipariş iletisi, stok/kargo ayna, plan kapısı.

### 1.2 Prisma modelleri (öneri — `prisma/schema/commerce.prisma` genişlemesi)

Mevcut `CommerceStore` / `CommerceProduct` / `StockLedger` / ekonomi tablolarına **ek** modeller. Para birimi TRY; tutarlar `*_minor` (kuruş).

```prisma
enum SupplierFeedFormat {
  XML
  CSV
  MANUAL
}

enum SupplierLinkStatus {
  PENDING
  ACTIVE
  PAUSED
  REVOKED
}

enum SupplierCatalogItemStatus {
  ACTIVE
  STALE
  REMOVED
}

enum SupplierOrderForwardStatus {
  QUEUED
  SENT
  ACKED
  FAILED
}

enum CommerceCatalogSource {
  MANUAL
  MANUAL_CSV
  TEZGAH_PAZARYERI
  SUPPLIER_FEED   // yeni
}

/// Tedarikçi kimliği. Ödeme hesabı tutulmaz; iletişim ve feed adresi tutulur.
model SupplierProfile {
  id              String   @id @default(cuid())
  ownerUserId     String   @map("owner_user_id") // profili açan kullanıcı (üretici veya broker)
  displayName     String   @db.VarChar(120)
  contactEmail    String   @db.VarChar(160)
  contactPhone    String?  @db.VarChar(20)
  /// Feed URL (https). Boşsa yalnız manuel / yükleme.
  feedUrl         String?  @map("feed_url") @db.VarChar(500)
  feedFormat      SupplierFeedFormat @default(CSV) @map("feed_format")
  /// Feed auth varsa mühür; düz anahtar yazılmaz. AAD: feedAuth:supplierId:SUPPLIER
  feedAuthSeal    String   @default("") @map("feed_auth_seal") @db.Text
  feedAuthHint    String   @default("") @map("feed_auth_hint") @db.VarChar(4)
  /// Sipariş iletisi: e-posta | HTTPS webhook | manuel panoya kopya
  orderNotifyEmail String? @map("order_notify_email") @db.VarChar(160)
  orderWebhookUrl  String? @map("order_webhook_url") @db.VarChar(500)
  orderWebhookSeal String  @default("") @map("order_webhook_seal") @db.Text
  lastSyncedAt    DateTime? @map("last_synced_at")
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")

  owner   User                  @relation(...)
  items   SupplierCatalogItem[]
  links   StoreSupplierLink[]
  forwards SupplierOrderForward[]

  @@index([ownerUserId, createdAt])
  @@map("supplier_profiles")
}

/// Feed satırı. Satıcı kataloğuna kopyalanmadan önce burada yaşar.
model SupplierCatalogItem {
  id                String @id @default(cuid())
  supplierId        String @map("supplier_id")
  /// Tedarikçi SKU / barkod anahtarı (feed içi tekil).
  externalSku       String @map("external_sku") @db.VarChar(64)
  barcode           String? @db.VarChar(14)
  title             String @db.VarChar(200)
  description       String @db.Text
  category          String @db.VarChar(80)
  attributesJson    Json   @default("[]") @map("attributes_json")
  imageUrlsJson     Json   @default("[]") @map("image_urls_json")
  /// Tedarikçi taban / alış fiyatı, kuruş. Satıcı satış fiyatı bu değerin altına inemez (kilit).
  wholesaleMinor    Int    @map("wholesale_minor")
  /// Önerilen MSRP (opsiyonel).
  msrpMinor         Int?   @map("msrp_minor")
  /// Ayna stok. Merkez approvedStockQty değildir.
  availableQty      Int    @default(0) @map("available_qty")
  desiGrams         Int    @default(0) @map("desi_grams")
  vatBps            Int    @default(2000) @map("vat_bps")
  status            SupplierCatalogItemStatus @default(ACTIVE)
  contentHash       String @map("content_hash") @db.VarChar(64) // özgünleştirme / diff
  lastSeenAt        DateTime @map("last_seen_at")
  createdAt         DateTime @default(now()) @map("created_at")
  updatedAt         DateTime @updatedAt @map("updated_at")

  supplier SupplierProfile @relation(...)
  links    StoreSupplierLink[] // aktarılan ürün izi (opsiyonel join tablosu yerine product FK)

  @@unique([supplierId, externalSku])
  @@index([supplierId, status, updatedAt])
  @@map("supplier_catalog_items")
}

/// Mağaza ↔ tedarikçi bağlantısı + aktarılan ürün izi.
model StoreSupplierLink {
  id                 String @id @default(cuid())
  storeId            String @map("store_id")
  supplierId         String @map("supplier_id")
  catalogItemId      String? @map("catalog_item_id") // null = yalnız katalog erişimi
  commerceProductId  String? @map("commerce_product_id")
  status             SupplierLinkStatus @default(PENDING)
  /// Satıcının seçtiği hedef marj (bps). Taban = wholesale + marj.
  targetMarginBps    Int @default(1500) @map("target_margin_bps")
  /// true iken satış fiyatı wholesaleMinor altına yazılamaz (repricer + ürün PATCH).
  floorLocked        Boolean @default(true) @map("floor_locked")
  /// AI özgünleştirme çıktısının hash'i; kopya içerik denetimi.
  rewrittenHash      String @default("") @map("rewritten_hash") @db.VarChar(64)
  lastStockSyncAt    DateTime? @map("last_stock_sync_at")
  createdAt          DateTime @default(now()) @map("created_at")
  updatedAt          DateTime @updatedAt @map("updated_at")

  store        CommerceStore        @relation(...)
  supplier     SupplierProfile      @relation(...)
  catalogItem  SupplierCatalogItem? @relation(...)
  product      CommerceProduct?     @relation(...)

  @@unique([storeId, catalogItemId])
  @@index([storeId, status])
  @@index([supplierId, status])
  @@map("store_supplier_links")
}

/// Sipariş iletisi sicili. Para yok; fulfillment satırına bağlıdır.
model SupplierOrderForward {
  id                  String @id @default(cuid())
  storeId             String @map("store_id")
  supplierId          String @map("supplier_id")
  fulfillmentOrderId  String @map("fulfillment_order_id")
  linkId              String? @map("link_id")
  status              SupplierOrderForwardStatus @default(QUEUED)
  payloadJson         String @map("payload_json") @db.Text // SKU, adet, adres özeti
  attemptCount        Int @default(0) @map("attempt_count")
  lastError           String @default("") @map("last_error") @db.VarChar(500)
  externalAckRef      String @default("") @map("external_ack_ref") @db.VarChar(64)
  cargoTrackingCode   String @default("") @map("cargo_tracking_code") @db.VarChar(64)
  sentAt              DateTime? @map("sent_at")
  ackedAt             DateTime? @map("acked_at")
  createdAt           DateTime @default(now()) @map("created_at")
  updatedAt           DateTime @updatedAt @map("updated_at")

  store       CommerceStore             @relation(...)
  supplier    SupplierProfile           @relation(...)
  fulfillment CommerceFulfillmentOrder  @relation(...)
  link        StoreSupplierLink?        @relation(...)

  @@unique([fulfillmentOrderId, supplierId])
  @@index([storeId, status, createdAt])
  @@map("supplier_order_forwards")
}
```

**`CommerceProduct` ek kolonlar (hafif):**

| Kolon | Amaç |
|---|---|
| `supplierLinkId` (nullable FK) | Kaynak izi; UI “Tedarikçi” rozeti |
| `source = SUPPLIER_FEED` | Mevcut `CommerceCatalogSource` genişlemesi |

**Bilerek ayrı tutulmaz:** Tedarikçi stok `StockLedger`'a `CHANNEL_SALE` gibi yazılmaz. Ayna stok `SupplierCatalogItem.availableQty` + `StoreSupplierLink.lastStockSyncAt`; satıcı “stok çek” dediğinde mevcut `INBOUND_DRAFT → INBOUND_APPROVED` yolu kullanılır (`set-stock.ts`).

### 1.3 API rotaları

Önek: `/api/commerce/suppliers/...` ve mağaza altı köprü.

| Method | Path | `auth` | Görev |
|---|---|---|---|
| GET, POST | `/api/commerce/suppliers` | session | Tedarikçi profil liste / oluştur |
| GET, PATCH | `/api/commerce/suppliers/[supplierId]` | session | Profil güncelle |
| POST | `/api/commerce/suppliers/[supplierId]/feed/sync` | session | XML/CSV çek veya yükle → `SupplierCatalogItem` upsert |
| POST | `/api/commerce/suppliers/[supplierId]/feed/upload` | session | Manuel CSV/XML gövde |
| GET | `/api/commerce/suppliers/[supplierId]/catalog` | session | Katalog sayfalama (sahip veya bağlı mağaza) |
| POST | `/api/commerce/stores/[storeId]/suppliers/link` | session | `StoreSupplierLink` PENDING→ACTIVE |
| DELETE | `/api/commerce/stores/[storeId]/suppliers/[linkId]` | session | Bağlantı REVOKED |
| GET | `/api/commerce/stores/[storeId]/suppliers/catalog` | session | Bağlı tedarikçi katalogları (mağaza görünümü) |
| POST | `/api/commerce/stores/[storeId]/suppliers/import` | session | **Mağazama Aktar & AI ile Özgünleştir** |
| POST | `/api/commerce/stores/[storeId]/suppliers/stock-sync` | session | Ayna stok yenile (çekim) |
| POST | `/api/commerce/stores/[storeId]/orders/[orderId]/forward-supplier` | session | Manuel iletim tetik |
| POST | `/api/commerce/webhooks/supplier/[supplierId]` | webhook | Tedarikçi ACK / kargo kodu |

**Harita güncellemesi (zorunlu):**  
`lib/kernel/security/route-auth-map.ts` + `lib/kernel/http/web-only-write-routes.ts` + her `route.ts` içinde `export const auth`.

### 1.4 Lib / UI dosya haritası

| Dosya | Rol |
|---|---|
| `lib/commerce/supplier/types.ts` | DTO, enum |
| `lib/commerce/supplier/validate.ts` | Feed satır doğrulama |
| `lib/commerce/supplier/feed-csv.ts` | CSV parse (mevcut `imports/csv` + `pazaryeri-bridge` deseni) |
| `lib/commerce/supplier/feed-xml.ts` | XML → satır |
| `lib/commerce/supplier/sync.ts` | Upsert + `contentHash` |
| `lib/commerce/supplier/import-rewrite.ts` | AI özgünleştirme + kopya denetimi |
| `lib/commerce/supplier/floor-lock.ts` | `wholesaleMinor` → `manualFloorMinor` + PATCH/repricer gate |
| `lib/commerce/supplier/forward.ts` | `SupplierOrderForward` kuyruk / gönder |
| `lib/commerce/supplier/handlers.ts` | HTTP handlers (mevcut `handlers.ts` stili) |
| `lib/commerce/supplier/service.ts` | Sahiplik + plan kapısı |
| `components/commerce/supplier-catalog-panel.tsx` | Kokpit / magazam katalog |
| `components/commerce/supplier-import-dialog.tsx` | Aktar + marj + AI önizleme |
| Kokpit sekmesi | `os-rules.ts` → örn. `tedarik` veya `havuz` alt bölümü |

### 1.5 "Mağazama Aktar & AI ile Özgünleştir" akışı

1. Satıcı katalog satırı seçer → `targetMarginBps` + isteğe bağlı satış fiyatı.
2. Sunucu `floor = wholesaleMinor` (veya `profitablePriceMinor` ile min marjlı taban) hesaplar; satış fiyatı `< floor` ise **fail-closed**.
3. AI özgünleştirme (Tezgâh `ecommerce-bridge` / `parseEcommerceCardMarkdown` + Tezgâh ürün kartı motoru deseni):
   - Girdi: tedarikçi `title` + `description` + kategori.
   - Çıktı: yeni başlık/açıklama; **sayılar AI’dan gelmez** (fiyat/stok sunucu).
   - `rewrittenHash = sha256(normalizedOutput)`; `contentHash` ile benzerlik eşiği aşılırsa (ör. Jaccard / basit token overlap ≥ %85) **reddet** veya ikinci rewrite zorunlu.
4. `CommerceProduct` + `CommerceVariant` oluştur (`source: SUPPLIER_FEED`).
5. `CommerceUnitEconomics`: `costMinor = wholesaleMinor`, `desiGrams`, `vatBps`.
6. `CommerceChannelPriceRule` (OWN_STORE + istenen kanallar): `manualFloorMinor = floor`, `minMarginBps = targetMarginBps`, `basePriceMinor = satıcı fiyatı`.
7. Stok: varsayılan `approvedStockQty = 0` + isteğe bağlı `INBOUND_DRAFT` (ayna `availableQty` kadar); onay mevcut stok masasında.
8. `StoreSupplierLink` ACTIVE + `commerceProductId`.

**Kopya içerik önleme (kabul kuralı):** Aktarılan metin, tedarikçi `contentHash` ile aynı veya eşik üstü benzerlikte yayınlanamaz (`ACTIVE` ürün). Taslak (`DRAFT`) kaydedilebilir; yayın `PATCH status=ACTIVE` kapısında yeniden denetlenir.

**Taban fiyat kilidi:** `floor-lock.ts` ürün/varyant fiyat PATCH ve `repricer` kararında `HOLD_AT_FLOOR` zorunlu; `floorLocked=false` yalnız GROWTH+ ve açık onay ile.

### 1.6 Stok / kargo senkronizasyonu

| Olay | Davranış |
|---|---|
| Feed sync | `availableQty` güncellenir; `approvedStockQty` **dokunulmaz** |
| Satıcı “ayna stoğu çek” | Mevcut inbound draft/onay yolu; uzak stok üzerine yazma yasağı korunur |
| OWN_STORE / kanal satışı | Mevcut `StockLedger` + fulfillment |
| Fulfillment `NEW` + ürünün `supplierLinkId` dolu | `SupplierOrderForward` QUEUED → e-posta/webhook |
| Tedarikçi webhook ACK | `ACKED` + opsiyonel `cargoTrackingCode` → `CommerceFulfillmentOrder.cargoTrackingCode` |
| İleti başarısız | `FAILED` + inbox `STOCK_ALERT` / `ORDER` satırı |

### 1.7 Plan kapısı

`plan-gates.ts` → yeni feature: `"supplierBridge"`.

| Plan | Davranış |
|---|---|
| STARTER | Yok (upsell) |
| GROWTH | 1 aktif tedarikçi bağlantısı / mağaza, 500 aktarım SKU |
| SCALE | Sınırsız + öncelikli feed sync |

---

## 2. Modül 2 — iCanad Esinlenmeli Dönüşüm & Lead Magnet Paketi

### 2.1 Mağaza pixel ayarları (`/magazam/[storeId]`) + vitrin enjeksiyonu

**Veri modeli** (`CommerceStore` genişlemesi veya 1:1 `CommerceStorefrontPixels`):

```prisma
model CommerceStorefrontPixels {
  storeId           String @id @map("store_id")
  ga4MeasurementId  String @default("") @map("ga4_measurement_id") @db.VarChar(32)  // G-XXXXXXXX
  metaPixelId       String @default("") @map("meta_pixel_id") @db.VarChar(32)
  tiktokPixelId     String @default("") @map("tiktok_pixel_id") @db.VarChar(32)
  /// Satıcı rızası: müşteri vitrinde üçüncü taraf etiket yüklenebilir.
  enabled           Boolean @default(false)
  updatedAt         DateTime @updatedAt @map("updated_at")
  store CommerceStore @relation(...)
  @@map("commerce_storefront_pixels")
}
```

**UI:** `/magazam/[storeId]` kimlik kartının altına `StorePixelsForm` (yalnız ölçüm ID; gizli token yok).  
**API:** `PATCH /api/commerce/stores/[storeId]/pixels` (session).  
**Vitrin:** `app/(public)/magaza/[slug]/page.tsx` + ince client `StorefrontPixelBootstrap`:

- Platform GA4 (`ga4-consent-scripts`) ile **karışmaz**; satıcı pikseli ayrı script.
- Yalnız `enabled && view` doluyken basılır.
- Event minimum set: `PageView`, `ViewContent` (ürün), `InitiateCheckout` (WhatsApp veya BYO-POS tıklanınca), `Purchase` (BYO-POS CLEARED sonrası — istemci `transaction_id` = fulfillment/order id; PII yok).
- CSP: edge politikasına `connect-src` / `script-src` için Meta/TikTok/GA domain allowlist **mağaza bazlı dinamik değil** — sabit allowlist + ID parametresi (mevcut GA4 CSP testleri: `tests/kernel/ga4-funnel.test.ts` deseni).

### 2.2 Mağaza içi indirim kuponu

```prisma
enum StoreCouponType {
  PERCENT_BPS   // örn. 1000 = %10
  FIXED_MINOR   // kuruş indirim
}

model CommerceStoreCoupon {
  id              String @id @default(cuid())
  storeId         String @map("store_id")
  code            String @db.VarChar(32) // normalize: upper, trim
  type            StoreCouponType
  value           Int    // bps veya minor
  minSubtotalMinor Int   @default(0) @map("min_subtotal_minor")
  maxRedemptions  Int?   @map("max_redemptions")
  redeemedCount   Int    @default(0) @map("redeemed_count")
  startsAt        DateTime @map("starts_at")
  endsAt          DateTime? @map("ends_at")
  active          Boolean @default(true)
  /// Tedarikçi taban kilidini aşamaz: net satış ≥ floor.
  respectFloor    Boolean @default(true) @map("respect_floor")
  createdAt       DateTime @default(now()) @map("created_at")

  store CommerceStore @relation(...)
  @@unique([storeId, code])
  @@index([storeId, active])
  @@map("commerce_store_coupons")
}
```

**Kontrol:** `lib/commerce/storefront-coupon.ts` — saf fonksiyon: `applyCoupon({ lines, code, floors })` → indirimli tutar veya hata.  
**API:** CRUD `/api/commerce/stores/[storeId]/coupons` (session); vitrin `POST /api/commerce/storefront/[slug]/quote` (public, rate-limit) yalnız fiyat önizlemesi — stok düşmez.  
**UI:** Magazam kupon listesi + vitrinde kod alanı (BYO-POS veya WhatsApp öncesi).

### 2.3 Lead magnet sayfaları (pazaryeri-kar deseni)

Referans iskelet:

- Sayfa: `app/(public)/pazaryeri-kar-hesaplama/page.tsx` → `PublicHero` + form + `TipPanel` + `PAGE_SEO` + JsonLd
- Saf matematik: `lib/commerce/marketplace-profit-audit.ts` (DB yok, kayıt yok)
- Form: `components/commerce/marketplace-profit-audit-form.tsx`
- CTA: `/e-ticaret#eticaret-planlar`

| Rota | Lib | Form bileşeni | SEO anahtarı | CTA |
|---|---|---|---|---|
| `/sanal-pos-komisyon-hesaplama` | `lib/commerce/pos-fee-audit.ts` | `PosFeeAuditForm` | `PAGE_SEO.sanalPosKomisyon` | `/e-ticaret#eticaret-planlar` |
| `/kargo-desi-hesaplama` | `lib/commerce/desi-shipping-audit.ts` | `DesiShippingAuditForm` | `PAGE_SEO.kargoDesi` | aynı |

**Sanal POS hesap:** satıcı tutarı + PayTR/iyzico/param vb. oran + sabit ücret + taksit → net tahsilat / efektif maliyet % (kuruş, float yok). Preset tablosu kodda (profit-audit komisyon preset gibi).  
**Desi hesap:** en × boy × yükseklik (cm) → desi; `CommerceShippingTariff` varsayılan baremleri veya sabit sektör tablosu → tahmini kargo (mevcut `economics-defaults` / tariff mantığı).  
Ana sayfa araç listesine ek (`app/(public)/page.tsx` Calculator satırı) + `lib/copy/seo.ts` + `tests/copy/seo-surface.test.ts`.

### 2.4 BYO-POS — satıcının kendi PayTR / iyzico anahtarı

**İlke:** Yetkin merchant OID kullanılmaz. Müşteri ödemesi satıcının PayTR/iyzico hesabına gider. Platform yalnız vitrin + sipariş kaydı + mühürlü anahtar saklama sağlar. OPS “Merchant ≠ Split” ile çelişmez: bu yol **ayrı merchant**.

```prisma
enum StorePosProvider {
  PAYTR
  IYZICO
}

model CommerceStorePosCredential {
  storeId        String @id @map("store_id")
  provider       StorePosProvider
  /// Mühür ailesi ccred1:; AAD merchantId:storeId:PAYTR|IYZICO
  merchantIdHint String @map("merchant_id_hint") @db.VarChar(4)
  merchantIdSeal String @map("merchant_id_seal") @db.Text
  apiKeySeal     String @map("api_key_seal") @db.Text
  apiSecretSeal  String @map("api_secret_seal") @db.Text
  /// PayTR merchant_salt vb.
  saltSeal       String @default("") @map("salt_seal") @db.Text
  status         SalesChannelStatus @default(DISCONNECTED)
  lastError      String @default("") @map("last_error") @db.VarChar(500)
  updatedAt      DateTime @updatedAt @map("updated_at")
  store CommerceStore @relation(...)
  @@map("commerce_store_pos_credentials")
}
```

**Akış:**

1. Magazam → “Kendi POS’umu bağla” → mühürlü kayıt (`credential-seal` genişlemesi: channel `PAYTR` \| `IYZICO`).
2. Vitrin “Satın al” → `POST /api/commerce/storefront/[slug]/checkout` (public, rate-limit + idempotency):
   - Satır + kupon doğrula; floor kilidi.
   - `CommerceFulfillmentOrder` NEW (channel OWN_STORE) oluştur.
   - Satıcı anahtarıyla PayTR iframe token / iyzico checkout form **sunucuda** üretilir; yanıtta yalnız iframe URL / token.
3. Webhook: `POST /api/commerce/webhooks/storefront-pos/[provider]` — imza satıcı salt/secret ile doğrulanır; CLEARED → fulfillment PREPARED + stok düşümü (mevcut inventory gate) + pixel `Purchase` tetik sinyali (client return URL `?odeme=ok&siparis=` — başarı **yalnız** sunucu durumu; GA4 dersi: `verified-purchase.ts`).
4. Yetkin cüzdanına / `CommerceSubscription`’a **hiçbir tutar yazılmaz**.

**Güvenlik:** Düz anahtar loglanmaz; AAD storeId bağlı; web-only write; public checkout rate-limit; CSRF/Origin mevcut kernel deseni.

**Plan:** BYO-POS feature `"byoPos"` → GROWTH+.

---

## 3. Entegrasyon özeti (tek bakış)

| Mevcut parça | Köprü |
|---|---|
| `CommerceProduct` / `CommerceVariant` | `SUPPLIER_FEED` + `supplierLinkId` |
| `StockLedger` / inbound onay | Ayna stok → draft/onay; satış düşümü değişmez |
| `CommerceUnitEconomics` | `costMinor` = wholesale |
| `CommerceChannelPriceRule` / `repricer` | `manualFloorMinor` kilidi |
| `CommerceFulfillmentOrder` | `SupplierOrderForward` + BYO-POS sipariş |
| `SalesChannel` OWN_STORE | Pixel + kupon + POS credential |
| `imports/csv` + `pazaryeri-bridge` | Feed parse kardeşleri |
| Tezgâh `ecommerce-draft-transfer` / `ecommerce-bridge` | AI özgünleştirme yeniden kullanımı |
| `credential-seal` | Feed auth + BYO-POS |
| `marketplace-profit-audit` | Lead magnet kardeşleri |
| `plan-gates` | `supplierBridge`, `byoPos`, `storePixels`, `storeCoupons` |

---

## 4. Sprint Planı (Sprint 1 → Sprint 4)

Her sprint sonunda zorunlu:

```bash
npx tsc --noEmit
npx vitest run
npm run verify:api-auth -- --check
```

İlgiliyse: `npm run verify:boundaries`.

---

### Sprint 1 — Tedarik şema + feed + aktarım iskeleti

**Amaç:** Tedarikçi profili, CSV/XML katalog, mağazaya taslak aktarım (AI özgünleştirme **kural motoru + stub**; tam LLM kuyruğu Sprint 2).

**Dosya listesi**

| Tür | Dosyalar |
|---|---|
| Schema | `prisma/schema/commerce.prisma` (`SUPPLIER_FEED`, 4 model, Product FK) |
| Lib | `lib/commerce/supplier/{types,validate,feed-csv,feed-xml,sync,floor-lock,service,handlers}.ts` |
| API | `app/api/commerce/suppliers/route.ts`, `.../[supplierId]/route.ts`, `.../feed/sync/route.ts`, `.../feed/upload/route.ts`, `.../catalog/route.ts`, `app/api/commerce/stores/[storeId]/suppliers/{link,import}/route.ts`, `.../suppliers/catalog/route.ts` |
| Auth | `route-auth-map.ts`, `web-only-write-routes.ts` |
| UI | `components/commerce/supplier-catalog-panel.tsx`, `supplier-import-dialog.tsx`; `os-rules.ts` / kokpit veya magazam link |
| Plan | `plan-gates.ts` → `supplierBridge` |
| Test | `tests/commerce/supplier-feed.test.ts`, `supplier-floor-lock.test.ts`, `supplier-import.test.ts`, `tests/kernel/route-auth-map` sapması (verify) |

**Kabul kriterleri**

- [ ] CSV/XML upsert `supplierId+externalSku` tekil; stale satırlar `STALE`.
- [ ] Aktarım `CommerceProduct.source === SUPPLIER_FEED`; `costMinor` ve `manualFloorMinor` wholesale ile eşitlenir.
- [ ] Fiyat `< floor` → 4xx; repricer saf testte `HOLD_AT_FLOOR`.
- [ ] STARTER mağazada `supplierBridge` fail-closed.
- [ ] Yetkin ödeme / cüzdan / PayTR bridge dosyalarına **sıfır** yeni yazma yolu.

**Doğrulama**

- `vitest run tests/commerce/supplier-*.test.ts`
- `verify:api-auth -- --check`
- `tsc --noEmit`

---

### Sprint 2 — AI özgünleştirme + sipariş iletisi + stok ayna

**Amaç:** Kopya içerik kapısı, `SupplierOrderForward`, kargo ACK webhook, stok sync UX.

**Dosya listesi**

| Tür | Dosyalar |
|---|---|
| Lib | `lib/commerce/supplier/import-rewrite.ts`, `forward.ts`, `stock-mirror.ts`; Tezgâh köprü reuse (`ecommerce-bridge.ts`) |
| API | `.../suppliers/stock-sync/route.ts`, `.../orders/[orderId]/forward-supplier/route.ts`, `app/api/commerce/webhooks/supplier/[supplierId]/route.ts` |
| UI | Import dialog AI önizleme; fulfillment desk “Tedarikçiye ilet” rozeti |
| Inbox | `CommerceInboxEntry` ORDER/STOCK_ALERT köprüsü |
| Test | `supplier-rewrite-similarity.test.ts`, `supplier-forward.test.ts`, `supplier-webhook.test.ts` |

**Kabul kriterleri**

- [ ] Benzerlik ≥ eşik → ACTIVE yayın engeli; DRAFT serbest.
- [ ] Fulfillment NEW + supplier link → forward QUEUED; başarılı gönderim SENT; ACK → cargoTrackingCode fulfillment’a yazılır.
- [ ] Feed stok güncellemesi `approvedStockQty` değiştirmez.
- [ ] Webhook imza/secret fail-closed; `auth: webhook` haritada.

**Doğrulama**

- `vitest run tests/commerce/supplier-*.test.ts tests/commerce/fulfillment*.test.ts` (mevcut + yeni)
- `verify:api-auth -- --check`

---

### Sprint 3 — Pixel + kupon + lead magnetler

**Amaç:** Dönüşüm araçları ve kamu hesaplayıcılar; BYO-POS henüz yok.

**Dosya listesi**

| Tür | Dosyalar |
|---|---|
| Schema | `CommerceStorefrontPixels`, `CommerceStoreCoupon` |
| Lib | `lib/commerce/storefront-pixels.ts`, `storefront-coupon.ts`, `pos-fee-audit.ts`, `desi-shipping-audit.ts` |
| API | `.../stores/[storeId]/pixels/route.ts`, `.../coupons/route.ts`, `.../coupons/[id]/route.ts`, `POST /api/commerce/storefront/[slug]/quote` |
| UI magazam | `store-pixels-form.tsx`, `store-coupons-panel.tsx` → `/magazam/[storeId]` |
| UI vitrin | `storefront-pixel-bootstrap.tsx`, kupon alanı `magaza/[slug]` |
| Public | `app/(public)/sanal-pos-komisyon-hesaplama/page.tsx`, `app/(public)/kargo-desi-hesaplama/page.tsx`, form bileşenleri |
| Copy/SEO | `lib/copy/seo.ts`, ana sayfa araç listesi, `sen-voice` satırları |
| Plan | `storePixels`, `storeCoupons` (STARTER’da pixel+kupon açık tutulabilir — lead magnet kamu; magaza CRUD STARTER OK) |
| Test | `storefront-coupon.test.ts`, `pos-fee-audit.test.ts`, `desi-shipping-audit.test.ts`, `seo-surface.test.ts` güncelleme, pixel CSP smoke |

**Kabul kriterleri**

- [ ] Kupon `respectFloor` iken net fiyat floor altına inmez.
- [ ] Pixel ID format doğrulama (GA4 `G-`, Meta/TikTok numeric); `enabled=false` iken script yok.
- [ ] İki lead magnet kayıt olmadan hesaplar; CTA `/e-ticaret#eticaret-planlar`.
- [ ] `PAGE_SEO` + sitemap/seo-surface testleri yeşil.
- [ ] Quote endpoint stok düşürmez; rate-limit vardır.

**Doğrulama**

- `vitest run tests/commerce/storefront-coupon.test.ts tests/commerce/pos-fee-audit.test.ts tests/commerce/desi-shipping-audit.test.ts tests/copy/seo-surface.test.ts`
- `verify:api-auth -- --check`

---

### Sprint 4 — BYO-POS + vitrin tahsilat + mühür

**Amaç:** Satıcı PayTR/iyzico anahtarıyla `/magaza/[slug]` üzerinden doğrudan tahsilat.

**Dosya listesi**

| Tür | Dosyalar |
|---|---|
| Schema | `CommerceStorePosCredential` |
| Lib | `lib/commerce/storefront-pos/{seal,paytr-merchant,iyzico-merchant,checkout,webhook}.ts`; `credential-seal.ts` AAD genişlemesi |
| API | `.../stores/[storeId]/pos/route.ts` (PUT/DELETE), `POST .../storefront/[slug]/checkout`, `POST /api/commerce/webhooks/storefront-pos/[provider]` |
| UI | Magazam POS bağlama formu; vitrin “Satın al” + iframe (mevcut `PaytrCheckoutIframe` reuse, **satıcı token URL**) |
| Fulfillment | Checkout → `CommerceFulfillmentOrder`; CLEARED → stok + opsiyonel supplier forward tetik |
| Plan | `byoPos` GROWTH+ |
| Test | `storefront-pos-seal.test.ts`, `storefront-checkout.test.ts`, `storefront-pos-webhook.test.ts`; platform PayTR lisans bridge’ine **dokunulmadığı** mühür testi |
| Ops not | `docs/` veya runbook satırı: BYO-POS ≠ platform merchant; reconcile cron’a dahil değil |

**Kabul kriterleri**

- [ ] Platform `paytr-license-bridge` / cüzdan CLEARED yollarına BYO tutar yazılmaz (negatif test).
- [ ] Anahtarlar yalnız `ccred1:` mühürlü; GET yalnız hint.
- [ ] Webhook imza satıcı secret ile; sahte imza 4xx; mükerrer sipariş idempotent.
- [ ] Kupon + floor checkout’ta zorunlu.
- [ ] STARTER’da BYO fail-closed; GROWTH+ açık.
- [ ] `verify:api-auth` yeşil; webhook `auth: webhook`.

**Doğrulama**

```bash
npx tsc --noEmit
npx vitest run tests/commerce/storefront-pos*.test.ts tests/commerce/storefront-checkout.test.ts
npm run verify:api-auth -- --check
npm run verify:boundaries
```

---

## 5. Bilinçli dışarıda bırakılanlar (sonraki faz)

- Tedarikçi ↔ satıcı otomatik havale / escrow / Yetkin komisyon kasası (sıfır risk modelini bozar).
- PayTR Split / marketplace settlement.
- Amazon/N11 magazam credential REST yüzeyleri (mevcut G2; bu plandan bağımsız).
- Vitrin sepet çoklu satır UX zenginliği (MVP: tek satır veya basit liste checkout).
- Tedarikçi self-serve kamu kayıt portalı (Sprint 1’de satıcı/üretici oturumlu profil yeterli).

---

## 6. Uygulama sırası özeti

1. **Sprint 1** şema + feed + floor-locked aktarım  
2. **Sprint 2** AI kopya kapısı + sipariş iletisi  
3. **Sprint 3** pixel, kupon, iki lead magnet  
4. **Sprint 4** BYO-POS  

Her sprint’te yeni rota → `ROUTE_AUTH_MAP` + `web-only-write` + vitest; para yolları Yetkin kasasından **izole**.
