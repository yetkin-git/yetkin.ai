# Faz 1 tedavi raporu

**Tarih:** 6 Aralık 2026  
**Kaynak:** `docs/TESPIT_RAPORU.md`  
**Kapsam:** Çalışma ağacındaki kaydedilmemiş fark. Canlı veritabanına migration uygulanmadı, ödeme veya analitik sağlayıcısına istek atılmadı.

## Sonuç

İstenen on bulgunun kaynak kodu çalışma ağacında kapatıldı. Yayın öncesi iki iş kodun dışında duruyor: misafir teslimat migration’ı henüz hiçbir veritabanına uygulanmadı; sunucu `begin_checkout` olayı `GA4_CHECKOUT_API_SECRET` boşken gönderilmiyor.

| Bulgu | Çalışma ağacı | Yayına kalan |
|---|---|---|
| G-01 Hassas URL ve başlık | Kapatıldı | Eski GA4 kayıtlarının temizliği bu değişiklikle yapılmaz |
| G-02 Kayıt SMTP yedeği | Kapatıldı | — |
| M-01 Misafir teslimatı | Kapatıldı | `20261206020000_guest_claim_delivery` uygulanmalı |
| T-03 Claim e-postası | Kapatıldı | Aynı migration; yeniden gönderim yetkili komutta |
| T-01 Fiyat ve kasa ölçümü | Kapatıldı | Ölçüm sırrı boşsa sunucu olayı çıkmaz |
| T-04 Deneme ve tutar | Kapatıldı | — |
| D-01 Kimlik hataları | Kapatıldı | — |
| D-03, D-04, T-02 CTA | Kapatıldı | Üye kokpitindeki deneme düğmesi panelde kalır |

Bu on bulgunun dışında ağaçta eski tanı ve tedavi belgelerinin silinmesi, `docs/TESPIT_RAPORU.md` yeniden yazımı ve köprü şeridi değişikliği de var. Bunlar Faz 1 müdahalesinin parçası değil.

## Kapatılan bulgular

### G-01 — Hassas adres ve başlık

`/claim`, `/ilan/[slug]/aday`, `/sifre-yenile`, `/tetkik/[hash]` ve `/auth` ölçümden çıkarıldı. Bu rotalarda GA4 betiği basılmıyor, CSP’ye analitik kaynağı eklenmiyor, `Referrer-Policy` `no-referrer` oluyor ve istemci olayları düşüyor. SPA geçişinde `ga-disable-<ölçüm kimliği>` gerçek tarayıcı adresini okur.

Diğer rotalarda ham adres yerine şablon gider: `/ilan/herhangi-bir-metin` ölçüme `/ilan/[slug]` olarak yazılır. Başlık `yetkin.ai · /ilan/[slug]` biçimindedir; aday adı veya `document.title` gönderilmez. Sorguda yalnız kısa `utm_*` değerleri kalır. Gizli bir önceki adres, referrer alanını boşaltır.

Dosyalar: `lib/kernel/telemetry/ga4-privacy.ts`, `funnel.ts`, `cookie-consent.ts`, `components/kernel/ga4-bootstrap.tsx`, `ga4-consent-scripts.tsx`, `ga4-route-page-view.tsx`, `lib/kernel/security/edge-guard.ts`.

### G-02 — Kayıt sırasında doğrulanmış hesap

`lib/kernel/auth/dev-signup-fallback.ts` silindi. Kayıt yolu artık doğrudan SQL ile `email_confirmed_at` doldurmuyor. Sağlayıcı e-postayı gönderemezse API oturum açmadan `pendingVerification` döner. Form “Doğrulama e-postasını tekrar gönder” ve “Kayıt isteğini yeniden gönder” seçeneklerini gösterir. Aynı alıcı, kayıt ve yeniden gönderimde ortak sınırdadır. Bilinmeyen veya doğrulanmış adres, yanıtta ayırt edilmez.

Ödenmiş misafir bağlantısı ayrı kanıttır. Yeni hesap, süresi dolmamış ve kullanılmamış claim token’dan sonra yalnız Supabase Auth API ile açılır. Bu, başarısız kayıt postasını doğrulanmış saymak değildir.

Dosyalar: `register/route.ts`, `resend-confirmation/route.ts`, `register-citizen.ts`, `verification-request.ts`, `signup-errors.ts`, `components/auth/register-form.tsx`.

### M-01 — Misafir kredi, defter ve Pro erişimi

