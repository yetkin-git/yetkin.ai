# yetkin.ai: Bütünleşik MRP Teşhisi (Tedavi 1–5 sonrası)

| Alan | Değer |
|---|---|
| Tarih | 2 Aralık 2026 |
| Kapsam | Tezgâh, E-Ticaret, YetkinHibe, Kariyer/YetkinCV, Kurumsal; Komuta Merkezi (`app/dashboard/page.tsx`); sol menü; `/cuzdan` (PayTR dönüşleri ve defter); `/pasaport`; `/rehber`; Prisma şeması ve migration'lar |
| Mod | Salt okuma. Kaynak kodu değiştirilmedi. Yazılan tek dosya bu rapor. |
| Kanıt etiketleri | **[K]** kaynak satırı okundu veya arandı · **[T]** komut/test çalıştırıldı · **[C]** canlı veya PayTR sandbox'ında doğrulanamadı · **[D]** doküman iddiası |

**Özet.** P0 kalmadı diyemem. Üç P0 var:

1. **P0-01 · Karşılıksız ürün CREDIT'i [K, kesin].** YetkinCV yayını (`CAREER_PUBLICATION`), Kurumsal ilan paketi (`KURUMSAL_SCREENING`) ve Hibe ajans paketi (`HIBE_AGENCY`) cüzdan defterine CREDIT olarak yazılıyor; bu üç ürün için kodda DEBIT yazan yol yok. YetkinCV ve Kurumsal için kod, ürünü satış anında teslim edilmiş sayıyor (`lib/kernel/payments/order-purpose.ts:110–118`); DEBIT olmadığı için aynı tutar harcanabilir bakiye olarak kalıyor ve Tezgâh üretimi, Akademi kursu, Hibe dosyası gibi DEBIT akışlarında kullanılabiliyor. Aynı sınıftaki Junior ürünü ise CREDIT+DEBIT çifti kuruyor.
2. **P0-02 · Ödeme dönüşü iframe içinde çalışmayabilir [K + C].** Sayfalar `frame-ancestors 'none'` ve `X-Frame-Options: DENY` ile yanıt veriyor; iframe dönüş sinyali çerçevenin açılabilmesine bağlı.
3. **P0-03 · Başarı kararı `sonuc` parametresine bağlı [K + C].** Web dönüş URL'i `sonuc` eklemiyor; `/cuzdan` başarılı ödemeyi göstermiyor ve GA4 `purchase` basılmıyor. Düzeltme kolay: `loadVerifiedPurchase` zaten PAID/CLEARED ve sahiplik kontrolü yapıyor, `sonuc` kapısı gereksiz.

Diğer önemli bulgular: YetkinCV ödemesi `/cuzdan`'a düşüyor (P1-01); Komuta Merkezi Tezgâh Pro'yu "Sınırsız Erişim" gösteriyor (P1-02); Kurumsal kartı sabit metin gösteriyor (P1-03); Tedavi 4'ün "vize girişi karta döner" iddiası yanlış (P1-04).

**Ödeme go/no-go.** P0-01 kapanana kadar YetkinCV yayın, Kurumsal paket ve Hibe ajans paketi satışları açılmamalı. Tezgâh Pro, Tezgâh kredi paketi, Commerce, Junior ve Hibe dosyası akışlarında CREDIT ile eşleşen DEBIT kodda var.

**Sağlık kontrolleri.** `npx tsc --noEmit` çıkış kodu 0 [T] · `npm run verify:api-auth -- --check` 191 rota OK [T] · `npx prisma validate` geçerli [T] · 5 hedef vitest dosyası 83/83 [T] · 105 migration klasörü ve 2 önek çakışması [K].

**Sayım.** P0: 3 (P0-01 kod kanıtı kesin; P0-02 ve P0-03 canlı doğrulama bekliyor) · P1: 17 · P2: 13.

**Kapsam dışı.** Canlı PayTR sandbox ödemesi, tarayıcı E2E, tüm test paketi (yalnız 5 dosya çalıştırıldı), `verify:junior-*` ve `verify:boundaries` çalıştırılmadı. Bir geniş `*.md` aramasında `archived/` klasörü dosya adı listesinde göründü; içeriği okunmadı ve hiçbir bulguda kullanılmadı.

---

## 1. 5×5 MRP matrisi

Lejant: ✅ çalışır [K] · ⚠ kısmi veya kopuk · ❌ kırık · — köprü yok.

| Kaynak ↓ / Hedef → | Tezgâh | E-Ticaret | YetkinHibe | Kariyer/YetkinCV | Kurumsal |
|---|---|---|---|---|---|
| **Tezgâh** | — | ⚠ `action: "pool"` ✅; misafir çıktısı sekmeye bağlı (P1-06) | ❌ misafirde `fikir` (proje metni) düşer (P1-05) | ✅ oturumlu; misafire gösterilmiyor | ✅ `kaynak=tezgah`, `pozisyon`, `uzmanlik` |
| **E-Ticaret** | ✅ `tool=ecommerce`, `kaynak=e-ticaret` | — | ✅ `kaynak=e-ticaret` → NACE `47` | — | ✅ `pozisyon` + `uzmanlik=ECOMMERCE` |
| **YetkinHibe** | ✅ `kaynak=hibe` | — | — | ✅ `dikey=grant`; K-min riski (P1-10) [C] | ✅ `pozisyon` + `uzmanlik=GRANT` |
| **Kariyer/YetkinCV** | — | ✅ `/panel/e-ticaret` (parametresiz) | — | — | ✅ `/ilan` [D: açık ilan listesi] |
| **Kurumsal** | ⚠ `kaynak=kurumsal` var, `pozisyon` yok (P1-07) | — | ✅ `kaynak=kurumsal` → `yatirim=arge` varsayılanı (P2-13) | ✅ `/career/vitrin` | — |

### 1.1 Hat bazlı kayıt (20 yönlü çift)

