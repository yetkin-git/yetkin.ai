# 11. Fiyatlandırma Vitrini ve PayTR Tahsilat Hattı — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (kod uygulandı)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/11-pricing-payments-tespit.md`  
**Korunan mühürler:** PayTR HMAC, tutar eşleşmesi, idempotent `clearing.ts`, kamu vitrin `live` / `planned` dürüstlüğü, katalogdan fiyat uydurmama.

Bu belge tespit P0/P1 maddelerinin **uygulama kaydıdır**. HMAC, clearing atomu ve katalog kapalıyken çekim yok kuralları gevşetilmedi.

---

## 1. Tezgâh Pro / kredi teslimatı ve `license-gap` (P0-2, P0-3)

### Ne kırılıyordu

`fulfillTezgahOrder` teslim anında **güncel** `tezgah/pro` (ve kredi paketi) katalog tutarını sipariş tutarıyla karşılaştırıyordu. Admin fiyatı değişince CLEARED sipariş `{ applied: false, reason: "catalog" }` ile sessizce atlanıyordu. Para defterde, Pro penceresi kapalı. `isClearedLicensePurpose` Pro/kredi niyetini taramıyordu; operatör kör kalıyordu.

### Ne yapıldı

| Dosya | Değişiklik |
|---|---|
| `lib/tezgah/paid-lane.ts` | CLEARED Pro teslimi sipariş `amountMinor` ile yapılır; anlık katalog eşitliği **aranmaz**. Kredi teslimi aynı: paket tutarının katalog satırına eşitliği kalkar; bölünebilirlik ve `unit_mismatch` durur. Hibe dosya/ajans katalog kilidi **aynı kaldı**. |
| `lib/kernel/payments/license-gap.ts` | `tezgah-license:pro` ve `tezgah-credit:pack` lisans niyetidir. Ürün kovası `tezgah`. `appliedMerchantOids` yoksa `license_gap`. Kernel Tezgâh odayı import etmez. |
| `app/api/(kernel)/payments/license-gap-runtime.ts` | CLEARED Pro/kredi siparişleri yüklenir; `tezgah_subscriptions` + `tezgah_credit_balances` oid listesi eşleştirilir. Misafir (`userId` null) hâlâ taranmaz — hak `/claim` anındadır. |

Clearing CREDIT, tutar mismatch anomalisi ve idempotent `appliedMerchantOids` **değişmedi**. Yetersiz bakiyede Pro hâlâ `{ reason: "balance" }` döner; artık tarama bu siparişi görür.

---

## 2. Misafir Pro dönüşü ve Sitelerim masası (P0-1, P0-5, P1-7)

### Ne kırılıyordu

Misafir `merchant_ok` `/cuzdan?masa=tezgah` idi; `/cuzdan` oturum ister. Hosted yayın `masa=tezgah` + “Tezgâh Pro'ya Dön” ile `/tezgah` hub’ına düşüyordu. Kredi ve Pro aynı etiketi paylaşıyordu.

### Ne yapıldı

| Dosya | Değişiklik |
|---|---|
| `lib/tezgah/guest-checkout.ts` | `merchantOkUrl` / `merchantFailUrl` → `/fiyatlandirma?odeme=misafir-ok`. Oturum duvarı yok. |
| `app/(public)/fiyatlandirma/page.tsx` | `odeme=misafir-ok` bilgi bandı. Sen aksı: “Ödemen alındı! 30 günlük Tezgâh Pro aktivasyon bağlantısı e-posta adresine gönderildi.” (`verify:sen-axis`: “Ödemeniz” kabul edilmez.) |
| `lib/tezgah/hosting/plans.ts` | `HOSTED_SITE_RETURN_DESK = "sitelerim"`. `subscription.ts` re-export eder. |
| `lib/kernel/payments/paytr/checkout.ts` | `PAYTR_RETURN_DESKS` içine `sitelerim`. Tanınmayan masa hâlâ nötr `/cuzdan`. |
| `components/kernel/cuzdan-return-signal.tsx` | `sitelerim` → `/tezgah/sitelerim`, “Sitelerime Dön”. `tezgah` → “Tezgâh'a Dön” (Pro ve kredi). |
| `components/kernel/kasa-return-panel.tsx` | Aynı masa ve etiket (native `/kasa/donus`). |
| `lib/kernel/payments/verified-purchase.ts` | `hosted-site:` / `HOSTED_SITE` → `sitelerim`; Pro/kredi → `tezgah`. |

