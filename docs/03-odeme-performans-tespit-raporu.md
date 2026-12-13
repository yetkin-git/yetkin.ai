# 3. Aşama — Ödeme, Kasa, Performans ve Mobil Kusursuzluk — Tespit Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** 3 — Ödeme / Kasa / Performans / Mobil (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Rol:** Baş Mimarı + Ödeme/Performans Denetçisi  
**Kapsam:** `app/(public)/kasa/**`, `app/api/**/paytr/**`, `app/api/**/wallet/**`, `lib/kernel/payments/**`, `components/commerce/license-checkout.tsx` ve ilgili kamu vitrinleri; kök `app/layout.tsx` + satış sayfaları `force-dynamic`; mobil yüzeyler; ajans/kurumsal katalog satırları.  
**Önceki aşamalar:** `docs/01-genel-tespit-raporu.md` (O1, O6), `docs/02-detay-tespit-raporu.md` (§7 vitrin eksikliği).  
**Sınır:** Canlı env / prod DB okunmadı. Katalog tutarları Aşama 2’deki localhost anlığına ve kod yollarına dayanır.

---

## 0. Yöntem

- Bulgular yalnız kaynak koda dayanır; satır numaraları denetim anındaki dosya hâline göredir.
- “Kırık” = kullanıcıyı ortada bırakan, yetki/yönlendirme çelişkisi veya vaat ↔ kod sapması.
- Düzeltme önerileri **tespit**tir; bu aşamada uygulanmamıştır.

---

## 1. Kasa, PayTR ve Cüzdan Ekonomisi

### 1.1 Akış haritası (iki dönüş yüzeyi)

Kodda **iki ayrı PayTR tarayıcı dönüş adresi** vardır:

| Yüzey | Dönüş URL üreticisi | Kullanım |
|---|---|---|
| **Web üye / ürün kasası** | `buildPaytrMerchantBrowserReturnUrl` → `/cuzdan?masa=…&merchant_oid=…` | Tezgâh, e-ticaret lisansı, hibe, junior, kurumsal, kariyer, cüzdan yükleme (`lib/kernel/payments/paytr/checkout.ts` 35–36, 422–447; `wallet/top-up/route.ts` 318–327) |
| **Native (dron) kasa** | `buildPaytrDronCheckoutReturnUrl` → `/kasa/donus?sonuc=ok\|fail&merchant_oid=…` | `isV1JsonRequest` (dron) cüzdan yüklemesi (`wallet-checkout-passport.ts` 158–180; `wallet/top-up/route.ts` 318–327) |

`/kasa` kendisi ödeme başlatmaz: HMAC pasaport (`?p=`) ile PayTR iFrame token’ını gösterir (`app/(public)/kasa/page.tsx` 25–48; `WALLET_CHECKOUT_PASSPORT_PATH = "/kasa"`).

```
[Ürün CTA / /cuzdan form]
        │
        ▼
 POST checkout API (wallet/top-up | tezgah/checkout | commerce subscription |
                    kurumsal/satin-al | junior | career | guest-checkout)
        │  beginCheckout → PayTR get-token
        ▼
 PayTR iFrame (gömülü veya /kasa?p=… native)
        │
        ├─ Web: merchant_ok/fail → /cuzdan?masa=&merchant_oid=
        └─ Dron: → /kasa/donus?sonuc=&merchant_oid=
        │
        ▼ (paralel, asıl kaynak)
 POST /api/payments/webhooks/paytr
        → settlePaytrWebhookSuccess → clearSuccessfulPaymentOrder
        → lisans kancaları (academy/junior/commerce/career/tezgah[+hibe])
```

### 1.2 Adım adım doğrulama — kırık / sürtünme noktaları

#### A) `/kasa` — pasaport yoksa ölü uç (bilinçli)

| Bulgu | Kanıt | Etki |
|---|---|---|
| Doğrudan `/kasa` açılışı iframe açmaz | `kasa/page.tsx` 28–48: `verifyWalletCheckoutPassport` başarısız → `WALLET_CHECKOUT_PASSPORT_INVALID` + CTA `/dashboard` | Ziyaretçi/üye “kasa”yı bookmark’larsa ortada kalır; metin dürüst. SEO `robots: noindex`. |
| `/kasa` kenar korumalı değil | `PROTECTED_KERNEL_PATHS` içinde yok (`edge-guard.ts` 59–73); `/cuzdan` var | Native hop oturumsuz iframe taşıyabilir (pasaport HMAC). Güvenlik modeli: token’ı URL’de taşımak, Bearer istememek. |