| # | Yön | Bağlantı | Hedef okuma | Misafir yolu | Durum |
|---|---|---|---|---|---|
| 1 | T→E | `/api/commerce/os` çağrısı, `action: "pool"` (`components/tezgah/ecommerce-draft-transfer.tsx:67–70`) | Bu turda hedef handler okunmadı [C] | Kayıt bağlantısı `buildCitizenRegisterHref(tezgahToolAnchorPath("ecommerce"))` (`ecommerce-draft-transfer.tsx:15`). Çıktı `sessionStorage`'da (`lib/tezgah/guest-local.ts:9, 27`); oturum açılınca `/api/tezgah/claim-guest` arşive taşır (`guest-local.ts:3`) | ⚠ Yeni sekmede kayıtta çıktı bağlanmayabilir [C] (P1-06) |
| 2 | T→H | `/panel/hibe?sekme=analiz&fikir=…` (`lib/tezgah/proposal/bridges.ts:11–22`; `components/tezgah/workbench.tsx:1894–1900`) | `fikir` `QUERY_KEYS` içinde (`components/hibe/os-cockpit.tsx:56`); varsayılan sekme `analiz` (`lib/yetkinhibe/os-brief.ts:29–31`) | Bağlantı misafir kapısından geçmiyor. Korumalı rota `next` olarak `pathname + search` gönderir (`proxy.ts:336`); giriş `next` izin listesi `fikir`i taşımıyor (`lib/kernel/auth/redirects.ts` `parseSafeAuthNext`) | ❌ Misafirde proje metni kaybı (P1-05) |
| 3 | T→K | `/career?fromOutput=…#yetkincv` (`lib/tezgah/catalog.ts:883`) | `app/career/page.tsx:68–90, 165–183` | Bağlantı oturum kapılı (`workbench.tsx:1883–1890`) | ✅ Oturumlu; misafire yol yok |
| 4 | T→U | `/kurumsal/ilanlar?kaynak=tezgah&pozisyon=…&uzmanlik=…` (`lib/tezgah/proposal/bridges.ts:26`) | `sanitizeBridgeSearch` dört anahtarı korur (`lib/kernel/contextual-bridge-params.ts:307–331`) | `signedIn` bilgisi geçiliyor (`workbench.tsx:1904–1910`) | ✅ |
| 5 | E→T | `/tezgah?tool=ecommerce&kaynak=e-ticaret` (`lib/copy/sen-voice/bridges.ts:11`) | `ecommerce` değeri `lib/kernel/auth/tezgah-tool-next.ts:9` | Herkese açık | ✅ |
| 6 | E→H | `/panel/hibe?kaynak=e-ticaret` (`bridges.ts:16`) | `hibeBridgeContext` → NACE `47` (`lib/kernel/contextual-bridge-seed.ts:110`) | Giriş sonrası ✅ | ✅ |
| 7 | E→K | — | — | — | — |
| 8 | E→U | `/kurumsal/ilanlar?pozisyon=E-Ticaret+Operasyon+Sorumlusu&kaynak=e-ticaret&uzmanlik=ECOMMERCE` (`bridges.ts:21`) | `ECOMMERCE` izinli (`contextual-bridge-params.ts:101–107`) | `/kurumsal/ilanlar` tam eşleşme listesinde (`redirects.ts:81`) | ✅ |
| 9 | H→T | `/tezgah?kaynak=hibe` (`bridges.ts:30`) | İpucu `tezgahHint.hibe` (`bridges.ts:76–90`) | Herkese açık | ✅ (ipucunun görünürlüğü [C]) |
| 10 | H→E | — | — | — | — |
| 11 | H→K | `/career/vitrin?dikey=grant` (`bridges.ts:35`) | `hibe → grant` takma adı (`lib/career/talent-directory.ts:53`) | Herkese açık | ⚠ Sayfa dilimi K-min'in altında kalırsa liste boş olabilir [C] (P1-10) |
| 12 | H→U | `/kurumsal/ilanlar?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe&uzmanlik=GRANT` (`bridges.ts:40`) | `GRANT` izinli | Giriş sonrası ✅ | ✅ |
| 13 | K→T | — (`kaynak=kariyer` kabul listesinde, üreten köprü yok) | — | — | — (P2-06) |
| 14 | K→E | `/panel/e-ticaret` (`bridges.ts:73`) | — | Giriş sonrası ✅ | ✅ |
| 15 | K→H | — | — | — | — |
| 16 | K→U | `/ilan` (`bridges.ts:68`) | Açık ilan listesi [D] | Herkese açık | ✅ |
| 17 | U→T | `/tezgah?kaynak=kurumsal` (`bridges.ts:49`) | İpucu "Pozisyonu ekle" (`bridges.ts:86`); `pozisyon` hiç taşınmıyor | Herkese açık | ⚠ Pozisyon kaybı (P1-07) |
| 18 | U→E | — | — | — | — |
| 19 | U→H | `/panel/hibe?kaynak=kurumsal` (`bridges.ts:54`) | Kurumsal için varsayılan `yatirim=arge` (`contextual-bridge-seed.ts:116`) | Giriş sonrası ✅ | ✅ Varsayılan iş mantığı doğrulanmalı (P2-13) |
| 20 | U→K | `/career/vitrin` (`bridges.ts:59`) | Parametresiz | Herkese açık | ✅ |

### 1.2 Kopuş türleri

- **Buton var, karşı taraf okumuyor.**
  - `masa=career` (YetkinCV dönüşü): `career` `PAYTR_RETURN_DESKS` içinde (`lib/kernel/payments/paytr/checkout.ts:56–64`), ama `/cuzdan` tanımıyor (P1-01).
  - `kaynak=kariyer` kabul listesinde (`lib/kernel/contextual-bridge-params.ts:31–37`), üreten köprü yok (P2-06).
  - U→T'de `pozisyon` hiç üretilmiyor (P1-07).
- **Misafir tıklaması bağlamı kaybediyor.** T→H'de `fikir` (P1-05). `components/tezgah/archive-work-order.tsx:75, 87` misafir kayıt bağlantısındaki `sekme=havuz` parametresi, giriş `next` izin listesinde olmadığı için kayıttan sonra düşer. `/vize/[id]` giriş bağlantısı kart sayfasına dönmüyor (P1-04).
- **Veri taşınıyor, gösterilmiyor.** `masa=career` `/cuzdan`da karşılık bulmuyor (P1-01). `dikey=grant` ile vitrin sayfa dilimi K-min'in altında kalırsa liste boş olabilir [C] (P1-10).

---

## 2. Komuta yüzeyleri ve çekirdek hizalama

| Yüzey | Durum | Kanıt | Bulgu |
|---|---|---|---|
| `/panel` | Rota yok | `"/panel"` kökü kodda yok; Komuta Merkezi `app/dashboard/page.tsx` | Bağlantılar `/dashboard` kökünü kullanıyor (`components/public/home-account-nav.tsx:31`, `components/ui/forbidden.tsx:13`, `components/kernel/wallet-top-up-form.tsx:117`) |
| Kart: Tezgâh (ücretsiz / kredi) | ✅ | `lib/copy/sen-voice/dashboard.ts:106–107` ("Bu ayki kredi", "Kalan üretim kredisi") | Canlı sayaç [K, önceki okuma] |
| Kart: Tezgâh Pro | ❌ çelişki | `dashboard.ts:108–109` ("Tezgâh Pro", "Sınırsız Erişim"); `dashboard.ts:139` ("Pro, otuz günlük erişim paketidir."); `lib/tezgah/catalog.ts:48, 51, 56, 96` | P1-02 |
| Kart: E-Ticaret | ✅ | `dashboard.ts:113–116` ("Mağaza", "Açık vitrin", "Vitrin taslak") | — |
| Kart: YetkinHibe | ✅ | Analiz ve dosya sayısı [K, önceki okuma] | — |
| Kart: Kariyer | ✅ | `dashboard.ts:120–124` ("Kariyer & Cüzdan", "Bakiye"); `:143` ("Rozet") | P1-11 |
| Kart: Kurumsal | ❌ sabit metin | `dashboard.ts:126–129` ("B2B İK", "Oda", "İlan & eleme") | Canlı sayaç yok; P1-03 |
| "Sıradaki adımın" | İki mantık | `lib/dashboard/next-best-action.ts` ↔ `lib/rehber/progress.ts`; `dashboard.ts:80–81` | P2-07 |
| Sol menü | ✅ tek bileşen | `components/shell/desktop-sidebar.tsx:19, 280` ve `components/shell/shell-chrome.tsx:11, 84` aynı `SidebarNav`'ı kullanıyor (`components/shell/sidebar-nav.tsx:81`) | Masaüstü/mobil parite riski düşük |
| Rehber süreleri | ✅ | `lib/rehber/workflows.ts:132–171` (E-Ticaret 3+4+4+4 = 15 dk), `197–233` (Hibe 4+2+15+5 = 26 dk), `307–331` (Kariyer 10+1+1 = 12 dk), `357–405` (Kurumsal 3+8+2+10+1 = 24 dk), `258–281` (Tezgâh 2+2+3 = 7 dk) | Tutarlı; metinler `:125` (15 dk) ve `:190` (26 dk) ile uyumlu |
| YetkinCV rozeti | Şema ✅, adlandırma ❌ | `prisma/schema/career.prisma:5` (`CareerVisaSourceKind`); migration `20261202220000_career_yetkincv_seal_stamp/migration.sql:12` (`ADD VALUE 'YETKINCV_SEAL'`) | P1-11 |
| Kurumsal 3 ilan kotası | Kod ✅, Komuta ❌ | `lib/sales/kurumsal-screening-purpose.ts:29` (`KURUMSAL_JOBS_PER_LICENSE = 3`); `lib/sales/kurumsal-screening-entitlement.ts:112–120, 160` | P1-03 |
| Hibe belge bölümü | Dış bağlantı formu | `components/hibe/lifecycle-desk.tsx:303–315` (ad, belge no, dış bağlantı; dosya yükleme yok) | P1-13 |

**Komuta kartı kodu.**

```108:109:lib/copy/sen-voice/dashboard.ts
  tezgahQuotaPro: "Tezgâh Pro",
  tezgahQuotaUnlimited: "Sınırsız Erişim",
```

```126:128:lib/copy/sen-voice/dashboard.ts
  kurumsalEyebrow: "B2B İK",
  kurumsalStat: "Oda",
  kurumsalStatValue: "İlan & eleme",
```

### 2.1 Pasaport (`/pasaport`)

