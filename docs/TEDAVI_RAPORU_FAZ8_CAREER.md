# TEDAVİ RAPORU — FAZ 8 `/career` ve `/career/vitrin`

**Tarih:** 2026-12-25  
**Kapsam:** `docs/TESPIT_RAPORU_FAZ8_CAREER.md` içindeki P1-01…P1-05 bulguları ile görevde istenen düşük riskli P2/P3 düzeltmeleri  
**Genel durum:** **Tamamlandı**  
**Sınır:** Tarayıcı kullanılmadı. Prisma şemasına ve migration dosyalarına dokunulmadı. Doğrulama kod incelemesi, hedefli regression testleri, tam `vitest` suiti, `tsc`, auth/sınır denetimleri ve PayTR mutabakat mühürleriyle yapıldı.

---

## 1. [P1-04] Varsayılan sınav rolü ve serbest rol seçenekleri

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/career/yetkincv-options.ts`
- `lib/career/yetkincv.ts`
- `components/career/yetkincv-station.tsx`
- `tests/career/faz8-tedavi.test.ts`
- `tests/career/reaudit-p0-seals.test.ts`
- `tests/career/jsonld-and-directory-scale.test.ts`

**Yapılan Değişiklik:**

- Serbest YetkinCV sınavı için `YETKINCV_FREE_ROLES` eklendi: yalnız `specialist` ve `freelancer`.
- Varsayılan serbest sınav rolü `YETKINCV_DEFAULT_FREE_ROLE_ID = "specialist"` oldu.
- `yetkincv-station` artık başlangıçta `corporate` seçmiyor ve rol seçeneklerinde `corporate`'u basmıyor.
- `yetkinCvStartSchema` `roleId` enum'u serbest rollerle sınırlandı; böylece doğrudan API gövdesiyle `corporate` göndermek de serbest sınav başlatamıyor.
- `corporate` rolü `YETKINCV_ROLES` içinde korunuyor; yalnız kurumsal eleme akışının (`SCREENING_ROLE`) iç rolü olarak kullanılıyor.
- `YETKINCV_PUBLIC_ROLE_KEYS` serbest rol listesinden türetiliyor.

**Doğrulama Kanıtı:**

```text
npx vitest run tests/career/faz8-tedavi.test.ts tests/career/jsonld-and-directory-scale.test.ts

✓ tests/career/faz8-tedavi.test.ts (17 tests)
✓ tests/career/jsonld-and-directory-scale.test.ts (5 tests)
```

İlgili test başlıkları:

```text
varsayılan rol specialist'tir ve serbest rol listesi corporate taşımaz
API gövdesinde corporate serbest sınav rolü olarak reddedilir
istasyon corporate'u ne varsayılan ne seçenek olarak basar
start/submit Zod şemalarıyla uyumlu
```

---

## 2. [P1-03] Yayın satın alımının sertifikaya bağlanması ve çift tahsilat önlemi

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `components/career/yetkincv-publication-cta.tsx`
- `app/api/career/yetkincv/purchase/route.ts`
- `lib/career/yetkincv-publication.ts`
- `lib/career/register-paytr-license-hook.ts`
- `lib/kernel/payments/single-purchase-checkout.ts`
- `lib/kernel/payments/purpose-family-orders.ts` **(yeni)**
- `lib/kernel/payments/order-purpose.ts`
- `lib/kernel/payments/license-gap.ts`
- `app/api/(kernel)/payments/license-gap-runtime.ts`
- `lib/kernel/payments/prisma-wallet-card-refund.ts`
- `tests/career/faz8-tedavi.test.ts`
- `tests/tezgah/faz3-gelir.test.ts`
- `tests/ui/treatment-surface.test.ts`

**Yapılan Değişiklik:**

- CTA artık `POST /api/career/yetkincv/purchase` gövdesine `certificateHash` yazıyor.
- Rota `certificateHash`'i SHA-256 biçimiyle doğruluyor; hash kullanıcının public-role mühürüne ait değilse satın alma açılmıyor. Hash gönderilmezse geriye dönük davranış olarak kullanıcının en son public-role mührü okunuyor.
- Sipariş niyeti artık `career-license:yetkincv-publication:<sha256>` biçiminde. `fulfillYetkinCvPublication` ödemeyi webhook anındaki rastgele son mühre değil, siparişteki sertifikaya uyguluyor. Hash'siz eski siparişler legacy olarak en son public-role mühre bağlanmaya devam ediyor.
- `merchantOid` hesabı istemcinin rastgele HTTP `Idempotency-Key` değerinden koparıldı. Yeni anahtar:
  - `yetkincv-publication:<certificateHash>:<failedAttempts + 1>`
  - böylece iki sekme/iki farklı istemci anahtarı aynı sertifika ve aynı ödeme denemesi için **ikinci ayrı PSP siparişi** üretmiyor; mevcut unique `merchantOid` yapısal koruma olarak kullanılıyor.
- Aynı hash için açık `PENDING` sipariş varsa yeni merchantOid üretilmiyor; mevcut sipariş `merchantOidOverride` ile sürdürülüyor.
- Başka hash veya legacy hash'siz yayın siparişi `PENDING`/`PAID` ise yeni tahsilat `409` ile engelleniyor. `CLEARED` aynı/legacy yayın siparişi de ikinci tahsilatı engelliyor.
- Kernel checkout içinde `PAID` sipariş için yeniden PSP checkout açılması ayrıca kapatıldı; bu durumda ikinci tahsilat yerine `409` dönüyor.
- `purpose` sınıflaması hash'li yayın niyetini `CAREER_PUBLICATION` olarak tanıyor. Defter etiketi, lisans-boşluğu taraması ve karta iade blokajı hash'li niyeti de kapsıyor.
- PaymentOrder bounded-context sahipliği korundu: doğrudan ödeme siparişi okumaları `lib/kernel/payments/purpose-family-orders.ts` içine alındı; career odası yalnız bu kernel kapısını çağırıyor. `verify:boundaries` bu haliyle geçiyor.

**Doğrulama Kanıtı:**

```text
npx vitest run tests/career/faz8-tedavi.test.ts tests/tezgah/faz3-gelir.test.ts tests/ui/treatment-surface.test.ts

