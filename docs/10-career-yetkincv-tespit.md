# 10. YetkinCV & Kariyer Stüdyosu — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** `/career` (oturumlu oda), `/career/vitrin` (kamu Yetenek Vitrini), `/vize/[hash]` (mühür doğrulama + yayın tahsilatı), `components/career/**`, `lib/career/**`, `app/api/career/**`, Tezgâh köprüleri (`TEZGAH_SEAL_*`, `PortfolioAddButton`).  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`, `tests/`). Tedavi bu dosyada uygulanmaz.

---

## 0. Ürün kimliği ve yüzey sınırı

| Sabit | Kanıt |
|---|---|
| Modül | `MODULE_ID = "career"` — `lib/career/index.ts` 1 |
| Mutlu yol | `CAREER_HAPPY_PATH = ["proof", "visa-stamp", "portfolio"]` — `index.ts` 4 |
| Ana oda | `app/career/page.tsx` (oturum yoksa `PublicCareerPanel`, varsa `SignedInCareerPage`) |
| Kamu vitrin | `app/(public)/career/vitrin/page.tsx` — yol `TALENT_DIRECTORY_PATH = "/career/vitrin"` (`talent-directory.ts` 18) |
| Kamu kart / doğrulama | `/vize/[hash]` — `yetkinCvVerifyPath` (`yetkincv.ts` 417–422); alias `/p/[id]` (`public-talent.ts` 7–9) |
| SEO | `PAGE_SEO.career` — `lib/copy/seo.ts` 102–107 |
| SEN kopya | `CAREER_SEN` — `lib/copy/sen-voice/career.ts` |
| Katalog birimi | `career` / `yetkincv-exam` — **sınav ücretsiz; tutar kamu yayını** (`catalog-write.ts` 207–223; `yetkincv-publication.ts` 10–31) |

`app/(public)/career/**` altında **yalnız** `vitrin/page.tsx` vardır. Ana Kariyer Stüdyosu kamu grupta değil; `app/career/` oturum kapısına göre iki yüz çizer.

---

## 1. Kariyer Stüdyosu mimari haritası

### 1.1 `/career` bölüm envanteri (oturumlu)

`SignedInCareerPage` — `app/career/page.tsx` 206–298. Sıra (ekranda yukarıdan aşağı):

| # | Bölüm | Bileşen | İş |
|---|---|---|---|
| 1 | Başlık + CTA şeridi | `PageHeader` | `CAREER_SEN`: kamu kartı, Uzmanlık Portföyü, Tezgâh, Freelancer panosu |
| 2 | 4 adımlı yol | `CareerPathBar` | Uzmanlık → Test 70+ → Kart yayınla → İlana başvur (`career-path-bar.tsx` 1–6; `done` 237–243) |
| 3 | YetkinCV istasyonu | `YetkinCvStation` `#yetkincv` | CV özeti + 8 soruluk vaka; `fromOutput` prefill |
| 4 | Liyakat / rozet özeti | `MeritSealBand` | Akademi + mühür damgaları; vitrin CTA |
| 5 | İlan eşlemesi | `CareerJobMatchPanel` | Kurumsal açık ilan × YetkinCV alt beceri (ATS değil) |
| 6 | Başvuru durumları | `ApplicationStatusCards` | Boşsa **hiç basılmaz** (11–13) |
| 7 | Mülakat davetleri | `InterviewInvitePanel` | Boşsa **hiç basılmaz** (59–61) |
| 8 | CV stüdyosu | `CareerCvEditor` | Ad, başlık, şehir, özet, etiketler; PDF/DOCX |
| 9 | Tezgâh kanıtları | `TezgahProofList` | Yalnız `tezgahProofs.length > 0` (260–264) |
| 10 | Çalışma odası | `CareerDeskBoard` | E-ticaret görev paketleri |
| 11 | AI kariyer koçu | `AiCareerStudio` `#kariyer-kocu` | LLM CV/SWOT/diyalog |
| 12 | SWOT + 30/60/90 | `SwotRoadmapCard` | Deterministik; model yok (`swot/route.ts` 13) |
| 13 | Dikey köprüler | `CareerContextualBridges` | `?kaynak=` döngü koruması (77–85) |
| 14 | KVKK | `CareerPrivacyPanel` | `DELETE /api/career/privacy` |
| 15 | Paylaşım rehberi | `SealShareGuides` | Akademi damgası varsa LinkedIn/CV bağ |
| 16 | 30 günlük plan | `ActionPlanPanel` | Akademi + damga + mağaza sinyali |
| 17 | Dipnot + FAQ | `LandingFaq` | `CAREER_LANDING_FAQ` (3 madde) |

