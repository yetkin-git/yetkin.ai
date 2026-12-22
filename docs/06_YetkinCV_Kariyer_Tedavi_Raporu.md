# 06 — YetkinCV / Kariyer & İlan Dizini Tedavi Raporu

**Referans:** `docs/06_YetkinCV_Kariyer_Tespit_Raporu.md`
**Kapsam:** Yalnız tespit raporundaki 5 madde. K-anonimlik eşiği ve 200-kayıt sayfalama refactor'u bu fazda yapılmadı.
**Tarih:** 22.12.2026

---

## 1. Tedavi Özeti

### Madde 1 — [Kritik] Kurumsal Sınav Mührü Serbest Akıştan İzole Edildi

- **Durum:** Uygulandı.
- **Değiştirilen dosyalar:**
  - `lib/career/yetkincv.ts` — tek yardımcı sabit: `YETKINCV_PUBLIC_ROLE_KEYS` (serbest-rol beyaz listesi; `YETKINCV_ROLES` içinden `corporate` çıkarılır → `["specialist", "freelancer"]`).
  - `lib/career/yetkincv-store.ts` — `loadLatestYetkinCvCard` sorgusuna `roleKey: { in: YETKINCV_PUBLIC_ROLE_KEYS }` eklendi.
  - `lib/career/yetkincv-publication.ts` — `loadYetkinCvPublicationState` ve `fulfillYetkinCvPublication` içindeki "en son mühür" sorgularına aynı filtre eklendi. Artık 290 TL'lik yayın satın alımı yalnız serbest-role mühre `sealedPublication=true` basabilir; `no_seal`/`below_pass` akışı kurumsal mühür için tetiklenmez.
  - `lib/career/talent-directory-load.ts` — `loadTalentDirectory` `findMany` where'ine aynı filtre eklendi (`sealedPublication + score>=70 + rol beyaz listesi`).
  - `lib/career/job-match-load.ts` — değişiklik gerekmedi: `loadCareerJobMatchBoard` beceri skorlarını `loadLatestYetkinCvCard` üzerinden okur; kart artık filtrelidir, kurumsal mührün kriter-alt-kümesi eşleştirmeye sızamaz.
- **Sonuç:** `corporate` rol anahtarlı mühür `/career` kartına, yayın satın alımına, `/career/vitrin`'e ve iş eşleştirme motoruna giremez.

### Madde 2 — [Yüksek] Doğrulanmamış İşveren İlanı Başvuruya Kapatıldı

- **Durum:** Uygulandı.
- **Değiştirilen dosya:** `lib/sales/kurumsal-screening-load.ts` — `startKurumsalJobExam` içinde ilan aktiflik ve son başvuru tarihi kontrollerinden hemen sonra `job.verifiedEmployerAt == null` ise `ForbiddenError("İşveren doğrulaması bekleniyor.")` (HTTP 403) fırlatılır; dikey/criteria çözümü, mevcut başvuru okuması, `startYetkinCvSitting` ve `kurumsalJobApplication` yazımı bu kapının arkasında kalır. Aday PII'si (`cvSummary`, ad, e-posta) doğrulanmamış işverenin kokpitine düşemez.

### Madde 3 — [Yüksek/SEO] Boş Yüzeyler `noindex` + Sitemap Koşullu

- **Durum:** Uygulandı.
- **Değiştirilen dosyalar:**
  - `app/(public)/ilan/page.tsx` — statik `metadata` yerine `generateMetadata`: `listPublicOpenKurumsalJobs()` başarılı ve `0` ilan dönerse `robots: { index: false, follow: true }`; liste okunamazsa mevcut index politikası korunur.
  - `app/sitemap.ts` — `kurumsalJobSitemapEntries` içinde `rows.length === 0` ise `/ilan` girdisi sitemap'e yazılmaz; doğrulanmış açık ilan varken davranış aynı.
  - `app/(public)/career/vitrin/page.tsx` — `generateMetadata` artık `loadTalentDirectory` sonucuna bakar: `filtered` parametresi veya `directory.status !== "listed"` (boş / k-eşiği altı / unavailable) iken `robots: { index: false, follow: true }`. Filtre parametresi yok + `listed` iken `index: true, follow: true` korunur. (Sayfa ile meta aynı sorguyu iki kez çalıştırır; rapordaki O-efor notuyla kabul edilen maliyet.)

### Madde 4 — [Orta/Düşük] `/vize/[id]` Soft-404 → Gerçek 404

