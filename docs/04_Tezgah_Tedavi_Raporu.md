# 04 — Tezgâh Tedavi Raporu

**Referans:** `docs/04_Tezgah_Tespit_Raporu.md`
**Tarih:** 2026-12-22
**Kapsam:** Tespit raporundaki 5 madde; `workbench.tsx` modülerleştirme refactor'u bu fazda yapılmadı.

---

## 1. Tedavi Özeti

### Madde 1 — [Kritik] Üç yüzeyde önizleme filigranı ve mesajı eşitlendi ✅

- **Durum:** Tamamlandı.
- **Değiştirilen dosyalar:**
  - `lib/tezgah/template-preview.ts`
  - `lib/tezgah/catalog.ts`
  - `components/tezgah/dukkan-preview.tsx`
- **Uygulanan çözüm:**
  - `DukkanPreview`'deki `stripTemplatePreviewMark(previewHtml)` kaldırıldı; iframe artık işaretli `previewHtml`'i gösteriyor (tel/mailto/hash rewrite'ları korundu). Böylece Dükkan, Mobil (`mobil-preview.tsx` zaten işaretliyi basıyordu) ve Sitelerim taslak kartı (`hosted-sites-panel.tsx` `draft.shop.previewHtml`) üçünde de aynı filigran görünür.
  - `TEMPLATE_PREVIEW_MARK_TEXT` → `"ÖNİZLEME — Tam siteyi gösterir; temiz HTML, ZIP ve rehber paketi indirmek üretim hakkı ister"`.
  - `TEZGAH_TEMPLATE_DOWNLOAD_NOTE` → `"Önizleme tam siteyi gösterir; temiz HTML, ZIP ve rehber paketi indirmek üretim hakkı ister."` — vaat artık gerçek kapıyla (temiz HTML/ZIP/rehber indirme) örtüşüyor.
  - `stripTemplatePreviewMark` regex'i yeniden yazıldı: açılış `<div>`'i attribute sırasından bağımsız bulan, sonra iç içe `<div>` sayarak eşleşen `</div>`'e kadar silen tarayıcıya çevrildi; kapanış yoksa en azından şerit etiketini temizler. Yayın yolu (`dukkanDraftPublishableHtml`) bu fonksiyonu kullanmaya devam eder — canlı siteye filigran sızmaz.

### Madde 2 — [Yüksek] Misafir çıktıları `localStorage` ile dayanıklı ✅

- **Durum:** Tamamlandı.
- **Değiştirilen dosyalar:**
  - `lib/tezgah/guest-local.ts`
  - `components/tezgah/workbench.tsx`
- **Uygulanan çözüm:**
  - `tezgah:guest-outputs` artık `localStorage` birincil, `sessionStorage` yedek (`outputsBoxes()`). Okuma localStorage → sessionStorage göç sırasıyla çalışır; yazma ilk müsait depoya yapılır ve localStorage'a yazıldıysa eski oturum kopyası temizlenir. `clearGuestOutputs` iki depoyu da temizler. Form taslakları (`tezgah:draft:*`) bilinçli olarak `sessionStorage`'da bırakıldı.
  - `MAX_GUEST_OUTPUTS = 6` dışa aktarıldı. Sınır doluyken (veya dolmaya yakınken, ≥6) `workbench.tsx`'te `guestLimitNote` state'i ile şu uyarı gösterilir: *"Son 6 çıktı saklanır; yenisini üretirsen en eskisi düşer, kaybetmemek için hesabına kaydet."* Misafir listesi yüklenirken, çıktı kaydedilirken ve claim sonrası kalan yerel çıktılarda hesaplanır.

### Madde 3 — [Yüksek] `output-portfolio.tsx` ağır builder importları tembel ✅

- **Durum:** Tamamlandı.
- **Değiştirilen dosya:** `components/tezgah/output-portfolio.tsx`
- **Uygulanan çözüm:**
  - Statik importlar kaldırıldı: `pazaryeri/document`, `proposal/document`, `reklam/document`, `tetkik/document`, `pro/studio-photo`, `pro/saas-builder`, `pro/technical-drawing-export`.
  - `downloadArchive` içindeki tüm DOCX/PDF/ZIP üreticileri (`buildPazaryeriDocx/PdfFromCsv`, `buildProposalDocx/Pdf`, `buildReklamDocx/Pdf`, `buildTetkikPdf`, `buildStudioPhotoZip`, `archiveToSaasZip`, `archiveToTechnicalDrawingPack`, `buildTechnicalDrawingPdf`) ilgili dalda `await import(...)` ile yükleniyor; hata durumunda `"İndirme paketi üretilemedi."` notu düşülüyor.
  - Render yolunda gereken parçalar (SaaS/SVG/stüdyo markdown/tetkik düz metin) artık `hydrateOpenedArchive` ile arşiv açıldığında tembel çözülüyor; yüklenirken `"Önizleme yükleniyor…"` gösterilir, çözülemezse eski davranışa (ham içerik) düşer. `parseTetkikArchive`, `parseSealedReklamMarkdown`, CSV builder'ları ve `pro/technical-drawing` sabitleri hafif oldukları için statik bırakıldı.

### Madde 4 — [Orta] claim-guest idempotency + form debounce ✅

- **Durum:** Tamamlandı.
- **Değiştirilen dosyalar:**
  - `app/api/tezgah/claim-guest/route.ts`
  - `components/tezgah/workbench.tsx`
- **Uygulanan çözüm:**
  - Route, kullanıcının son 60 `tezgahOutput` kaydını çekip `toolKey|title|inputSummary|outputContent` üzerinden SHA-256 parmak izi çıkarıyor (`claimFingerprint`). Gelen satır son kayıtlarla veya aynı batch içinde daha önce yazılanlarla aynıysa atlanıyor (`skippedDuplicates`). Tamamı mükerrer ise `claimed: 0` ile 200 döner — istemci yerel listeyi yine temizler, sonsuz retry oluşmaz. DB okunamazsa dedupe fail-open çalışır (eski davranış).
  - `values → writeTezgahDraft` effect'ine 400 ms debounce eklendi; her tuş vuruşunda `sessionStorage` stringify maliyeti önlendi, cleanup ile eski timer iptal ediliyor.

### Madde 5 — [Orta] `/tezgah/sitelerim` CTA beklenti metni ✅

- **Durum:** Tamamlandı.
- **Değiştirilen dosyalar:**
  - `components/tezgah/dukkan-preview.tsx` (`data-dukkan-publish-hint`)
  - `components/tezgah/mobil-preview.tsx` (`data-mobil-publish-hint`)
- **Uygulanan çözüm:** "Sitelerime Ekle ve Yayına Hazırla" CTA'sının altına eklendi: *"Ücretsiz hesap aç — taslağın korunur, yayın paketini sonra seçersin."*

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | ✅ Temiz (exit 0) |
| `npm run lint` | ✅ Temiz (exit 0) |
| `npx vitest run tests/tezgah` | ✅ 49 dosya / 353 test geçti |
| `npm run verify:api-auth -- --check` | ✅ OK — 225 route |

---

## 3. Bilerek Sonraki Faza Bırakılanlar

- **`workbench.tsx` modülerleştirme refactor'u** — görev kuralı gereği bu fazda yapılmadı; dosya tek parça kaldı.
- **Claim mail yeniden gönderme endpoint'i** — dedupe ile mükerrer arşiv satırı önlendi ancak misafir claim mail'inin yetkili yeniden gönderimi ayrı iş kalemi olarak duruyor.
- **`previewHtml`'in kırpılmış sürümle gönderilmesi** — tespit raporundaki "en temiz çözüm" alternatifi (tam HTML'in preview'da gitmesi) bu fazda uygulanmadı; bunun yerine metinler gerçeğe uyduruldu ve üç yüzey tutarlı hâle getirildi. Ücretli seviye farkının yalnız UI vaadiyle korunması kabul edilen risk olarak kalıyor.
- **`pro/*` modüllerinin fiziksel bölünmesi** — tembel yükleme `await import()` sınırında çalışıyor; `studio-photo`/`saas-builder`/`technical-drawing-export` tek dosya olduğundan parse yardımcıları da aynı chunk'ı paylaşır. Daha ince ayrım istenirse arşiv-parse katmanının ayrı modüllere taşınması gerekir.