**Yok (vaat / piyasa beklentisi ↔ kod):**

- CV dosyası yükleme (PDF/DOCX parse) — yalnızca yapıştırma (`YetkinCvStation` 194–205; `CareerCvEditor` 86–126).
- ATS skoru / anahtar kelime eşlemesi — `lib/career` içinde ATS dizgesi **yok**. “Skor” = sınav yüzdesi veya kurumsal `weightedScreeningScore` (`job-matcher.ts` 1–8).
- `/career` üzerinde yayın satın alma CTA — `YetkinCvPublicationCta` **yalnız** `app/(public)/vize/[id]/page.tsx` 223–229.

### 1.2 Oturumsuz yüz (`PublicCareerPanel`)

`page.tsx` 71–73: `getSession()` boşsa tam oda açılmaz.

`public-career-panel.tsx` 15–61:

- Hero: doğrula `/vize`, `#yetkincv`, `/login`.
- Yol şeridi **hepsi false** (40).
- `YetkinCvStation signedIn={false}`: form görünür; başlat `/login?next=/career` (223–225).
- Boş 30 günlük plan (`EMPTY_CAREER_ACTION_LIVE`).
- Örnek mühür kartı (`data-sample-certificate`) — “doğrulama sayfası bu kartı geçerli saymaz” (`career.ts` 82–89).
- Koç, CV editörü, ilan eşlemesi, vitrin CTA, ödeme **yok**.

### 1.3 `/career/vitrin`

Kamu dizin: dikey × il filtresi; k-anonimlik `TALENT_DIRECTORY_K_MIN = 5` (`k-anonymity.ts` 7–8). FAQ: “70 ve üzeri puan rozet üretir. Vitrinde görünmek için yayın ücreti ve aynı grupta en az 5 yayınlanmış profil gerekir” (`vitrin/page.tsx` 30–35). İletişim karttan değil kamu kartından (`talent-contact-form` / `POST /api/career/contact`).

### 1.4 API yüzeyi ve auth

`lib/kernel/security/route-auth-map.ts` 60–74:

| Rota | Auth | Not |
|---|---|---|
| `POST /api/career/coach` | session | LLM; günlük 20 (`HTTP_RATE_LIMITS.careerCoachUser` 38) |
| `POST /api/career/contact` | session | İşveren mesajı; IP 8/10 dk (`careerContactIp` 42) |
| `GET/PUT /api/career/cv` | session | Yapılandırılmış CV |
| `GET /api/career/cv/export` | session | PDF/DOCX |
| `POST /api/career/desk` | session | Görev teslimi |
| `POST /api/career/hibe-proof` | session | Hibe → damga |
| `GET/POST /api/career/interview` | session | Davet yanıtı |
| `GET/POST /api/career/portfolio` | session | Tezgâh bağlama + `bodyPublic` |
| `DELETE /api/career/privacy` | session | KVKK silme |
| `GET /api/career/pulse` | session | Rozet/portföy sayacı |
| `GET /api/career/swot` | session | Model yok |
| `GET /api/career/verify/[hash]` | **public** | HMAC/hash |
| `GET /api/career/visas` | session | Damga listesi |
| `POST /api/career/yetkincv` | session | start/submit; **ücret yok** (`yetkincv/route.ts` 14) |
| `POST /api/career/yetkincv/purchase` | session | PayTR yayın |

Burst: `careerUser` 40 / 10 dk (http-rate-limit 40). Koç ayrıca `llmUser` 12/10 dk (coach `route.ts` 31).

### 1.5 Ziyaretçi / üye / Pro / kredi sınırı

