# 06 — YetkinCV / Kariyer & İlan Dizini Tespit Raporu

**Kapsam:** `/career`, `/career/vitrin`, `/vize/*`, `/ilan`, `/ilan/[slug]`, `/kurumsal`, `/kurumsal/ilanlar`, `lib/career/*`, `lib/sales/kurumsal-screening*`
**Tür:** Sadece tespit — kod değişikliği yapılmadı.
**Tarih:** 22.12.2026

---

## 1. Yönetici Özeti (En Kritik 5 Bulgu)

1. **[Kritik] Kurumsal sınav mührü serbest YetkinCV akışına sızıyor.** `loadLatestYetkinCvCard` ve `loadYetkinCvPublicationState`/`fulfillYetkinCvPublication` "kullanıcının en son mührü"nü `roleKey` filtresi **olmadan** okur (`lib/career/yetkincv-store.ts:405-415`, `lib/career/yetkincv-publication.ts:88-98, 160-164`). Kurumsal başvurusu `roleId: "corporate"` ile mühür basar (`lib/sales/kurumsal-screening-load.ts:68, 659-666`). Sonuç: aday sadece kurumsal sınavı çözdüyse `/career`'daki "YetkinCV kartı" kurumsal sınavdır; 290 TL'lik yayın satın alımı kurumsal mühre `sealedPublication=true` basabilir ve vitrin sorgusu (`lib/career/talent-directory-load.ts:80-82`) `roleKey` ayırt etmediği için bu mühür `/career/vitrin`'de "YetkinCV mührü" olarak listelenebilir. Puan/rozet bütünlüğü açısından en ciddi bulgu.

2. **[Yüksek] Doğrulanmamış işveren ilanı herkese açık dizinde listeleniyor ve aday PII'si topluyor.** `listPublicOpenKurumsalJobs` `verifiedEmployerAt`'i yalnız rozet bayrağı olarak döner, listeye dahil eder (`lib/sales/kurumsal-screening-load.ts:796-840`); `loadPublicKurumsalJob` ve `startKurumsalJobExam` doğrulama şartı aramaz (aynı dosya `:485-511, 588-630`). Yani VKN'si operatör kuyruğunda bekleyen bir "işveren" bile `/ilan`'da görünür, `/ilan/[slug]`'de sınav açar ve adayın **ad + e-posta + CV özeti**ni (`cvSummary`, zorunlu min 40 karakter — `job-apply-gate.tsx:269-279`) kendi kokpitine düşürür. Detay sayfası `noindex` basar ama dizin sayfası `index`'tir ve karta link verir — SEO ve güven açığı aynı noktada.

3. **[Yüksek] Boş yüzeyler `index,follow` + sitemap'te: "boş dükkan" indeksleniyor.** `/ilan` metadata'sında `robots` yok → varsayılan index; sitemap'e koşulsuz `sitemapEntry("/ilan", …)` yazılır (`app/sitemap.ts:73`). `/career/vitrin` `generateMetadata` robots'u **yalnız query parametresine** bakarak belirler; veri boşken bile `index:true` döner (`app/(public)/career/vitrin/page.tsx:38-49`) ve sayfa `SITEMAP_STATIC_PATHS` içinde statik kayıtlıdır (`lib/copy/seo.ts:356`). İlan sıfırken bile Google'a "dizin var" sinyali gidiyor.

4. **[Yüksek] `/vize/[id]` sınırsız URL uzayında soft-404 (HTTP 200 + noindex) dönüyor; robots kapalı değil.** `PUBLIC_TALENT_ID_PATTERN` 6-64 karakter keyfi id kabul eder (`lib/career/public-talent.ts:11`); bulunamayan her `/vize/<rastgele>` ve yayınlanmamış her `/vize/<sha256>` 200 + `noindex,follow` basar (`app/(public)/vize/[id]/page.tsx:90-141`). Karşılaştırma: `/ilan/[slug]` bilinmeyen slug'da gerçek `notFound()` döner (`app/(public)/ilan/[slug]/page.tsx:77-80`). İki kamu yüzeyi arasında politika tutarsız; `/vize/*` için robots kuralı yok (`ROBOTS_DISALLOW_PATHS`, `lib/copy/seo.ts:390-415`) → crawl bütçesi israfı ve soft-404 sinyali.

