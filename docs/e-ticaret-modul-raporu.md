# E-Ticaret (Yetkin Commerce) — Modül Tespit Raporu

**Tarih:** 13 Aralık 2026  
**Kapsam:** Salt-okunur kod taraması (`app/`, `components/commerce/`, `app/api/commerce/`, `lib/commerce/`, `prisma/schema/commerce.prisma`, `tests/commerce/`, ilgili edge/auth haritaları).  
**Dışarıda:** `node_modules/`, `.next/`, `archived/`, `yetkin_muze/`, `.env*`, `public/media/`, canlı PayTR/pazaryeri çağrıları.

**Mimari özet:** Modül üç yüzeye ayrılır — kamu vitrin (`/e-ticaret`), oturumlu OS kokpit (`/panel/e-ticaret`), mağaza CRUD (`/magazam/...`) + kamu vitrin (`/magaza/[slug]`).

---

## 1. Sayfalar ve UI Bileşenleri

### 1.1 `app/` rotaları

| Rota | Dosya | Guard / layout | Rol |
|---|---|---|---|
| `/e-ticaret` | `app/(public)/e-ticaret/page.tsx` | Public (`force-dynamic`) | Plan vitrini, deneme anlatımı, CTA → panel / kayıt-giriş |
| `/pazaryeri-kar-hesaplama` | `app/(public)/pazaryeri-kar-hesaplama/page.tsx` | Public | Kâr hesaplama aracı → `/e-ticaret#eticaret-planlar` |
| `/magaza/[slug]` | `app/(public)/magaza/[slug]/page.tsx` | Public | OWN_STORE vitrin; yayında değilse noindex soft sayfa |
| `/panel/e-ticaret` | `app/(kernel)/panel/e-ticaret/page.tsx` | `requirePageSession` + edge koruma | Ana OS kokpit (`?sekme=&magaza=&plan=&kaynak=`) |
| `/panel/e-ticaret` hata | `app/(kernel)/panel/e-ticaret/error.tsx` | — | Room error; geri `/dashboard` |
| `/magazam` | `app/(kernel)/magazam/page.tsx` | Edge redirect | → `/panel/e-ticaret` |
| `/magazam/yeni` | `app/(kernel)/magazam/yeni/page.tsx` | Session | Mağaza oluştur (`StoreCreateForm`) |
| `/magazam/[storeId]` | `…/[storeId]/page.tsx` | Session + sahiplik | Kimlik, vitrin köprüsü, lisans CTA |
| `/magazam/[storeId]/urunler` | `…/urunler/page.tsx` | Session | Ürün listesi + oluşturma |
| `/magazam/[storeId]/urunler/[productId]` | `…/urunler/[productId]/page.tsx` | Session | Ürün / varyant düzenleme |
| `/magazam/[storeId]/stok` | `…/stok/page.tsx` | Session | Stok hareketi + defter |
| `/magazam/[storeId]/kanallar` | `…/kanallar/page.tsx` | Session | **Yalnız Trendyol + Hepsiburada** |
| `/magazam/[storeId]/lisans` | `…/lisans/page.tsx` | Session | Deneme / paket / PayTR / iptal |
| `/magazam` hata | `app/(kernel)/magazam/error.tsx` | — | Geri `/panel/e-ticaret` |

**Edge guard** (`lib/kernel/security/edge-guard.ts`): `/panel/e-ticaret` ve `/magazam` korumalı; `/e-ticaret` ve `/magaza` korumasız. `/magazam` kökü panele yönlendirilir; alt rotalar canlıdır.

**Özel layout:** Commerce için ayrı `layout.tsx` yok. Panel sayfası `CommerceFrame` + `PageHeader` + `EcommerceOsCockpit` kullanır. Magazam sayfaları `CommerceFrame` içinde `StoreSubnav` basar (`storeId` verilince).

### 1.2 Kokpit sekmeleri (`EcommerceOsCockpit`)