Kariyer dikeyi **Tezgâh lite/Pro kredisini kullanmaz**. Kota sözlüğü ayrıdır.

| Katman | Ücretsiz mi? | Kim? | Tavan |
|---|---|---|---|
| Sayfa okuma | Evet | Misafir | `PublicCareerPanel` |
| Vaka sınavı | Evet | **Oturum zorunlu** | Dikey başına 30 günde 3 (`YETKINCV_MAX_ATTEMPTS` `yetkincv.ts` 47–49; store 152–172) |
| Sınav süresi | — | Oturum | 45 dk (`YETKINCV_SITTING_MS` 42) |
| SHA-256 mühür | Evet | 70+ | `sealYetkinCvSitting` + `issueYetkinCvBadge` |
| SWOT / 30/60/90 | Evet | Oturum | Deterministik |
| CV kaydet / PDF-DOCX | Evet | Oturum | Export rate = careerUser |
| Kariyer koçu | Evet (LLM maliyeti platformda) | Oturum | 20 istek/gün + fallback şablon |
| Kamu kart + vitrin | **Tek seferlik katalog tutarı** | Oturum + 70+ + PayTR CLEARED | `isPublicSealVisible` (`yetkincv.ts` 36–38) |
| Tezgâh Pro | Bu dikeyde **yok** | — | Yayın Pro’ya bağlı değil |

Dürüstlük metni: “Sınav, puan, SWOT ve 30/60/90 planı ücretsizdir… Para puanı değil yayını satın alır” (`yetkincv-publication.ts` 13–23; purchase `route.ts` 23–31). Baraj altı satın alma 422 (purchase 62–68). Zaten yayınlıysa 409 (70–76). Tutar istekten okunmaz; `career/yetkincv-exam` kataloğu.

Fiyat vitrini: `public-vitrine.ts` 345–376 — kart `honesty: "live"`; `priceLabel` yayın tutarı veya “ücretsiz değerlendirme”. Birim adı `yetkincv-exam` **yanıltıcıdır** (sınav değil yayın) — `catalog-write.ts` 223 açıkça yayın ücreti der.

---

## 2. UX, form akışı ve çıktı kalitesi

### 2.1 İlk karşılaşma — ikna ve sürtünme

**Misafir.** Hero başlığı `"Kariyer"` / lead “YetkinCV, rozet ve açık ilanlar” (`career.ts` 77–79; `public-career-panel` 21–24). Birincil aksiyon **sertifika doğrula** (`/vize`), ikincil test, üçüncül giriş. Ürün vaadi (AI CV stüdyosu, ATS, işe yerleşme) **yok**. Koç notu “giriş yapınca açılır” (39) — koç ekranın altında bile değil; misafir görmez.

Sürtünme: test için giriş (`yetkincv-station` 209–225). Rehber “≈ 10 dk” der (`workflows.ts` 300–307); runtime 45 dk + 8 soru — **vaat sapması**.

**Üye.** Aynı zayıf H1 (`CAREER_SEN.title` = `"Kariyer"`, 7–9). İstasyon en üstte; iyi. Ama hemen ardından rozet, ilan, başvuru, davet, CV editörü, Tezgâh listesi, e-ticaret görev odası, **sonra** koç. Mutlu yol “CV yaz → analiz et → mühürle” değil; “sınav → kurumsal ilan → (varsa) başvuru → form CV → koç”.

`CareerPathBar` adım 3 “Kartını Yayınla” `yetkinCard?.published` ile dolar (`page.tsx` 241) ama yayın düğmesi bu sayfada yok — aday “yayınla”yı vitrin veya `/vize`’de arar.

### 2.2 CV analizi / yeniden yazım — modeller ve kalkanlar

**Sınav hattı AI kullanmaz.** Puan `gradeAcademyExam` + yerel `gradeYetkinCvExam` çift imza (`yetkincv/route.ts` 52–54; store 266–277). CV gövdesi **saklanmaz**: `cvDigest` SHA-256 + kapalı sözlük `cvSignals` (`yetkincv.ts` 1–6, 358–375; store 187–193). İstemciye doğru şık gitmez (`yetkincv.ts` 3). Şık sırası oturum seed’i ile karışır.