**Sonuç:** Web self-serve paket satın alımı **`/kasa` üzerinden geçmez**; `/cuzdan` veya ürün panelinde gömülü iframe kullanır. “Paket → /kasa → PayTR” ifadesi yalnız **dron** hop’u için doğrudur.

#### B) Web dönüş — `/cuzdan` (asıl CRO yüzeyi)

| Bulgu | Kanıt | Etki |
|---|---|---|
| Başarı `sonuc=ok` ile ölçülmez | `cuzdan/page.tsx` 33–48; `verified-purchase.ts` 7–13, 68–70 | URL spoofing dönüşüm şişirmez (P0-01). |
| Emir henüz PENDING ise sinyal yok | `loadVerifiedPurchase` yalnız `PAID`/`CLEARED` | Webhook gecikmesinde kullanıcı `/cuzdan`’a düşer ama “ödeme tamam” kartı/GA4 basılmaz. Cüzdan formu ayrıca bakiye poll eder (`wallet-top-up-form.tsx` 72–105, 2,5 sn / 90 sn timeout). |
| Oturum zorunlu | `requirePageSession` (`cuzdan/page.tsx` 31) | Üçüncü taraf cookie / oturum kaybında `/login` — native’deki “pending” yerine auth duvarı. |
| Masa parametresi ürün bağlamı | `PAYTR_RETURN_DESKS` + F2.13 yorumu (`checkout.ts` 38–54, 56–64) | Kurumsal/kariyer masaları listede; sessizce düşürülmez. |

#### C) Native dönüş — `/kasa/donus`

| Bulgu | Kanıt | Etki |
|---|---|---|
| `sonuc=fail` → failed | `kasa/donus/page.tsx` 36–42 | Net hata. |
| `sonuc=ok` + oturum yok / emir açık → **pending** | Aynı dosya 38–42, 26–28 | Başarı iddia edilmez; spinner + “işleniyor”. Kullanıcı 3 sn sonra yönlendirilmez (`kasa-return-panel.tsx` 152–170 yalnız `verified`). |
| Doğrulanınca masa yönlendirmesi | `KASA_RETURN_HREF` (`kasa-return-panel.tsx` 14–22) | tezgah / e-ticaret / hibe / junior / kurumsal / career / cuzdan. |

**Risk sınıfı:** “Ortalıkta bırakma” değil; **geçici belirsizlik** (webhook yarışı). Kalıcı kırık: oturumsuz native dönüşte pending’in sonsuz kalması — auto-poll yok (panel yalnız verified’da yönlendirir).

#### D) Misafir checkout

| Bulgu | Kanıt | Etki |
|---|---|---|
| CLEARED ama CREDIT yok | `clearing.ts` 127–153, `awaitingClaim: true` | Hak/bakiye `/claim/[token]`’a ertelenir. |
| Lisans kancası misafiri atlar | `register-paytr-license-hook.ts` 41–42 | Pro/kredi/hibe teslimi claim sonrasına. |
| Vitrin vaadi | `/fiyatlandirma` misafir bölümü (`fiyatlandirma/page.tsx` 590–600) | E-posta claim bağlantısı beklenir; SMTP/claim kopukluğu Aşama 3’te e-posta altyapısına bağlı (aşağı 1.4). |

#### E) Yetki / fatura künyesi sürtünmesi

| Yol | Kapı | Kanıt |
|---|---|---|
| Cüzdan yükleme | Oturum + billing + rıza | `wallet/top-up` + `WalletTopUpForm` |
| E-ticaret lisansı | Oturum + `billingReady` + plan seçimi + 3 rıza | `license-checkout.tsx` 124–134, 356–362 |
| Kurumsal eleme | Oturum + katalog live + billing | `kurumsal/satin-al/route.ts` 49–96; F2.12 yorumu (önce 422 ölü düğme düzeltilmiş) |
| Tezgâh Pro / kredi / hibe | Oturum veya misafir kartı | `lib/tezgah/checkout.ts`, `guest-checkout-card.tsx` |

**Kırık değil, sürtünme:** fatura künyesi eksikse tahsilat başlamaz (dürüst 422). Profil `#fatura-kunyesi` köprüsü commerce denemesinde zorunlu (`COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE`).