5. **[Orta] Cold-start'ta vitrin yapısal olarak uzun süre boş kalır ve boş hâlde bile pazarlanıyor.** Vitrin görünürlüğü üç koşulun AND'i: `sealedPublication=true` (ücretli, katalog ~290 TL — `yetkincv-publication.ts:34-37`), `score≥70` (`YETKINCV_PASS_SCORE`, `yetkincv.ts:29`), ve **filtrelenmiş dilimde ≥5 yayınlı profil** (`k-anonymity.ts:7`, `talent-directory.ts:354-356`). Şehir filtresi `careerCv.city` serbest metninden gelir ve yalnız il adıyla birebir eşleşirse çalışır (`talent-directory.ts:244-249`); "İst.", "istanbul" gibi girişler `rejected` → boş durum. İlk 50 adayda neredeyse her dikey×il hücresi eşiğin altında kalır; boş sayfa yine de sitemap + header nav (`header-bar.tsx:88-93`) + `index` ile yayındadır.

---

## 2. Kategori Bazlı Bulgular

### A. Aday ve İşveren Zinciri — Akış Haritası ve Tıkanma Noktaları

**Aday akışı (mevcut):**
`/career` → oturumsuzsa `PublicCareerPanel` (`app/career/page.tsx:75-78`), oturumluysa 12 paralel yükleme ile tam pano (`:179-194`) → `YetkinCvStation` (ücretsiz vaka sınavı, 30 gün/3 deneme — `yetkincv-store.ts:152-174`) → SHA-256 mühür → `/vize/<hash>` özet kart → yayın CTA → PayTR tek seferlik ödeme (`app/api/career/yetkincv/purchase/route.ts`) → `sealedPublication=true` → `/career/vitrin`'de listelenme **ancak** k≥5 grup eşiği dolunca. Paralel hat: `/ilan` → `/ilan/[slug]` → `KurumsalJobApplyGate` (oturum + doğrulanmış e-posta şartı — `kurumsal-screening-load.ts:598-600`) → işe özel `"corporate"` rolüyle sınav → ağırlıklı puan → işverenin `/kurumsal/ilanlar` kısa listesi → davet (`inviteKurumsalApplicant`, aday `contactOptIn` şartı — `:1110-1116`).

**İşveren akışı (mevcut):**
`/kurumsal` satış vitrini → iki yol: (a) `KurumsalOfferForm` ile talep bırakma (kart çekilmez — `kurumsal/page.tsx:184-186`), (b) `/kurumsal/ilanlar` kokpiti → paket kotası gerektirir (`createKurumsalJobPosting` → `assertKurumsalScreeningEntitlement`, `kurumsal-screening-load.ts:218-232`) → ilan `/ilan` + `/ilan/[slug]`'de yayınlanır → doğrulama talebi yalnız kuyruğa yazar (`requestKurumsalEmployerVerification`, `:1013-1040`); rozeti operatör `/admin/ops` üzerinden basar (`app/api/(kernel)/admin/ops/employer-verify/route.ts:67-69`).

**Bulgular:**