**Koç hattı:** rol `FAST_STREAM` → varsayılan `gemini-3.8-live` (`coach.ts` 19; `model-roles.ts` 70). Sistem: yalnız `verifiedBadges` doğrulanmış; gelir/işe yerleşme yasağı; JSON şema (`coach.ts` 21–27). Post-process `scrubCareerCoachText`: sağlayıcı sızıntısı, garanti cümleleri, kayıtta olmayan “doğrulanmış” satır (`coach-contract.ts` 110–229). LLM yok/bozuksa `buildFallbackDossier`. Faturalama `AI_TOKEN_SOURCES.CAREER`.

**Kalkan boşluğu (kritik):** `verifiedBadges` **yalnız** `sourceKind === "ACADEMY_CERTIFICATE"` (`coach/route.ts` 18–25; `page.tsx` 190–192). `YETKINCV_SEAL` (70+ vaka) koça **bağlanmaz**. Disclaimer bunu açıkça söyler (`career-coach.ts` 4–5, 51–52). YetkinCV geçmek, koçun “uydurma sertifika ekleme” kalkanına **yeni bir doğrulanmış kaynak eklemez**; kullanıcı deneyimini serbest metin olarak yazar, model özetleyebilir.

Koç CV’si yapılandırılmış deneyim/eğitim **üretmez**; düz metin (`careerCvFromCoachText` deneyimleri boş bırakır — `cv-model.ts` 196–214). Aktarım yalnız `summary` (`ai-career-studio.tsx` 99–152); ad yoksa reddeder.

**ATS:** yok. İlan paneli “serbest sınav puanı ≠ ilan ağırlıklı puan” der (`job-match-panel.tsx` 18–19) — bu kurumsal eleme, işveren ATS parser’ı değil.

### 2.3 Dışa aktarma ve paylaşım

| Çıktı | Kalite | Kanıt |
|---|---|---|
| PDF/DOCX | `yetkinhibe` düz PDF + OOXML; Türkçe glif. Bloklar: ad, başlık, şehir, özet, deneyim, eğitim, yetkinlik, dil, link | `cv-document.ts` 1–71 |
| Editör UI | Deneyim / eğitim / dil / link **alanı yok**; model ve export destekler | `career-cv-editor.tsx` 80–153 vs `cv-model.ts` 33–44 |
| Koç yazdır | Gizli iframe + `<pre>` Georgia | `ai-career-studio.tsx` 43–66 — ATS/şablon CV değil |
| Paylaşım linki | Yayınlı mühürde `ProofShareBar` (LinkedIn/WhatsApp/kopya) | `vize/[id]/page.tsx` 206 |
| Rehber | Akademi damgası `shareModel` | `page.tsx` 195–204; damga yoksa rehber boş model |
| HMAC doğrulama | `GET /api/career/verify/[hash]` public | `verify/[hash]/route.ts` 10–38 |

HMAC: yeni mühür imzalı (`yetkincv-store.ts` 295–317). `resolveCareerSealHmacSecret` production’da gizli yoksa **lab fallback’e düşer** (`seal-hmac.ts` 63–66 her iki dal). Üçüncü taraf güveni zayıflar.

PDF `Content-Disposition` dosya adı tırnaklı ASCII stem (`cv-document.ts` 73–79; export 40) — yeterli; şablon/ATS-optimized layout yok.

---

## 3. Tezgâh ↔ YetkinCV ve ticari hunisi

### 3.1 Köprüler nasıl karşılanır?

Tezgâh çıktı altı (`TezgahOutputBridge` — `output-portfolio.tsx` 164–180):

1. **Oturumlu + `outputId`:** `PortfolioAddButton` → `POST /api/career/portfolio` `{ tezgahOutputId }` → `attachTezgahOutputToPortfolio` (`tezgah-portfolio.ts` 21–64). Vize damgası şart değil. `outputHash = sha256(content)`. Aynı çıktı ikinci kez eklenmez. Başarı notu: “Kamu portföyüne eklendi. Onay kartında görünür.” — kamu görünürlük **yayın + k-anonimlik + `bodyPublic`** koşullarına bağlı; cümle abartılı olabilir.
2. **Herkes:** `YetkinCV ile Doğrula →` → `tezgahSealPath` = `/career?fromOutput={id}#yetkincv` (`catalog.ts` 1053–1078).

