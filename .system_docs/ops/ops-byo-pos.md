# Ops — BYO-POS (satıcı kendi POS)

Anayasa A2. İndeks: `.system_docs/OPS_RUNBOOK.md`. Sprint 4 / tedarik-köprüsü planı.

## Ayrı merchant

BYO-POS, platform **PayTR Merchant Port** (`PAYTR_MERCHANT_ID` / `_KEY` / `_SALT`) değildir.

| Yol | Merchant | Cüzdan / lisans | Reconcile |
|-----|----------|-----------------|-----------|
| Platform lisans / cüzdan / abonelik | Yetkin `PAYTR_*` | `PaymentOrder` → CLEARED → CREDIT / `paytr-license-bridge` | `paytr-clearing-scan` + `/api/cron/paytr-reconcile` |
| Vitrin BYO-POS | Satıcının PayTR veya iyzico anahtarı (`commerce_store_pos_credentials`, `ccred1:`) | Yazılmaz | **Dahil değil** |

Müşteri ödemesi satıcının hesabına gider. Yetkin escrow, split, komisyon veya platform OID kullanmaz.

## Operasyon notları

1. Bildirim URL (satıcı panelinde): `{NEXT_PUBLIC_APP_URL}/api/commerce/webhooks/storefront-pos/paytr` veya `.../iyzico`.
2. İmza satıcı salt/secret ile fail-closed doğrulanır; platform env üçlüsü bu yolda okunmaz.
3. Başarılı ödeme: `CommerceFulfillmentOrder` → `PREPARED` + stok düşümü + opsiyonel `SupplierOrderForward`. Platform `PaymentOrder` / ledger CREDIT yok.
4. Platform reconcile cron’u BYO siparişlerini taramaz; satıcı kendi PSP panelinden mutabakat yapar.
5. Plan kapısı: `byoPos` → GROWTH+. STARTER fail-closed.

## Güvenlik

- Düz anahtar loglanmaz; GET yalnız `merchantIdHint`.
- Public checkout: IP rate-limit + `Idempotency-Key`.
- Webhook `auth: "webhook"`; oturum açmaz.
