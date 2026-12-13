# Detay İnceleme — Tespit Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** 2. Aşama — Detay İnceleme (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** Fiyat katalog ↔ kamu vitrin senkronu; Tezgâh dönüşüm hunisi; `/e-ticaret` + `/hibe`; `verify:sen-axis` + `verify:copy-tone` kaçakları.  
**Statik doğrulama:** `npm run verify:sen-axis` → **exit 1**; `npm run verify:copy-tone` → **exit 1**.  
**Yerel DB anlık görüntüsü:** `PriceCatalogEntry` ilgili satırlar bu oturumda localhost bağlantısından okundu (`.env*` içeriği rapora yazılmadı).

---

## 0. Yöntem ve sınırlar

- Kanıt yalnız canlı ürün kaynaklarından (`app/`, `components/`, `lib/`, `scripts/`, `prisma/schema/`) ve iki verify komutunun stdout’undan.
- `PriceCatalogEntry` modelinde **`isPublished` alanı yoktur**; yayın bayrağı Akademi kursunda (`academy_courses.is_published`). Kamu paket vitrini canlılık için **`isActive` + tutar > 0** (ve kredi paketinde 10’a bölünebilirlik) arar.
- Production env değerleri okunmadı; “prod’a tek komut” iddiası yalnız mevcut script envanterine dayanır.

---

## 1. Fiyatlandırma katalog senkronizasyonu ve vitrin eşleşmesi

### 1.1 Okuma zinciri (SSOT)

```
/fiyatlandirma  →  loadPublicPricingVitrine()     (lib/pricing/public-vitrine.ts:143)
/e-ticaret      →  loadPublicPricingVitrine()     (app/(public)/e-ticaret/page.tsx:80–86, 97)
/hibe           →  loadPublicPricingVitrine()     (app/(public)/hibe/page.tsx:48)
                ↓
createPrismaPriceCatalogStore().findActiveEntry   (lib/kernel/pricing/prisma-catalog-store.ts:35–42)
                ↓
price_catalog_entries WHERE moduleKey+unitKey
  · satır yok VEYA isActive=false  →  null
                ↓
commerceMonthlyShowcase(entry)                    (lib/pricing/showcase-price.ts:85–99)
  · live: entry && isActive && amountMinor > 0
  · aksi: honesty="planned", label="Yakında / Listede açılıyor"
```

`/admin/catalog` tahtası aynı tabloyu **modül süzgeciyle** listeler (`lib/kernel/admin/load.ts:39–43` → `ADMIN_CATALOG_LIVE_MODULE_KEYS`).

### 1.2 “Canlı (`live`)” koşulları — ürün bazında

| Vitrin kartı | Katalog anahtarı | Canlılık koşulu | Kod |
|---|---|---|---|
| E-ticaret planları (Başlangıç/Büyüme/Kurumsal) | `commerce` / `starter` \| `growth` \| `scale` | `findActiveEntry` + `amountMinor > 0` → `honesty: "live"`; satır yoksa `planned` (tahsilat yine `listPriceMinor` açılış tutarına düşebilir) | `plan-offer.ts:106–122`, `public-vitrine.ts:157–159, 180–208` |
| Eski “aylık lisans” alanı (`vitrine.commerce`) | `commerce` / `monthly` | Aynı `commerceMonthlyShowcase` | `public-vitrine.ts:154, 325–356` |
| Tezgâh Pro | `tezgah` / `pro` | Aktif + tutar > 0; dönem etiketi `TEZGAH_PRO_PERIOD_LABEL` (“30 Günlük Erişim Paketi”) | `public-vitrine.ts:152, 239–262`; `paid-lane.ts:42` |
| Üretim kredisi | `tezgah` / `credit-pack` | Aktif tutar **ve** `perCreditMinor` (tutar ≥ 10 ve `amountMinor % 10 === 0`) | `paid-lane.ts:145–179`; `public-vitrine.ts:153, 165–167` |
| Hibe tam dosya | **Birincil** `hibe` / `dossier`; **yedek** `tezgah` / `grant-dossier` | `resolveHibeDossierPrice()` — birincil yoksa yedek | `paid-lane.ts:220–231`; `public-vitrine.ts:146–148, 155, 161–163` |
| YetkinCV | `career` / `yetkincv-exam` | Kart her zaman `honesty: "live"`; tutar yalnız `isActive` yayın satırı varsa basılır (sınav ücretsiz) | `public-vitrine.ts:156, 293–324` |
| Kurumsal kart | *(katalog satırı bağlanmaz)* | Sabit `PUBLIC_KURUMSAL_QUOTE_LABEL` = “Özel Teklif Al” | `public-vitrine.ts:358–378` |
| Ücretsiz başlangıç | — | Her zaman `live`, `amountMinor=0` | `public-vitrine.ts:218–238` |