Kaynak: `lib/commerce/os-rules.ts` → `OS_TABS`, UI: `components/commerce/os-cockpit.tsx`.

| Sekme (`?sekme=`) | Etiket | Ana bölümler |
|---|---|---|
| `havuz` (varsayılan) | Ürün & Stok Havuzu | `ProductCardStudio`, stok taslak / onay |
| `kanallar` | Kanallar & Eşitleme | OWN_STORE, Trendyol, Hepsiburada, Amazon, N11; bağla / kes / eşitle |
| `siparis` | Siparişler & Gelen Kutusu | Sipariş / soru / uzman görevi; taslak yanıt + gönder |
| `kargo` | Kargo Masası | `FulfillmentDesk` (etiket, durum, toplu etiket) |
| `buyume` | Kâr & Büyüme | `ProfitEnginesPanel` (+ repricer yolu), uzman görevleri |

Üst şerit: **lisans / ücretsiz deneme** bandı → CTA `activateHref` (`/magazam/{id}/lisans` veya `/magazam/yeni`). Mağaza seçici `?magaza=`. MRP akış çubuğu sekmeleri işaretler.

### 1.3 Magazam alt navigasyon (`StoreSubnav`)

Ana · Ürünler · Stok · Kanallar · Lisans — **sipariş / kargo yok** (operasyon yalnız kokpitte).

### 1.4 `components/commerce/` bileşenleri

| Bileşen | Görev |
|---|---|
| `commerce-frame.tsx` | RoomFrame + opsiyonel StoreSubnav |
| `store-subnav.tsx` | Magazam sekme navigasyonu |
| `os-cockpit.tsx` | Panel OS (sekmeler, lisans bandı, kanal/inbox) |
| `license-checkout.tsx` | Paket seçimi, deneme, PayTR iframe, iptal, fatura uyarısı |
| `product-card-studio.tsx` | Havuz ürün kartı üretimi / kayıt |
| `product-create-form.tsx` / `product-editor.tsx` | Magazam ürün CRUD (status: DRAFT/ACTIVE/ARCHIVED) |
| `inventory-form.tsx` | Stok hareketi |
| `channel-desk.tsx` | TY/HB kimlik + listing masası |
| `fulfillment-desk.tsx` / `shipping-label-sheet.tsx` | Sipariş operasyonu / etiket |
| `profit-engines-panel.tsx` / `repricer-panel.tsx` | Kâr motorları / rekabet fiyat |
| `store-create-form.tsx` / `store-identity-form.tsx` | Mağaza oluştur / kimlik |
| `storefront-bridge.tsx` | `/magaza/{slug}` köprüsü |
| `marketplace-profit-audit-form.tsx` | Kamu kâr hesaplama formu |
| `commerce-down.tsx` / `status-badge.tsx` | Servis düştü / durum rozeti |
| `api.ts` / `href.ts` / `money.ts` / `when.ts` | İstemci fetch, tip cast, format |

**Modül dışı köprüler:** `components/tezgah/ecommerce-draft-transfer.tsx`, `pazaryeri-preview.tsx`, `EcommerceContextualBridges` (kernel).

### 1.5 Ekranda görünen ana bölümler (özet)

- **Ürün / stok:** Kokpit havuzu + magazam ürün/stok; onaylı stok satışı eksiye düşürmez (defter modeli).
- **Sipariş / kargo:** Yalnız panel kokpit (`siparis`, `kargo`).
- **Kanal / pazaryeri:** Kokpitte 5 kanal; magazam kanallarında 2 (TY/HB).
- **Ücretsiz deneme / paket:** Vitrin + lisans şeridi + `/magazam/.../lisans` (1 TL doğrulama, 30 gün, üç plan).
- **Fatura künyesi:** Lisans ekranında `billingReady === false` iken uyarı + link (bkz. §3 — çapa eksik).

---

## 2. Backend / API Rotaları ve Veri Katmanı

