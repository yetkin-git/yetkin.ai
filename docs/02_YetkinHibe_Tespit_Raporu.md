# YetkinHibe Detay İnceleme #1 — Tespit Raporu

**Tarih:** 2026-12-22 · **Kapsam:** `/hibe`, `GrantEligibilityWidget`, `/api/tezgah/grant/*`, `/api/yetkinhibe/*`, `/panel/hibe`, `lib/yetkinhibe/*`, `lib/tezgah/grant/*`, `grant-project-report`
**Yöntem:** Salt-okunur kod incelemesi. Kod değişikliği yapılmadı. Canlı DB'ye erişim bu oturumda doğrulanamadı (Supabase MCP yanıt vermedi); katalog sayıları tohum dosyasından, çalışma zamanı davranışı kod yolundan çıkarıldı.

---

## 1. Yönetici Özeti

**Katalog sağlığı:** Tohum kataloğunda **32 çağrı** var (`GRANT_CALL_SEEDS_2027`, `lib/yetkinhibe/grant-call-seed-2027.ts:110-681`; test `tests/yetkinhibe-core/faz1-catalog.test.ts:94` da 32'yi mühürler). Tamamı tek damgayla durur: `GRANT_SEED_VERIFIED_AT = "2026-11-23T09:00:00.000Z"` (satır 11). Bugün 2026-12-22 → yaş **29 gün**, yani 30 günlük kapının (`GRANT_VERIFICATION_MAX_AGE_MS`, `grant-catalog-core.ts:27`) **içinde ama ~1 gün marjla**. Pazartesi 08:00 (İstanbul) cron'u `grant-catalog-verify` (`lib/kernel/jobs/inngest.ts:743-758`) 25 gün eşiğini aşan satırları yeniden damgalar; 21 Aralık koşusu çalıştıysa damga ~21 Aralık'a çekilmiştir. **Cron çalışmadıysa 23–24 Aralık'ta tüm katalog "doğrulanmamış" kovasına düşer** ve ücretsiz eşleşme `matches: []` / "açık çağrı eşleşmedi" üretir — fail-closed, sessiz boş değil, dürüst ama ticari olarak ölü.

**Kritik nüans:** "Doğrulama" gerçek kurum kontrolü değildir. `verifyGrantCall` (`grant-call-admin.ts:259-265`) yalnız `sourceVerifiedAt = now` yazar; resmî kaynağa gidip bakmaz. Kod bunu dürüstçe belgeler (`grant-catalog-verify.ts:16-19`: "Bu damga resmî kurum kontrolü değildir") ama kullanıcıya giden etiket "Son program listesi kontrolü" (`program-fit.ts:90`) aynı şeyi ima eder. 32 çağrının `publicationUrl`'i **tamamı null**, `poolAmountMinor` **tamamı null** — yani katalog, gerçek ilan metinlerinden çok "çağrı iskeleti + tahmini üst limit" niteliğinde.

**Dönüşüm hunisi:** Huninin iskeleti sağlam ve dürüstlük ilkeleri (fail-closed katalog, skor uydurmama, kısıt etiketi) iyi uygulanmış. Ancak hunide üç ticari sürtünme var: (a) ücretsiz sonuçtan ücretliye profil/idea taşınmıyor — kullanıcı `/panel/hibe`'de 11 alanı yeniden dolduruyor; (b) fiyat katalog satırı yoksa vitrin CTA'sız kalıyor; (c) ödeme, `details` formu dolmadan önce isteniyor.

**En kritik 5 bulgu:**

1. **[Kritik]** Tazelik damgası gerçek doğrulama değil; 32 çağrının tamamı tek elle yazılmış tohumdur ve `publicationUrl` yoktur. Ücretli "tam dosya" bu veri üzerine kuruludur — yanlış son başvuru tarihi gerçek parasal zarar yaratır. `grant-call-seed-2027.ts`, `grant-call-admin.ts:259-265`, `grant-catalog-verify.ts:62-73`.
2. **[Kritik]** Katalog tek operasyonel noktadan besleniyor: satırlar `scripts/ops-grant-call.ts` / `scripts/emit-grant-seed-sql.ts` ile elle DB'ye yazılır; otomatik seed yok. Tablo boşsa `loadYetkinhibeGrantCatalog` `GrantCatalogUnavailableError("empty")` → vitrin widget'ı 503, `generate` 503, panel "katalog okunamadı" (`grant-catalog-live.ts:35-37`, `match/route.ts:89-98`).
3. **[Yüksek]** Ücretsiz→ücretli geçişte veri taşınmıyor: widget sonucu yalnız `dossierHref` anchor'ına iner (`grant-eligibility-widget.tsx:316-323`); `idea`, `provinceCode`, `sectorCode`, `audience` `/panel/hibe`'ye parametre olarak gitmez. Panel formu `projectHref`'te `il=34`, `nace=47`, `isletme=kobi` varsayılanlarına sessizce düşer (`os-cockpit.tsx:86-103`).
4. **[Yüksek]** Fiyat yoksa huni sessizce kapanır: `priceLabel` null ise "Tam proje dosyası" bölümü CTA basmaz (`app/(public)/hibe/page.tsx:97-118`); `HibeGrantDossierBuy` da `priceLabel` yoksa `null` döner (`grant-dossier-buy.tsx:59-61`). "Satışa kapalı" dürüst ama fırsat maliyeti görünmez.
5. **[Orta]** Ücretli dosyanın "Tam Proje Başvuru Dosyası" bölümü büyük ölçüde kullanıcının kendi girdiği `details` (bütçe, iş paketleri, ekip) + kısa LLM anlatısıdır (`paid-dossier.ts`, `engine.ts:203-233, 383-424`). `requiredDocuments` kataloğu raporda **hiç basılmıyor** — "taş yerinde ağırdır" kontrolünde en somut eksik.

---

## 2. Kategori Bazlı Bulgular

### 2.1 Canlı Katalog ve 30 Günlük Tazelik Kapısı

| Öncelik | Konum/Kanıt | Sorun | Ticari Etki |
|---|---|---|---|
| Kritik | `grant-call-seed-2027.ts:11` — tek `GRANT_SEED_VERIFIED_AT`; 32 çağrının tamamı aynı damga | Çağrı bazında gerçek doğrulama yok; tüm katalog "23 Kasım katalog kontrolü"ne dayanıyor | Yanlış son tarih → kullanıcı kurumda red/ceza; iade ve güven kaybı |
| Kritik | `grant-call-admin.ts:259-265` (`verifyGrantCall` → `touchGrantCall` VERIFY) | "Doğrula" komutu kaynağa bakmadan damgayı yeniler; cron da aynısını yapar | Tazelik metriği operasyonel bir "hissettirici"dir; gerçek bayatlık görünmez |
| Yüksek | `grant-call-seed-2027.ts` — `publicationUrl: null` tüm satırlarda (örn. satır 131, 153, 174…) | İlan bağlantısı yok; kullanıcı "Resmî ilan" linki olarak sadece kurum ana sayfasını görür | Dönüşümde güven kırılması; "hangi çağrı?" sorusu cevapsız |
| Yüksek | `grant-catalog-verify.ts` + `inngest.ts:746` — cron Pazartesi 08:00 | Sonraki kritik tarih ~23 Aralık: cron atlanırsa (deploy/inngest kesintisi) tüm katalog 30 günü aşar | O gün `/hibe` eşleşmesi toplu `unverified`'a düşer; huni durur |
| Orta | `match-grant-programs-for-brief.ts:334-371` | Bayat/kapalı çağrılar `unverified`/`closed` kovalarına ayrılır — iyi; ama widget (`public-eligibility.ts:226-238`) yalnız `eligible` içinden `best` seçer, `unverified`'ı kullanıcıya hiç göstermez | Kullanıcı "eşleşmedi" görürken aslında "doğrulanmamış eşleşme" vardı — kaçan fırsat görünmez |
| Düşük | `grant-catalog-core.ts:242-251` — durum saatten hesaplanır | `CLOSED` satırlar `isPublished` kalsa da eşleşmez; temizlik cron'da yalnız log'lanır (`closedWarnings`), otomatik unpublish yok | Katalog şişkinliği; admin listesi kirli olabilir |

**Örnek profil simülasyonu (koddan):** `mevcut_kobi` + İstanbul(34) + NACE 47 + ihracat yok + Ar-Ge yok → uygun adaylar büyük ölçüde İŞKUR çağrılarıdır (`iskur-isbasi-2027`, `iskur-engelli-istihdam-2027`, `iskur-toplum-yararina-2027` — NACE/bölge kısıtsız). Yani eşleşme motoru çalışır; sonuç "3 İŞKUR çağrısı + tavan 120.000 TL" gibi mütevazı bir liste olur. `matches: []` ancak tüm katalog bayatlar veya profil çok dar filtrelenirse (örn. Ar-Ge'siz KOBİ'ye TÜBİTAK 1507 `requiresRdActivity` ile elenir — doğru davranış).

### 2.2 Ücretsiz Tarama → Ücretli Dosya Hunisi (CRO)

**Adım adım akış (kanıtlı):**

1. `/hibe` veya ana sayfa → `GrantEligibilityWidget` (ana sayfada `dynamic()` ile ertelenmiş, `app/(public)/page.tsx:39-42,485`; `/hibe`'de statik import, `page.tsx:96`).
2. Form: iş fikri (SmartTextarea, max 600) + sektör + il + ölçek + çalışan + yaş → `POST /api/tezgah/grant/match` (`grant-eligibility-widget.tsx:72-86`).
3. Rota: `auth = "public"`, `HTTP_RATE_LIMITS.llmIp` IP limiti, zod `strictObject`, `idea` min 12 char (`app/api/tezgah/grant/match/route.ts:22-60`). Motor `matchPublicGrantEligibility` → `matchGrantProgramsForBrief` + `rankGrantProgramFits`.
4. Sonuç kartı: "Geçen Kısıt: X / Y" etiketi, kısıt etiketleri, program adı, "Program üst limiti: …", son başvuru etiketi, katalog kontrol tarihi, resmî ilan linki (`grant-eligibility-widget.tsx:260-325`). **Yüzde yalnız ≥2 kısıtlı kriterde basılır; tek kısıtta dürüstçe `null`** (`public-eligibility.ts:240-247`) — iyi.
5. CTA "Ücretli proje dosyası seçeneklerini gör" → `#hibe-proje-dosyasi` anchor → fiyat `PriceCatalogEntry`'den (`hibe/dossier` birincil, `tezgah/grant-dossier` yedek — `paid-lane.ts:220-248`).
6. Kayıt/giriş → `/panel/hibe?sekme=proje` → `HibeOsCockpit` → analiz sekmesinde 11 alanlık GET formu → `loadHibeCockpit` → program listesi + `HibeGrantDossierBuy` (PayTR iframe veya cüzdan, `grant-dossier-buy.tsx:24-57`).
7. Ödeme sonrası `POST /api/tezgah/grant/dossier` (`Idempotency-Key` + `PaidCommandReservation` + cüzdan DEBIT, `paid-dossier.ts:53-237`) → `details` formu zorunlu → DOCX/PDF/MD.

**Sürtünme / terk noktaları:**

- **[Yüksek] Veri kopukluğu:** Adım 4→6 arasında hiçbir bağlam taşınmaz. Widget'taki `idea`, il, sektör, ölçek `/panel/hibe` URL'sine yazılmaz; kullanıcı "Proje Dosyası" sekmesinde formu baştan doldurur. `projectHref`'in `il=34/nace=47` varsayılanları (`os-cockpit.tsx:93-94`) yanlış ili sessizce İstanbul sayar.
- **[Yüksek] Fiyat görünürlüğü koşullu:** `honesty === "live"` değilse fiyat bölümü CTA'sız metin kalır; JSON-LD `Offer` da basılmaz (`page.tsx:50-68`). Dürüst ama huninin "para" adımı görünmez.
- **[Orta] Çift eşleşme motoru:** Anonim widget `matchPublicGrantEligibility` (NACE+il+odak tahmini, `public-eligibility.ts:115-128` — odak idea metninden regex'le tahmin edilir), panel `matchGrantProgramsForBrief` (tam brief, yatırım odağı kullanıcı beyanı). Aynı kullanıcı iki farklı sonuç görebilir; widget "yakın program" derken panelde o program `unverified`'a düşebilir.
- **[Orta] Ücretsiz alternatif mevcut ama kopuk:** `/api/tezgah/grant/generate` günlük kota ile ücretsiz rapor üretir (`engine.ts:143-492`, `quotaMode:"daily"`); ücretli dossier `prepaid`. `/panel/hibe`'de ikisinin sunumu `project-desk.tsx` üzerinden — vitrin sayfası ise yalnız ücretliyi anlatır; "ücretsiz ön taslak" vaadi panelde kalır, `/hibe`'de görünmez.
- **[Düşük] Kayıt noktası iyi yerde:** Widget kayıt istemiyor (doğru CRO); kayıt ilk ödeme/üretim adımında. Ancak `/hibe`'deki "Tam proje dosyası" bölümü fiyat varken register/login CTA basar — huni sayfa içi anchor yerine direkt panele de gidebilirdi.

**İştah kabartıcı değer değerlendirmesi:** Sonuç kartı "Program üst limiti: X TL" + "Son başvuru: … · N gün" + "Geçen Kısıt" verir — yeterli derecede somut. Eksik olan: **kaç uygun çağrı bulunduğu** (`matched.eligible.length` yerine yalnız `openCallCount` = tüm açık+fresh çağrı sayısı, `public-eligibility.ts:184-186`). Kullanıcı "3 program uyuyor" gibi bir sayı görmez; tek `programLabel` (en iyi) gösterilir. `unverified`/`closed` listeleri de gösterilmez.

### 2.3 Çıktı Kalitesi ve "Taş Yerinde Ağırdır"

**`grant-project-report` gerçek çıktısı** (`components/tezgah/grant-project-report.tsx`, `lib/tezgah/grant/render.ts`):

- **Var olan bölümler:** Uygun programlar (kaynak, URL, havuz/üst limit/oran etiketleri, kriter listesi), kapalı liste, doğrulanmamış liste, amaç-gerekçe, pazar analizi, iş planı tablosu, yatırım kalemleri, risk, + ücretli dosyada: hedef program, proje özeti, iş paketleri takvimi (+adam-ay), bütçe tablosu (+toplam+gerekçe), ekip yetkinlik matrisi, ticarileşme planı, kurum şablonu atıfları, mevzuat izi (`legislation-trace.ts`). DOCX/PDF/MD indirme + kopyalama.
- **Kalite uyarıları:**
  - `[Yüksek]` **`requiredDocuments` hiç basılmıyor.** Katalog her çağrıda belge listesi tutar (`grant-catalog-core.ts:195`, seed `DOCS = ["Proje başvuru formu","İmza sirküleri"]`) ama `GrantEligibleProgram`/rapor tipine taşınmıyor (`engine.ts:95-134`). Kullanıcının asıl sorusu "neyi hazırlayacağım" cevapsız.
  - `[Orta]` **Son başvuru tarihi raporda görünmüyor.** `remainingDays` `GrantEligibleProgram`'da var (`types.ts` üzerinden) ama rapor görünümü basmıyor; yalnız widget'ta `deadlineLabel` var. Ücretli dosyada en kritik alan eksik.
  - `[Orta]` Kriter listesi `unconstrained` satırları da "Geçti" diye basar (`grant-project-report.tsx:94-100` — tüm criteria `passed` döner, etiket "Sektör kısıtı yok" gibi olur). Kozmetik ama "her şey Geçti" hissi verir.
  - `[Orta]` Ücretli dosyanın ek bölümleri kullanıcının kendi `details` girdisidir (bütçe kalemleri, iş paketleri, ekip) + LLM'in 6 kısa anlatısı (`prompts.ts:10-20` — tutar/oran yazması yasak). Yani "tam dosya" = şablon montajı + kullanıcının rakamları. Fiyat/ değer algısı buna göre yönetilmeli.
  - `[Düşük]` `madde` atıfları `specificationText` olan çağrılarda çalışır; kaç seed'de şartname var `grant-specification-seeds.ts`'e bağlı — kapsama oranı ayrıca sayılmalı.
- **İç link senkronizasyonu:**
  - `/sozluk/kosgeb`, `/sozluk/tubitak`, `/sozluk/teydeb`, `/sozlek/kobigel`, `/sozluk/turquality` → `toolHref: "/tezgah?tool=grant"` (`lib/copy/glossary.ts:158,170,181,192`). Yani sözlük CTA'ları **eski Tezgâh grant aracına** gider, `/hibe` vitrinine değil.
  - `/rehber/*` hibe rehberleri → `buildCitizenRegisterHref("/panel/hibe")` (`lib/copy/guides.ts:111-113, 492-494`) — kayıt-duvarlı panele.
  - Sonuç: üç farklı giriş noktası (anonim `/hibe` widget, Tezgâh `?tool=grant`, kayıtlı `/panel/hibe`) aynı motoru kullanıyor ama kullanıcı yolculuğu parçalı. `[Orta]` — sözlükten gelen SEO trafiği vitrin sayfasını bypass ediyor.
- **Ölü kod / karmaşıklık:**
  - `[Düşük]` `YETKINHIBE_COPY.match.*` ve `YETKINHIBE_COPY.gap.*` hiçbir yerde kullanılmıyor (grep: 0 çağıran; `copy.ts:5-13` bunu "F3b/F4/F6 aşaması" diye belgeliyor — bilinçli ama ölü).
  - `[Orta]` `POST /api/yetkinhibe/grant/match` (session, `grant/match/route.ts`) hiçbir UI tarafından çağrılmıyor — yalnız testler (`tests/yetkinhibe-core/grant-match-route.test.ts`). Ya mobil/dış sözleşme için saklanıyor ya da yetim endpoint.
  - `[Düşük]` İki paralel eşleştirme yolu (`/api/tezgah/grant/match` ↔ `/api/yetkinhibe/grant/match`) benzer işi iki motorla yapıyor; bakım maliyeti.

### 2.4 Teknik Sağlık, Güvenlik ve SEO

| Alan | Durum | Kanıt |
|---|---|---|
| Auth | Sağlam | `route-auth-map.ts:223-230`: tezgah match/generate `public`, dossier `session`, yetkinhibe profile/clients/applications/dossier-export `session` |
| Rate limit | Sağlam | `llmIp` (anonim match), `yetkinhibeMatchUser`/`yetkinhibeExportUser` (kullanıcı), generate'de `guardTezgahGenerateRate` + LLM içi 8/dk (`engine.ts:356-361`) |
| İdempotency | Sağlam | `requireRailV1IdempotencyKey` + `PaidCommandReservation` + `requestHash` çakışma kontrolü (`paid-dossier.ts:76-103`) |
| Hata yönetimi | Sağlam | Katalog yok → 503 + log (`catalog/route.ts:31-40`); boş/eksik alan → 400; yetersiz bakiye → 402; kota → 429; LLM/parse fail → kota iadesi (`engine.ts:269-290, 371-379`) |
| Ödeme hatası | Sağlam | PayTR iframe akışı + cüzdan alternatifi; `InsufficientBalance` → 402 (`paid-dossier.ts:192-201`) |
| Boş profil | Sağlam | Widget zorunlu alan kontrolü (`grant-eligibility-widget.tsx:63-67`); `briefClosed` tam doğrulama (`match-grant-programs-for-brief.ts:104-120`); brief bozuksa `EMPTY_MATCH` |
| Sahiplik | Sağlam | Dossier export 404 (başkasının dosyası sızmaz), id format regex (`dossier/[id]/export/route.ts:53-58`) |
| SEO `/hibe` | İyi | `PAGE_SEO.hibe` title/description/keywords (`seo.ts:162-174`), H1 PageHeader, FAQ JSON-LD (2 soru), `Product/Offer` yalnız canlı fiyatla, `robots: index,follow` |
| SEO riskleri | Orta/Düşük | Meta description "Ücretsiz uygunluk **skoru**" der ama widget skoru bilinçli basmaz (`public-eligibility.ts:244-247`) — vaat/gerçek uyuşmazlığı. `PUBLIC_GRANT_PROGRAM_LIST` 5 aile sayar; katalog 9 kaynak/32 çağrı içerir (`grant-programs.ts:4-13`) — mütevazı ama güncel değil. `keywords`'te "kosgeb hibe başvuru adımları" hem `pricing` hem `hibe`'de tekrar (zararsız). |
| Sen-voice | İyi | "sen" dili tutarlı; "Nihai kararı kurum verir" tarzı dürüstlük disclaimers'ı her yüzeyde var |

---

## 3. İlk 5 Müşteriyi Kazandıracak Somut Geliştirme Önerileri

Sıralama: **Efor × Etki** (etki önce).

1. **[Efor: Düşük · Etki: Kritik] Fiyat yokken huniyi kapatma — "liste açılınca haber ver" + vitrine bekleme listesi/CTA.** `hibe/page.tsx:97-118` ve `grant-dossier-buy.tsx:59-61`. Fiyat satırı eksikken sayfa "şu an fiyat gösterilemiyor" deyip çıkıyor; en azından "Fiyat listesi açıldığında ilk sen haberdar ol" email/WhatsApp capture veya `/iletisim` CTA'sı ekle. Operasyonel olarak `hibe/dossier` PriceCatalogEntry satırının aktif olduğunu yayın kontrol listesine bağla (`HIBE_DOSSIER_CATALOG_KEYS`, `paid-lane.ts:245-248`).

2. **[Efor: Orta · Etki: Kritik] Widget sonucunu panele taşı.** Sonuç kartındaki `programLabel`/`deadlineLabel`/`officialInfoUrl` + form girdilerini `sessionStorage` veya `/panel/hibe?sekme=proje&...` query'sine yaz; `projectHref`'in `il=34/nace=47` sessiz varsayılanlarını kaldır (`os-cockpit.tsx:86-103`). Kullanıcı eşleşmeyi gördükten sonra aynı profille devam etmeli — huni bugünkü en büyük kopukluk burada.

3. **[Efor: Orta · Etki: Yüksek] Katalog tazeliğini "gerçek" yap ya da etiketini düşür.** İki seçenek: (a) `verifyGrantCall`'u gerçek bir "ilan kontrolü" akışına bağla (en azından `publicationUrl` zorunluluğu + manuel onay işaretçisi) ve arayüz etiketini "Son katalog kontrolü"nden daha mütevazı tut — kod yorumu zaten dürüst (`grant-catalog-verify.ts:16-19`), etiket de öyle olsun; (b) acil olarak cron'un gerçekten koştuğunu doğrula (Inngest dashboard/`VERIFY_SWEEP` log event'i) çünkü 23–24 Aralık'ta toplu bayatlama riski var. Müşteri güveni "son başvuru tarihi"nin doğruluğuna bağlı.

4. **[Efor: Düşük-Orta · Etki: Yüksek] Ücretsiz sonuçta "kaç program uyuyor" + en yakın 2-3 çağrıyı göster.** `matchPublicGrantEligibility` zaten `matched.eligible` dizisine sahip ama yalnız `best`'i döndürüyor (`public-eligibility.ts:226-255`). `eligibleCount` + ilk 2 `title/sourceLabel/deadline` eklemek tek satır DTO genişletmesi; iştah kabartıcı değer "tek program"dan "3 çağrı + toplam tavan"a çıkar. Maliyet: tip + widget render.

5. **[Efor: Orta · Etki: Yüksek] Rapor çıktısına `requiredDocuments` + son başvuru ekle.** `GrantEligibleProgram`'a `requiredDocuments` ve `applicationDeadline`/`remainingDays` taşı (`engine.ts:95-134`), `grant-project-report.tsx` uygun program bölümüne iki satır bas. "Taş yerinde ağırdır" açısından en görünür eksik; ayrıca `/sozluk/kosgeb` vb. sözlük CTA'larını `/tezgah?tool=grant` yerine `/hibe`'ye (veya en azından tutarlı bir huni hedefine) yönlendir — SEO trafiği şu an vitrin sayfasını bypass ediyor (`glossary.ts:152-199`).

---

## Ek: Doğrulanamayanlar (dürüstlük notu)

- **Canlı DB durumu:** Bu oturumda Supabase MCP yanıt vermedi; `yetkinhibe_grant_calls` tablosunda kaç satırın `isPublished`/`sourceVerifiedAt` ne olduğu **doğrulanamadı**. Rapor, tohum dosyası (32 çağrı, tek damga) ve kod yoluna dayanır. `scripts/ops-grant-call.ts seed` çalıştırılmadıysa katalog `empty` → tüm hibe yüzeyleri 503'tür; bu, ilk kontrol edilmesi gereken operasyonel sorudur.
- **Fiyat tutarı:** `PriceCatalogEntry` DB'den okunur; tutar bu incelemede görülemedi. `/hibe`'nin fiyat gösterip göstermediği canlıda doğrulanmalı.
- **Cron çalışırlığı:** `grant-catalog-verify` Inngest'te tanımlı (`inngest.ts:743-758`) ama koştuğuna dair kanıt yok; `VERIFY_SWEEP` log event'inin varlığı kontrol edilmeli.