### 1.3 Ödeme sonrası hak tanımlama (anında mı?)

**Kaynak gerçek:** tarayıcı dönüşü değil, **PayTR webhook → clearing**.

```
settlePaytrWebhookSuccess (webhook-settle.ts 124–209)
  → clearSuccessfulPaymentOrder (CREDIT ± ürün DEBIT)
  → notifyAcademyLicenseHook
  → notifyJuniorLicenseHook
  → notifyCommerceLicenseHook
  → notifyCareerLicenseHook
  → notifyTezgahLicenseHook   // Pro, kredi, grant-dossier, HIBE_AGENCY, hosted
  → notifyGuestClaimHook
```

Kayıt noktası: `registerPaytrValorLicenseHooks()` (`register-paytr-valor-hooks.ts` 14–21) — webhook, Inngest, cron, ops CLI.

| Ürün | CLEARED sonrası | Not |
|---|---|---|
| Cüzdan yükleme | Ledger CREDIT | `wallet-top-up` purpose |
| Tezgâh Pro / kredi | `fulfillTezgahOrder` | Hook |
| Hibe dosya / ajans | Aynı tezgâh hook + `HIBE_AGENCY` | `paid-lane` + `checkout.ts` kind `hibe-agency` |
| E-ticaret abonelik | Commerce hook | Trial/renewal ayrı sözleşme |
| Kurumsal eleme | Career/kurumsal entitlement (sipariş purpose) | `KURUMSAL_SCREENING_ORDER_PURPOSE` |
| YetkinCV yayın | Career hook | |
| Junior | Junior hook | |
| Misafir | Claim’e kadar bakiye/lisans yok | `awaitingClaim` |

**Tezgâh hook hatası:** try/catch + `license_gap` anomali (`webhook-settle.ts` 147–186) — PSP ACK edilir, para alınmış olabilir ama hak açılmamış olabilir; ops reconcile gerekir. Diğer kancalar settle içinde aynı try seviyesinde korunmaz (academy/junior/commerce/career await; tezgâh özel sarılı).

### 1.4 Fatura / makbuz bilgilendirmesi

| Kanal | Gerçek davranış | Kanıt |
|---|---|---|
| Pazarlama rozeti “Anında fatura” | Metin vaadi | `home-trust-badges.ts` 26–28 |
| Kurumsal trust “Fatura tahsilatta kesilir” | Metin | `kurumsal/page.tsx` 24–27 |
| Yasal metin | Fatura e-postaya iletilir; **otomatik e-Arşiv / anında GİB değildir** | `legal-launch.ts` 385–389 |
| Clearing bildirimi | `emitTransactionNotice` → **yapılandırılmış log** (+ isteğe bağlı sink); vatandaş SMTP değil | `transaction-notice.ts` 23–44; `clearing.ts` 202–208 |
| Akademi makbuzu | SMTP makbuz (SMTP boşsa atlanır) | `academy-receipt-mail.ts` 15–24 |
| Genel ürün/cüzdan makbuzu | Ayrı `academy-receipt` benzeri yol **yok** | `emitCitizenNotice` escrow/freelancer/daily-brief; payment clearing’e bağlı değil |

**Tespit (ticari dürüstlük):** UI “anında fatura” der; kod yolu genel PayTR ürünleri için **e-fatura motoru veya genel makbuz maili basmaz**. Kullanıcıya anında görünen: cüzdan bakiyesi / panel hakkı / dönüş paneli metni — yasal e-Arşiv değil.

### 1.5 Bölüm 1 — kritik skor kartı

| ID | Bulgu | Şiddet |
|---|---|---|
| P1 | Web dönüş `/cuzdan`, native `/kasa/donus` — dokümantasyon/`/kasa` beklentisi karışabilir | Orta (UX/ops) |
| P2 | Webhook yarışı → dönüşte “boş/pending” başarı yok; poll yalnız cüzdan formunda | Orta |
| P3 | Misafir CLEARED ≠ anında hak | Yüksek (bilinçli tasarım; claim kırılırsa gelir kaybı) |
| P4 | “Anında fatura” ↔ kod/yasal e-Arşiv yok | Yüksek (vaat sapması) |
| P5 | Tezgâh lisans hook fail → anomaly; diğer hook’lar settle’da daha az sarılı | Orta (ops) |
| P6 | `/kasa` pasaportsuz = geçersiz (kırık değil, dürüst kapalı) | Düşük |

---