- **[Kritik] Kurumsal mührün serbest akışa karışması** — Kanıt: `yetkincv-store.ts:405-415` (`findFirst({ where: { userId } })`, `roleKey` yok), `yetkincv-publication.ts:88-98,160-164` (aynı), `talent-directory-load.ts:80-82` (`where: { sealedPublication: true, score: { gte: 70 } }`, `roleKey` yok). Senaryolar: (1) Aday kurumsal sınavı çözer → `/career`'daki "son kart" kurumsal olur, `CareerPathBar` `done` adımları yanlış sinyal verir (`app/career/page.tsx:243-250`). (2) `loadCareerJobMatchBoard` beceri skorlarını bu karttan okur (`job-match-load.ts:90,96-99`) → kurumsal sınavın kriter-alt-kümesi diğer ilanlarla eşleşmez → eşleştirme bozulur. (3) Kullanıcı yayın satın alırsa `fulfillYetkinCvPublication` **kurumsal mühre** `sealedPublication=true` basar → kurumsal sınav sonucu "YetkinCV" adıyla `/vize/<hash>`'te tam kart + vitrin adayı olur. Düzeltme yönü: `roleKey` beyaz listesi (`corporate` hariç) tek yerde tanımlanıp dört okuyucuya uygulanmalı.
- **[Yüksek] Doğrulanmamış işveren aday verisi topluyor** — Kanıt: `kurumsal-screening-load.ts:796-840` (dizine dahil), `:507-509` (`isKurumsalJobOpen` = aktif+süre; doğrulama yok), `job-apply-gate.tsx:259-293` (ad/e-posta/CV özeti formu). Ticari etki: ilk 5 işveren "doğrulama bekliyor" rozetiyle bile gerçek aday verisi çeker; veri sorumlusu güveni zedelenir, kötü niyetli "işveren" senaryosu açık.
- **[Orta] İşveren doğrulama tamamen manuel ve SLA'sız** — Kanıt: `requestKurumsalEmployerVerification` yalnız `verificationRequestedAt` yazar (`:1033-1039`); rozet `/admin/ops` kuyruğundan operatör onayıyla gelir (`admin/ops/page.tsx:38`, `employer-verify/route.ts`). İşveren tarafında beklenen süre, red gerekçesi ve yeniden başvuru akışı yok; `verifiedEmployerAt` yoksa ilan sitemap'e ve index'e giremez → organik aday akışı da durur. İlk 5 işveren için operasyon darboğazı.
- **[Orta] Aday → işveren geri bildirimi ince** — Kanıt: başvuru sonrası aday `/career`'de `ApplicationStatusCards` görür (`app/career/page.tsx:266`) ama sınav sonucu dışında mülakat/durum güncellemesi yalnız davet (`careerContactRequest`) üzerinden akar; `persistBands` durumları `PENDING_TEST/SHORTLISTED/QUALIFIED_NOT_SHORTLISTED/REJECTED` yazar (`:129-136, 535-555`) fakat aday tarafında band→insan-okunur durum eşlemesi `application-status.ts`'te — reddedilen adayın "neden" sorusuna cevap sınırlı (tahmini; detay dosya incelenmedi).
- **[Düşük] `/vize` açılış sayfasında kendi kendine link** — Kanıt: `app/(public)/vize/page.tsx:31-33` → `LinkButton href="/vize"` (sayfanın kendisi). İkincisi `/career` olmalıydı muhtemelen; SEO'da self-canonical zaten var ama UX'te ölü tık.

### B. "Boş Dükkan" & İnce İçerik (SEO) Riski