- **Kanıt türleri.** `PASSPORT_STAMP_SOURCE_KINDS` dört değer: `ACADEMY_CERTIFICATE`, `FREELANCER_RELEASE`, `YETKINHIBE_PROJECT`, `YETKINCV_SEAL` (`lib/kernel/passport/types.ts:1–6`). Tezgâh, E-Ticaret ve Kurumsal için kanıt türü yok (P1-08).
- **Akademi sertifikası.** Yüzey `/vize` (`types.ts:44`).
- **Kurs bağlantısı.** `passportStampCourseHref` `/career` döndürür (`lib/kernel/passport/growth-card.ts:82–89`).
- **Freelancer sözleşmesi.** `passportFreelancerContractHref` → `/freelancer/contracts/…` (`lib/kernel/passport/display.ts:75–86`; `types.ts:46`). `FREELANCER_PUBLIC_SURFACE_LOCKED = true` (`lib/kernel/compliance/circuit-breakers.ts:39`); kenar kuralı `frozen-410` (`lib/kernel/security/edge-guard.ts:325`) (P1-09).

---

## 3. Uçtan uca para ve kota akışı

### 3.1 Zincir

1. **Dönüş URL'i.** `buildPaytrMerchantBrowserReturnUrl` (`lib/kernel/payments/paytr/checkout.ts:432–446`) `masa` ve `merchant_oid` ekler; `sonuc` eklemez [K]. Çağıran checkout'lar: `lib/kernel/payments/single-purchase-checkout.ts:190`, `lib/tezgah/checkout.ts:192`, `lib/tezgah/guest-checkout.ts:191`, `lib/junior/checkout-paytr.ts:185`, `lib/commerce/subscription-checkout.ts:302`.
2. **PayTR.** `.system_docs/ops/ops-paytr.md:32`: "`merchant_ok_url` / `merchant_fail_url` `/cuzdan` dönüşüdür. CREDIT yazmaz." Ödemenin iframe içinde mi tam sayfada mı açıldığı [C].
3. **Sunucu bildirimi.** Kanonik yol `PAYTR_WEBHOOK_PATH = "/api/payments/webhooks/paytr"` (`checkout.ts:79`). Panelde kayıtlı URL `/api/paytr/callback` (`ops-paytr.md:30`; `lib/kernel/payments/paytr/callback-guard.ts:12`). İki yol da `webhook` olarak tanımlı (`lib/kernel/security/route-auth-map.ts:162–163`). `clearSuccessfulPaymentOrder` (`lib/kernel/payments/clearing.ts:124`) `webhook-settle.ts:140` ve `reconcile.ts:175` tarafından çağrılıyor.
4. **Dönüş sayfası.** `/cuzdan` başarıyı yalnız `sonuc` ok/success ise arıyor (aşağıdaki kod). `loadVerifiedPurchase` (`lib/kernel/payments/verified-purchase.ts:41–70`) oturum sahibi ve PAID/CLEARED durumunu kontrol ediyor. GA4 `purchase` kartta sessionStorage ile tek sefer basılıyor (`components/kernel/cuzdan-return-signal.tsx:6, 10–14, 84–100`).
5. **Masa.** `/cuzdan`: `masa ?? deskForPurpose(...)` (`app/(kernel)/cuzdan/page.tsx:46`). `/kasa/donus`: doğrulanmış ödemede `deskForPurpose`, değilse `masa` (`app/(public)/kasa/donus/page.tsx:45`). İki sayfada öncelik farklı (P2-08).

```33:41:app/(kernel)/cuzdan/page.tsx
  // PayTR tarayıcı dönüşü: `?sonuc=ok&masa=…&merchant_oid=…`.
  // GA4 `purchase` yalnız sunucuda doğrulanmış ödeme emriyle basılır.
  const sonuc = firstQuery(query.sonuc);
  const masa = firstQuery(query.masa);
  const merchantOid = firstQuery(query.merchant_oid);
  const settled =
    sonuc === "ok" || sonuc === "success"
      ? await loadVerifiedPurchase({ userId: session.id, merchantOid })
      : null;
```

### 3.2 Ürün bazlı tablo

| Ürün | Sipariş niyeti | Dönüş masası | Dönüş hedefi | Defter (CREDIT / DEBIT) | Kota / süre | Durum |
|---|---|---|---|---|---|---|
| Tezgâh Pro | `TEZGAH_PRO` | tezgah | `/tezgah` | CREDIT "Cüzdan yükleme" (P1-15) · DEBIT "Tezgâh Pro" (`lib/tezgah/paid-lane.ts:517`, `tezgah-license`) | 30 gün; kendiliğinden yenilenmez (`catalog.ts:96`); bitiş `paid-lane.ts:529` | ✅ akış; ❌ Komuta metni (P1-02) |
| Tezgâh kredi paketi | `TEZGAH_CREDIT` | tezgah | `/tezgah` | CREDIT "Cüzdan yükleme" (P1-15) · her üretimde DEBIT "Tezgâh üretim kredisi" (`paid-lane.ts:431`, `tezgah-generate`) | Üretim başına | ✅ bakiye modeli; kart iadesi açık (P1-16) |
| Hibe proje dosyası | `GRANT_DOSSIER` | hibe | `/panel/hibe?sekme=proje&odeme=…` (`cuzdan-return-signal.tsx:110–111`) | CREDIT "Hibe proje dosyası" · DEBIT (`lib/tezgah/grant/paid-dossier.ts:187`, `tezgah-grant-dossier`) | Tek sefer | ✅ eşleşme var |
| **Hibe ajans paketi** | `HIBE_AGENCY` | hibe (`lib/tezgah/checkout.ts:98`) | `/panel/hibe` | CREDIT "Hibe ajans paketi" (`lib/kernel/payments/order-purpose.ts`, `ledgerCreditLineForOrder`) · **DEBIT yok** | Tutar katalogdan (`readHibeCatalogAmount("agency")`) | ❌ P0-01 (teslimat modeli [C]) |
| E-Ticaret lisansı | `COMMERCE_LICENSE` | e-ticaret [kod doğrulanmadı] | `/panel/e-ticaret` | CREDIT "Cüzdan yükleme" (P1-15) · DEBIT "Commerce deneme kart doğrulama" (`lib/commerce/paytr-license-bridge.ts:123`) ve abonelik DEBIT'i (`:234`) | 30 gün deneme (`lib/commerce/subscription-lifecycle.ts:4`); doğrulama 100 kuruş (`:6`); iptal `lib/commerce/subscription-cancel.ts` | ✅ |
| Junior yıllık | `JUNIOR_LICENSE` | junior | `/junior` (`cuzdan-return-signal.tsx:30`) | CREDIT "Junior lisansı" · DEBIT "Junior yıllık lisans" (`lib/junior/paytr-license-bridge.ts:99`) | Yıllık; kart iadesi kapalı (`order-purpose.ts:134–144`) | ✅ (sunucu poll: `components/junior/checkout-form.tsx:86–98`) |
| **Kurumsal ilan paketi** | `KURUMSAL_SCREENING` | kurumsal | `/kurumsal/ilanlar` (`cuzdan-return-signal.tsx:31`) | CREDIT "Kurumsal ilan ve aday eleme paketi" · **DEBIT yok** | Paket başına 3 ilan (`kurumsal-screening-purpose.ts:29`) | ❌ P0-01; ❌ Komuta kartı (P1-03) |
| **YetkinCV yayın** | `CAREER_PUBLICATION` (`career-license:yetkincv-publication`) | career (`lib/career/yetkincv-publication.ts:37`) | **cüzdan** ❌ (P1-01) | CREDIT "YetkinCV kamuya açık kart yayını" · **DEBIT yok** | Tek sefer; katalog birimi `yetkincv-exam` (`yetkincv-publication.ts:34`); tohum 29.000 kuruş (`prisma/migrations/20261118183000_yetkincv_exam/migration.sql:86`) | ❌ P0-01; ❌ masa (P1-01) |
| Cüzdan yükleme | `WALLET_TOPUP` | cuzdan | `/cuzdan` | CREDIT "Cüzdan yükleme" | — | ✅ (iframe riski P0-02) |