Cüzdan kilidi, CREDIT, Pro DEBIT, abonelik ve `claimDeliveredAt` tek yerel transaction içinde kapanır. Ara adım hata verirse sahiplik, token kullanımı ve defter satırı geri alınır. Aynı token ve şifreyle sonraki deneme kaldığı yerden tamamlanır. Eşleşen eski defter satırı ikinci kez yazılmaz.

Başarı yanıtı `deliveryVerified`, `proActivated` ve `walletCredited` taşır. Form bu üçü doğrulamadan Tezgâh’a geçmez. Auth hesabı transaction dışında açılır; teslimat düşerse aynı şifreyle yeniden giriş yapılır, ikinci hesap açılmaz.

Dosyalar: `lib/tezgah/guest-claim-bind.ts`, `guest-claim.ts`, `paid-lane.ts`, `app/api/(kernel)/auth/claim-order/route.ts`, `components/auth/claim-order-form.tsx`, `prisma/schema/kernel.prisma`.

### T-03 — Claim postasının yeniden gönderimi

Gönderim durumu `claimMailSentAt` ve kısa `claimMailLeaseUntil` ile siparişten ayrı durur. PayTR aynı CLEARED bildirimi yeniden ilettiğinde, posta kabul edilmediyse aynı token tekrar denenir. Kabul edilmiş postayı yetkili komut yenileyebilir:

`npx tsx --conditions=react-server scripts/ops-retry-guest-claim-mail.ts <merchantOid> --apply`

Komut token’ı yazdırmaz. Müşteri ekranında bağlantıyı kendi kendine çoğaltan bir düğme yoktur; sır bağlantının kendisidir.

Dosyalar: `lib/tezgah/guest-claim-delivery.ts`, `register-paytr-guest-claim-hook.ts`, `scripts/ops-retry-guest-claim-mail.ts`.

### T-01 — Niyet ile kasa başlangıcı

Fiyat kartı tıklaması `pricing_cta_click` olur ve yalnız ürün kimliği ile niyet taşır. Tutar veya `checkout_start` gitmez. Junior kasa sayfası da sayfa açılışında `begin_checkout` basmaz.

`begin_checkout` canlı PayTR oturumu döndükten sonra Measurement Protocol ile planlanır. Deneme, sandbox ve başarısız token olay üretmez. Gövde e-posta, ad, IP, dönüş adresi ve kart token’ı içermez.

Dosyalar: `components/pricing/pricing-checkout-tracker.tsx`, `app/(public)/fiyatlandirma/page.tsx`, `lib/kernel/sem/conversion.ts`, `lib/kernel/telemetry/checkout-start.ts`, `lib/kernel/payments/paytr/adapter.ts` ve tüm `beginCheckout` çağrıları.

### T-04 — Deneme hakkı ve görülen tutar

İstek `expectedInitialAmountMinor`, `expectedTrial` ve `expectedRenewalAmountMinor` olmadan sipariş açmaz. Deneme hakkı o anda tükenmişse veya tutar değişmişse API 409 döner, güncel teklifi `x-yetkin-commerce-checkout-offer` başlığında verir ve PayTR’ye gitmez. Ekran yeni tutarı gösterir, önceki rıza kutularını temizler ve yeniden onay ister.

Dosyalar: `lib/commerce/subscription-checkout-contract.ts`, `subscription-checkout.ts`, `trial-reservation.ts`, `app/api/commerce/stores/[storeId]/subscription/route.ts`, `components/commerce/license-checkout.tsx`, `components/commerce/api.ts`.

### D-01 — Kimlik hata metni

Giriş ve kayıt, SDK metnini veya kodunu ekrana basmaz. `env`, `CSP` ve sağlayıcı adı kullanıcı cümlesinde yoktur. Bilinmeyen hata kısa Türkçe mesajdır; 500 yanıtında destek kodu istek kimliğidir.

Dosyalar: `lib/kernel/auth/safe-auth-errors.ts`, `lib/copy/sen-voice/auth.ts`, `components/auth/login-form.tsx`, `register-form.tsx`.

### D-03, D-04 ve T-02 — Sonraki adım

Ana eylem “Ürün açıklaması oluştur”dur. Kotası yanında “Kayıt veya ödeme gerekmez” yazar. E-ticaret anonimi “Hesap aç ve devam et” veya “Planları incele” görür; seçili plan `/e-ticaret?plan=` ile korunur. Hibe taraması “Açık çağrıları ücretsiz tara” der. Tam dosya ayrı ve ücretlidir; “devlet hibesi aboneliği karşılar” iddiası kamu metninden çıktı. Fiyat ızgarasında 10 üretim kredisi, ücretsiz hak ve 30 günlük Pro ayrı kartlardır.

