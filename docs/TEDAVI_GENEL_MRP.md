# Tedavi — Genel MRP

`docs/TESHIS_GENEL_MRP.md` içindeki P0 bulguları ve canlı öncesi kapatılması istenen P1 dikişleri. Kapsam bu listedir; P1-06, P1-08, P1-11–P1-14, P1-16 ve P2 maddeleri bu turda açılmadı.

## 1. Defter sızıntısı (P0-01, P1-15)

`CAREER_PUBLICATION`, `KURUMSAL_SCREENING` ve `HIBE_AGENCY` siparişi `CLEARED` olunca CREDIT ile aynı işlemde karşılık DEBIT yazılır. Net bakiye etkisi 0’dır. İdempotency anahtarı CREDIT ile çakışmaz (`{purpose}-debit:{merchantOid}`). İkinci clearing, durum zaten `CLEARED` olduğu için bakiyeyi yeniden düşürmez.

- `lib/kernel/payments/order-purpose.ts` — `ledgerDeliveredProductDebitLine`. Hibe dosyası, Tezgâh Pro ve Junior bu satıra girmez; onların kendi harcama yolu durur.
- `lib/kernel/payments/clearing.ts` — sahip siparişte CREDIT ve DEBIT aynı `runClearingAtomic` işleminde.
- `lib/tezgah/guest-claim-bind.ts` — misafir bağlama anında aynı Prisma işlemi. Webhook misafirde defter yazmaz; çift satır claim’de kurulur.
- `lib/tezgah/paid-lane.ts` — ajans hakkı hâlâ burada açılır; ikinci defter satırı yazılmaz.

P1-15: `TEZGAH_PRO`, `TEZGAH_CREDIT` ve `COMMERCE_LICENSE` defter purpose’u `wallet-top-up` olarak kalır. Etiketler: «Tezgâh Pro (30 günlük erişim)», «Tezgâh üretim kredisi paketi», «E-Ticaret mağaza lisansı». Düz cüzdan yüklemesi «Cüzdan yükleme» kalır.

Kilit: `tests/kernel/ledger-credit-purpose.test.ts` üç ürün için CREDIT+DEBIT netini 0’a bağlar. `tests/kernel/payment-order-purpose.test.ts` etiket ve anahtarı bağlar.

Mevcut CLEARED siparişlerin geçmiş bakiyesi bu kodla geri alınmaz. Mutabakat ayrı bir operasyon komutudur.

## 2. PayTR dönüşü (P0-02, P0-03, P1-01)

P0-03: `/cuzdan` başarıyı `sonuc` ile aramaz. `merchant_oid` varsa `loadVerifiedPurchase` PAID/CLEARED ve sahiplik kontrolünü yapar. Kart ve GA4 `purchase` yalnız o emirle basılır.

P0-02: Uygulama CSP’si `frame-ancestors 'none'` ve `X-Frame-Options: DENY` kalır. Yalnız `/cuzdan` ve `/kasa/donus` `frame-ancestors 'self'` ve `SAMEORIGIN` alır (`edge-guard.ts`, `edge-security-headers.ts`, `next.config.ts`, `proxy.ts`).

iFrame dinleyicisi (`decidePaytrIframeReturn`) başarıyı `sonuc` yokluğundan çıkarmaz. `merchant_oid` varsa ve dönüş `fail` değilse `ok` olur. `license-checkout.tsx`, `upgrade-card.tsx` ve `guest-checkout-card.tsx` bu olayda `router.refresh()` çağırır.

P1-01: `career` masası `/career` ve «YetkinCV Kartıma Dön». `deskForPurpose` `CAREER_PUBLICATION` ve `career-license:…` niyetini `career` döndürür.

## 3. Komuta merkezi (P1-02, P1-03)

Tezgâh Pro sayacı «30 günlük paket · 500 hak».

Kurumsal kartı sabit «Oda / İlan & eleme» metnini bırakır. Okuma `readKurumsalScreeningQuota` ile CLEARED paket ve ilan sayısından gelir. Paket yoksa «Paket aktif değil». Paket varsa «N ilan hakkından M kullanıldı · K kaldı». Okunamazsa «—»; yok denmez.

## 4. Giriş ve köprü dikişleri (P1-04, P1-05, P1-07, P1-09, P1-10)

- P1-04: `NEXT_PREFIXES` içine `/vize` eklendi. `/vize/[id]` girişinden sonra aynı karta dönülür.
- P1-05: `parseSafeAuthNext` `sekme` (hibe ve e-ticaret allowlist’i) ve `fikir` (400 karakter, kontrol karakteri ve `javascript:`/`data:` reddi) taşır. Tanınmayan sekme düşer.
- P1-07: `kurumsalTezgahHref` aktif ilan adını `pozisyon` olarak ekler. Ad sanitizer’dan geçmezse parametre düşer, `kaynak=kurumsal` kalır. Kokpit ilk aktif ilanın başlığını verir.
- P1-09: `FREELANCER_PUBLIC_SURFACE_LOCKED` açıkken `passportFreelancerContractHref` null döner. 410 veren sözleşme düğmesi basılmaz. Liyakat defteri aynı kapıdan geçer (`careerStampContractHref`).
- P1-10: Vitrin önce en fazla 200 mühürü alır, filtreler, K-min’i bu kümeye uygular, sayfa dilimini sonra keser. Eşiği geçen kümenin kısa son sayfası boşalmaz. Eşik altı küme yine boş kalır.

## 5. Doğrulama

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | geçti (exit 0) |
| `npx prisma validate` | geçti — `prisma/schema` geçerli |
| `npx eslint .` | geçti (exit 0) |
| `npx vitest run` | geçti — 445 dosya, 2784 test (exit 0) |
| `npm run verify:api-auth -- --check` | geçti — 191 rota |

İlk tam test koşusunda `tests/career/proof-portfolio-surface.test.ts` hâlâ kilitliyken `/freelancer/contracts/…` bekliyordu. Liyakat defteri aynı kapıyı kullandığı için beklenti `null` olacak şekilde eşitlendi; tam süit yeniden koşuldu ve geçti. `npm run verify:boundaries` de geçti (`lib/copy` içindeki köprü, çekirdek sanitizer’ını çağırabilir).