### 2.1 `app/api/commerce/` endpoint’leri

Her `route.ts` `export const auth` taşır; `lib/kernel/security/route-auth-map.ts` ve `web-only-write-routes.ts` ile hizalı görünür (`verify:api-auth -- --check` sapması beklenmez — bu taramada komut yeniden koşturulmadı; harita ↔ export eşleşmesi doğrulandı).

| Path | HTTP | `auth` (ROUTE_AUTH_MAP) |
|---|---|---|
| `/api/commerce/os` | POST | session |
| `/api/commerce/stores` | GET, POST | session |
| `/api/commerce/stores/[storeId]` | GET, PATCH | session |
| `…/products` | GET, POST | session |
| `…/products/[productId]` | GET, PATCH | session |
| `…/products/[productId]/variants` | POST | session |
| `…/variants/[variantId]` | PATCH | session |
| `…/inventory` | GET, POST | session |
| `…/imports/csv` | POST | session |
| `…/imports/pazaryeri` | POST | session |
| `…/credentials/trendyol` | GET, PUT, DELETE | session |
| `…/credentials/hepsiburada` | GET, PUT, DELETE | session |
| `…/listings/trendyol` | GET, PUT, DELETE | session |
| `…/listings/hepsiburada` | GET, PUT, DELETE | session |
| `…/orders` | GET | session |
| `…/orders/[orderId]/status` | PATCH | session |
| `…/orders/bulk-label` | POST | session |
| `…/label-settings` | PATCH | session |
| `…/subscription` | POST, DELETE | session (+ idempotency, rate limit, provisioned citizen) |
| `…/economics` | POST | session |
| `…/economics/export-csv` | GET | session |
| `…/economics/import-csv` | POST | session |
| `…/campaigns` | GET, POST | session |
| `…/campaigns/simulate` | POST | session |
| `…/bundles` | GET | session |
| `…/bundles/propose` | POST | session |
| `…/bundles/[id]/accept` | POST | session |
| `…/bundles/[id]` | DELETE | session |
| `…/briefs/today` | GET | session |
| `…/actions/[id]/apply` | POST | session |
| `…/radar` | GET | session |
| `…/radar/scan` | POST | session |
| `…/radar/signals` | POST | session |
| `…/repricer` | GET | session |
| `…/repricer/rules` | POST | session |
| `…/competitors/ingest` | POST | session |
| `/api/commerce/webhooks/trendyol` | POST | webhook |
| `/api/commerce/webhooks/hepsiburada` | POST | webhook |
| `/api/commerce/webhooks/[channel]` | POST | webhook |
| `/api/commerce/webhooks/[channel]/messages` | POST | webhook |

**Bilerek yok:**

- `credentials/amazon|n11`, `listings/amazon|n11` — Amazon/N11 bağlama `/api/commerce/os` üzerinden.
- Store `DELETE`, product `DELETE` — ürün arşivi `PATCH` status `ARCHIVED`.

Oturum yolları sahiplik kontrolü `ownerUserId` ile handler/service katmanında; yazmalar çoğunlukla web-only write listesinde.

### 2.2 `lib/commerce` servisleri (çekirdek)

| Alan | Dosyalar |
|---|---|
| CRUD / HTTP | `handlers.ts`, `service.ts`, `prisma-repository.ts`, `memory-repository.ts`, `validate.ts`, `types.ts`, `live.ts` |
| OS kokpit | `os-handlers.ts`, `os-service.ts`, `os-load.ts`, `os-rules.ts`, `os-types.ts`, `os-license-band.ts`, `os-growth.ts` |
| Magazam yükleme | `cockpit-load.ts`, `cockpit-types.ts` |
| Lisans / deneme | `subscription*.ts`, `subscription-checkout*.ts`, `trial-reservation.ts`, `plan-gates.ts`, `plan-guard.ts`, `plan-offer.ts`, `paytr-license-bridge.ts`, `store-license.ts` |
| Kanal | `*-client.ts`, `*-sync.ts`, `*-live.ts`, `channel-*.ts`, `marketplace-*.ts`, `credential-seal.ts` |
| Stok / sipariş | `set-stock.ts`, `inventory-*.ts`, `fulfillment-*.ts`, `stock-sync.ts` |
| Kâr motorları | `economics-*.ts`, `campaign-*.ts`, `bundle-*.ts`, `repricer*.ts`, `opportunity-radar.ts`, `daily-brief.ts`, `profit*.ts` |
| Vitrin | `storefront.ts`, `storefront-load.ts`, `storefront-sitemap.ts` |
| Köprüler | `ecommerce-bridge.ts`, `pazaryeri-bridge.ts`, `grant-ribbon.ts` |

