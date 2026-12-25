# TEDAVİ RAPORU — FAZ 7 `/hibe`

**Tarih:** 2026-12-25  
**Kapsam:** `docs/TESPIT_RAPORU_FAZ7_HIBE.md` içindeki 3 P0 açığı ile görevde istenen düşük riskli P1/P2/P3 düzeltmeleri  
**Genel durum:** **Tamamlandı**  
**Sınır:** Tarayıcı kullanılmadı. Prisma şemasına ve migration dosyalarına dokunulmadı. Doğrulama kod incelemesi, hedefli `vitest` paketleri, tam test suiti, `tsc`, auth ve sınır denetimleriyle yapıldı.

---

## 1. [P0] Paid Dossier ledger yazımını transaction içine alma

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/tezgah/grant/paid-dossier.ts`
- `tests/tezgah/grant-paid-dossier-ledger.test.ts`

**Yapılan Değişiklik:**

- Çıplak `appendLedgerEntry(createPrismaLedgerStore(), ...)` kullanımı kaldırıldı.
- Ledger `DEBIT` yazımı, `paidCommandReservation` satırının `SETTLED` yapılması ve `hibeDossier` upsert'i tek `prisma.$transaction(async (tx) => ...)` içinde yürütülüyor.
- Transaction içindeki defter erişimi doğru desen olan `appendLedgerEntry(bindLedgerStore(tx), ...)` ile yapılıyor.
- Dosya upsert'i düşerse ledger ve cüzdan düşümü de rollback kalıyor; yarım tahsilat + teslim edilmemiş dosya durumu oluşmuyor.
- Regression testi transaction commit/rollback davranışını ve paralel farklı command-key yarışını doğruluyor.

**Doğrulama Kanıtı:**

```text
npx vitest run tests/tezgah/grant-paid-dossier-ledger.test.ts tests/yetkinhibe-core/agency-entitlement.test.ts tests/yetkinhibe-core/payment-command-key.test.ts

✓ tests/tezgah/grant-paid-dossier-ledger.test.ts (3 tests)
✓ tests/yetkinhibe-core/agency-entitlement.test.ts (4 tests)
✓ tests/yetkinhibe-core/payment-command-key.test.ts (5 tests)

Test Files  3 passed (3)
Tests       12 passed (12)
```

Test başlıkları:

```text
ledger, rezervasyon ve dosya upsert'i tek transaction'da commitlenir
dosya upsert'i düşerse ledger ve bakiye de rollback kalır
paralel farklı command key yarışında yalnız ilk DEBIT uygulanır; ikinci 402 olur
```

---

## 2. [P0] Ajans Paketi entitlement kapısını API ve UI'da uygulama

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/yetkinhibe/agency-entitlement.ts`
- `app/api/yetkinhibe/clients/route.ts`
- `lib/yetkinhibe/os-load.ts`
- `components/hibe/agency-desk.tsx`
- `tests/yetkinhibe-core/agency-entitlement.test.ts`

**Yapılan Değişiklik:**

- `hasActiveHibeAgencyPackage(userId)` yardımcısı eklendi; `HibeAgencyPackage.status === "ACTIVE"` olmayan hesap fail-closed kabul ediliyor.
- `POST /api/yetkinhibe/clients` aktif paket yoksa müşteri yazmadan önce `403` dönüyor ve Türkçe açıklayıcı mesaj veriyor:
  - `"Aktif YetkinHibe Ajans Paketi gerekli. Müşteri portföyü ve uyum matrisi için önce paketi aç."`
- `GET /api/yetkinhibe/clients` müşteri listesi ve portföy×çağrı matrisi döndürdüğü için aynı entitlement kapısına alındı; paketsiz hesapta veri okunmuyor.
- `loadHibeCockpit` paketsiz hesapta müşteri listesini okumuyor ve matrisi boş döndürüyor.
- `agency-desk` içinde aktif paket yoksa:
  - müşteri ekleme formu `<fieldset disabled>` ile pasifleştirildi,
  - submit erken çıkıyor,
  - form üstünde `data-hibe-agency-locked` uyarısı görünüyor,
  - matris yerine `data-hibe-agency-matrix-locked` açıklama kartı gösteriliyor,
  - mevcut satın alma kartı/akışı korunuyor.