`/career` karşılama: `fromOutput` sahibin çıktısından 6000 karaktere kadar sınav CV özetini doldurur (`page.tsx` 183; `loadTezgahOutputExamPrefill` 109–122). İstasyon “Tezgâh çıktısı CV özetine alındı” (213–215). **Otomatik portföy yok** — “Doğrula” sınava iter, “Portföye Ekle” ayrı.

Sahibin listesi `TezgahProofList`: varsayılan kamu gövdesi kapalı; açık onay (`tezgah-proof-list.tsx` 52–67).

Koç Tezgâh’a **ters** köprü: `tezgahToolId` whitelist (`coach-contract.ts` 55–99, 360–384).

### 3.2 Ücretli dönüşüm hunisi

Hedef ürün: tek seferlik kamu yayın (`career-license:yetkincv-publication` → PayTR → `fulfillYetkinCvPublication`).

**Kırık / soğuk adımlar:**

1. **Tahsilat `/career`’de yok.** CTA yalnız `/vize/{hash}` özet kartında (`vize/[id]/page.tsx` 220–229). Testi geçen aday `YetkinCvCard` ile “Kartını Vitrine Taşı →” `/career/vitrin` alır (`yetkincv-card.tsx` 34–37) — **ödeme değil boş/k-eşikli dizin**. `MeritSealBand` aynı CTA (`merit-seal-band.tsx` 97–100).
2. **k=5 soğuk başlangıç.** Vitrin hücresi 5 yayınlı profil olmadan bastırılır. İlk ödeyenler dizinde görünmez; FAQ bunu söyler ama CTA “vitrine taşı” vaat eder.
3. **Birim adı / vitrin kartı.** Fiyatlandırma “YetkinCV Uygulamalı Sınav” (`public-vitrine.ts` 348) — para sınava gitmez. İdari kilit `yetkincv-exam`.
4. **Ödeme dönüşü** `returnDesk: "career"` listede (`paytr/checkout.ts` 49–63) — önceki masa düşürme tedavi edilmiş.
5. **Pro/kredi hunisi yok.** Koç ücretsiz tavanlı; kota bitince Pro yükseltme yok. Yayın Tezgâh Pro ile çapraz satılmaz.
6. **Rehber adım 3** “kanıt linkini paylaş” `/career#yetkincv` (`workflows.ts` 329–338) — yayın ücreti ve `/vize` CTA’sı yok.

Güçlü taraflar: puan satılmaz; baraj A4; idempotent 409; rıza + Idempotency-Key; lisans boşluğu alarmı (`license-gap.ts`).

---

## 4. Önceliklendirilmiş iyileştirme matrisi

### P0 — güven, hunisi ve dürüst yüzey (önce bunlar)

| ID | Madde | Neden | Kanıt |
|---|---|---|---|
| P0-1 | 70+ sonrası **yayın CTA’sını `/career#yetkincv` kartına** taşı; “Vitrine Taşı”yı `/vize/{hash}` veya satın alma ile değiştir | Bugün para masası görünmez; vitrin boş kova | `yetkincv-card.tsx` 34–37; `publication-cta.tsx` yalnızca vize sayfası |
| P0-2 | Editörde deneyim / eğitim / dil / link formları **veya** koç çıktısını bu alanlara parse | PDF “ATS CV” vaadi fiilen özet+ad | `career-cv-editor.tsx` vs `cv-document.ts` 26–61 |
| P0-3 | `YETKINCV_SEAL`’i koç `verifiedBadges` listesine al (Akademi ile aynı kalkan) | Vaka puanı “doğrulanmış” sayılmıyor; model serbest deneyimi şişirebilir | `coach/route.ts` 18–25; `CAREER_COACH_DISCLAIMER` |
| P0-4 | Misafir hero: tek H1 + tek birincil CTA (ücretsiz test / giriş); “doğrula” ikincil | “Kariyer” başlığı ikna etmez; ilk tık `/vize` | `career.ts` 76–99; `public-career-panel` 27–35 |
| P0-5 | HMAC secret production’da lab fallback **yasak**; eksik sırta fail-closed | Mühür taklidi / üçüncü taraf güveni | `seal-hmac.ts` 63–66 |
| P0-6 | Rehber “≈ 10 dk” ↔ 45 dk + 8 soru hizasını düzelt | Güven kırığı | `workflows.ts` 300–310; `YETKINCV_SITTING_MS` |