**`isPublished`:** kamu Tezgâh / e-ticaret / hibe paketlerinde **aranmaz**. Yalnız Akademi `academyShowcasePrice` (`showcase-price.ts:51–69`) ve `ops-publish-vitrine-catalog.ts` kurs yayınında kullanılır.

### 1.3 Admin ↔ vitrin anahtar eşlemesi

#### Admin’de açılabilir birimler (`CATALOG_OPENABLE_UNITS`)

Kaynak: `lib/kernel/admin/catalog-write.ts:64–235`.

| moduleKey | unitKey | Not |
|---|---|---|
| commerce | monthly, starter, growth, scale, agency | `monthly` = “Eski … satırı” (satır 81) |
| tezgah | pro, credit-pack, grant-dossier, hosted-* | Pro açıklaması hâlâ “aylık abonelik” diyor (satır 120) — ürün B5’te tek seferlik 30 gün |
| hibe | dossier, agency | Açılabilir |
| career | yetkincv-exam | |
| kurumsal | job-screening-pack | |
| academy | course:…, team-seat | |

#### Admin tahta görünürlüğü — kritik sapma

```18:18:lib/kernel/admin/display.ts
export const ADMIN_CATALOG_LIVE_MODULE_KEYS = ["academy", "tezgah", "commerce", "career", "kurumsal"] as const;
```

**`hibe` bu listede yok.** Dolayısıyla `/admin/catalog` yerel DB’de bulunan `hibe/dossier` ve `hibe/agency` satırlarını **listelemez**; operatör tahtada yalnız `tezgah/grant-dossier` görür. Vitrin/kasa ise **önce `hibe/dossier`** okur (`paid-lane.ts:220–226`). İki satır farklı tutarda kalırsa “vitrin bir fiyat, admin başka satır” riski yeniden açılır (B6’nın çözmeye çalıştığı sınıf).

### 1.4 Yerel DB anlık görüntü (2026-12-13)

| moduleKey | unitKey | amountMinor | ₺ (yaklaşık) | isActive |
|---|---|---:|---:|---|
| commerce | monthly | 149000 | 1.490 | true |
| commerce | starter | 199000 | 1.990 | true |
| commerce | growth | 399000 | 3.990 | true |
| commerce | scale | 799000 | 7.990 | true |
| commerce | agency | 790000 | 7.900 | true |
| tezgah | pro | 59000 | 590 | true |
| tezgah | credit-pack | 19000 | 190 | true (190÷10=19 ✓) |
| tezgah | grant-dossier | 149000 | 1.490 | true |
| hibe | dossier | 149000 | 1.490 | true |
| hibe | agency | 499000 | 4.990 | true |
| career | yetkincv-exam | 29000 | 290 | true |
| kurumsal | job-screening-pack | 290000 | 2.900 | true |

Bu anlıkta yerel vitrin **planned boşluğu göstermez** (`catalogGap` false olur); Production’da satırlar kapalıysa `/fiyatlandirma` “Liste hazırlanıyor” + soft CTA basar (`fiyatlandirma/page.tsx:444–449, 529–542`).

### 1.5 İsim uyuşmazlığı / çakışma / yayın eksikliği