## 2. Performans — TTFB / LCP (Genel rapor O1 & O6)

### 2.1 O1 — Kök `connection()`

```73:97:app/layout.tsx
 * Nonce CSP istek anında basılır; statik kabuk nonce taşıyamaz.
 * `connection()` HTML'i `no-store` / dinamik tutar — kenar cache yok (TTFB bedeli).
 * A katmanı `script-src` nonce + `strict-dynamic` durur; hash-CSP'ye sessizce dönülmez.
 …
async function RequestBoundCsp() {
  await connection();
  return null;
}
…
        <Suspense fallback={null}>
          <RequestBoundCsp />
        </Suspense>
```

CSP nonce kenarda üretilir (`edge-guard.ts` 5–8, 358–406: `script-src 'nonce-…' 'strict-dynamic'`). Layout bilerek her HTML yanıtını dinamikleştirir.

**Etki:** Tüm kamu + kernel HTML’de kenar/CDN full-page cache yok → TTFB↑ (O1). LCP çoğunlukla TTFB + hero görsel/font; bu karar TTFB’yi sistemik vergiler.

### 2.2 O6 — `force-dynamic` kamu satış sayfaları

| Sayfa | Bayrak | Neden (kod) |
|---|---|---|
| `/e-ticaret` | `export const dynamic = "force-dynamic"` | `page.tsx` 20; `getSession` + `loadPublicPricingVitrine` |
| `/hibe` | aynı | `page.tsx` 19 |
| `/kurumsal` | aynı | `page.tsx` 22; session + `loadKurumsalOfferPrices` + kokpit |
| `/fiyatlandirma` | **force-dynamic yok** | Yine kök `connection()` yüzünden tam statik HTML cache yok |

Ek: `/ilan*`, hosted `/v/[slug]`, junior, sitemap — bu aşamanın odağı dışı ama aynı TTFB ailesi.

### 2.3 Güvenli optimizasyon noktaları (CSP nonce + canlı fiyat bozulmadan)

Aşağıdakiler **nonce/`connection()` güvenliğini gevşetmeden** veya fiyatı uydurmadan uygulanabilir adaylardır (tespit; uygulama yok):

| # | Öneri | Neden güvenli | Risk |
|---|---|---|---|
| 1 | `RequestBoundCsp`’yi Suspense’te tutmaya devam; mümkünse nonce’u **yalnız script enjekte eden alt ağaca** bağla (Partial Prerender / shell static + hole) | A katmanı yorumu: hash-CSP’ye sessiz dönüş yok; nonce kalır | Next sürüm PPR olgunluğu |
| 2 | Satış sayfalarında katalog okumasını `unstable_cache` / tag’li kısa TTL + admin katalog patch’te `revalidateTag` | `force-dynamic`’in asıl gerekçesi fiyat; cache’li sunucu bileşeni TTFB düşürür, tutar hâlâ DB’den | Tag unutulursa stale fiyat |
| 3 | `getSession()`’ı fiyat grid’inden ayır: fiyat RSC cache’li, nav/CTA oturum Suspense hole | `/e-ticaret` bugün tek ağaçta session+vitrine | Yanlış hole sınırı |
| 4 | `force-dynamic` kaldırma **yalnız** (2)+(3) sonrası; aksi hâlde build-time boş/planned fiyat riski | O6 tradeoff | A1 fiyat dürüstlüğü |
| 5 | LCP: kamu hero’da ağır client bundle / font display; mevcut `HomeAccountNav` Suspense kalıbını satış sayfalarına taşı | TTFB dışı LCP | Görsel regresyon |
| 6 | PayTR / checkout sayfaları (`/kasa`, `/cuzdan`) bilerek dinamik kalsın | Ödeme yüzeyi cache’lenmemeli | — |

**Yasak / güvensiz (bilinçli red):** kök `connection()` kaldırmak + statik CSP; `script-src` nonce’suz `'unsafe-inline'`; fiyatı kod sabitine gömüp sayfayı static yapmak.

### 2.4 Bölüm 2 skor kartı

| ID | Bulgu | Şiddet |
|---|---|---|
| O1 | Kök `connection()` → tüm HTML no-store | Yüksek (sistemik TTFB) |
| O6 | e-ticaret/hibe/kurumsal force-dynamic | Orta–yüksek (satış TTFB) |
| O-opt | Katalog cache + session hole en temiz yol | Fırsat |

---