Ledger etiketleri `ledgerCreditLineForOrder` içinde (`lib/kernel/payments/order-purpose.ts:190–246`). Varsayılan dal (`TEZGAH_PRO`, `TEZGAH_CREDIT`, `COMMERCE_LICENSE`, `WALLET_TOPUP`) "Cüzdan yükleme" yazıyor.

**YetkinCV dönüş masası, kod düzeyinde.** `PAYTR_RETURN_DESKS` `career` içeriyor (`lib/kernel/payments/paytr/checkout.ts:56–64`), ve YetkinCV checkout'u bu masayı istiyor (`checkout.ts:49` yorumu; `lib/career/yetkincv-publication.ts:37`):

```56:64:lib/kernel/payments/paytr/checkout.ts
export const PAYTR_RETURN_DESKS = [
  "tezgah",
  "e-ticaret",
  "hibe",
  "junior",
  "kurumsal",
  "career",
  "cuzdan",
] as const;
```

`/cuzdan` dönüş yüzeyi `career` anahtarını tanımıyor (`components/kernel/cuzdan-return-signal.tsx:26–33`):

```26:33:components/kernel/cuzdan-return-signal.tsx
const RETURN_HREF = {
  tezgah: "/tezgah",
  "e-ticaret": "/panel/e-ticaret",
  hibe: "/panel/hibe",
  junior: "/junior",
  kurumsal: "/kurumsal/ilanlar",
  cuzdan: "/cuzdan",
} as const satisfies Record<string, Route>;
```

`cuzdanReturnDesk` (`cuzdan-return-signal.tsx:47–62`) tanınmayan değeri `cuzdan`a çeviriyor; `deskForPurpose` (`lib/kernel/payments/verified-purchase.ts:89–117`) `CAREER_PUBLICATION` için de `cuzdan` döndürüyor. Sonuç: "Cüzdanda Kal" düğmesi ve GA4 `itemId="cuzdan"`. `/kasa/donus` de doğrulanmış YetkinCV ödemesinde aynı nedenle `cuzdan` masasına düşüyor.

### 3.3 Dönüş sinyali (P0-02 ve P0-03 kanıtları)

**P0-02 · çerçeve kısıtı.** Kenar CSP'sinde `frame-ancestors 'none'` (`lib/kernel/security/edge-guard.ts:364`):

```364:364:lib/kernel/security/edge-guard.ts
    "frame-ancestors 'none'; " +
```

`X-Frame-Options: DENY` (`lib/kernel/security/edge-security-headers.ts:48`) ve `next.config.ts:243–250` üzerinden tüm yollara uygulanıyor; `/cuzdan` ve `/kasa/donus` için istisna yok.

Dönüş sinyali çerçevenin açılabildiğini varsayıyor (`lib/kernel/payments/paytr/iframe-embed.ts:49–68`): `window.parent` yoksa veya mesaj gönderilemezse sinyal gitmez. Yedek yol (`components/kernel/paytr-checkout-iframe.tsx:157–181`) `contentWindow.location` okuyor; çerçeve engellenirse çapraz köken nedeniyle bu okuma başarısız olur [C: tarayıcı davranışı].

**P0-03 · başarı sinyali.** Dinleyici `ok` alanını yalnız mesajdan okuyor; mesajda yoksa `sonuc` ile karar veriyor (`components/kernel/paytr-checkout-iframe.tsx:100–102`):

```100:102:components/kernel/paytr-checkout-iframe.tsx
      const search = typeof event.data.search === "string" ? event.data.search : "";
      const outcome = new URLSearchParams(search).get("sonuc");
      const ok = typeof event.data.ok === "boolean" ? event.data.ok : outcome !== "fail";
```

- Emitter `ok` değerini sabit `true` yazıyor: `components/kernel/wallet-top-up-form.tsx:69`.
- Yedek yol `ok: outcome !== "fail"` kullanıyor (`paytr-checkout-iframe.tsx:175`).
- `/cuzdan` başarı kapısı `sonuc` (`app/(kernel)/cuzdan/page.tsx:38–41`); web dönüş URL'i `sonuc` içermiyor (`checkout.ts:432–446`).
- Yerel (dron) dönüş yolu farklı davranıyor: `buildPaytrDronCheckoutReturnUrl` (`lib/kernel/payments/wallet-checkout-passport.ts:163–171`) `sonuc` parametresini kendisi ekliyor.
- `lib/kernel/payments/verified-purchase.ts:8, 10` belgesi `/cuzdan?sonuc=ok&merchant_oid=…` biçimini tarif ediyor; oysa web builder'ı bu parametreyi üretmiyor.

**Tüketiciler.**

| Bileşen | `onReturn` | Davranış | Risk |
|---|---|---|---|
| `components/kernel/wallet-top-up-form.tsx:247–250` | Var | `ok` okunmaz; `setIframeUrl(null)` ve `router.refresh()` | Sessiz başarısızlık |
| `components/kernel/quick-top-up-modal.tsx:317–326` | Var | `event` çağırana geçer | `ok` çağırana bağlı |
| `components/junior/checkout-form.tsx:218–223` | Var | `!event.ok` ise çıkar; değilse `confirmJuniorPurchase` → sunucu poll (`:86–98`) | En sağlam tüketici |
| `components/kurumsal/screening-cockpit.tsx:424–427` | Var | `setIframeUrl(null)` ve `router.refresh()`; sonuç mesajı yok | Sessiz başarısızlık |
| `components/commerce/license-checkout.tsx:367` | Yok | Dönüşte sonuç gösterilmiyor | Görünmez |
| `components/tezgah/upgrade-card.tsx:136` | Yok | Aynı | Görünmez |
| `components/tezgah/guest-checkout-card.tsx:178` | Yok | Aynı | Görünmez |

**Başarı kartı.** `CuzdanReturnSignal` yalnız doğrulanmış ödeme varsa çalışıyor ve "Ödeme alındı." yazıyor (`cuzdan-return-signal.tsx:121`). Doğrulanmış ödeme `sonuc` kapısından geçmeden gelmediği için `sonuc` içermeyen başarılı dönüşte kart ve GA4 `purchase` yok.

### 3.4 Defter ve bakiye (P0-01 kanıtları)

**CREDIT yazan yollar.**

- Webhook / mutabakat yolu: `lib/kernel/payments/clearing.ts:152–160`.

```152:160:lib/kernel/payments/clearing.ts
    const line = ledgerCreditLineForOrder({ purpose: order.purpose, merchantOid: order.merchantOid });
    await appendLedgerEntry(tx.ledger, {
      userId: order.userId,
      currencyCode: order.currencyCode,
      amountMinor,
      direction: "CREDIT",
      label: line.label,
      purpose: line.purpose,
      idempotencyKey: line.idempotencyKey,
```

- Misafir hesap bağlama yolu: `lib/tezgah/guest-claim-bind.ts:101–115` aynı `ledgerCreditLineForOrder` ile CREDIT yazıyor; `app/api/(kernel)/auth/claim-order/route.ts:19` bu modülü içe aktarıyor, `components/tezgah/workbench.tsx:714` `/api/tezgah/claim-guest` çağırıyor.

**DEBIT yazan yollar (`lib/` ve `app/` içinde `direction: "DEBIT"` taraması).**

| Yol | Satır | Purpose | Eşleşen CREDIT |
|---|---|---|---|
| `lib/tezgah/paid-lane.ts` (üretim) | 431 | `tezgah-generate` | `TEZGAH_CREDIT` |
| `lib/tezgah/paid-lane.ts` (Pro) | 517 | `tezgah-license` | `TEZGAH_PRO` |
| `lib/commerce/paytr-license-bridge.ts` | 123, 234 | `commerce-license` | `COMMERCE_LICENSE` |
| `lib/academy/engine.ts` | 275 | `academy-purchase` | Akademi (`academy-settlement` ile iç muhasebe, `:287`) |
| `lib/junior/paytr-license-bridge.ts` | 99 | `junior-license` | `JUNIOR_LICENSE` |
| `lib/tezgah/grant/paid-dossier.ts` | 187 | `tezgah-grant-dossier` | `GRANT_DOSSIER` |
| `lib/kernel/payments/wallet-card-refund.ts` | 205 | iade | — |