| Bulgu | Kanıt | Etki |
|---|---|---|
| **`monthly` ↔ plan üçlüsü çakışması** | Eski `commerce/monthly` = 1.490 ₺ hâlâ aktif; yeni planlar starter/growth/scale ayrı. Vitrin `commercePlans` üçlüyü basar; `vitrine.commerce` (`monthly`) hâlâ yüklenir ama `/fiyatlandirma` paket ızgarasında **kart olarak basılmaz** (yalnız `commercePlans` — `page.tsx:550–556`). | Admin’de iki “e-ticaret aylık” ailesi; operatör hangisinin vitrine gittiğini karıştırabilir. Eski purpose `commerce-license:monthly` hâlâ charge yolunda (`plan-offer.ts:143–155`). |
| **`hibe/dossier` vs `tezgah/grant-dossier` çift satır** | İkisi de 1.490 ₺ aktif; çözücü birincil `hibe`. Admin tahta `hibe` göstermiyor. | Operatör güncellemesi yanlış satıra düşebilir. |
| **`commerce/agency` ve `hibe/agency` kamu vitrinde yok** | Admin/DB’de aktif; `/fiyatlandirma`, `/e-ticaret`, `/hibe` agency kartı basmaz. Kurumsal kart “Ajans lisansı…” metnini satır 371’de vaat eder ama tutar/`href` katalogdan gelmez. | Satışa açık satır ↔ kamu yüzeyi kopuk. |
| **`kurumsal/job-screening-pack`** | Admin’de aktif; kamu `/fiyatlandirma` kurumsal kartı `honesty:live` ama **tutar yok** (“Özel Teklif Al”). | Katalog tutarı vitrine yansımıyor. |
| **YetkinCV birim adı yanıltıcı** | `yetkincv-exam` aslında **kamu yayın** ücreti; sınav ücretsiz (`catalog-write.ts:222–223`, `public-vitrine.ts:312–323`). | Admin etiket/okuma riski. |
| **Pro açıklama sapması** | `catalog-write.ts:120` “aylık abonelik”; ürün `TEZGAH_PRO_PERIOD_LABEL` = 30 günlük tek seferlik. | Operatör + hukuki yüzey uyumsuzluğu. |
| **`isPublished` eksikliği (paketler)** | Modelde yok (`kernel.prisma:324–341`). | “YAYIN eksik” iddiası paket satırları için geçerli değil; Akademi için ayrı kapı. |

### 1.6 Localhost → Production aktarım / tohum scriptleri

| Script / komut | Ne yapar | Vitrin paketlerini kapsar mı? |
|---|---|---|
| `npm run ops:publish-vitrine-catalog` | Akademi SKU: `is_published` + `PriceCatalogEntry.is_active` | **Hayır** — yalnız academy |
| `npm run ops:market-pricing-catalog-sync` | Academy + freelancer floor tutar/band | **Hayır** — commerce/tezgah/hibe yok |
| `npx tsx scripts/ops-seed-tezgah-hosted-catalog.ts` | `tezgah/hosted-*` | **Hayır** — Pro/kredi/hibe/commerce yok |
| `/admin/catalog` manuel patch | `runCatalogPatch` | Evet ama **tek komut değil**; `hibe` tahtada görünmez |
| Migration tohumları (academy/freelancer SQL) | Kurs/floor | Kamu paket SSOT’si değil |

**Eksik (tespit):**  
`commerce/{starter,growth,scale,monthly,agency}`, `tezgah/{pro,credit-pack,grant-dossier}`, `hibe/{dossier,agency}`, `career/yetkincv-exam`, `kurumsal/job-screening-pack` için **idempotent, güvenli (updatedBy korumalı), tek komutluk prod upsert** script’i **yok**. Fiyatlandirma sayfasındaki ops notu (`page.tsx:37–44`) mevcut scriptleri listeler; bunlar kamu paket vitrinini doldurmaz.

---

## 2. Amiral gemisi Tezgâh (`/tezgah`) — deneyim ve dönüşüm hunisi

### 2.1 Giriş yüzeyleri

| Yol | İlk ekran |
|---|---|
| `/tezgah` (parametresiz) | Tam hub: `PageHeader` + araç sekmeleri (`app/tezgah/page.tsx:41–59`, `workbench.tsx` sekme şeridi) |
| `/tezgah?tool=tetkik` | Odaklanmış chrome: büyük hero/Sitelerim gizlenir (`page.tsx:29–31`); tek alan **Site adresi** (`catalog.ts:410–422`) |
| `/tezgah?tool=dukkan` | Aynı odak; form ~13 alan (işletme, sektör, seviye, şehir, WhatsApp, hizmetler, paket/SSS/yorum, görsel, adres, e-posta, ton) (`catalog.ts:425–527`) |

Ana sayfa CTA’ları aynı deep-link’leri basar (`lib/copy/sen-voice/public.ts:41–42, 73–76`).

### 2.2 Misafir / üye kota