✓ tests/career/faz8-tedavi.test.ts (17 tests)
✓ tests/tezgah/faz3-gelir.test.ts (29 tests)
✓ tests/ui/treatment-surface.test.ts (20 tests)
```

Regression kapsamı:

```text
hash'li niyet kurulur, çözülür ve CAREER_PUBLICATION olarak sınıflanır
bozuk hash'li niyet ürün sayılmaz
fulfillment hash'li siparişi yalnız aynı sertifikaya uygular
aynı sertifika başka merchantOid ile zaten yayınlanmışsa ikinci fulfillment yazmaz
başka hash'in PENDING siparişi engeller; aynı hash PENDING'i yeniden kullanılır
rota ve CTA certificateHash taşır; merchantOid sabit ürün anahtarından veya açık siparişten gelir
```

PayTR ödeme mühürleri:

```text
npm run verify:paytr-reconciliation-seals

verify:paytr-reconciliation-seals OK — HMAC, isteğe bağlı IP allowlist + resmi CIDR,
mismatch anomali/CREDIT yok, gece defter taraması kilitli.

Test Files  4 passed (4)
Tests       55 passed (55)
```

---

## 3. [P1-02] Kurumsal eleme sınavı deneme sınırı

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/sales/kurumsal-screening-load.ts`
- `tests/career/faz8-tedavi.test.ts`

**Yapılan Değişiklik:**

- `assertKurumsalScreeningAttemptBudget` eklendi.
- Kurumsal eleme oturumu başlatılmadan önce kullanıcının son 30 gün içindeki `corporate` rolündeki YetkinCV oturumları sayılıyor.
- Mevcut serbest sınav tavanıyla aynı sınır uygulanıyor: 30 günde en fazla 3 yeni kurumsal eleme oturumu.
- Süresi geçmemiş açık oturumun sürdürülmesi ve daha önce tamamlanmış başvurunun okunması yeni deneme tüketmiyor; sayım yalnız yeni oturum yaratılmadan önce yapılıyor.
- Şemada `(jobId, candidateUserId)` için başlatma sayacı bulunmadığından ve migration yasak olduğundan, görevde izin verilen kullanıcı-bazlı sınır konservatif olarak uygulandı. Bu sınır farklı ilanlar üzerinden ardışık kurumsal soru-bankası keşfini de keser.

**Doğrulama Kanıtı:**

```text
✓ tests/career/faz8-tedavi.test.ts (17 tests)
```

İlgili test:

```text
yeni corporate oturumdan önce 30 günlük kullanıcı bazlı sayım yapılır
```

Test, korumanın `startYetkinCvSitting` çağrısından önce konumlandığını ve `YETKINCV_ATTEMPT_WINDOW_MS` / `YETKINCV_MAX_ATTEMPTS` sabitlerini kullandığını doğruluyor.

---