`app/` içinde `DEBIT` yazan yok. **`CAREER_PUBLICATION`, `KURUMSAL_SCREENING` ve `HIBE_AGENCY` için DEBIT yazan yol yok** [K].
- **Sınıf tutarlılığı.** `isDeliveredDigitalProductPurpose` (`order-purpose.ts:110–126`) YetkinCV, Kurumsal, Akademi ve Junior'u teslim edilmiş dijital ürün sayıyor. Junior, PayTR lisans siparişinin tutarını "Junior yıllık lisans" etiketiyle DEBIT'liyor (`lib/junior/paytr-license-bridge.ts:99`); YetkinCV ve Kurumsal'da böyle bir lisans DEBIT'i yok. Akademi'de `lib/academy/engine.ts:275` bakiyeden kurs satın almayı DEBIT'liyor; PayTR lisansıyla eşleşme ayrıca doğrulanmalı [K/C].

**Mutabakat bu durumu yakalamıyor.** `lib/kernel/payments/ledger-reconciliation.ts:236` invariant'ı: `Wallet.amountMinor == Σ(CREDIT) − Σ(DEBIT)` ve CLEARED sipariş ↔ CREDIT uyumu. Ürün CREDIT'i ve DEBIT'siz bakiye bu iki kuralı da ihlal etmiyor [K].

**Testler yakalamıyor.** `tests/career`, `tests/sales` ve `tests/kurumsal` dizinlerinde "DEBIT" geçen dosya yok; `tests/kernel/ledger-credit-purpose.test.ts` `career-publication` ve `kurumsal-screening` amaçlarını anmıyor [K, arama].

**Kullanıcıya verilen söz.** `lib/copy/sen-voice/dashboard.ts:161` ve `lib/copy/sen-voice/cuzdan.ts:8`: "Cüzdan bakiyen platform içi dijital üretim kredisidir (ön ödemeli kullanım hakkı). Tezgâh üretimleri ve tek seferlik dosyalar bu bakiyeyle ödenir." Başarı kartı: "Bakiyen ve satın aldığın paket hesabına işlendi." (`cuzdan-return-signal.tsx:123–125`).

**Etki.** YetkinCV yayını satın alan kullanıcı yayını alıyor ve 290 TL harcanabilir bakiye de kalıyor; Kurumsal paket için bu tutar 2.900 TL. Hibe ajans paketinde tutar katalogdan okunuyor. Bu bakiye Tezgâh üretimi, Akademi kursu ve Hibe dosyası gibi wallet DEBIT akışlarında harcanabiliyor (`lib/tezgah/paid-lane.ts:431`, `lib/academy/engine.ts:275`, `lib/tezgah/grant/paid-dossier.ts:187`). YetkinCV ve Kurumsal CREDIT'leri kart iadesi kapsamına girmiyor (§3.5); bu yüzden sızıntı nakit değil **değer** sızıntısı.

### 3.5 Makbuz, fatura ve iade

- **Fatura künyesi.** Tek satın alma akışı künye ister: `lib/kernel/payments/single-purchase-checkout.ts:130` ("Fatura künyesi gerekli.", 422); `app/api/kurumsal/satin-al/route.ts:74`; `app/api/tezgah/guest-checkout/route.ts:55`. Kurumsal kokpitte: "Fatura künyesi olmadan tahsilat açılmaz. Ad, adres ve telefon zorunludur." (`components/kurumsal/screening-cockpit.tsx:417`).
- **Makbuz / fatura belgesi.** `/cuzdan` yalnız defter geçmişini gösteriyor (`app/(kernel)/cuzdan/page.tsx:111`, `LedgerHistory`). Bu turda `/cuzdan` içinde makbuz veya fatura indirme yüzeyi bulunmadı [K, arama] (P1-14).
- **Kart iadesi kapalı ürünler.** `isActivatedProductRefundBlocked` (`lib/kernel/payments/order-purpose.ts:134–144`): `TEZGAH_PRO`, `COMMERCE_LICENSE`, `CAREER_PUBLICATION`, `KURUMSAL_SCREENING`, `ACADEMY_LICENSE`, `JUNIOR_LICENSE`. Aynı liste SQL'de `lib/kernel/payments/prisma-wallet-card-refund.ts:65–86`. `HIBE_AGENCY` bu listede yok; `isGrantProductPurpose` (`order-purpose.ts:105–108`) onu grant kuralına sokuyor.
- **Hibe kararı.** `isCardRefundBlockedForOrder` (`order-purpose.ts:151–159`): grant ürünlerinde (`GRANT_DOSSIER` ve `HIBE_AGENCY`) `produced !== false` ise engel; `produced` bilinmiyorsa iade açılmıyor (fail-closed). Üretilmemiş ajans paketi iadeye açık olabilir [K]; yine de harcama yolu (DEBIT) yok ve bakiye harcanabilir kalır (P0-01).
- **Kullanılmamış bakiye.** `lib/kernel/payments/wallet-card-refund.ts:110–131` (`allocateUnusedBalanceRefund`) kullanılmamış bakiyeyi yalnız iade edilebilir siparişlere böler; DEBIT `:201–205`.
- **İade metinleri.** Tam iade: "Cüzdan bakiyeniz sıfırlanmıştır." (`lib/copy/sen-voice/cuzdan.ts:43`). Kısmi: "Kalan tutar incelemeye alındı." (`cuzdan.ts:45`). P0-01 bakiyesi kaldığında tam iade metni yanlış olabilir [C] (P1-16).

---

## 4. Global UX, sözlük, kırık bağlantılar

### 4.1 Kırık bağlantı taraması

- **Yöntem ve sonuç.** Tüm `"/…"` literallerinin route kalıplarıyla eşleşmesi; ilk taramada ~85 eşleşmeyen yol çıktı. Triaj sonrası kullanıcıya görünen literal 404 bulunmadı [K].
- **Triaj.** Metadata yolları, yalnız yorumdaki örnekler (`app/api/tezgah/grant/match/route.ts:18`), kapalı oda adları ve bilinçli dondurulmuş yüzeyler.
- **Dondurulmuş yüzeyler.** `/freelancer/contracts/<id>` (P1-09). `/academy/*` dondurulmuş (`edge-guard.ts` `frozen-410`, `:325`); `NEXT_PREFIXES` içinde de yer alıyor (P2-10). `/academy/dogrula/:hash` `next.config.ts:213` üzerinden kalıcı yönlendirme.
- **Alias.** `/magazam` → `/panel/e-ticaret` (`lib/kernel/security/edge-guard.ts:143–148`); sayfa `app/(kernel)/magazam/page.tsx` pratikte ölü kod (P2-01).

### 4.2 Sözlük tutarsızlıkları

| Kavram | Kullanılan adlar | Yer |
|---|---|---|
| Komuta merkezi | "Komuta Merkezi" (`app/dashboard/page.tsx`), URL `/dashboard`; ayrı yüzeyler `/panel/e-ticaret` (`app/(kernel)/panel/e-ticaret/page.tsx`) ve `/panel/hibe` (`app/(kernel)/panel/hibe/page.tsx`) | Sol menü, bağlantılar |
| Yönetim ekranı | "Kokpit" (`app/(public)/kurumsal/page.tsx:126` "İlan & Eleme Kokpitini Aç", `components/tezgah/pro-studio-preview.tsx:563` "E-Ticaret Mağaza Kokpitini Aç", `app/(kernel)/admin/outreach/page.tsx:13` "Otonom Outreach Kokpiti") ve "Panel" | Çeşitli |
| Hak / kredi / aylık | "Bu ayki kredi" (`dashboard.ts:106`), "Kalan üretim kredisi" (`dashboard.ts:107`), "günde üç üretim" (`dashboard.ts:139`), "500 kredi" (`lib/rehber/workflows.ts:271`), "500 üretim hakkı" (`lib/tezgah/catalog.ts:51` yorumu), "Üretim hakkı" (`app/(public)/fiyatlandirma/page.tsx:60`), "Üretim kredisi kalmadı." (`lib/tezgah/paid-lane.ts:423`); sabit adları `TEZGAH_FREE_MONTHLY_CREDITS = 30` ve `TEZGAH_PRO_MONTHLY_CREDITS = 500` (`catalog.ts:48, 56`) | Tezgâh, rehber, fiyatlandırma, Komuta (P1-12) |
| YetkinCV kaydı | "Rozet" (`dashboard.ts:143`), "YetkinCV Onaylı Yetenek Rozeti" (`lib/copy/sen-voice/career.ts:14–15, 44–45`; `lib/copy/seo.ts:122`), "Mühür" (`lib/copy/sen-voice/admin.ts:197`), "YetkinCV & Kariyer" (`lib/rehber/workflows.ts:294`) | Komuta, Kariyer, Pasaport, Rehber (P1-11) |
| Köprü kaynağı | `kariyer` (kabul listesi) vs rota `career` | `lib/kernel/contextual-bridge-params.ts:31–37` |