**Doğrulama Kanıtı:**

```text
✓ tests/yetkinhibe-core/agency-entitlement.test.ts (4 tests)
```

Test başlıkları:

```text
paketsiz kullanıcı POST /api/yetkinhibe/clients çağrısında 403 alır ve yazım yapılmaz
paketli kullanıcı müşteri kartı oluşturabilir
paketsiz kullanıcıya GET müşteri/matris verisi verilmez
UI formu paketsizken pasiflenir ve sunucu yükü matrisi boşaltır
```

---

## 3. [P0] Ödeme dönüşü `odeme=TZG...` → `Idempotency-Key` 400 çökmesi ve copy yanılsaması

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/yetkinhibe/payment-command-key.ts`
- `app/(kernel)/panel/hibe/page.tsx`
- `components/hibe/project-desk.tsx`
- `components/hibe/grant-dossier-buy.tsx`
- `tests/yetkinhibe-core/payment-command-key.test.ts`
- `tests/yetkinhibe-core/faz3-command-radar-port.test.ts`

**Yapılan Değişiklik:**

- `parseHibePaymentCommandKey` yalnız kernel'in kabul ettiği UUID biçimindeki değerleri geçiriyor; `TZG...` gibi PayTR `merchantOid` değerleri `null` oluyor.
- `/panel/hibe` sayfası `odeme` parametresini artık ham olarak command-key zincirine basmıyor; önce UUID doğrulamasından geçiriyor.
- `project-desk` render sırasında her seferinde değişen rastgele anahtar üretmek yerine lazy `useState` ile stabil bir taze UUID tutuyor.
- Tam dosya isteğinde kullanılan anahtar:
  - geçerli UUID ödeme anahtarı varsa o,
  - yoksa/`TZG...` ise stabil taze UUID.
- Böylece `odeme=TZG12345` ile dönen kullanıcının dossier isteği `Idempotency-Key` UUID kapısında deterministik `400` üretmiyor.
- Yanıltıcı copy değiştirildi:
  - eski: `"Dosyan hazır olunca hesabında görünür."`
  - yeni: `"Ödemen cüzdana işlendi; şimdi program bilgilerini tamamlayıp dosyanı üret."`

**Doğrulama Kanıtı:**

```text
✓ tests/yetkinhibe-core/payment-command-key.test.ts (5 tests)
```

Test başlıkları:

```text
merchantOid biçimindeki odeme değeri Idempotency-Key adayı olamaz
geçerli UUID ödeme anahtarı korunur
odeme=TZG12345 dönüşünde üretilen taze UUID dossier API idempotency kapısından geçer
panel ve proje masası yalnız doğrulanmış UUID zincirini kullanır
ödeme sonrası copy kullanıcıyı dosya üretim adımına yönlendirir
```

İlgili mevcut yüzey regression paketi de güncellenip geçti:

```text
npx vitest run tests/yetkinhibe-core/payment-command-key.test.ts tests/yetkinhibe-core/faz3-command-radar-port.test.ts tests/tezgah/idempotency-client.test.ts

Test Files  3 passed (3)
Tests       25 passed (25)
```

---

## 4. [P1] Login/register köprüsünde hibe tarama bağlamını koruma

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/kernel/auth/redirects.ts`
- `tests/kernel/auth-callback-redirects.test.ts`

**Yapılan Değişiklik:**

- `/panel/hibe` için `next` sanitizer'ı artık şu parametreleri koruyor:
  - `il`
  - `nace`
  - `isletme`
  - `calisan`
  - `yas`
  - `grantId`
  - `hesap`
