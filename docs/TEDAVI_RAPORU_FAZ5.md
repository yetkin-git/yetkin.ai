# TEDAVİ RAPORU — FAZ 5

**Tarih:** 2026-12-25  
**Kapsam:** Ana sayfa, `/e-ticaret` ve `/fiyatlandirma` dönüşüm/copy onarımı  
**Genel durum:** **Tamamlandı**  
**Sınır:** Tarayıcı kullanılmadı. Veritabanı şemasına, PayTR/ödeme akışına ve fiyat kataloğuna dokunulmadı; değişiklikler UI/copy/yönlendirme ve yüzey testleriyle sınırlıdır.

---

## 1. Commerce fiyat kartlarındaki yenileme tutarı çelişkisi

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `app/(public)/fiyatlandirma/page.tsx`
- `tests/ui/pricing-proof-surface.test.ts`
- `tests/ui/public-purchase-next-step.test.ts`

**Yapılan Değişiklik:**

- Her Commerce `PlanCard` altına tekrar eden `TRIAL_RENEWAL_FLOOR_LINE` / `data-pricing-renewal-floor` bloğu fiyat sayfasından kaldırıldı.
- Kartlarda artık planın kendi canlı katalog tutarından üretilen `item.trial?.renewalLabel` satırı basılıyor. Böylece Büyüme ve Scale kartlarında Başlangıç taban tutarına işaret eden genel cümle yerine kendi yenileme tutarları kalıyor.
- `TRIAL_RENEWAL_FLOOR_LINE` sabiti `lib/pricing/trial-copy.ts` içinde tanımlı kaldı; yalnızca fiyat kartlarında tekrar basılması kaldırıldı.

**Doğrulama Kanıtı:**

```text
rg -q 'TRIAL_RENEWAL_FLOOR_LINE|data-pricing-renewal-floor' 'app/(public)/fiyatlandirma/page.tsx'
sonuç: eşleşme yok

çıktı:
fiyatlandirma/page.tsx: TRIAL_RENEWAL_FLOOR_LINE ve data-pricing-renewal-floor yok
```

```text
rg -n 'item\.trial\?\.renewalLabel' 'app/(public)/fiyatlandirma/page.tsx'
344: {planned ? "Liste açılınca fiyat burada görünür. Şimdilik ücretsiz başla." : (item.trial?.renewalLabel ?? item.statusLabel)}
```

Render testi `data-pricing-renewal-floor` ve `/aydan başlayan plan` metninin fiyat sayfası HTML'inde bulunmadığını mühürlüyor:

```text
npx vitest run tests/tezgah/surface.test.ts tests/ui/public-purchase-next-step.test.ts
Test Files  2 passed (2)
Tests       20 passed (20)
```

---

## 2. Hosted yayın paketi CTA'sının login duvarından kurtarılması

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/pricing/public-vitrine.ts`
- `app/(public)/fiyatlandirma/page.tsx`
- `tests/ui/public-purchase-next-step.test.ts`

**Yapılan Değişiklik:**

- Hosted yayın paketlerinin vitrindeki güvenli varsayılan hedefi `/tezgah/sitelerim` yerine `/tezgah?tool=dukkan` yapıldı. Misafir kullanıcı önce site taslağı üretim akışına iniyor.
- Oturumlu kullanıcılar için `/fiyatlandirma` içinde hosted planlar session-aware olarak `/tezgah/sitelerim` hedefine çevriliyor.
- Hosted kart karar satırlarına ön koşul eklendi: `"Önce Tezgâh'ta site taslağını üretirsin; yayın paketi bu taslağa bağlanır."`
- CTA metni misafirde `"Önce site taslağını üret"`, oturumlu kullanıcıda `"Sitelerime git"` oldu.

**Doğrulama Kanıtı:**

```text
rg -n 'href: "/tezgah\?tool=dukkan"' lib/pricing/public-vitrine.ts
215:        href: "/tezgah?tool=dukkan",
```

```text
rg -n -F "Önce Tezgâh'ta site taslağını üretirsin; yayın paketi bu taslağa bağlanır." lib/pricing/public-vitrine.ts
220:        "Önce Tezgâh'ta site taslağını üretirsin; yayın paketi bu taslağa bağlanır.",
```

```text
rg -n -F 'Önce site taslağını üret' 'app/(public)/fiyatlandirma/page.tsx'
872: <AddOnStripCard item={plan} cta={session ? "Sitelerime git" : "Önce site taslağını üret"} />
```

Render testi misafir HTML'inde üç hosted kartın da `/tezgah?tool=dukkan` hedefini taşıdığını, `/tezgah/sitelerim` basmadığını; oturumlu HTML'inde ise üç kartın `/tezgah/sitelerim` hedefine döndüğünü doğruluyor:

```text
npx vitest run tests/tezgah/surface.test.ts tests/ui/public-purchase-next-step.test.ts
Test Files  2 passed (2)
Tests       20 passed (20)
```

---

## 3. Ana sayfa CTA ve güven rozetinin Commerce gerçeğine hizalanması

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/copy/sen-voice/public.ts`
- `app/(public)/page.tsx`
- `lib/pricing/home-trust-badges.ts`
- `tests/ui/public-home-cta-surface.test.ts`
- `tests/e2e/faz1-nav.spec.ts`
- `tests/tezgah/surface.test.ts`
- `tests/ui/pricing-proof-surface.test.ts`