HMAC ve tarayıcı dönüşünün CREDIT yazmaması **aynı**.

---

## 3. Vitrin sırası, hosted kartlar, isim netliği (P0-4, P1-1, P1-2, P1-3, P1-6)

Kart sırası hero vaadiyle hizalandı:

1. Ücretsiz Başlangıç  
2. 10’lu üretim kredisi  
3. Tezgâh Pro  
4. Hosted yayın (`tezgah/hosted-basit|standart|kurumsal`, katalog `live` veya `planned`)  
5. E-ticaret planları  
6. Hibe  
7. YetkinCV  
8. Kurumsal eleme  

| Dosya | Değişiklik |
|---|---|
| `lib/pricing/public-vitrine.ts` | `hostedPlans`. Pro satırları: tetkik ek hakkı yok; canlı yayın Sitelerim paketi. |
| `app/(public)/fiyatlandirma/page.tsx` | Yukarıdaki sıra; karşılaştırma satırları “Web Site Analizi (tetkik)” ve “Canlı site yayını”; sütun “Aday Eleme”. |
| `lib/commerce/plan-gates.ts` | Scale başlığı **“E-Ticaret Kurumsal”**. |
| `lib/tezgah/hosting/plans.ts` | Kurumsal yayın **“Site Yayını Kurumsal”**. |
| `components/tezgah/guest-checkout-card.tsx` | `500` → `TEZGAH_PRO_MONTHLY_CREDITS`. |

Vitrin tutarı hâlâ yalnız `PriceCatalogEntry`; satır yoksa `planned`, fiyat basılmaz.

---

## 4. E-ticaret inline künye ve deneme şeffaflığı (P1-4, P1-5)

| Dosya | Değişiklik |
|---|---|
| `components/commerce/license-checkout.tsx` | Künye eksikse profil hop’u yok; `CheckoutBillingFields` kart içinde. Ödeme öncesi `PUT /api/profile/billing`. Opsiyonel “Profilde düzenle”. |
| `lib/pricing/trial-copy.ts` | `TRIAL_CARD_MICRO` / `TRIAL_PLAN_NOTE`: 1 TL doğrulama için TCKN veya VKN gerekir. |

Deneme anahtarı sunucu kapısı (`no_key` → tam fiyat sessiz çekilmez) **aynı**.

---

## 5. Kapı sonuçları (2026-12-13)

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | **exit 0** |
| `npm run verify:sen-axis` | **exit 0** (1045 dosya) |
| `npm run verify:copy-tone` | **exit 0** (584 dosya, 0 hata) |
| `npx vitest run tests/tezgah/ tests/kernel/ tests/ui/` | **exit 0** — 329 dosya, 2057 test |

Ek hizalama (bu komutların yeşil kalması için, tedavi gövdesi değil):

- `GA4_CHECKOUT_API_SECRET` `lib/kernel/env.ts` şemasına alındı (`.env.example` ve `checkout-start.ts` zaten kullanıyordu).
- Yasal footer mailto’su artık `legal-section-articles` üzerindedir; performans testi buna bakıyor.
- Ana sayfa güven şeridi `HomeSocialProofStrip` / `HOME_TRUST_BADGES`.

---

## 6. Bilinçli olarak yapılmayanlar (P1-8, P2)

Tespit P1-8 (`plan-offer.ts` yorumu) ve P2 maddeleri bu turda yok. Hibe ajans / kurumsal eleme `license-gap` genişlemesi P2-2 olarak duruyor.

---

## 7. Operatör notu

- Misafir Pro: dönüş `/fiyatlandirma?odeme=misafir-ok`; hak e-postadaki `/claim/[token]`.
- Hosted tahsilat dönüşü `/cuzdan?masa=sitelerim` → “Sitelerime Dön”.
- CLEARED Tezgâh Pro/kredi, katalog fiyatı sonradan değişse de teslim edilir; boşluk `license_gap` taramasına girer (`ops:audit-license-gap`).