| Hat | Limit | Anahtar |
|---|---|---|
| Misafir (tetkik dışı lite) | Günde **3** (`TEZGAH_GUEST_DAILY_LIMIT`) | `catalog.ts:40, 83–84` |
| Üye ücretsiz | Ayda **30** | `catalog.ts:49, 86–87` |
| Tezgâh Pro | 30 günde **500**; otomatik yenileme yok | `catalog.ts:57, 89–90` |
| Kredi paketi | **10** üretim | `catalog.ts:138` |
| Tetkik | Hesap başına ömür boyu **1** + alan adı başına 1; devam **yalnız kredi** (Pro ek hak vermez) | `catalog.ts:68–118` |
| dukkan Basit / mobil | Önizleme kota-muaf; HTML/ZIP indirme hak/kredi | `catalog.ts:124–136, 167–168` |
| dukkan Standart/Kurumsal | Satın alma duvarı | `TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE` |

### 2.3 Dönüşüm hunisi (ücretsiz → ücretli)

```
Üret / Analiz
  → kota dolu veya ücretli seviye
      → Misafir: showGuestCard
           · GoogleContinue + «Ücretsiz kayıt ol»
           · TezgahGuestCheckoutCard (kayıtsız Pro PayTR)
           (workbench.tsx:1463–1468, 2330–2355)
      → Üye: TezgahUpgradeCard
           · /api/tezgah/offers → Pro + kredi fiyatı
           · Fatura künyesi yoksa /profil duvarı
           · Mesafeli + dijital rıza → PayTR iframe
           (upgrade-card.tsx:51–54, 111–117; workbench.tsx:2357–2368)
```

**Tetkik özel:** misafir/üye kapanış metinleri “Pro’ya geç” demez; krediye yönlendirir (`catalog.ts:103–115`). Üye kartında yine UpgradeCard (Pro+kredi) basılır — **metin ile CTA ürününün kısmen uyumsuz** olduğu nokta.

### 2.4 Sonuç ekranı

- **tetkik:** `TetkikReport` — sağlık özeti, SERP önizleme, teknik SEO sinyalleri, CSV/PDF (`tetkik-report.tsx`, `tetkik-visuals.tsx`). Handoff ile dukkan/reklam/saas’a aktarım (`workbench.tsx` handoff state).
- **dukkan:** filigranlı önizleme → indirme ikinci adım; Standart/Kurumsal ücretli.

### 2.5 Boğucu jargon / kırık veya sürtünmeli akışlar

| Bulgu | Kanıt |
|---|---|
| dukkan formu uzun; “Schema (JSON-LD)”, “Open Graph”, “canonical”, “Google Search Console” yayın rehberinde | `dukkan/render.ts:220–234` |
| SERP / meta description teknik dili sonuçta | `tetkik-visuals.tsx:495` (“sayfanızdan…”) |
| Grant aracı Tezgâh içinde NACE, Ar-Ge olgunluğu, yatırım odağı vb. | `catalog.ts:306–402` |
| Üye ödeme: **fatura künyesi zorunlu** — kota duvarından sonra ikinci duvar | `upgrade-card.tsx:111–117` |
| Misafir Pro checkout e-posta+fatura+çift rıza — kayıt kısayolu var ama form ağır | `guest-checkout-card.tsx` |
| UpgradeCard kapalıyken “Aylık kredi • Her ayın 1'inde yenilenir” metni Pro ürün diliyle çelişir | `upgrade-card.tsx:152–154` |
| `workbench.tsx` ~3k satır tek client yüzey — bakım/akış riski | dosya boyutu |

---

## 3. E-Ticaret (`/e-ticaret`) ve YetkinHibe (`/hibe`)

### 3.1 E-Ticaret

- **Fiyat:** `loadPublicPricingVitrine()` → `commercePlans` (`e-ticaret/page.tsx:80–98, 267–298`).
- **Canlı:** `plan.honesty === "live"` ise fiyat + kayıt/panel CTA; `planned` ise fiyat yerine `statusLabel`, **CTA basılmaz** (satır 284–295).
- **CTA hedefleri:** oturumlu `/panel/e-ticaret?plan=…`; oturumsuz `buildCitizenRegisterHref` / login (`96–102, 155–169`).
- **Deneme kopyası:** `TRIAL_COPY` SSOT; yenileme satırı seçili planın `trial.renewalLabel` veya `RENEWAL_FALLBACK` (`32–33, 100, 235`).
- **Senkron:** Plan tutarları katalogla hizalı (localhost’ta üçü de live). `commerce/agency` ve eski `monthly` bu sayfada **yok**.
- **Statik kalan:** `LIVE_CAPABILITIES`, `PROFIT_ENGINES`, contrast kartları — fiyat değil ürün vaadi (kod yolu iddiası; katalogdan bağımsız).

### 3.2 YetkinHibe