### 2.3 Veritabanı / şema (`prisma/schema/commerce.prisma`)

Başlıca modeller: `CommerceStore`, `CommerceProduct`, `CommerceVariant`, `InventoryTransaction`, `StockLedger`, `CommerceFulfillmentOrder`, `SalesChannel`, `CommerceInboxEntry`, `CommerceMarketplaceCredential`, `CommerceChannelListing`, `CommerceMarketplaceWebhookReceipt`, `CommerceSubscription`, `CommerceTrialConsumption`, ekonomi / kampanya / bundle / radar / repricer tabloları.

Para: `*_minor` (kuruş), mağaza para birimi TRY. Plan enum: `STARTER` | `GROWTH` | `SCALE` (varsayılan STARTER; yükseltme CLEARED ödeme/deneme köprüsüyle).

### 2.4 Kota / deneme / abonelik kuralları

| Kural | Kaynak | Değer / davranış |
|---|---|---|
| Plan limitleri | `plan-gates.ts` | Starter: 1 mağaza, 1 pazaryeri, 250 SKU · Growth: 3 mağaza, 2500 SKU + motorlar · Scale: sınırsız + bulkLabel/priorityScan |
| Liste fiyatı (kuruş) | `plan-gates.ts` | 199_000 / 399_000 / 799_000 (vitrin katalogdan okur) |
| Deneme süresi | `subscription-lifecycle.ts` | 30 gün |
| Kart doğrulama | aynı | `COMMERCE_TRIAL_VERIFY_MINOR = 100` |
| Trial kota | `subscription-fair-use.ts` | Soru 250, optimizasyon 100 (yalnız `TRIALING`) |
| Dunning | lifecycle | 3 deneme, 24s aralık, 3 gün grace |
| Deneme anahtarı | `commerceMerchantTrialKey` | VKN (10) veya TCKN (11) — fatura künyesi şart |
| Gelir kapısı | `plan-guard.ts` | Önce lisans/deneme açık, sonra plan feature; fail-closed |
| İptal | `subscription` DELETE | Dönem sonunda kesilir (`cancelAtPeriodEnd`) |

---

## 3. Eksik, Yarım veya UX Sorunlu Noktalar

### 3.1 Tespitler