**Yapılan Değişiklik:**

- Hero birincil CTA metni `"Ücretsiz dene"` yerine `"30 gün denemeyi incele"` oldu.
- CTA hedefi `/e-ticaret` yerine plan koşullarının göründüğü `/e-ticaret#eticaret-planlar` anchor'ına bağlandı.
- Hero birincil CTA altına `TRIAL_PLAN_NOTE` üzerinden kart doğrulama / TCKN-VKN / tek tıkla iptal şeffaflık notu eklendi.
- Güven rozeti `"Kredi kartı gerekmeden ücretsiz deneme"` yerine kapsamı netleştirilmiş `"Tezgâh ve açık araçlar kartsız denenir"` cümlesiyle değiştirildi. Commerce denemesindeki kart doğrulama koşuluyla çelişki kaldırıldı.

**Doğrulama Kanıtı:**

```text
rg -n 'primaryHref|30 gün denemeyi incele|primaryTrialNote' lib/copy/sen-voice/public.ts
66:    primaryHref: "/e-ticaret#eticaret-planlar",
67:    primaryCta: "30 gün denemeyi incele",
73:    primaryTrialNote: TRIAL_PLAN_NOTE,
```

```text
rg -n 'data-home-hero-trial-note|copy\.primaryTrialNote' 'app/(public)/page.tsx'
238:                  data-home-hero-trial-note=""
240:                  {copy.primaryTrialNote}
```

```text
rg -n 'Tezgâh ve açık araçlar kartsız denenir' lib/pricing/home-trust-badges.ts
25:    label: "Tezgâh ve açık araçlar kartsız denenir",
```

`/e-ticaret` tarafında anchor hedefi mevcut:

```text
rg -n 'id="eticaret-planlar"' 'app/(public)/e-ticaret/page.tsx'
298:          <h2 id="eticaret-planlar" className="mt-1 scroll-mt-24 text-xl font-semibold tracking-tight text-[var(--foreground)]">
```

---

## 4. `/fiyatlandirma` statik “Hangi Plan Bana Göre?” karar rehberi

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `app/(public)/fiyatlandirma/page.tsx`
- `tests/ui/pricing-proof-surface.test.ts`
- `tests/ui/public-purchase-next-step.test.ts`

**Yapılan Değişiklik:**

- Paket gruplarının üstüne dört bağlantılı statik karar rehberi eklendi:
  1. `"Pazaryerlerimi yönetmek istiyorum"` → `#pricing-commerce`
  2. `"İçerik veya site üretmek istiyorum"` → `#pricing-tezgah`
  3. `"Hibe / destek dosyası lazım"` → `#pricing-hibe`
  4. `"Aday veya ekip değerlendiriyorum"` → `#pricing-kurumsal`
- Commerce, Tezgâh, Hibe ve Kurumsal hedeflerine `id` + `scroll-mt-24` verildi.
- Commerce grup açıklamasına plan sınırı notu eklendi: `"Başlangıç 1 pazaryeri içindir. Trendyol, Hepsiburada, Amazon TR ve N11'in tamamı Büyüme ve üzerindedir."`

**Doğrulama Kanıtı:**

```text
rg -n 'PRICING_DECISION_LINKS|pricing-commerce|pricing-tezgah|pricing-hibe|pricing-kurumsal|COMMERCE_PLAN_BOUNDARY_NOTE' 'app/(public)/fiyatlandirma/page.tsx'
65:const PRICING_DECISION_LINKS = [
66:  { label: "Pazaryerlerimi yönetmek istiyorum", href: "#pricing-commerce" },
67:  { label: "İçerik veya site üretmek istiyorum", href: "#pricing-tezgah" },
68:  { label: "Hibe / destek dosyası lazım", href: "#pricing-hibe" },
69:  { label: "Aday veya ekip değerlendiriyorum", href: "#pricing-kurumsal" },
72:const COMMERCE_PLAN_BOUNDARY_NOTE =
762:          {PRICING_DECISION_LINKS.map((item) => (
783:        <div id="pricing-commerce" className="mt-6 scroll-mt-24" data-pricing-group="commerce">
795:            {COMMERCE_PLAN_BOUNDARY_NOTE}
822:        <div id="pricing-tezgah" className="mt-10 scroll-mt-24" data-pricing-group="tezgah">
884:            <li id="pricing-hibe" className="scroll-mt-24">
895:            <li id="pricing-kurumsal" className="scroll-mt-24">
```

Render testi rehberin paket gruplarından önce geldiğini ve dört anchor'ın hem `href` hem hedef `id` olarak HTML'de bulunduğunu mühürlüyor:

```text
npx vitest run tests/tezgah/surface.test.ts tests/ui/public-purchase-next-step.test.ts
Test Files  2 passed (2)
Tests       20 passed (20)
```

---

## 5. `/e-ticaret` güven/itiraz kırma ve plan ayrımı

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `app/(public)/e-ticaret/page.tsx`
- `tests/commerce/e-ticaret-vitrine-surface.test.ts`
- `tests/ui/public-purchase-next-step.test.ts`

**Yapılan Değişiklik:**

- `COMMERCE_TRUST_LINES` satırları `/e-ticaret` vitrininde görünür bir “Verin ve onay sınırı” bölümü olarak render edilmeye başlandı:
  - `"API anahtarların şifreli saklanır"`
  - `"Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez"`
- Hero altına plan sınırı rozeti eklendi: `"Başlangıç tek pazaryeri / dört kanal Büyüme ve üzerindedir"`

**Doğrulama Kanıtı:**

```text
rg -n 'COMMERCE_TRUST_LINES|PLAN_CHANNEL_BOUNDARY|data-commerce-trust|data-commerce-plan-boundary' 'app/(public)/e-ticaret/page.tsx'
18:import { COMMERCE_TRUST_LINES } from "@/lib/copy/pilot-program";
41:const PLAN_CHANNEL_BOUNDARY = "Başlangıç tek pazaryeri / dört kanal Büyüme ve üzerindedir";
188:          data-commerce-plan-boundary=""
190:          {PLAN_CHANNEL_BOUNDARY}
205:        data-commerce-trust=""
215:          {COMMERCE_TRUST_LINES.map((line) => (
```

Güven satırlarının kaynak metni:

```text
rg -n 'COMMERCE_TRUST_LINES|API anahtarların|Fiyat ve stok' lib/copy/pilot-program.ts
10:export const COMMERCE_TRUST_LINES = [
11:  "API anahtarların şifreli saklanır",
12:  "Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez",
```

Render testi güven satırlarını ve plan sınırını anonim `/e-ticaret` HTML'inde doğruluyor:

```text
npx vitest run tests/tezgah/surface.test.ts tests/ui/public-purchase-next-step.test.ts
Test Files  2 passed (2)
Tests       20 passed (20)
```

---

## 6. Ana sayfa pilot tekrarının tekilleştirilmesi

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `components/public/home-social-proof-strip.tsx`
- `tests/ui/pricing-proof-surface.test.ts`

**Yapılan Değişiklik:**

- `home-social-proof-strip.tsx` içindeki ikinci `data-home-pilot` bölümü ve yalnız bu bölümde kullanılan pilot CTA importları kaldırıldı.
- Ana sayfada pilot mesajı tek kaynak olarak `app/(public)/page.tsx` içindeki `PilotBanner` üzerinden basılmaya devam ediyor.

**Doğrulama Kanıtı:**

```text
rg -q 'data-home-pilot|PILOT_CONTACT_HREF' components/public/home-social-proof-strip.tsx
sonuç: eşleşme yok

çıktı:
home-social-proof-strip.tsx: data-home-pilot ve PILOT_CONTACT_HREF yok
```

```text
rg -n '<PilotBanner' 'app/(public)/page.tsx'
483:        <PilotBanner className="relative mt-8" />
```

---

## Kapanış doğrulaması

Tip kontrolü:

```text
npx tsc --noEmit
exit code: 0 — çıktı yok
```

Tam test paketi:

```text
npx vitest run
Test Files  491 passed (491)
Tests       3198 passed (3198)
Duration    299.60s
```

Hedefli son yüzey testleri:

```text
npx vitest run tests/tezgah/surface.test.ts tests/ui/public-purchase-next-step.test.ts
Test Files  2 passed (2)
Tests       20 passed (20)
Duration    4.50s
```

Copy tone:

```text
npm run verify:copy-tone
verify:copy-tone OK — 598 dosya, 0 hata, 0 uzun cümle uyarısı (ALLOW dışında).
```

Sınır doğrulaması:

```text
npm run verify:boundaries
verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine, app/api uygulama servisi (müze/donmuş/UI yasak; çalışan oda kompozisyonu yasal), freelancer oda duvarı, kariyer/freelancer↛academy (catalog-ids), çalışan oda sicili (kamu vitrin 3 oda; freelancer yüzey kilitli), donmuş oda lib/ tavanı yasak (archived/), Proof/Marketplace/Payments tablo sahipliği, Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları meta ile çelişmez, web-only yazma sayımı kapalı, katalog ON CONFLICT Super Admin tutarını korur.
```

Rota auth haritası:

```text
npm run verify:api-auth -- --check
verify:api-auth --check OK — 227 route. {"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

Sen aksı:

```text
npm run verify:sen-axis
verify:sen-axis OK — 1066 dosya, 46 kök kalıp + ekli biçim tarandı.
```

**Not:** Çalışma ağacında bu tedaviden önce var olan ilişkisiz `docs/` silmeleri korundu; bu rapor kapsamında geri yükleme veya ek temizlik yapılmadı.