## 4. [P1-05] KVKK silme kapsamı

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/career/cv-privacy.ts`
- `app/api/career/privacy/route.ts`
- `tests/career/faz8-tedavi.test.ts`
- `tests/career/directory-and-privacy.test.ts`

**Yapılan Değişiklik:**

- Kurumsal başvuru anonimleştirmesi genişletildi:
  - `candidateUserId: null`
  - `certificateCode: null`
  - `sittingId: null`
  - mevcut ad/e-posta/CV özeti anonimleştirmesi korunuyor.
- Kariyer çalışma masası kayıtları silme kapsamına alındı:
  - `careerDeskTask` satırları kullanıcı bazlı siliniyor,
  - bu görevlere bağlı `EXPERT_TASK` türündeki `commerceInboxEntry` kayıtları siliniyor,
  - aynı inbox tablosundaki ticari sipariş/müşteri kayıtlarına dokunulmuyor.
- İletişim taleplerinin isteyen tarafındaki kopyalar için ek anonimleştirme eklendi. `requesterEmail`, oturum e-postasıyla case-insensitive eşleşen kayıtlarda:
  - `requesterName` anonimleşiyor,
  - `requesterEmail` anonimleşiyor,
  - kullanıcının yazdığı `message` KVKK tombstone metniyle değiştiriliyor.
- Yetenek tarafındaki iletişim taleplerinin silinmesi korunuyor; kullanıcının kendi yazdığı talepler alıcı gelen kutusundan bütünüyle silinmek yerine kimliksizleştiriliyor.
- Privacy API artık silme fonksiyonuna oturum e-postasını zorunlu bağlam olarak veriyor; fonksiyon e-posta bağlamı olmadan sessizce eksik silme yapmıyor.

**Doğrulama Kanıtı:**

```text
✓ tests/career/faz8-tedavi.test.ts (17 tests)
```

İlgili test:

```text
kurumsal başvuru bağlantısı koparılır, kariyer inbox silinir ve isteyen iletişim kaydı anonimleşir
```

Test; `candidateUserId/certificateCode/sittingId` temizliğini, inbox/task silme filtrelerini ve `user@example.com` için case-insensitive requester anonimleştirmesini doğruluyor.

---

## 5. [P1-01] Kurumsal eleme mühürlerinin genel kamu rozeti/proof yüzeyine sızması

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/career/yetkincv-store.ts`
- `lib/kernel/proof/prisma-read.ts`
- `tests/career/faz8-tedavi.test.ts`

**Yapılan Değişiklik:**

- `issueYetkinCvBadge` artık yalnız `YETKINCV_PUBLIC_ROLE_KEYS` içindeki serbest roller için genel kariyer vize damgası/rozeti üretiyor.
- `corporate` rolündeki kurumsal eleme mührü 70+ puan alsa bile genel rozet basımına girmiyor.
- Kernel proof okuma katmanında:
  - `getYetkinCvSealProofRow` `roleKey != corporate` filtresi uyguluyor,
  - `listYetkinCvSealProofRows` aynı filtreyi uyguluyor.
- Bu ikinci katman, geçmişte yanlışlıkla yazılmış corporate kaynaklı damgaların canlı pasaport/projeksiyon yüzeyinde kanıtlanmış damga olarak görünmesini de engelliyor; proof kaydı bulunamayan damga canlı projeksiyona girmiyor.
- Kernel bounded-context duvarını bozmamak için kernel tarafında career rol listesi import edilmedi; özel eleme rolü açıkça dışlandı.

**Doğrulama Kanıtı:**

```text
✓ tests/career/faz8-tedavi.test.ts (17 tests)
```

İlgili testler:

```text
proof okuma sorguları corporate rolünü dışlar
otomatik rozet basımı yalnız public YetkinCV rollerine bağlıdır
```

---

## 6. [P2/P3] Düşük riskli hızlı kazançlar

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `app/api/career/contact/route.ts`
- `app/(public)/career/vitrin/page.tsx`
- `components/kurumsal/job-apply-gate.tsx`
- `app/api/kurumsal/ilanlar/route.ts`
- `components/kurumsal/screening-cockpit.tsx`
- `tests/career/faz8-tedavi.test.ts`
- `tests/career/directory-and-privacy.test.ts`

**Yapılan Değişiklik:**

### 6.1 İletişim e-postası oturuma bağlandı

- `requesterEmail` artık serbest gövde alanından değil oturum kullanıcısının e-postasından türetiliyor.
- Gövdede e-posta gönderilirse oturum e-postasıyla eşleşmesi zorunlu; çelişki `400 Bad Request` dönüyor.
- Böylece oturumlu kullanıcı formu üçüncü şahıs adresine bildirim taşıyan sınırlı relay gibi kullanamıyor.

### 6.2 `/career/vitrin` B2B bağlantısı