### 4.3 Kullanıcıya görünen jargon

- "HMAC imzası geçerli." / "HMAC imzası uyuşmuyor.": `app/(public)/vize/[id]/page.tsx:195, 197`.
- "Master SKU Havuzuna Aktar (Kayıt ol ve mağazana aktar)": `components/tezgah/pazaryeri-preview.tsx:168`.
- "Mini SaaS arşivi yeniden kurulamadı.": `components/tezgah/output-portfolio.tsx:267`.
- "Üretim rezervi kilitlenemedi." ve benzeri API hata metinleri: `lib/tezgah/paid-lane.ts:316, 329, 374, 398` (UI'da gösterilip gösterilmediği [C]).
- "Otonom reklam", "Otonom Hibe & Destek": `components/commerce/os-cockpit.tsx:1152, 1185`.
- "Bileşen önizleme": `components/tezgah/pro-studio-preview.tsx:396`.
- "İl / NACE / ölçek": `components/hibe/agency-desk.tsx:255`.
- CRO, GA4, idempotent gibi terimler yalnız kod yorumlarında (`components/kernel/cuzdan-return-signal.tsx:6, 14`); kullanıcıya görünmüyor ✅.

### 4.4 Ertelenen maddeler ve tedavi iddiaları

| Madde | Durum | Kanıt |
|---|---|---|
| Tedavi 4 iddiası: `/vize` girişi sonrası karta dönüş | ❌ Yanlış | `app/(public)/vize/[id]/page.tsx:209, 318` (`/login?next=…`); `/vize` `NEXT_PREFIXES` içinde yok (`lib/kernel/auth/redirects.ts:84–100`); `resolvePostLoginPath` `/dashboard`'a düşürüyor (`redirects.ts:19, 256`) |
| Toplu etiket | ❌ Açık | Çağrı `components/commerce/fulfillment-desk.tsx:179–183`; plan kuralı "Toplu etiket Kurumsal planda" `lib/commerce/plan-gates.ts:211`; UI kilidi/yükseltme metni bu turda doğrulanmadı [C] |
| Kritik stok girişi | ❌ Açık | `components/commerce/os-cockpit.tsx:600, 607` yalnız gösterim |
| Plan limitleri | ❌ Açık | "1 pazaryeri", "250 SKU" (`lib/commerce/plan-gates.ts:54–55`) yalnız plan kopyasında |
| K-min sayfalama | ⚠ Risk [C] | `lib/career/talent-directory-load.ts:17–18, 73–81`; `lib/career/talent-directory.ts:327, 335–375` |
| Ölü bileşenler | ❌ Açık | `components/career/visa-ledger.tsx:107`, `visa-scope-board.tsx:32`, `employer-gateway.tsx:27` (dışa aktarılmış, içe aktarılmamış) |
| Kurumsal "3 ilan" | ⚠ Kod ✅ · Komuta ❌ | P1-03 |
| Hibe ihracat seçimi | ✅ Mevcut | `components/hibe/project-desk.tsx:328–329` |
| Commerce deneme gerekçesi | ✅ Kısmen | `components/commerce/license-checkout.tsx:267–275` (`trialBlockedReason` dalları) |

**K-min ayrıntısı.** Vitrin sorgusu önce `yetkinCvSeal.findMany({ skip, take })` ile sayfalı çekiyor (varsayılan 40, `talent-directory-load.ts:18`). Eşik `projectTalentDirectory` içinde (`talent-directory.ts:335–375`) uygulanıyorsa toplam sayı eşiğin üstünde olsa bile sayfa dilimindeki sayı eşiğin altında kalan alan gizlenir [C].

---

## 5. Veritabanı ve API sözleşmesi

### 5.1 Şema ↔ migration

| Özellik | Şema | Migration | Durum |
|---|---|---|---|
| `YETKINCV_SEAL` (`CareerVisaSourceKind`) | `prisma/schema/career.prisma:5` | `20261202220000_career_yetkincv_seal_stamp/migration.sql:12` | ✅ |
| `body_public` (`bodyPublic`) | `prisma/schema/career.prisma:46` | `…_career_yetkincv_seal_stamp/migration.sql:17` (`ADD COLUMN … DEFAULT false`) | ✅ |
| `verification_requested_at` | `prisma/schema/b2b.prisma:134`, indeks `:145` | `20261202220000_kurumsal_verification_request` | ✅ |
| `CAREER_PUBLICATION`, `KURUMSAL_SCREENING` (`PaymentOrderPurpose`) | `prisma/schema/kernel.prisma:31, 33` | `20261124180000_career_kurumsal_payment_purpose` | ✅ |
| Otomatik yenileme rıza kanıtı | Şema karşılığı bu turda doğrulanmadı [C] | `20261201190000_auto_renewal_consent_evidence` | ? |

- `prisma validate` geçerli [T].
- `ALTER TYPE … ADD VALUE` içeren migration'ın canlı PostgreSQL'de uygulanabilirliği canlıda doğrulanmalı [C].

### 5.2 Önek çakışmaları (P2-02)

- 105 migration klasörü [K]. Önek çakışan çiftler:
  - `20261123180000_faz5_fulfillment_orders` ve `20261123180000_yetkinhibe_faz1_catalog_write`.
  - `20261202220000_career_yetkincv_seal_stamp` ve `20261202220000_kurumsal_verification_request`.
- [D] Prisma migration'ları klasör adına göre sıralar; çakışma tek başına bozulma yaratmaz, ama önek varsayımına dayanan araçlar ve el ile sıralama risk taşır.

### 5.3 API sözleşmesi

- `npm run verify:api-auth -- --check`: 191 rota OK [T].
- PayTR bildirim yolları `route-auth-map.ts:162–163` içinde `webhook` olarak tanımlı [K].
- `/api/tezgah/claim-guest` oturum gerektiriyor (`route-auth-map.ts:169`) [K].

### 5.4 Fiyat kaynağı

- Tutarlar kodda değil, migration tohumlarında:
  - YetkinCV yayın birimi `yetkincv-exam`: 29.000 kuruş (`prisma/migrations/20261118183000_yetkincv_exam/migration.sql:86`).
  - Kurumsal `job-screening-pack`: 290.000 kuruş (`prisma/migrations/20261118230000_kurumsal_ilan_eleme/migration.sql:99`); `20261118260000_kurumsal_agirlikli_eleme/migration.sql:4` yorumu aynı tutarı teyit ediyor.
- Canlı tutar katalog satırından okunmalı [C]. Tezgâh Pro ve Hibe ajans tutarları bu turda okunmadı.

### 5.5 Tip ve test kapsamı

- `npx tsc --noEmit`: çıkış kodu 0 [T].
- Hedef vitest: `ga4-funnel`, `paytr`, `rehber-workflow-surface`, `kurumsal-denetim-r2`, `treatment-2026-12-p0`; toplam 83/83 [T].
- Kapsanmayan: yukarıda §3.4'te belirtilen DEBIT eşleşmesi testleri yok [K]; `/cuzdan` `sonuc` kapısı ve iframe `onReturn` akışı için bu turda uçtan uca test çalıştırılmadı [C].

---

## 6. Önceliklendirilmiş P0 / P1 / P2 listesi

### P0 (canlı öncesi kapatılmalı)

**"P0 kalmadı" sonucu: hayır.** Üç aday var; P0-01 kod kanıtıyla kesin, P0-02 ve P0-03 canlı doğrulama bekliyor.

#### P0-01 · Karşılıksız ürün CREDIT'i: harcanabilir bakiye [K kesin]

- **Kanıt:** §3.4. `clearing.ts:152–160` ve `guest-claim-bind.ts:101–115` ürün CREDIT'i yazıyor. `CAREER_PUBLICATION` ve `KURUMSAL_SCREENING` için `order-purpose.ts:110–118` satış anında teslim diyor ve DEBIT yazılmıyor; `HIBE_AGENCY` için de DEBIT yok (teslimat modeli [C]). Bakiye, Tezgâh üretimi (`paid-lane.ts:431`), Akademi kursu (`academy/engine.ts:275`) ve Hibe dosyası (`paid-dossier.ts:187`) gibi DEBIT akışlarında harcanabiliyor. `lib/copy/sen-voice/dashboard.ts:161` ve `cuzdan.ts:8` bakiyenin bu işler için olduğunu söylüyor.
- **Etki:** Ürün satış anında teslim sayıldığı için aynı tutar kadar harcanabilir bakiye oluşuyor: YetkinCV 290 TL, Kurumsal 2.900 TL. Ürün değeri ikinci kez verilmiş oluyor. YetkinCV ve Kurumsal CREDIT'leri kart iadesi kapsamına girmediği için sızıntı nakit değil, değer sızıntısı. Hibe ajans paketinde (katalog tutarı) üretilmemiş sipariş iadeye girebilir [K]; yine de harcama yolu açık kalır.
- **Doğrulama [C]:** Sandbox'ta YetkinCV yayını → `/cuzdan` bakiyesi +290 TL → Akademi kursu ya da Tezgâh üretimi bu bakiyeden düşüyor mu. Aynısı Kurumsal ve Hibe ajans paketi için. Salt okunur ek kontrol: mevcut CLEARED `CAREER_PUBLICATION`, `KURUMSAL_SCREENING` ve `HIBE_AGENCY` siparişlerinin toplam tutarı ve etkilenen kullanıcı sayısı.
- **Düzeltme yönü (karar):** (a) Teslimat anında karşılık gelen DEBIT yazmak (Junior lisansındaki CREDIT+DEBIT çifti örneği gibi); veya (b) ürün bedelini harcanabilir cüzdan defterinden ayırıp ayrı gelir defterine yazmak. Mevcut CREDIT'ler için mutabakat komutu gerekli.

#### P0-02 · iFrame ödeme dönüşü çerçevelenemiyor olabilir [K + C]

- **Kanıt:** `frame-ancestors 'none'` (`edge-guard.ts:364`) ve `X-Frame-Options: DENY` (`edge-security-headers.ts:48`, `next.config.ts:243–250`) `/cuzdan` ve `/kasa/donus` için istisnasız. Dönüş sinyali (`iframe-embed.ts:49–68`, `paytr-checkout-iframe.tsx:88–111, 157–181`) çerçeve açılabilirliğine bağlı.
- **Etki:** Ödeme PayTR'de tahsil edilmiş olsa bile müşteri iframe içinde hata veya boş ekran görebilir; tekrar ödeme ve destek riski oluşur. Para ve kredi sunucu bildirimiyle işlendiği için doğrudan para kaybı beklenmez; güven ve dönüşüm kırılır.
- **Doğrulama [C]:** PayTR sandbox'ında iframe ile başarılı ödeme. Merchant dönüş sayfasının iframe içinde mi üst pencerede mi açıldığını ve tarayıcı konsolunda `frame-ancestors` ihlalini kontrol et.
- **Düzeltme yönü (karar):** (a) Dönüş köprüsünü üst pencerede yapmak ve CSP istisnasını yalnızca o köprü sayfasına tanımlamak; (b) iframe'i kaldırıp tam sayfa dönüşe geçmek.

#### P0-03 · Başarı sinyali `sonuc` parametresine bağlı [K + C]

- **Kanıt:** Web dönüş URL'i `sonuc` içermiyor (`checkout.ts:432–446`). `/cuzdan` başarıyı `sonuc=ok|success` ile arıyor (`cuzdan/page.tsx:38–41`). `ops-paytr.md:32` merchant ok/fail URL'lerinin `/cuzdan` olduğunu, CREDIT yazmadığını söylüyor. Emitter `ok: true` sabit (`wallet-top-up-form.tsx:69`); dinleyici ve yedek yol `sonuc` yoksa başarılı kabul ediyor (`paytr-checkout-iframe.tsx:102, 175`).
- **Etki:** (1) Başarılı ödeme → başarı kartı ve GA4 `purchase` basılmaz; dönüşüm raporu yanlış. (2) Başarısız ödeme → hata mesajı yok; iframe sessizce kapanır. (3) Junior dışındaki tüketiciler sonucu sunucudan teyit etmiyor.
- **Doğrulama [C]:** Sandbox'ta başarılı ve başarısız ödemede dönüş URL'indeki tüm parametreleri ağ kaydında (network) logla; hangi parametrenin PayTR tarafından eklendiğini kanıtla.
- **Düzeltme yönü:** `sonuc` kapısını kaldır; `merchant_oid` varsa `loadVerifiedPurchase` çağır (PAID/CLEARED ve sahiplik kontrolü zaten orada, `verified-purchase.ts:41–70`). Ödeme sonucunu URL parametresinden değil sunucudaki ödeme emri durumundan oku.

### P1 (yüksek değer; canlı öncesi veya ilk sprint)

| ID | Başlık | Kanıt | Etki | Önerilen aksiyon |
|---|---|---|---|---|
| P1-01 | YetkinCV ödemesi `/cuzdan`'a düşüyor | `checkout.ts:49, 56–64` (`career`); `cuzdan-return-signal.tsx:26–33` (RETURN_HREF'te yok), `:47–62` (`cuzdanReturnDesk` → `cuzdan`); `verified-purchase.ts:89–117`; `cuzdan-return-signal.tsx:94` (GA4 `itemId`) | "Cüzdanda Kal" düğmesi ve GA4 yanlış masa | `career` anahtarını `RETURN_HREF`, `RETURN_LABEL`, `cuzdanReturnDesk` ve `deskForPurpose` eşlemesine ekle |
| P1-02 | Komuta Tezgâh Pro "Sınırsız Erişim" diyor | `dashboard.ts:108–109`; `dashboard.ts:139` ("otuz günlük"); `catalog.ts:48, 51, 56, 96`; `paid-lane.ts:25` | Ticari vaat çelişkisi (yanıltıcı ilan riski) | Pro metnini kota metniyle hizala; hukuk onayı |
| P1-03 | Komuta Kurumsal kartı sabit; 3 ilan kotası görünmüyor | `dashboard.ts:126–129`; `kurumsal-screening-purpose.ts:29`; `kurumsal-screening-entitlement.ts:112–120, 160` | Kullanıcı kalan ilan hakkını göremiyor; kapalı ilanlar kotayı tüketiyor (karar) | Kartı `decideKurumsalScreeningQuota` üzerinden canlı oku; kapalı ilan kuralını karara bağla |
| P1-04 | `/vize` girişi karta dönmüyor (Tedavi 4 iddiası yanlış) | `vize/[id]/page.tsx:209, 318`; `redirects.ts:84–100` (`/vize` yok), `:256` | Vize kapısından sonra kullanıcı `/dashboard`'a düşüyor | `/vize/` önekini izin listesine ekle (hash doğrulamalı) |
| P1-05 | Giriş `next` akışı proje bağlamını düşürüyor | `redirects.ts` `parseSafeAuthNext` (query yalnız bridge/kampanya/tool anahtarları); `proxy.ts:336`; `workbench.tsx:1894–1900`; `archive-work-order.tsx:75, 87` | Misafir Tezgâh → Hibe analizinde `fikir` kaybı; arşivde `sekme=havuz` kaybı | `fikir` ve `sekme` için sınırlı izin listesi genişlet; ya da misafir bağlantısını kayıt sarmalına al |
| P1-06 | Misafir çıktısı sekmeye bağlı [C] | `lib/tezgah/guest-local.ts:3, 9, 27` (`sessionStorage`); `workbench.tsx:714` (`/api/tezgah/claim-guest`) | Yeni sekmede kayıt olunursa misafir çıktısı bağlanmayabilir | Kayıt akışını sekme ile sına; claim anahtarını kalıcılaştırmayı değerlendir |
| P1-07 | Kurumsal → Tezgâh'ta pozisyon taşınmıyor | `bridges.ts:49` (`/tezgah?kaynak=kurumsal`); `bridges.ts:86` ("Pozisyonu ekle") | Kullanıcı pozisyonu yeniden yazmak zorunda | `pozisyon`'ı köprüye ekle |
| P1-08 | Pasaport kanıt kapsamı (karar) | `lib/kernel/passport/types.ts:1–6` | "Beş modül" beklentisi karşılanmıyor | Ürün kararı: kanıt türü ekle veya ürün metnini daralt |
| P1-09 | Pasaport freelancer sözleşme düğmesi 410 | `display.ts:75–86`; `circuit-breakers.ts:39`; `edge-guard.ts:325`; `redirects.ts:91` (`/freelancer` `NEXT_PREFIXES` içinde) | Eski damga sahibinde ölü düğme | Kilitliyken düğmeyi gizle |
| P1-10 | Vitrin K-min sayfa dilimi üzerinde [C] | `talent-directory-load.ts:17–18, 73–81`; `talent-directory.ts:327, 335–375` | Sayfa sınırında liste boş; istatistikler eksik | K-min'i filtrelenmiş tüm sonuç üzerinde uygula, sonra sayfala |
| P1-11 | YetkinCV kaydı için birden fazla ad | `dashboard.ts:143`; `career.ts:14–15, 44–45`; `seo.ts:122`; `admin.ts:197`; `rehber/workflows.ts:294` | Aynı şey farklı adlarla görünüyor | Tek terim seç ve tüm yüzeylerde uygula |
| P1-12 | "Kredi", "hak", "aylık" karışık; Pro süresi | `dashboard.ts:106–107, 139`; `rehber/workflows.ts:271`; `catalog.ts:48, 51, 56`; `paid-lane.ts:423`; `fiyatlandirma/page.tsx:60` | Satın alma metni ile sayaç metni uyuşmuyor; `…_MONTHLY_CREDITS` adı 30 günlük pakete aylık diyor | Terim sözlüğü; sabit adlarını ve günlük/aylık kuralını netleştir |
| P1-13 | Hibe "belge" beklentisi | `components/hibe/lifecycle-desk.tsx:303–315` | Dış bağlantı formu; dosya yükleme yok | Ürün metnini düzelt veya dosya yükleme kararı ver |
| P1-14 | Makbuz / fatura çıktısı yok | `single-purchase-checkout.ts:130`; `cuzdan/page.tsx:111`; `screening-cockpit.tsx:417` | Muhasebe ve yasal ihtiyaç (kod dışı doğrulama) | e-Fatura / makbuz kanalını operasyonla doğrula |
| P1-15 | Defter etiketi "Cüzdan yükleme" | `order-purpose.ts:190–246` (varsayılan dal `TEZGAH_PRO`, `TEZGAH_CREDIT`, `COMMERCE_LICENSE` için); `clearing.ts:150–151` yorumu ("ürün kendi etiketiyle görünür") ve `:190–192` yorumu aynı niyeti anlatıyor | Kullanıcı defterde Pro / kredi / lisans yerine "Cüzdan yükleme" görüyor | Bu üç niyet için açık etiket ekle (defter `purpose` değişmeden) |
| P1-16 | Kart iadesi kararı ve bakiye metinleri | `order-purpose.ts:134–144` (`TEZGAH_CREDIT` yok); `prisma-wallet-card-refund.ts:65–86`; `cuzdan.ts:43` ("bakiyeniz sıfırlanmıştır") | Kullanılmamış kredi karta iade edilebilir; P0-01 bakiyesi kalırsa tam iade metni yanlış | Ürün bazlı iade kuralını karara bağla; iki listeyi tek kaynaktan üret; tam iade metnini bakiye gerçeğine göre üret |
| P1-17 | Tedavi'den ertelenen açık maddeler | Toplu etiket (`fulfillment-desk.tsx:179–183`, `plan-gates.ts:211`); kritik stok girişi (`os-cockpit.tsx:600, 607`); plan limit metni (`plan-gates.ts:54–55, 179`) | Plan farkı görünmüyor; girdi yok | Bilinçli olarak kapat veya ertele ve kayıt altına al |