Dosyalar: `app/(public)/page.tsx`, `e-ticaret/page.tsx`, `hibe/page.tsx`, `fiyatlandirma/page.tsx`, `lib/copy/sen-voice/public.ts`, `lib/pricing/public-vitrine.ts`, `components/hibe/grant-eligibility-widget.tsx`.

## Eksik kalanlar

1. **Migration uygulanmadı.** `prisma/migrations/20261206020000_guest_claim_delivery/migration.sql` üç kolonu ekler: `claim_delivered_at`, `claim_mail_sent_at`, `claim_mail_lease_until`. Bu rapor sırasında yerel `127.0.0.1:5432` kapalıydı ve canlıya yazılmadı. Migration olmadan misafir teslimatı ve posta yeniden denemesi çalışmaz.
2. **Sunucu kasa olayı yapılandırılmadı.** `.env.example` içine `GA4_CHECKOUT_API_SECRET` eklendi. Değer boşsa canlı iframe açılsa bile `begin_checkout` gitmez. Rıza ve `_ga` çerezi de gerekir.
3. **Geçmiş ölçüm temizlenmedi.** Bu fark bundan sonra giden adresleri keser. Daha önce GA4’e düşmüş claim veya aday adresleri sağlayıcı tarafında ayrıca incelenmelidir.
4. **Arşiv Akademi derlenmez.** `archived/academy` hâlâ silinmiş `trackBeginCheckout` dışa aktarımını çağırır. Canlı `tsconfig` arşivi dışlar. Oda geri açılırsa bu çağrılar ayrıca bağlanmalıdır.
5. **Üye kokpitindeki deneme düğmesi duruyor.** `components/commerce/os-cockpit.tsx` giriş yapmış kullanıcıya “30 Gün Ücretsiz Başlat” demeye devam eder. Kamu vitrini bu vaadi kayıt adımından ayırdı. Panelde düğme gerçekten kasayı açtığı için Faz 1 metin maddesinin dışında bırakıldı.

## Doğrulama

Bu rapor yazılırken aşağıdaki sonuçlar görülmüştü:

- `npm run verify:boundaries`: geçti.
- `npm run verify:api-auth -- --check`: 191 rota, sapma yok.
- `npm run verify:copy-tone`: 500 dosya, 0 hata.
- `npm run verify:paytr-reconciliation-seals`: statik kontrol ve 22 test geçti.
- `npm run verify:junior-content` ve `npm run verify:junior-visual-ops`: geçti.
- Hedefli Vitest: `ga4-funnel` 23, `checkout-start` 6, `checkout-analytics` 2, `paytr` 19, `seo-surface` 23, `treatment-surface` 20 test geçti.
- `npm run ops:list-paytr-pending`: 0 PENDING, yazma yok.
- `npm run ops:audit-academy-ledger`: 6 DEBIT ve 6 hazine CREDIT, 534000 kuruş; yazma yok.

Tam `npx vitest run` ilk denemede testlere girmeden bellek tükenmesiyle çıkış 134 verdi. Ardından tek worker ve 4 GB yığınla yeniden başlatıldı; bu dosya yazılırken o koşunun kapanış sayımı kayıtta yoktu. Ara düzenleme sırasındaki `npx tsc --noEmit` de eksik test dosyası yüzünden düşmüştü. Son tip kontrolünün kapanışı da bu rapora girmiyor. Playwright ile yeni kayıt, claim, fiyat ve lisans akışları tarayıcıda gezilmedi. Yerel PostgreSQL kapalı olduğu için `tests/**/*.pg.test.ts` çalıştırılmadı.

## Faz 2

1. Migration’ı önce laboratuvar döngüsünde, sonra planlı bakımda uygula. Eski `userId` dolu ama `claimDeliveredAt` boş siparişleri salt okunur listele.
2. `GA4_CHECKOUT_API_SECRET` üretimde doldurulunca rızalı bir canlı kasada tek `begin_checkout` örneğini sipariş kimliğiyle karşılaştır.
3. M-02: native açılışı kapalı Akademi sekmesinden sunucunun açık ürününe al.
4. M-03: profil satırı isteyen yazmalarda ortak provizyon adımı kullan.
5. G-03–G-07: depolama yazma politikası, iki PayTR adresinde IP kararı, paylaşılan hız sınırı, RLS çalıştırma yetkisi ve API hata zarfı.
6. P-01: ana sayfanın ilk ekranını sosyal kanıt sayaçlarından ayır.
7. S-01: `/claim/[token]` kanoniğini var olmayan `/claim` adresinden çıkar.