- Hero altına `/kurumsal` bağlantılı `Eleme ilanı aç` CTA'sı eklendi.
- Boş dizin durumuna `Eleme ilanı aç / Kurumsal paketleri incele` bağlantısı eklendi.

### 6.3 Başvuru şeffaflığı

- Kurumsal başvuru formuna tek satırlık açıklama eklendi:

```text
Mevcut YetkinCV puanların da bu başvuruyla şirketle paylaşılır.
```

### 6.4 Kurumsal ilan açmada idempotency

- `POST /api/kurumsal/ilanlar` için sunucu tarafında `requireRailV1IdempotencyKey` + `settleHttpIdempotency` bağlandı.
- Aynı anahtar + farklı gövde `409`, aynı anahtar işlemdeyken `409`, başarılı ilk yanıt replay ediliyor.
- Kurumsal kokpit ilan oluşturma isteğine `useIdempotencyKey` ile `Idempotency-Key` basıyor ve başarılı oluşturma sonrası anahtarı rotate ediyor.
- Çift tıklama/çift submit aynı ilanı iki kez yazıp iki kota tüketmiyor.

**Doğrulama Kanıtı:**

```text
✓ tests/career/faz8-tedavi.test.ts (17 tests)
✓ tests/career/directory-and-privacy.test.ts (3 tests)
```

İlgili testler:

```text
iletişim e-postası oturumdan türetilir; çelişen gövde reddedilir
vitrin hero ve boş durum kurumsal B2B bağlantısı taşır
başvuru formu puan paylaşımını açıkça söyler
kurumsal ilan POST'u hem sunucu replay kapısını hem istemci Idempotency-Key'ini taşır
iletişim formu aday e-postasını yanıta basmaz (Y9)
```

---

## Genel doğrulama çıktıları

### Tip denetimi

```text
npx tsc --noEmit
# exit 0 — çıktı yok
```

### Tam test suiti

```text
npx vitest run

Test Files  499 passed (499)
Tests       3243 passed (3243)
Duration    282.24s
```

### Hedefli regression paketi

```text
npx vitest run tests/career/faz8-tedavi.test.ts tests/tezgah/faz3-gelir.test.ts \
  tests/ui/treatment-surface.test.ts tests/career/directory-and-privacy.test.ts \
  tests/career/jsonld-and-directory-scale.test.ts

Test Files  5 passed (5)
Tests       74 passed (74)
```

### API auth haritası

```text
npm run verify:api-auth -- --check

verify:api-auth --check OK — 227 route.
{"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

### Bounded-context / oda sınırları

```text
npm run verify:boundaries

verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine,
app/api uygulama servisi, freelancer oda duvarı, kariyer/freelancer↛academy,
Proof/Marketplace/Payments tablo sahipliği ve ilgili sicil denetimleri geçti.
```

### PayTR mutabakat mühürleri

```text
npm run verify:paytr-reconciliation-seals

verify:paytr-reconciliation-seals OK — HMAC, isteğe bağlı IP allowlist + resmi CIDR,
mismatch anomali/CREDIT yok, gece defter taraması kilitli.

Test Files  4 passed (4)
Tests       55 passed (55)
```

### Ödeme operasyon salt-okuma kontrolleri

```text
npm run ops:list-paytr-pending

ops:list-paytr-pending — 0 PENDING · 0 tavan aşımı · 0 pencere içi · en yaşlı 0h (direct)
PENDING PayTR siparişi yok.
ops:list-paytr-pending OK — yazma yok.
```

```text
npm run ops:audit-academy-ledger

ops:audit-academy-ledger — 6 akademi DEBIT (direct)
defter hazine CREDIT: 6 satır / 534000 kuruş
academy_purchases: 15 satır / 534000 kuruş / 9 sa_grant
ops:audit-academy-ledger OK — yazma yok.
```

### Ek hijyen

```text
git diff --check -- app components lib tests
# exit 0 — whitespace hatası yok
```

---

## Kapanış notları

- Veritabanı şeması ve migration dosyaları değiştirilmedi.
- Tarayıcı kullanılmadı.
- `corporate` rolü ürün içinde yok edilmedi; yalnız serbest sınav ve genel kamu kanıtı yolundan ayrıştırıldı. Kurumsal eleme akışı bu rolü kullanmaya devam ediyor.
- P1-03 için schema değişikliği yapılamadığından yeni kısmi unique index eklenmedi; bunun yerine mevcut unique `merchantOid` üzerinde deterministik ürün+sertifika+deneme anahtarı, açık sipariş yeniden kullanımı ve 409 blokajı birlikte uygulandı.
- `docs/` altında bu çalışma öncesinde var olan ilişkisiz silinmiş/değiştirilmiş dosyalara dokunulmadı.