- **[Yüksek] `/ilan` boşken index + sitemap** — Kanıt: `app/(public)/ilan/page.tsx:12-17` (`pageMetadata` robots'suz → index), `app/sitemap.ts:72-75` (`sitemapEntry("/ilan", …)` koşulsuz; yalnız `/ilan/[slug]` satırları doğrulanmış filtreli). Boş durumda sayfa "Bu filtreyle açık ilan yok" metni basar (`ilan/page.tsx:75-78`) — thin/empty index adayı.
- **[Yüksek] `/career/vitrin` boşken index + sitemap + nav** — Kanıt: `vitrin/page.tsx:44-48` (robots yalnız `filtered` boolean'ına bakar, `directory.status`'a bakmaz), `seo.ts:356` (statik sitemap), `seo.ts:491-499` (priority 0.8), `header-bar.tsx:88-93` (üst menü linki). `empty` durumda ItemList JSON-LD basılmaz (iyi — `vitrin/page.tsx:65-79`) ama sayfanın kendisi index kalır.
- **[Orta] `/vize/[id]` soft-404 URL uzayı + robots boşluğu** — Kanıt: `vize/[id]/page.tsx:90-95,135-141` (missing → 200 + `noindex,follow`), `public-talent.ts:11` (keyfi id deseni), `seo.ts:390-415` (`/vize` disallow'da yok). `PUBLIC_TALENT_ID_PATTERN` 6-64 char → pratikte sonsuz URL. `/p/[id]` alias'ı 301'e iner (iyi). Öneri: ya gerçek 404 (ilan ile aynı politika) ya da `/vize/*` için robots disallow — ikisi birlikte en temizi.
- **[Orta] `/ilan/[slug]/aday/[token]` index dışı ama crawl edilebilir** — Kanıt: `unindexedPageMetadata` → `noindex,follow:false` (`ilan/[slug]/aday/[token]/page.tsx:11-14`); oturum duvarı arkasında (`requirePageSession`, `:21`). Token deseni `INVITE_ID_RE` 8-40 char (`kurumsal-screening-load.ts:1079`) → yine geniş URL uzayı; robots'ta `/ilan` altı ayrıştırılmıyor. Düşük-orta crawl riski.
- **[Düşük] Filtre sayfaları noindex — doğru karar** — Kanıt: `vitrin/page.tsx:44-47` (`filtered` → `index:false, follow:true`). `/ilan?q=…&vertical=…` için metadata statik; query varyantları canonical `/ilan`'e işaret eder (`pageMetadata` canonical `path:"/ilan"`) — kabul edilebilir.
- **[Düşük] Vitrin il istatistikleri fiilen boş** — Kanıt: `talent-directory.ts:361-376` — `aggregateTalentDirectoryCells` her zaman `province: null` ile çağrılıyor; il×dikey hücreleri hiç üretilmiyor. UI'da yalnız dikey sayaçları basılır (`vitrin/page.tsx:142-153`). İl filtresi çalışır ama "kaç uzman hangi ilde" sinyali kayıp — SEO/keşif açısından atıl kapasite.

### C. Teknik Sağlık ve Ticari Mantık

- **[Kritik] Yayın satın alımının rol ayrımı yok** — Kanıt: `yetkincv-publication.ts:84-113` (state), `:147-212` (fulfill), `app/api/career/yetkincv/purchase/route.ts:53-77` (kontroller yalnız `hasSeal/passing/published`). Kurumsal `corporate` mührü bu kapılardan geçer. Hem ticari (yanlış ürüne ödeme) hem bütünlük (kurumsal puanın "YetkinCV" markasıyla vitrine girmesi) riski.
- **[Orta] Vitrin kaynak sorgusu 200 kayıtla sınırlı, sayfalama yalnız dilim** — Kanıt: `talent-directory-load.ts:18` (`TALENT_DIRECTORY_TAKE_MAX=200`), `:80-83` (`take:200`), `:134-137` (`pageListedTalentDirectory` skip/take yalnız projeksiyon sonrası). 200'ü aşan yayınlı mühürde dizin sessizce kırpılır; `page` parametresi noindex olduğu için derin sayfalara SEO değeri de yok — yani 200+ profilde dizin işlevsel olarak tıkanır.
- **[Orta] `visa-gate.ts` birincil tüketicisi kilitli yüzeyde** — Kanıt: tek canlı HTTP tüketicisi `app/api/freelancer/jobs/[id]/bids/route.ts:55`; `/freelancer` yüzeyi `isFreelancerPublicSurfaceLocked()` ile 410/kapalı (`circuit-breakers.ts:173`, `career/page.tsx:232-236`). Dosya `lib/career/load.ts:48-56` ve testlerden de çağrılıyor — ölü değil ama "canlı kapı" değil; MANIFESTO (`MANIFESTO.md:77`) onu vizyon sicili sayıyor. Karışıklık riski: `/ilan` (kurumsal) akışı bu kapıyı **kullanmıyor** — iki "ilan" dünyası arasında vize tutarlılığı yok.
- **[Düşük] `/career` oturumlu sayfa 12 paralel veri yüklemesi** — Kanıt: `app/career/page.tsx:179-194`. Çoğu `.catch(()=>fallback)` ile korunuyor; ağır ama hata sınırı var. Performans notu, hata değil.
- **[Düşük] `parseTalentCity` serbest metin kırılgan** — Kanıt: `talent-directory.ts:215-226` + `isPublishableProvince` (`k-anonymity.ts:28-37`). CV'deki `city` alanı kullanıcı serbest metni; il adıyla birebir (TR lowercase) eşleşmezse şehir filtresi boş döner. Veri kalitesi boru hattı yok (iller listesinden seçim yok).

### D. Doğrulanan Olumlu Noktalar (regresyon referansı)

- `/ilan/[slug]` doğrulanmamış işverende `noindex,nofollow` + sitemap dışı (`ilan/[slug]/page.tsx:42-50`, `sitemap.ts:64-67`, `listSitemapKurumsalJobSlugs` `verifiedEmployerAt != null` — `kurumsal-screening-load.ts:843-866`).
- `/ilan/[slug]/aday/[token]` owner-scoped + `unindexedPageMetadata` (`aday/[token]/page.tsx:11-21`).
- Kota + vergi kilidi advisory-lock ile race'e kapalı (`kurumsal-screening-load.ts:161-185, 218-248`).
- PayTR satın alımı idempotent, baraj altı mühür `below_pass` ile reddedilir (`yetkincv-publication.ts:147-201`).
- Vitrin ItemList JSON-LD yalnız `listed` durumda basılır; k-eşiği filtrelenmiş kümenin tamamına uygulanır, sayfa dilimi değil (`talent-directory.ts:380-395`).

---

## 3. Cold-Start (İlk Müşteriler) İçin Somut İyileştirme Önerileri

Efor: **K**üçük / **O**rta / **B**üyük. Etki: soğuk başlangıç dönüşümüne göre.

| # | Öneri | Efor | Etki | Dayanak |
|---|-------|------|------|---------|
| 1 | **Rol ayrımını tek yerde kapat:** `roleKey !== "corporate"` (veya serbest-rol beyaz listesi) filtresini `loadLatestYetkinCvCard`, `loadYetkinCvPublicationState`, `fulfillYetkinCvPublication`, `loadTalentDirectory`, `loadCareerJobMatchBoard`'a uygula. Kurumsal mührü hiçbir kamu/yayın yüzeyine giremez. | K | **Çok yüksek** — bulgu #1'in tamamını kapatır; yanlış ücret + vitrin kirliliği önlenir | `yetkincv-store.ts:405`, `yetkincv-publication.ts:88,160`, `talent-directory-load.ts:81`, `job-match-load.ts:90` |
| 2 | **`/ilan` boşken noindex + sitemap'ten koşullu çıkar:** `generateMetadata`'da `jobs.length===0` → `robots:{index:false,follow:true}`; `kurumsalJobSitemapEntries` içinde `rows.length===0` ise `/ilan` girdisini yazma. | K | Yüksek — boş dükkan indekslenmesi biter | `ilan/page.tsx:12-17`, `sitemap.ts:72-75` |
| 3 | **`/career/vitrin` boşken noindex:** `generateMetadata` `robots`'u `directory.status`'a bağla (generateMetadata içinde `loadTalentDirectory` çağrısı gerekir — sayfa zaten çağırıyor, çift sorgu maliyeti notuyla) veya statik `empty` durumunu meta'da tahmin edilemezse en azından filtre+sayfa noindex'ini koru. Alternatif: vitrin sayısını `unstable_cache` ile meta'ya taşı. | O | Yüksek — thin sayfa + sitemap 0.8 önceliği temizlenir | `vitrin/page.tsx:38-49`, `seo.ts:356,491-499` |
| 4 | **Doğrulanmamış işveren ilanını başvuruya kapat:** `startKurumsalJobExam` başında `verifiedEmployerAt == null` ise 403/"doğrulama bekleniyor" dön; ya da başvuruyu koruyup CV özeti toplamayı ertele (aday PII'si en aza iner). | K | Yüksek — güven + KVKK; "ilk 5 işveren" için kabul edilebilir sürtünme | `kurumsal-screening-load.ts:588-630` |
| 5 | **`/vize/[id]` missing → gerçek 404** (ilan ile aynı politika, `notFound()`), soft-404 kalacaksa `/vize/*` robots disallow + sitemap'e hiç girmediğinden emin ol. Token sayfaları için de aynı. | K | Orta-Yüksek — crawl bütçesi + soft-404 sinyali | `vize/[id]/page.tsx:248-302`, `seo.ts:390-415` |
| 6 | **Cold-start köprüsü: vitrin eşiğini "grup" yerine "yayınlı toplam" + il-bazlı istisna ile yumuşat** — örn. il filtresi yokken ≥5, il varken ≥3; ya da ilk N ay "erken üye" rozetiyle listelenme. Dürüstlük notu (`TALENT_DIRECTORY_EMPTY_MESSAGE`) korunarak. | O | Yüksek — boş vitrin sorununu doğrudan çözer; anayasa metni güncellemesi gerekir | `k-anonymity.ts:7`, `talent-directory.ts:354-356` |
| 7 | **İşveren doğrulamaına self-servis ön kontrol:** ilanda VKN alanını ilan açılışında zorunlu kıl (şu an `requestKurumsalEmployerVerification`'da "10 haneli VKN" kontrolü var ama ilan taslağında taxNumber zaten var — `parseKurumsalJobDraft`), operatör kuyruğuna "VKN doğrulandı/edilemedi" alanı ekle; rozet için hedef SLA (örn. 1 iş günü) vitrin metnine yazılsın. | O | Orta-Yüksek — ilk 5 işverenin "doğrulanmış" rozetini hızlandırır | `kurumsal-screening-load.ts:1013-1040`, `admin/ops/page.tsx:38` |
| 8 | **CV `city` alanını il listesine bağla:** `CareerCvEditor`'da il dropdown (`TALENT_DIRECTORY_PROVINCES` yeniden kullanım) → vitrin şehir filtresi gerçek veriyle çalışır. | K | Orta — vitrin filtre kalitesi | `talent-directory.ts:215-226`, `k-anonymity.ts:28-37` |
| 9 | **Vitrin 200-kayıt tavanını aşan senaryoya sayfalama/önbellek:** `take:200` yerine keyset pagination veya `sealedPublication` sayısını meta'ya taşı; 200+ profilden önce çözülmeli. | O | Orta — ölçek kapısı | `talent-directory-load.ts:18,80-83` |
| 10 | **`/vize` self-link düzeltmesi** (`vize/page.tsx:31-33` → `/career` veya `/career/vitrin`). | K | Düşük | — |

**Cold-start için tek cümlelik strateji:** Aday tarafında en büyük kaldıraç #1 (mühür bütünlüğü) + #6 (eşik yumuşatma); işveren tarafında #4 (güven) + #7 (doğrulama hızı). Boş `/ilan` ve `/career/vitrin`'in index'te kalması (#2, #3) teknik SEO borcu olarak hemen kapatılmalı — site haritası zaten `/ilan`'ı koşulsuz yazdığı için en ucuz düzeltme orada.