### P1 — stüdyo kalitesi ve Tezgâh kapanışı

| ID | Madde | Neden |
|---|---|---|
| P1-1 | CV dosya yükleme (metin çıkarma) + sınav/editör prefill | Yapıştırma sürtünmesi; “yükle” yok |
| P1-2 | Koç → editör: özet değil yapılandırılmış bölümler; `careerCvFromCoachText` canlı bağ | Yardımcı yalnız testte |
| P1-3 | `fromOutput`: sınav prefill **ve** isteğe bağlı `attachTezgahOutputToPortfolio` tek onay | “Doğrula” portföyü atlıyor |
| P1-4 | İlan/ATS dürüstlüğü: ya gerçek ilan metni eşlemesi (anahtar kelime + boşluk) ya da kopyadan “ATS skoru” ima kaldırma | Piyasa beklentisi karşılanmıyor |
| P1-5 | Yayın sonrası paylaşım şeridini `/career` liyakat bandına kopyala | Viral döngü yalnız `/vize` yayınlı kartta |
| P1-6 | Katalog `unitKey` / vitrin başlığını “yayın” yap; `yetkincv-exam` okuma riski | `catalog-write.ts` 218–223; `public-vitrine.ts` 348 |
| P1-7 | k=5: vitrin CTA’sında “grup dolunca görünürsün” + kişisel `/vize` paylaşımını birincil yap | Soğuk dizin |
| P1-8 | Koç tavanı bitince dürüst yükseltme (kredi/Pro) veya “günlük 20” görünür sayaç | Ücretsiz LLM sonsuz gibi duruyor |

### P2 — derinlik ve işveren ağı

| ID | Madde |
|---|---|
| P2-1 | Oturumlu sayfa bilgi mimarisi: Sınav \| CV Stüdyosu \| Koç \| İlanlar sekmeleri; e-ticaret “çalışma odası” ikincil |
| P2-2 | Şablonlu (ATS-friendly) PDF: tek sütun, standart başlıklar, QR `/vize` |
| P2-3 | Mülakat koçu (davet kartı üstüne soru seti) — bugün davet yalnız kabul/red |
| P2-4 | İşveren vitrin iletişimi + doğrulanmış işveren rozetinin aday hunisinde tekrarı |
| P2-5 | Misafire salt-okunur örnek koç dosyası (üretim yok) |
| P2-6 | SSS: yayın ücreti, k=5, puan satılmaz — `CAREER_LANDING_FAQ` bugün 3 sınav maddesi (`sem-keywords.ts` 119–145) |

---

## 5. Tespit özeti (tek bakış)

Kariyer dikeyi **doğrulanmış sınav mührü** olarak olgundur: 8 soru, 70 baraj, SHA-256 + HMAC, CV gövdesi saklanmaz, puan satılmaz, k-anonim vitrin, KVKK silme. Tezgâh köprüsü teknik olarak çalışır (`fromOutput` + portföy hash).

Aynı dikey **AI CV stüdyosu / ATS / sürtünmesiz yayın hunisi** olarak zayıftır: misafir yüzü soğuk; koç Akademi rozetine kilitli; editör tam CV yazdırmaz; 290 TL’lik yayın `/career`’de satılmaz, vitrin CTA’sı boş dizine gider. Türkiye’nin “en güvenilir AI CV ve doğrulanmış portföy” iddiası için P0, mühür motorunu değil **ilk 30 saniye + kapanış tahsilatı + koç/CV bütünlüğü** üzerinedir.