- **Durum:** Uygulandı — iki katmanlı.
- **Önemli bulgu:** Bu kod tabanında `notFound()` tek başına **gerçek 404 üretmez**: kök `app/loading.tsx` Suspense sınırı altında sayfa gövdesi 200 akar (ölçülmüş; `lib/sales/kurumsal-job-edge-gate.ts` ve `proxy.ts` yorumlarında belgeli). `/ilan/[slug]`'ın gerçek 404'ü de sayfada değil `proxy`'deki varlık kapısından gelir. Bu yüzden `/vize/[id]` için aynı desen uygulandı:
  - **Yeni dosya `lib/academy/public-vize-edge-gate.ts`** — `publicTalentIdFromPath` + `resolvePublicTalentEdgeVerdict`. Sayfayla aynı kayıt sırasını doğrular: sha256 → `yetkinCvSeal.certificateHash` + `academyCertificate` (certificateHash/serialKey) + deterministik akademi kanıt/yol-ustalığı çözümleyicileri + `careerVisaStamp`; sha256 olmayan → `careerVisaStamp`. Hiçbiri yoksa `"missing"` → `proxy` gövde akmadan **HTTP 404 + `x-robots-tag: noindex`** basar. DB hatasında `"unknown"` → fail-open (sayfa dürüst gövde basar; canlı kart yanlışlıkla 404'e düşmez).
  - `proxy.ts` — ilan kapısından sonra `/vize/<id>` için aynı 404 kesiti eklendi.
  - `app/(public)/vize/[id]/page.tsx` — `resolution.status === "missing"` dalı artık `notFound()` çağırır (kenar fail-open veya canlılık kenarı durumunda gövde doğruluğu için). Biçim-bozuk id'ler zaten `missingPublicSurfacePath` ile kenarda 404 alıyordu.
- **Kalan sınır (belgeli):** Damga satırı var ama canlı projeksiyonda değilse (iptal/düşmüş mühür) kapı `pass` döner, sayfa `notFound()` basar → gövde doğru, durum 200 kalır. Canlılık kontrolü Proof okuma portu maliyeti nedeniyle kenara taşınmadı; rastgele URL uzayının tamamı (hiç var olmamış id) artık gerçek 404 alır.

### Madde 5 — [Düşük] `/vize` Self-Link Düzeltmesi

- **Durum:** Uygulandı.
- **Değiştirilen dosya:** `app/(public)/vize/page.tsx` — `LinkButton href="/vize"` ("Sertifika doğrula") → `href="/career"`.

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | ✅ Temiz (exit 0) |
| `npm run lint` | ✅ Temiz (exit 0) |
| `npx vitest run tests/career tests/sales tests/kurumsal tests/kernel/soft-404-gate.test.ts tests/kernel/register-citizen.test.ts tests/copy/seo-surface.test.ts tests/ui/treatment-surface.test.ts` | ✅ 43 dosya / 318 test geçti |
| `npm run verify:api-auth -- --check` | ✅ OK — 225 route |
| `npm run verify:boundaries` | ✅ OK (yeni `lib/academy/public-vize-edge-gate.ts` → `lib/career/public-talent` import'u sınır ihlali üretmedi; tüm dokunulan Prisma delegate'leri `proof` context) |

Not: `publication-pass-gate.test.ts`'in sabit-alt-dize sözleşmesi (`sealedPublication: true, score: { gte: YETKINCV_PASS_SCORE }`) korunarak `talent-directory-load.ts` where'i tek satırda yazıldı.

---

## 3. Bilerek Sonraki Faza Bırakılanlar

- **K-anonimlik eşiği yumuşatma** (`k-anonymity.ts`, `talent-directory.ts`): k≥5 grup eşiği ve cold-start köprüsü (öneri #6) bu fazda değiştirilmedi; anayasa metni güncellemesi gerekir.
- **CV `il` dropdown'ı** (öneri #8): `careerCv.city` serbest metin → il listesi seçimi; vitrin şehir filtresinin veri kalitesi bu fazda çözülmedi.
- **Vitrin 200-kayıt sayfalama/tavanı** (öneri #9): `TALENT_DIRECTORY_TAKE_MAX=200` ve keyset pagination ertelendi.
- **İşveren doğrulama SLA'sı / self-servis VKN ön kontrolü** (öneri #7): operatör kuyruğu ve `/admin/ops` akışı değişmedi.
- **`/vize/[id]` canlılık kenarı:** var-ama-ölü damga için sayfa `notFound()` 200 akar (yukarıdaki "Kalan sınır").
- **`/vize` sayfasının sitemap statik kaydı** (`/career/vitrin` dahil `SITEMAP_STATIC_PATHS`): görev yalnız `/ilan` için koşullu sitemap istedi; vitrin statik girdisi korundu (sayfa artık boşken `noindex` bastığı için index sinyali kesildi).