| ID | Bulgu | Kanıt | Etki |
|---|---|---|---|
| G1 | Fatura künyesi CTA çapasız | `license-checkout.tsx` → `href="/profil"`; SSOT `PROFILE_BILLING_SURFACE_HREF` = `/profil#fatura-kunyesi` (`lib/kernel/identity/types.ts`) | `billingReady` false iken ödeme disabled; kullanıcı künye formuna scroll edilmez — **deneme/lisans akışı kırılır** |
| G2 | Magazam kanalları eksik | `kanallar/page.tsx` yalnız TY/HB; kokpit Amazon+N11 bağlar; `credentials/amazon|n11` API yok | Dual yüzey; “dört pazaryeri” vaadi magazam’da görünmez |
| G3 | Sipariş/kargo magazam’da yok | `StoreSubnav` operasyon sekmesi yok | Kullanıcı magazam’da sipariş ararsa boşta kalır |
| G4 | Mağaza silme yok | Store yalnız GET/PATCH | Yanlış açılan mağaza kapatılamaz (soft-close politikası da UI’da yok) |
| G5 | Ürün hard-delete yok | Product DELETE yok; `ARCHIVED` PATCH ile var | Soft-archive bilinçli; P2.2 ile onay + toplu arşiv UX eklendi |
| G6 | `comingSoon` altyapısı hazır, bayraklar kapalı | `OS_CHANNEL_CATALOG` hepsi `comingSoon: false` | “Yakında” UI yolu var ama aktif değil; açılış runbook P2.5 |
| G7 | Küçük UI gürültüsü | `MrpFlowBar` no-op ternary (`siparis ? siparis : tab`) | **P2.1 ile temizlendi** |
| G8 | Test boşluğu | Billing hash / magazam Amazon-N11 / commerce e2e happy-path zayıf | P2.3–P2.4 e2e/köprü mühürleri eklendi; G1–G3 P0/P1 ile ayrı |

Bağlı butonlar (kokpit Bağla/Kes, stok onay, fulfillment durumları, lisans pay/iptal) genel olarak `commerceMutate` / `/api/commerce/os` ile bağlı; “sessiz ölü buton” kümesi G1 yönlendirmesi ve yüzey boşluklarıdır. Form `placeholder` metinleri UX placeholder’ı (örnek değer); mock sentinel değil.

Fulfillment durum makinesi tanımlı (`NEW → PREPARED → SHIPPED → DELIVERED`, iptal dalları) — `fulfillment-rules.ts`.

### 3.2 Test envanteri (`tests/commerce/` — 33 dosya)

| Dosya | Odak (özet) |
|---|---|
| `phase1.test.ts`, `phase3.test.ts` | Erken faz mühürleri |
| `e-ticaret-vitrine-surface.test.ts` | Kamu `/e-ticaret` surface |
| `cockpit-surface.test.ts`, `os-cockpit.test.ts`, `os-load-variants.test.ts` | Kokpit yüzey / yükleme |
| `os-channel-license.test.ts`, `channel-amazon-n11.test.ts`, `channel-webhook.test.ts`, `trendyol-phase2.test.ts`, `webhook-secret-separation.test.ts` | Kanal / webhook |
| `subscription-checkout.test.ts`, `subscription-lifecycle.test.ts`, `subscription-renewal-ip.test.ts`, `plan-license-gate.test.ts` | Lisans / deneme / plan |
| `faz5-fulfillment.test.ts` | Kargo / sipariş durumu |
| `set-stock.test.ts`, `stock-truth.test.ts` | Stok defteri |
| `faz2-profit-engines-surface.test.ts`, `faz3-aksiyon-motorlari.test.ts`, `faz3-son-metre.test.ts`, `faz4-repricer.test.ts`, `profit-math.test.ts`, `campaign-loss-gate.test.ts`, `daily-brief-radar.test.ts`, `b3-radar-sources.test.ts` | Kâr / radar / repricer |
| `inbox-message.test.ts` | Gelen kutusu yanıt |
| `ecommerce-bridge.test.ts`, `grant-ribbon.test.ts`, `marketplace-profit-audit.test.ts`, `storefront-sitemap.test.ts` | Köprü / vitrin / audit |
| `k1-k6-closure.test.ts`, `n1-n6-closure.test.ts` | Kapanış mühürleri |

**İlgili dışı klasör:** `tests/ui/commerce-license-checkout.test.ts` (checkout reconfirmation; billing hash assert etmiyor).

**Kapsam durumu:** Motor, lisans, kanal ve fulfillment birim/yüzey testleri güçlü. Zayıf: G1 fatura çapası, magazam Amazon/N11 UI, store lifecycle UI, uçtan uca commerce e2e.

---

## 4. Önceliklendirilmiş İş Listesi

### P0 — Kritik akış / güvenlik / veri bütünlüğü