## 3. Mobil Responsive ve Taşma (360–430 px)

### 3.1 `/fiyatlandirma` — 7 sütunlu `COMPARE_COLUMNS`

```83:91:app/(public)/fiyatlandirma/page.tsx
const COMPARE_COLUMNS = [
  { id: "free", label: "Ücretsiz" },
  …
  { id: "kurumsal", label: "Kurumsal" },
] as const;
```

```610:611:app/(public)/fiyatlandirma/page.tsx
        <div className="mt-4 overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
          <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
```

| Bulgu | Değerlendirme |
|---|---|
| `min-w-[46rem]` (736 px) > 430 px | **Yatay taşma kaçınılmaz**; `overflow-x-auto` ile kaydırma bilinçli. |
| Aşama 1 notu | Genel rapor §4.3 “mobil için ayrı düzen kontrolü gerekir” — bu aşamada kod **kaydırmalı tablo** çözümünü doğruladı; **kart/akordeon alternatif yok**. |
| Kullanım zorluğu | 7 sütun + özellik satırı dar telefonda okunabilir ama CTA/karşılaştırma sürtünmeli; ilk sütun sticky değil. |

**Sonuç:** Layout kırığı (overflow:hidden ile kesilme) yok; **UX riski: yatay kaydırma zorunluluğu**.

### 3.2 `/e-ticaret` — plan ızgarası

- Planlar `md:grid-cols-3` (`e-ticaret/page.tsx` 267) → 360–430’te **tek sütun stack**; yatay taşma yok.
- Üst contrast/capability grid’leri aynı kalıp (`199`, `218`).
- `LicenseCheckout` plan picker `sm:grid-cols-3` (`license-checkout.tsx` 205) — panel içinde dar ekranda stack; `min-w-0` kartlarda mevcut (212).

**Sonuç:** Kamu vitrin plan tablosu mobil için kabul edilebilir; “tablo taşması” e-ticaret kamu sayfasında yok.

### 3.3 `/tezgah` — araç sekmeleri

```2271:2271:components/tezgah/workbench.tsx
                  <div role="tablist" … className="flex flex-wrap gap-2">
```

- `flex-wrap` → yatay scroll zorunlu değil; çok sekme **dikey büyür**.
- Ana grid `lg:grid-cols-12` (`2371`) — mobilde tek kolon `min-w-0`.
- Odak modu (`?tool=`) hero’yu küçültür (`tezgah/page.tsx` 29–31) — dar ekranda olumlu.

**Sonuç:** Klasik yatay taşma düşük; **sekme şeridi yüksekliği / dokunma yoğunluğu** riski orta.

### 3.4 `/kasa` ve kasa form alanları

- `/kasa`: `max-w-xl px-4` (`kasa/page.tsx` 32) — dar ekranda güvenli.
- PayTR iframe `width: 100%` (`paytr-checkout-iframe.tsx` 188); yükseklik iframeResizer’a bağlı — CSP/script yüklenmezse “gri iframe” riski (yorum satır 138).
- `/cuzdan` `WalletTopUpForm`: `space-y-3`, billing collapsible — taşma sınıfı düşük; **uzun fatura formu + rıza + iframe** küçük ekranda kaydırma uzunluğu yüksek (kullanım zorluğu).

### 3.5 Bölüm 3 skor kartı

| Yüzey | Taşma | Kullanım zorluğu |
|---|---|---|
| Fiyatlandırma matrisi | Kaydırmalı (bilinçli) | Yüksek |
| E-ticaret planlar | Yok (stack) | Düşük |
| Tezgâh sekmeler | Düşük | Orta (wrap yüksekliği) |
| Kasa / cüzdan form | Düşük | Orta (form uzunluğu) |

---

## 4. Ajans ve Kurumsal Paketler — Vitrin Eksikliği (Aşama 2 §7)

### 4.1 Katalog ↔ kamu yüzeyi matrisi