- **Fiyat:** `vitrine.grantDossier.honesty === "live"` ise `priceLabel` + panel CTA; değilse “fiyat gösterilemiyor” ve **CTA yok** (`hibe/page.tsx:49–95`).
- **Ön tarama:** `GrantEligibilityWidget` — hesap açmadan.
- **CTA:** üye → `/panel/hibe?sekme=proje`; misafir → register/login next aynı panel (`PUBLIC_SEN.hibe`).
- **Senkron:** `resolveHibeDossierPrice` ile vitrin/kasa ortak; localhost’ta live (1.490 ₺).
- **Eksik vitrin:** `hibe/agency` (4.990 ₺ aktif) kamu `/hibe` sayfasında **hiç basılmıyor**.

### 3.3 Özet senkron matrisi

| Satır | `/admin` görünür | `/fiyatlandirma` | `/e-ticaret` | `/hibe` |
|---|---|---|---|---|
| commerce starter/growth/scale | Evet | Evet (plan kartları) | Evet | — |
| commerce monthly | Evet | Yüklenir, kart basılmaz | — | — |
| commerce agency | Evet | Hayır | Hayır | — |
| tezgah pro / credit-pack | Evet | Evet | — | — |
| tezgah grant-dossier | Evet | Yedek anahtar | — | Yedek |
| hibe dossier | **Tahtada yok** | Birincil | — | Birincil |
| hibe agency | **Tahtada yok** | Hayır | — | Hayır |
| career yetkincv-exam | Evet | Evet (sınav ücretsiz + yayın tutarı) | — | — |
| kurumsal job-screening | Evet | Kart var, tutar yok (teklif) | — | — |

---

## 4. Dil (`verify:sen-axis`) ve ton/jargon (`verify:copy-tone`) kaçakları

### 4.1 Komut sonuçları

```
npm run verify:sen-axis   → BAŞARISIZ (exit 1)
npm run verify:copy-tone  → BAŞARISIZ (exit 1)
```

Tarama kökleri script başlıklarında: sen-axis → `app`, `components`, `lib/copy`, `lib/tezgah`, `lib/yetkinhibe`, `lib/rehber`, `lib/career`, `lib/commerce`; copy-tone → kamu/kernel app dilimleri + tezgah/hibe/commerce/career bileşenleri + ilgili lib’ler (`scripts/verify-*.ts`).

### 4.2 sen-axis — tam liste (dosya + satır + metin)

Verify çıktısı kalıp adı verir; satır numaraları kaynak taramasıyla eşlendi (kullanıcıya görünen tırnak/JSX metni).

| Dosya | Satır | Kaçak (özet) |
|---|---:|---|
| `components/tezgah/output-feedback-bar.tsx` | 61 | `Geri bildiriminiz kaydedildi…` |
| `components/tezgah/output-feedback-bar.tsx` | 73 | `Bu çıktı işinize yaradı mı?` |
| `components/tezgah/tetkik-visuals.tsx` | 495 | `…sayfanızdan rastgele bir metin…` |
| `components/tezgah/workbench.tsx` | 310 | `…girebilirsiniz.` (paket satırı) |
| `components/tezgah/workbench.tsx` | 325 | `…girebilirsiniz.` (SSS) |
| `components/tezgah/workbench.tsx` | 340 | `…girebilirsiniz.` (yorum) |
| `components/tezgah/workbench.tsx` | 376 | `…info@isletmeniz.com` |
| `components/tezgah/workbench.tsx` | 412 | `…girebilirsiniz.` (hizmet) |
| `components/tezgah/workbench.tsx` | 505 | `…yükleyebilirsiniz.` |
| `lib/tezgah/catalog.ts` | 435 | placeholder `İşletme adınız` |
| `lib/tezgah/catalog.ts` | 515 | placeholder `info@isletmeniz.com` |
| `lib/tezgah/dukkan/render.ts` | 161 | SSS: `Hangi bölgeye hizmet veriyorsunuz?` |

*(Verify 7 dosya-kalıp satırı raporladı; yukarıdaki satırlar aynı kaçakların içerik eşlemeleridir.)*

### 4.3 copy-tone — tam liste (verify stdout)