- Doğrulama kapalı ve allowlist/biçim bazlı:
  - `il`: iki haneli `01`–`81`
  - `nace`: mevcut kapalı NACE grup kodları
  - `isletme`: `esnaf`, `kobi`, `startup`, `danismanlik`
  - `calisan`: `0`–`100000` arası tam sayı
  - `yas`: `0`–`150` arası tam sayı
  - `grantId`: yalnız güvenli slug karakterleri
  - `hesap`: yalnız `1`
- Kernel'den dikey oda importu yapılmadı; kernel↛dikey sınırı korundu.
- Bozuk/allowlist dışı değerler düşürülüyor; güvenli widget parametreleri giriş/kayıt köprüsünden kaybolmadan geri dönüyor.

**Doğrulama Kanıtı:**

```text
npx vitest run tests/kernel/auth-callback-redirects.test.ts tests/kernel/contextual-bridge-seed.test.ts tests/ui/public-purchase-next-step.test.ts

✓ tests/kernel/contextual-bridge-seed.test.ts (25 tests)
✓ tests/ui/public-purchase-next-step.test.ts (9 tests)
✓ tests/kernel/auth-callback-redirects.test.ts (4 tests)

Test Files  3 passed (3)
Tests       38 passed (38)
```

Kod kanıtı:

```text
rg -n 'HIBE_NEXT|sanitizeIntegerQueryValue|sanitizeHibeProvinceQueryValue|out\.set\("(il|nace|isletme|calisan|yas|grantId|hesap)"' lib/kernel/auth/redirects.ts

179:const HIBE_NEXT_BUSINESS_KINDS = new Set(["esnaf", "kobi", "startup", "danismanlik"]);
180:const HIBE_NEXT_NACE_GROUPS = new Set([
198:const HIBE_NEXT_GRANT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{1,119}$/;
237:function sanitizeIntegerQueryValue(raw: string | null, max: number): string | null {
249:function sanitizeHibeProvinceQueryValue(raw: string | null): string | null {
277:    out.set("il", il);
281:    out.set("nace", nace);
285:    out.set("isletme", isletme);
289:    out.set("calisan", calisan);
293:    out.set("yas", yas);
297:    out.set("grantId", grantId);
300:    out.set("hesap", "1");
```

---

## 5. [P1] `GET /panel/hibe` sessiz profil yazma yan etkisini kaldırma

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `app/(kernel)/panel/hibe/page.tsx`
- `tests/yetkinhibe-core/faz1-surface.test.ts`

**Yapılan Değişiklik:**

- Render sırasında çalışan `await saveHibeCompanyProfile(session.id, submitted)` çağrısı kaldırıldı.
- Kullanılmayan `saveHibeCompanyProfile` importu kaldırıldı.
- GET artık URL/query verisini yalnız prefill/seed için kullanıyor.
- Kalıcı profil yazımı mevcut açık yazma yüzeyi olan `POST /api/yetkinhibe/profile` akışına bırakıldı.

**Doğrulama Kanıtı:**

```text
rg -n 'saveHibeCompanyProfile' 'app/(kernel)/panel/hibe/page.tsx'
(çıktı boş)
```

```text
npx vitest run tests/tezgah/grant-dossier-rate-limit.test.ts tests/yetkinhibe-core/faz1-surface.test.ts

✓ tests/yetkinhibe-core/faz1-surface.test.ts (2 tests)
✓ tests/tezgah/grant-dossier-rate-limit.test.ts (2 tests)

Test Files  2 passed (2)
Tests       4 passed (4)
```

---