| Satır (DB/admin) | Tutar (Aşama 2 anlığı) | Checkout kod yolu | Kamu vitrin |
|---|---|---|---|
| `commerce/agency` | 7.900 ₺ | **Yok** — `COMMERCE_PLANS` yalnız starter/growth/scale (`plan-gates.ts` 49–138); `parseCommercePlanUnit` agency tanımaz | `/e-ticaret` üç plan; `/fiyatlandirma` agency kartı yok. Kurumsal metin “Ajans lisansı: 10 mağaza…” vaat eder (`public-vitrine.ts` 371) ama `amountMinor: null` + “Özel Teklif Al” |
| `hibe/agency` | 4.990 ₺ | **Var** — `TezgâhCheckoutKind = "hibe-agency"` (`checkout.ts` 36–57); API `tezgah/checkout`; panel `agency-desk.tsx` 101–114 | `/hibe` yalnız **dossier** fiyatı basar (`hibe/page.tsx` 49–50). Ajans satın alma **panel kokpitte** |
| `kurumsal/job-screening-pack` | 2.900 ₺ | **Var** — `POST /api/kurumsal/satin-al` + `KurumsalScreeningCockpit` | `/kurumsal` kartı katalogdan `screeningPrice.label` basar (`kurumsal/page.tsx` 162–167; `loadKurumsalOfferPrices` 54–63). `/fiyatlandirma` kurumsal kartı hâlâ `amountMinor: null` / teklif etiketi (`public-vitrine.ts` 358–378) |

`loadKurumsalOfferPrices`: `teamSeat` / `agency` / `yetkinCv` → **planned** (PayTR yok); yalnız `jobScreening` canlı olabilir (`kurumsal-offers.ts` 14–17, 54–63).

`commerce/agency` admin açıklaması: “10 mağaza koltuğu” (`catalog-write.ts` 199–205). Bu, `SCALE` planının “sınırsız mağaza” (`plan-gates.ts` 105–117) ile **ürün çakışması** yaratır; ayrı satış birimi kodda yok.

### 4.2 En temiz ticari entegrasyon yolları (tespit)

#### A) `hibe/agency` (4.990 ₺) — en düşük sürtünme

**Durum:** Tahsilat + CLEARED hak yolu hazır; eksik yalnız **keşif**.

Önerilen yol (sırayla):

1. `loadPublicPricingVitrine` içine `grantAgency` (veya `hibeAgency`) öğesi: `hibe/agency` aktif satır → `honesty:live` + tutar (dossier ile aynı okuyucu ailesi).
2. `/hibe` ve `/fiyatlandirma`’ya ikinci kart: tutar + CTA → oturumlu `/panel/hibe?mod=agency` (mevcut `os-cockpit` query) veya kayıt köprüsü.
3. Misafir self-serve istenirse: mevcut `guest-checkout` kind genişletmesi (şimdilik üye paneli yeterli ve tutarlı).

**Yapılmaması gereken:** İkinci bir PayTR adapter; panel buy düğmesini kopyalayıp vitrine gömülü iframe açmak (oturum/rıza dağınıklığı).

#### B) `kurumsal/job-screening-pack` (2.900 ₺) — vitrin tutar senkronu

**Durum:** `/kurumsal` self-serve çalışabilir; `/fiyatlandirma` hâlâ teklif dili.

Önerilen yol:

1. `public-vitrine.ts` `kurumsal` öğesinde `loadKurumsalOfferPrices().jobScreening` (veya aynı katalog okuma) ile `amountMinor` / `priceLabel` doldur.
2. CTA: canlıysa `/kurumsal` `#kurumsal-paket` / kokpit satın alma; planned ise mevcut teklif formu.
3. Karşılaştırma matrisi “Kurumsal” sütununu bu tutarla hizala (şimdiki niteliksel satırlar kalabilir).

**Yapılmaması gereken:** Fiyatı `PUBLIC_KURUMSAL_QUOTE_LABEL` sabitinde bırakıp kartı “live” göstermek (dürüstlük ihlali).

#### C) `commerce/agency` (7.900 ₺) — ürün kararı zorunlu

Üç seçenekten **biri** seçilmeden vitrine basmak A1 ihlali riski:

| Seçenek | Anlam | İş |
|---|---|---|
| **C1 — Katalog satırını satışa kapat** | Aktif satır + vitrinsiz vaat kaldırılır | `is_active=false` veya admin’den pasif; `public-vitrine` “Ajans lisansı…” satırını teklif/planned’e çek |
| **C2 — SCALE ile birleştir** | 10 mağaza vaadi SCALE sınırsız ile çakışıyor | Agency SKU’yu emekli et; metni SCALE’e yönlendir |
| **C3 — Dördüncü plan / tek seferlik paket** | Gerçek ajans lisansı | `COMMERCE_PLAN_UNITS` + kapılar + subscription purpose + `LicenseCheckout` seçeneği **veya** `placeSingleCatalogPurchase` ile kurumsal masada tek seferlik (job-screening kalıbı). `kurumsal-offers.ts` yorumundaki “agency: PayTR yok” bilerek güncellenir |