### P2 (cila ve temizlik)

| ID | Başlık | Kanıt |
|---|---|---|
| P2-01 | `/magazam` ölü alias ve sayfa | `edge-guard.ts:143–148`; `app/(kernel)/magazam/page.tsx`; `redirects.ts:94`; sol menü aktiflik kontrolü `sidebar-nav.tsx:160` |
| P2-02 | Migration önek çakışmaları (2 çift) | `20261123180000_*`, `20261202220000_*` |
| P2-03 | Ölü bileşenler | `components/career/visa-ledger.tsx:107`, `visa-scope-board.tsx:32`, `employer-gateway.tsx:27` |
| P2-04 | Kullanıcıya görünen jargon | §4.3 listesi |
| P2-05 | Sol menüde İngilizce alt başlık | `components/shell/sidebar-nav.tsx:219`; `components/shell/user-hub.tsx:184, 280` ("Admin Dashboard") |
| P2-06 | `kaynak=kariyer` üreticisiz | `lib/kernel/contextual-bridge-params.ts:31–37` |
| P2-07 | "Sıradaki adım" iki ayrı mantık | `lib/dashboard/next-best-action.ts` ↔ `lib/rehber/progress.ts`; `lib/copy/sen-voice/dashboard.ts:80–81` |
| P2-08 | `/cuzdan` ve `/kasa/donus` masa önceliği farklı; GA4 `itemId` URL'den değişebilir | `app/(kernel)/cuzdan/page.tsx:46` vs `app/(public)/kasa/donus/page.tsx:45`; `cuzdan-return-signal.tsx:94` (yalnız ölçüm, para yok) |
| P2-09 | PayTR alias'ları ve doküman sapması | `callback-guard.ts:9, 12, 14–17`; `ops-paytr.md:30` (panel URL `/api/paytr/callback`); `checkout.ts:79` (kanonik) |
| P2-10 | `NEXT_PREFIXES` içinde dondurulmuş / alias yollar | `lib/kernel/auth/redirects.ts:89` (`/academy`), `:91` (`/freelancer`), `:94` (`/magazam`) |
| P2-11 | Yorum sapması: "üç anahtar" | `lib/kernel/auth/redirects.ts` `parseSafeAuthNext` yanında (~satır 180); fonksiyon dört anahtar döndürüyor (`contextual-bridge-params.ts:310–331`) |
| P2-12 | `/cuzdan` ödeme formu "hazır" sinyali mock bayrağına bağlı | `app/(kernel)/cuzdan/page.tsx:92` (`paymentsReady={isPaymentsPortConfigured() \|\| isPaytrMockCheckoutAllowed()}`); `lib/kernel/payments/paytr/mock-checkout.ts:17–20` (env bayrağı), `:26–36` (`NODE_ENV === "production"` ise `null`) |
| P2-13 | Kurumsal → Hibe varsayılanı `yatirim=arge` | `lib/kernel/contextual-bridge-seed.ts:89, 116`; Kurumsal kullanıcıya Ar-Ge yatırım odağı atanıyor; iş mantığı kararı gerekli |

### Önerilen sıra

1. **Salt okunur veri kontrolü ve sandbox (P0-01, P0-02, P0-03).** Tek gün: YetkinCV, Kurumsal ve Hibe ajans bakiye etkisi; iframe başarılı/başarısız ödeme; dönüş URL parametreleri; Junior poll senaryosu. Sonuçları bu dosyaya ekle.
2. **Defter kararı (P0-01).** DEBIT eşleşmesi veya ayrı gelir defteri; mevcut CREDIT'ler için mutabakat komutu.
3. **Ödeme dönüş tasarımı (P0-02, P0-03).** `sonuc` kapısını kaldır, sunucu durumundan oku; çerçeve kısıtı kararı.
4. **Hızlı düzeltmeler (P1-01, P1-02, P1-03).** Masa eşlemesi, Pro metni, Kurumsal kartı.
5. **Giriş bağlamı (P1-04, P1-05, P1-06, P1-07).**
6. **Terim, defter etiketi ve pasaport kararları (P1-08, P1-11, P1-12, P1-13, P1-15, P1-16).**
7. **P2 temizliği.**