## 6. [P2 & P3] Dossier rate-limit ve wizard copy hızlı kazançları

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/kernel/security/http-rate-limit.ts`
- `app/api/tezgah/grant/dossier/route.ts`
- `components/tezgah/grant-detail-wizard.tsx`
- `tests/tezgah/grant-dossier-rate-limit.test.ts`
- `tests/tezgah/surface.test.ts`

**Yapılan Değişiklik:**

- `HTTP_RATE_LIMITS.tezgahGrantDossierUser` eklendi:
  - kullanıcı başına 10 istek / 10 dakika
  - kova anahtarı: `tezgah-grant-dossier-user`
- `POST /api/tezgah/grant/dossier` içinde oturum ve Idempotency-Key doğrulamasından sonra, gövde/LLM/rezervasyon işlerinden önce `applyHttpRateLimit` çalışıyor.
- Kova dolunca standart `429` + `Retry-After` dönüyor; üretim ucuna ulaşılmıyor.
- Wizard copy'si `"isteğe bağlı"` yerine `"Tam dosya için gerekli"` olarak düzeltildi.

**Doğrulama Kanıtı:**

```text
rg -n 'tezgahGrantDossierUser|applyHttpRateLimit\(request, HTTP_RATE_LIMITS\.tezgahGrantDossierUser' app/api/tezgah/grant/dossier/route.ts lib/kernel/security/http-rate-limit.ts

app/api/tezgah/grant/dossier/route.ts:29:    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahGrantDossierUser, user.id);
lib/kernel/security/http-rate-limit.ts:70:  tezgahGrantDossierUser: { keyPrefix: "tezgah-grant-dossier-user", limit: 10, windowMs: TEN_MINUTES_MS },
```

```text
rg -n 'Tam dosya için gerekli|isteğe bağlı' components/tezgah/grant-detail-wizard.tsx

139:        Programa özel bilgileri ekle (Tam dosya için gerekli)
```

```text
✓ tests/tezgah/grant-dossier-rate-limit.test.ts (2 tests)
```

Test başlıkları:

```text
kullanıcı başına 10 dakikada 10 istekten sonra üretim ucuna ulaşmadan 429 döner
detail wizard ücretli dosya bilgisini isteğe bağlı göstermez
```

---

## Genel doğrulama

### Tip kontrolü

```text
npx tsc --noEmit
exit code: 0
(çıktı yok)
```

### Tam test suiti

```text
npx vitest run

Test Files  498 passed (498)
Tests       3226 passed (3226)
Duration    326.46s
```

Not: Suit içinde `tests/ui/commerce-license-checkout.test.ts` çalışırken yerel `127.0.0.1:3000` bağlantı reddi stderr çıktıları görüldü; ilgili testler dahil tüm dosyalar yeşil tamamlandı. Bu çıktı test hatası değildir.

### Rota-auth denetimi

```text
npm run verify:api-auth -- --check

verify:api-auth --check OK — 227 route.
{"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

### Mimari sınır denetimi

```text
npm run verify:boundaries

verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine,
app/api uygulama servisi, freelancer oda duvarı, kariyer/freelancer↛academy,
çalışan oda sicili, donmuş oda lib/ tavanı yasak, Proof/Marketplace/Payments tablo sahipliği,
Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları, web-only yazma sayımı ve katalog ON CONFLICT denetimleri geçti.
```

### Ödeme/ledger ek denetimleri

Kasa/ödeme yüzeyine dokunulduğu için ek read-only denetimler de çalıştırıldı:

```text
npm run verify:paytr-reconciliation-seals

verify:paytr-reconciliation-seals OK — HMAC, isteğe bağlı IP allowlist + resmi CIDR,
mismatch anomali/CREDIT yok, gece defter taraması kilitli.
Test Files  4 passed (4)
Tests       55 passed (55)
```

```text
npm run ops:list-paytr-pending

ops:list-paytr-pending — 0 PENDING · 0 tavan aşımı · 0 pencere içi · en yaşlı 0h (direct)
PENDING PayTR siparişi yok.
ops:list-paytr-pending OK — yazma yok.
```

```text
npm run ops:audit-academy-ledger

ops:audit-academy-ledger OK — yazma yok.
```

---

## Sonuç

Görevde istenen 3 P0 açığı ve düşük riskli P1/P2/P3 maddeleri tamamlandı. Finansal yazım atomikliği, ajans paketi entitlement'ı, ödeme dönüşü idempotency zinciri ve giriş/kayıt bağlam koruması regression testleriyle mühürlendi. Tam suit, tip kontrolü, route-auth ve mimari sınır denetimleri yeşil.