**En temiz ticari öneri (denetçi):** Kısa vadede **C1 veya C2** (vaat kes); orta vadede ajans gerçekten 10 mağaza koltuğu ise **C3 tek seferlik `commerce/agency` + `placeSingleCatalogPurchase` + kurumsal/e-ticaret vitrin kartı** — abonelik üçlüsüne dördüncü “agency” eklemekten daha az kapı karmaşası (trial/renewal `LicenseCheckout` agency bilmez).

### 4.3 Bölüm 4 skor kartı

| ID | Bulgu | Şiddet |
|---|---|---|
| V1 | `hibe/agency` satılır ama kamu `/hibe`/`fiyatlandirma` basmaz | Yüksek (kaçırılan gelir) |
| V2 | `job-screening` satışa hazır; fiyatlandırma vitrini tutarsız | Orta |
| V3 | `commerce/agency` aktif + metin vaadi + **checkout yok** | Kritik (satışa açık yalan riski) |
| V4 | Kurumsal kart “ajans lisansı” vaat, `agency` offer planned | Yüksek |

---

## 5. Çapraz kesit — kullanıcıyı ortada bırakma senaryoları

| # | Senaryo | Sonuç |
|---|---|---|
| 1 | Üye Pro’yu panelden alır → iframe → `/cuzdan` webhook’tan önce | Başarı kartı yok; hak webhook ile gelir; cüzdan poll yalnız top-up formunda |
| 2 | Dron `/kasa/donus` oturumsuz `sonuc=ok` | `pending` sonsuz (yönlendirme yok) |
| 3 | Misafir öder, claim maili gelmez | Para CLEARED, hak yok |
| 4 | `/kasa` bookmark | Geçersiz pasaport metni |
| 5 | Commerce agency’ye güvenen alıcı | Vitrinde yok / checkout yok — satın alamaz |
| 6 | “Anında fatura” bekleyen alıcı | Makbuz maili (genel) yok; yasal metin GİB anındalığı reddeder |

---

## 6. Öncelik sırası (uygulama Aşama 4+ için — bu raporda kod yok)

1. **V3/V4** — `commerce/agency` vaat ↔ checkout hizasını kes veya C3 ile bağla.  
2. **V1** — `hibe/agency` kamu kartı (mevcut kasa yoluna CTA).  
3. **P4** — “Anında fatura” rozetini yasal gerçekliğe çek veya makbuz mailini genelle.  
4. **V2** — `/fiyatlandirma` kurumsal tutarı `jobScreening` ile senkron.  
5. **O1/O6** — katalog cache + session hole; `connection()`/nonce korunarak TTFB.  
6. **Mobil** — karşılaştırma matrisi için kart/akordeon veya sticky ilk sütun.  
7. **P2** — ürün checkout dönüşlerinde cüzdan poll benzeri “hak doğrulama” veya pending UI.

---

## 7. Doğrulama komutları (bu aşamada çalıştırılmadı; sonraki uygulama kapısı)

```bash
npx tsc --noEmit
npx vitest run
npm run verify:api-auth -- --check
npm run verify:paytr-reconciliation-seals
npm run ops:list-paytr-pending
npm run ops:audit-academy-ledger
```

---

## 8. Özet hüküm

Ödeme omurgası (PayTR get-token → webhook → clearing → lisans kancaları) **mühendislik olarak kapalı ve bilinçli fail-closed** tasarlanmış; web’de asıl dönüş `/cuzdan`, native’de `/kasa` + `/kasa/donus`. Kullanıcıyı “kırık rota” ile değil, **webhook yarışı, misafir claim, fatura vaadi ve vitrinsiz aktif SKU’lar** ile kaybetme riski baskın.

Performansta O1 (`connection()`) sistemik TTFB vergisi; O6 satış sayfalarını ekler. Mobilde tek sert bulgu 7 sütunlu fiyat matrisi (`min-w-[46rem]` + `overflow-x-auto`).

Ajans/kurumsal üçlüsünde **en temiz sıra:** hibe ajansını vitrine çıkarmak (yol hazır), job-screening tutarını fiyatlandırmaya yazmak (yol hazır), commerce ajansını ya pasife almak ya tek seferlik katalog satın almaya bağlamak (yol eksik).