- [ ] **P0.1** `LicenseCheckout` fatura CTA’sını `/profil` yerine `PROFILE_BILLING_SURFACE_HREF` (`/profil#fatura-kunyesi`) yap.
- [ ] **P0.2** `billingReady: false` senaryosu için UI testi: submit disabled + doğru href + (mümkünse) hash scroll.
- [ ] **P0.3** Deneme anahtarı (VKN/TCKN) olmadan “ücretsiz başlat” yolunun sessiz tam fiyata düşmediğini lisans ekranı + checkout sözleşmesiyle doğrula (mevcut blockedReason yollarıyla hizala).

### P1 — Temel işlevsellik / UX / yönlendirme

- [x] **P1.1** Magazam ↔ kokpit kanal tutarlılığı: Amazon/N11’i magazam kanallarına ekle **veya** deep-link’i panele sabitleyip magazam’ı “TY/HB ayrıntı” diye etiketle. *(deep-link + TY/HB etiket; magazam kanallar köprü bandı)*
- [x] **P1.2** (İsteğe bağlı simetri) `credentials/amazon|n11` (+ listings) REST yüzeyleri **veya** bilinçli “yalnız OS” kararı + UI uyarısı. *(bilinçli yalnız-OS; UI uyarısı + panel deep-link)*
- [x] **P1.3** Magazam `StoreSubnav`’a Sipariş/Kargo köprüsü (`/panel/e-ticaret?sekme=…&magaza=`) veya tek “Operasyon paneli” CTA. *(`commerceOsHref` + Operasyon paneli CTA)*
- [x] **P1.4** Deneme kotalarının (soru / optimizasyon) kokpitte görünür sayacı. *(lisans şeridi `data-trial-quota`)*
- [x] **P1.5** Mağaza soft-close / arşiv politikası + slug çakışması UX’i (hard DELETE yerine). *(ACTIVE→DRAFT soft-close + slug conflict/format uyarıları)*
- [x] **P1.6** Panel vs magazam bilgilendirme metni: “CRUD magazam · operasyon panel”. *(StoreSubnav + kokpit + panel PageHeader)*

### P2 — İyileştirme / cilalama

- [x] **P2.1** `MrpFlowBar` no-op ternary temizliği. *(`onSelect(step.tab)`)*
- [x] **P2.2** Ürün arşivleme onayı / toplu arşiv UX. *(editör `confirm` + `ProductArchiveList` toplu arşiv + durum geri bildirimi)*
- [x] **P2.3** Commerce e2e: vitrin → kayıt → fatura künyesi → 1 TL deneme → kanal → sipariş durumu. *(`tests/commerce/p2-commerce-e2e-seal.test.ts`)*
- [x] **P2.4** Tezgâh ecommerce / dukkan → panel havuzu köprüsü regressiyon mühürü. *(`dukkanEcommerceHref` → `?sekme=havuz` + `p2-tezgah-pool-bridge.test.ts`)*
- [x] **P2.5** `comingSoon` kanal açılış runbook’u (bayrak + API 422 sözleşmesi zaten var). * (`.system_docs/ops/ops-commerce-channels.md`)*

---

## Rapor meta

| Bölüm | İçerik |
|---|---|
| §1 | Sayfalar, sekmeler, guard, bileşenler, ekran bölümleri |
| §2 | API tablosu, auth haritası, lib/şema, kota-deneme kuralları |
| §3 | UX/gap bulguları + test envanteri |
| §4 | P0 / P1 / P2 onay kutulu iş listesi |

**Özet bulgular:** Backend ve motor katmanı olgun; `verify:api-auth` haritası commerce rotalarıyla uyumlu. P1/P2 yüzey cilaları uygulandı (kanal/operasyon köprüleri, arşiv UX, e2e/köprü mühürleri, `comingSoon` runbook). Kalan kritik risk P0 fatura künyesi çapası ise P0.1–P0.3 listesinde.
`)