| Dosya | Satır | Tür | Terim |
|---|---:|---|---|
| `components/commerce/store-coupons-panel.tsx` | 13, 27, 42×2, 73, 152, 155, 160 | jargon | `BPS` |
| `components/commerce/store-pos-form.tsx` | 85 | jargon | `mühürlendi` |
| `components/commerce/store-pos-form.tsx` | 123 | savunma | `değil` |
| `lib/tezgah/dukkan/autofill.ts` | 62, 64 | savunma | `uydurma` |
| `lib/tezgah/dukkan/render.ts` | 227, 229 | savunma | `uydurulmaz` |
| `lib/tezgah/hosting/html-guard.ts` | 23 | savunma | `değil` |
| `lib/tezgah/hosting/publish.ts` | 77 | savunma | `değil` |
| `lib/tezgah/hosting/revise-guard.ts` | 68 | savunma | `uydurma` |
| `lib/tezgah/hosting/revise.ts` | 223 | savunma | `değil` |
| `lib/tezgah/hosting/site-meta.ts` | 32 | savunma | `basılmaz` |
| `lib/commerce/plan-gates.ts` | 89 | jargon | `katalog` (“Tedarikçi katalog köprüsü”) |
| `lib/commerce/plan-gates.ts` | 244 | jargon | `katalogu` |
| `lib/commerce/storefront-coupon.ts` | 7, 93, 139 | jargon | `BPS` |
| `lib/commerce/storefront-growth-service.ts` | 197, 203, 357 | jargon | `BPS` |
| `lib/commerce/supplier/forward.ts` | 398 | savunma | `değil` |
| `lib/commerce/supplier/import-rewrite.ts` | 112 | jargon | `sunucu` |
| `lib/commerce/supplier/import-rewrite.ts` | 250 | jargon | `katalog` |
| `lib/commerce/supplier/service.ts` | 1008 | jargon | `Katalog` |
| `lib/commerce/supplier/validate.ts` | 318 | jargon | `Katalog` |

**Not:** `BPS` kaçaklarının bir kısmı UI type/option değerlerinde (`PERCENT_BPS`); müşteriye görünen etiket “Yüzde” olsa da kapı string metni taradığı için fail eder. `plan-gates` satır 89 Growth plan maddesinde müşteriye doğrudan “katalog” basılır.

---

## 5. Öncelik sırası (tedavi için — bu aşamada kod yok)

1. **Admin ↔ hibe SSOT:** `hibe` modülünü tahtaya al veya birincil anahtarı tahtada görünen `tezgah/grant-dossier` ile tekilleştir; çift satır operasyon riskini kapat.
2. **Prod paket katalog seed:** commerce + tezgah + hibe + career + kurumsal için `updatedBy` korumalı tek ops komutu (mevcut academy/freelancer script’lerinden ayrı).
3. **`monthly` mirası:** Admin’de eski satırı “legacy / tahsilat yok” diye işaretle veya vitrin/charge yollarından tamamen düşür; 1.490 vs 1.990/3.990 karışıklığını bitir.
4. **Agency / screening vitrin boşluğu:** Ya kamu kartı aç ya da admin satırını “yalnız teklif / kapalı” diye netleştir.
5. **Tezgâh hunisi sürtünmesi:** Üye fatura künyesi duvarı + UpgradeCard “aylık” kopyası + tetkik kredi-only mesajı vs Pro CTA uyumsuzluğu.
6. **sen-axis / copy-tone:** §4 listesini temizle; özellikle Tezgâh müşteri metinleri ve Growth plan “katalog” satırı.

---

## 6. Kaynak dizini (çekirdek dosyalar)

- `lib/pricing/public-vitrine.ts`, `lib/pricing/showcase-price.ts`
- `app/(public)/fiyatlandirma/page.tsx`, `e-ticaret/page.tsx`, `hibe/page.tsx`
- `lib/kernel/pricing/prisma-catalog-store.ts`, `prisma/schema/kernel.prisma` (`PriceCatalogEntry`)
- `lib/kernel/admin/catalog-write.ts`, `lib/kernel/admin/display.ts`, `lib/kernel/admin/load.ts`
- `lib/tezgah/paid-lane.ts`, `lib/tezgah/catalog.ts`, `lib/commerce/plan-offer.ts`, `lib/commerce/plan-gates.ts`
- `app/tezgah/page.tsx`, `components/tezgah/workbench.tsx`, `upgrade-card.tsx`, `guest-checkout-card.tsx`
- `scripts/ops-publish-vitrine-catalog.ts`, `ops-market-pricing-catalog-sync.ts`, `ops-seed-tezgah-hosted-catalog.ts`
- `scripts/verify-sen-axis.ts`, `scripts/verify-copy-tone.ts`, `lib/copy/tone-contract.ts`
