# Teşhis 5 — `/kurumsal` İlk Kullanım, MRP Entegrasyonu ve `/rehber` Uyum Denetimi

- **Tarih:** 2 Aralık 2026
- **Tür:** Teşhis. Bu turda **hiçbir kaynak dosya değiştirilmedi**; yalnız bu belge eklendi.
- **Kapsam:** `app/(public)/kurumsal/page.tsx`, `app/(kernel)/kurumsal/ilanlar/page.tsx`, `app/(public)/ilan/page.tsx`, `app/(public)/ilan/[slug]/page.tsx`, `app/(public)/ilan/not-found.tsx`, `components/kurumsal/*` (5 dosya: `screening-cockpit`, `ops-deck`, `roadmap-cards`, `offer-form`, `job-apply-gate`), `app/api/kurumsal/ilanlar/route.ts`, `app/api/kurumsal/ilanlar/[id]/route.ts`, `app/api/kurumsal/ilanlar/[id]/export/route.ts`, `app/api/kurumsal/satin-al/route.ts`, `app/api/ilan/[slug]/basvuru/route.ts`, `app/api/ilan/[slug]/sinav/route.ts`, `app/api/(kernel)/admin/ops/employer-verify/route.ts`, `lib/sales/kurumsal-screening.ts`, `kurumsal-screening-load.ts`, `kurumsal-screening-entitlement.ts`, `kurumsal-screening-purpose.ts`, `kurumsal-offers.ts`, `kurumsal-offer-packages.ts`, `kurumsal-shortlist-csv.ts`, `kurumsal-retention.ts`, `kurumsal-job-edge-gate.ts`, `kurumsal-lead-quote.ts`, `kurumsal-account-close-guard.ts`, `lib/kernel/contextual-bridge-params.ts`, `lib/kernel/contextual-bridge-seed.ts`, `components/kernel/contextual-bridge-presets.tsx`, `components/kernel/contextual-bridge-strip.tsx`, `components/kernel/paytr-checkout-iframe.tsx`, `components/kernel/kasa-return-panel.tsx`, `lib/copy/sen-voice/bridges.ts`, `lib/copy/sen-voice/dashboard.ts`, `lib/copy/seo.ts`, `lib/rehber/workflows.ts`, `lib/rehber/progress.ts`, `components/rehber/*`, `lib/tezgah/proposal/bridges.ts`, `lib/career/job-match-load.ts`, `lib/career/application-status.ts`, `lib/career/interview-invite.ts`, `app/api/career/contact/route.ts`, `lib/career/cv-store.ts`, `prisma/schema/b2b.prisma`.
- **Soru:** İşveren `/kurumsal` ekranını ilk kez açtığında "kullanımı son derece kolay, etkisi mükemmel, tüm modüller birbirine tam entegre bir MRP" hissini yaşıyor mu? `/rehber` bu ekranı doğru anlatıyor mu?

---

## 0. Yönetici Özeti

| Boyut | Durum | Tek cümle |
|---|---|---|
| İlk bakış / 5 saniyede akış | **Kırmızı** | Ekranda numaralı bir sıra yok; sayfa "satış vitrini + 12 alanlı form + 2 fiyat kartı + teklif formu" olarak yığılıyor. "70+" hiç geçmiyor. |
| Sıfır jargon | **Kırmızı** | KOBİ sahibinin karşısına `job-screening-pack`, "Ana sütun", "Top 5", "ayrı mühürdür", "sunucudaki vaka testi", "checksum'ı tutmalı", "Self-servis" çıkıyor. |
| MRP entegrasyonu | **Sarı→Kırmızı** | Hibe ve Tezgâh köprüleri **başlık** taşıyor ama **uzmanlık (dikey)** taşımıyor → yanlış sınav. İşveren adaya **görüşme daveti gönderemiyor**. "Doğrulanmış İşveren" rozeti **istenemiyor** (kuyruk yok). |
| `/rehber` uyumu | **Kırmızı** | `lib/rehber/workflows.ts` içinde **Kurumsal modülü yok**. Rehber "Dört aktif ticari modül" diyor; platform beş oda satıyor. Akış haritası zinciri Kariyer'de bitiyor. |
| Kota / paket şeffaflığı | **Kırmızı** | Kalan ilan hakkı hiçbir ekranda yazmıyor (`remainingJobs` yalnız lib'de hesaplanıp atılıyor). 402 hatası düz metin geliyor, satın alma düğmesi yok. |
| Güvenilirlik / veri dürüstlüğü | **Kırmızı** | Ödeme sonrası işveren cüzdanda kalıyor ve ekran **"Bakiyen ve satın aldığın paket hesabına işlendi"** diyor (ürün bakiye yazmaz). Aday sayısı 80'i aşınca kokpitteki "Mülakata Uygun" bandı **yanlış** olabiliyor. |

**En pahalı altı kusur:**

1. **Kurumsal, rehberde yok.** `WORKFLOW_MODULES` yalnız `ecommerce`, `hibe`, `tezgah`, `career` taşıyor (`lib/rehber/workflows.ts:112-341`); `WorkflowModuleId` tipi bile kurumsalı tanımıyor (`:27`). `/rehber` metni "Dört aktif modülün uçtan uca kurulum akışı" diyor (`app/(public)/rehber/page.tsx:71`), oysa sol rayda ve komuta merkezinde **beş** oda var (`components/shell/sidebar-nav.tsx:104-113, 168-183`, `lib/dashboard/command-center.ts:215-227`). Platformun en pahalı ürününün (ilan paketi) rehberde tek satırı yok.
2. **Hibe köprüsü yanlış sınava sokuyor.** Köprü `/kurumsal/ilanlar?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe` (`lib/copy/sen-voice/bridges.ts:36-41`) yalnız **başlığı** taşıyor; `vertical` durumu `"ECOMMERCE"` sabitine düşüyor (`components/kurumsal/screening-cockpit.tsx:93`). Sonuç: "Teşvik ve Proje Uzmanı" ilanı, **e-ticaret vaka bankasından** sınav üretir, ağırlıklar e-ticaret becerileridir.
3. **İşveren adaya ulaşamıyor.** Görüşme daveti nesnesi (`careerContactRequest`) yalnız **yayınlanmış** YetkinCV mührü + adayın `contactOptInAt` izniyle doğuyor (`app/api/career/contact/route.ts:61-77`, `lib/career/cv-store.ts:106-125`). İlan başvurusunun kokpitte davet düğmesi yok; `listInterviewInvitesForTalent` yalnız aday tarafını okuyor (`lib/career/interview-invite.ts:41-50`). Aday ekranı "Kısa listedesin" diyor (`lib/career/application-status.ts:26`), işveren hiçbir yere basamıyor.
4. **Rozet vaadi karşılıksız.** Fiyat kartı "Doğrulanmış işveren rozeti ve kamu dizininde görünürlük" satıyor (`app/(public)/kurumsal/page.tsx:133`), ama rozeti basan tek yol süper yöneticinin **ilan cuid'sini elle yazdığı** bir form (`components/kernel/admin-ops-actions.tsx:200-222` + `app/api/(kernel)/admin/ops/employer-verify/route.ts:29-84`). Bekleyen doğrulama **kuyruğu yok**, işverenin **talep düğmesi yok**.
5. **Kota görünmüyor, hata çıkmaz sokak.** Kota hesabı var (`lib/sales/kurumsal-screening-entitlement.ts:100-118`) ama `remainingJobs` yalnız dönüş tipinde yaşıyor; hiçbir bileşen okumuyor (grep: yalnız `lib/` + `tests/`). Kota dolunca gelen 402 gövdesi `jsonFail(message)` ile basılıyor (`lib/kernel/http/json.ts:157-159`), `purchasePath` **düşüyor** — işveren "Yeni paket satın al" cümlesini görüyor, düğme görmüyor.
6. **Ödeme sonrası ürün sahipsiz kalıyor.** PayTR dönüşü daima `/cuzdan`'a iniyor (`lib/kernel/payments/paytr/checkout.ts:36`); `/cuzdan`'ın masa haritası kurumsalı **tanımıyor** (`components/kernel/cuzdan-return-signal.tsx:28-60`) → `"Cüzdanda Kal"` + **"Bakiyen ve satın aldığın paket hesabına işlendi."** yanlış cümlesi. Doğru eşleme `kasa-return-panel.tsx:19,30`'da yazılı ama o bileşen yalnız `/kasa/donus`'ta render ediliyor — tarayıcı oraya hiç dönmüyor. Kokpitteki iframe de `onReturn` almadığı için pano tazelenmiyor (`screening-cockpit.tsx:327`).

---

## 1. İlk Bakış & Kullanım Kolaylığı (Sıfır Jargon & İşveren Yolculuğu Denetimi)

### 1.1 `/kurumsal` gerçek bölüm sırası (oturumsuz ziyaretçi)

`app/(public)/kurumsal/page.tsx:79-182` tek dikey yığın:

| # | Bölüm | Kaynak | İlk izlenim |
|---|---|---|---|
| 1 | Hero: "Doğru Adayı Günler Değil, Dakikalar İçinde Seç" | `:80-90` | Başlık iyi; **sıra yok**. |
| 2 | 3 güven rozeti (PayTR 3D / fatura / sürpriz ücret yok) | `:91-101` | Ödeme güveni — henüz ürün anlatılmadı. |
| 3 | "İlan & Eleme Kokpitini Aç" bağlantısı | `:102-105` | Tek tık, ama oturumsuzda `/kurumsal/ilanlar` → giriş duvarı. |
| 4 | **Kokpit** (`KurumsalOpsDeck`): 3 kolon grid | `:106-114` | Oturumsuzda: köprü şeridi + fiyat + "İlan açmak için giriş yap" + 3 yol haritası kartı. |
| 5 | İK Paketi fiyat kartı (koyu, öne çıkan) | `:115-144` | 4 madde, 2'si sözleşme dili. |
| 6 | KOBİ ekip rozeti kartı | `:146-168` | İkinci ürün; ilk ürünle ilişkisi yazmıyor. |
| 7 | "Kurumsal talep" formu (6 alan) + "Self-serviste ne olur" | `:169-182` | Aynı sayfada **ikinci** dönüşüm yolu. |

**Bulgu 1.1 (P0): Sayfa iki ürün, iki dönüşüm ve bir formu tek ekranda yığıyor.** Ziyaretçi "satın mı alacağım, teklif mi isteyeceğim, ilan mı açacağım?" sorusunun cevabını bulamıyor. Self-servis tahsilat kokpitte (`components/kurumsal/screening-cockpit.tsx:311-328`), "özel teklif" ise sayfanın en altında (`app/(public)/kurumsal/page.tsx:169-182`) — ikisi de "İK Paketi" diyor.

**Bulgu 1.2 (P0): 5 saniye testi başarısız.** İstenen sıra ("1. İlanı ve eleme sorularını kur → 2. Adayları gör / vitrinden davet et → 3. 70+ puanlı adaylarla görüş") ekranın **hiçbir yerinde** numaralı değil. Dahası:

- "**70+**" ifadesi `/kurumsal`, `/kurumsal/ilanlar` ve `/ilan/[slug]` üzerinde **hiç geçmiyor**; 70 yalnız form içindeki "Baraj puanı" alanının varsayılan değeri (`lib/sales/kurumsal-screening.ts:14` → `screening-cockpit.tsx:96`).
- 2. adımın "**vitrinden davet et**" yarısı **yok**: `KurumsalContextualBridges` yalnız `tezgah` ve `hibe` hedefliyor (`components/kernel/contextual-bridge-presets.tsx:60-81`); kurumsal ekranından `/career/vitrin`'e giden tek bir bağ yok.
- 3. adımın "**görüş**" fiili üründe karşılıksız (bkz. Bulgu 2.4).

**Bulgu 1.3 (P1): Hero ile kokpit aynı işi iki kez vaat ediyor.** Hero "İlanı aç, kriterleri ağırlıklandır, testi sistem uygulasın" diyor (`:88`); 30 piksel sonra kokpit başlığı "İş ilanı ve yetkinlik ağırlığı" (`screening-cockpit.tsx:299`). Aynı cümle iki kez.

### 1.2 Jargon envanteri (KOBİ sahibine yabancı ifadeler)

| # | Ekranda görünen | Dosya:satır | Neden sorun | Öneri |
|---|---|---|---|---|
| J-01 | `job-screening-pack` | `lib/sales/kurumsal-screening-load.ts:222` | Ham katalog birim anahtarı; ürün hatası gibi görünür ve **her lisanssız denemede** çıkar. | "Kurumsal İlan ve Otomatik Aday Eleme Paketi". |
| J-02 | "katalogda aktif değil" | `:219` | "Katalog" içsel fiyat altyapısı kavramı. | "Bu paket şu an satışta değil. Ön talep bırak." |
| J-03 | **"Ana sütun"** (Card eyebrow) | `components/kurumsal/screening-cockpit.tsx:299` | Tasarım grid adı müşteriye sızmış. | "Adım 1 · İlanı kur". |
| J-04 | **"Sıralama"** (Card eyebrow) | `screening-cockpit.tsx:512` | Aynı sınıf hata; işlevi anlatmıyor. | "Adım 2 · Adaylar". |
| J-05 | "Mülakata Uygun (**Top 5**)" | `screening-cockpit.tsx:57` | İngilizce; "Top" Türkçe İK dilinde yok. | "Mülakata uygun (ilk 5)". |
| J-06 | "Alt kırılım" (tablo başlığı) | `screening-cockpit.tsx:550` | Mühendislik dili. | "Beceri puanları". |
| J-07 | "Alt puanlar **sunucudaki** YetkinCV vaka testinden yazılır" | `app/(public)/ilan/[slug]/page.tsx:136` | Adaya "sunucu" anlatılıyor. | "Puan, çözdüğün vaka testinden hesaplanır." |
| J-08 | "kurumsal kimlik doğrulaması **ayrı mühürdür**" | `screening-cockpit.tsx:353-355` | "Mühür" iç metafor; işveren ne yapacağını bilmiyor. | "Numaranı kaydediyoruz. Doğrulama ekibimiz sicilden kontrol eder (1 iş günü)." — *ki bu süreç yok, bkz. 4.2.* |
| J-09 | "checksum'ı tutmalı" | `lib/sales/kurumsal-screening.ts:508` | Kriptografi terimi. | "Girdiğin numara geçersiz. Vergi levhandaki 10 haneli VKN'yi aynen yaz." |
| J-10 | "Yetkinlik bu uzmanlığın **vaka bankasından** seçilir" | `lib/sales/kurumsal-screening.ts:254` | "Vaka bankası" içsel. | "Bu yetkinlik seçtiğin uzmanlıkta yok." |
| J-11 | "v1 zarfı okunamadı" sınıfı hata | `lib/ui/parse-rail-json.ts:29` → `screening-cockpit.tsx:236,265` | Zarf hatası ekrana düşerse müşteri "İşlem tamamlanamadı, yeniden dene." görür — sebep yok. | Sebep eşlemesi (lisans/kota/doğrulama). |
| J-12 | "**Self-servis**" | `app/(public)/kurumsal/page.tsx:173`, `:177` | B2B Türkçesinde "kendi kendine" yeğdir; "self servis" market çağrışımı. | "Kendin başlat". |
| J-13 | "E-ticaret **ajans paketi (10 mağaza)**" seçeneği | `lib/sales/kurumsal-offer-packages.ts:5` | İK sayfasında e-ticaret ajansı; kapsam dışı ve kafa karıştırıcı. | Bu sayfadan çıkar. |
| J-14 | "Mülakat **kontenjanı**" | `screening-cockpit.tsx:536`, `ilan/[slug]/page.tsx:116` | Resmî/sınav dili. | "Görüşmeye çağıracağın aday sayısı". |
| J-15 | "**Bant**" / "Band" (CSV başlığı) | `lib/sales/kurumsal-shortlist-csv.ts:82` | Rapor sütunu olarak "Band" — İK'cı bilmez. | "Durum". |

**Ek olarak — aynı ekranda iki hitap:** `components/kurumsal/offer-form.tsx:218` `"Talebini buraya yaz…"` (sen) ile `:235` `"Talebinizi bırakın"` (siz) ve `:98` `"İşaretli alanları düzeltip yeniden gönder."` (sen) yan yana. Aynı formda üç farklı ses.

### 1.3 Boş durum ve hata metinleri

| Yüzey | Metin | Değerlendirme |
|---|---|---|
| Kokpit, oturum var / ilan yok | "Henüz ilan yok. Açtığın ilan burada durur." (`screening-cockpit.tsx:507`) | Yönlendirme yok: "Açtığın ilan" ifadesi formun hemen üstünde olsa da tek satırlık, eylem çağrısı içermiyor. |
| Kısa liste, ilan yok | "İlan açılınca testi bitiren adaylar ağırlıklı puana göre dizilir. Örnek aday yazılmaz." (`:513-517`) | İyi (dürüst), ama "örnek aday yazılmaz" bir iç ilke cümlesi. |
| Kısa liste, başvuru yok | "Bu ilana henüz başvuru yok." (`:540`) | **Eksik:** paylaşılabilir başvuru bağlantısı burada verilmeli; işverenin işi "linki dağıtmak". |
| Pano okunamadı | "İlan listesi şu an okunamadı. Sahte ilan basılmaz." (`:461`) | Teknik + iç ilke; "yeniden dene" düğmesi yok. |
| `/ilan` dizini boş | "Bu filtreyle açık ilan yok. **Yeni ilanlar işveren doğrulamasından sonra burada görünür.**" (`app/(public)/ilan/page.tsx:77`) | **Yanlış bilgi:** kod doğrulanmamış ilanı da listeliyor (`listPublicOpenKurumsalJobs` `verifiedEmployerAt` filtresi koymuyor, `kurumsal-screening-load.ts:704-746`); aynı sayfa doğrulanmamış ilana "Kimlik doğrulaması beklemede" rozeti basıyor (`ilan/page.tsx:102-105`). |
| 404 | "Bu başvuru adresi açık bir ilana bağlı değil." (`ilan/not-found.tsx:11`) | İyi. |
| Başvuru, e-posta onaysız | "Başvurmadan önce e-posta adresini doğrula." (`kurumsal-screening-load.ts:71-72`) | **Çıkmaz sokak:** gate yalnız `error` basıyor (`job-apply-gate.tsx:251`), "tekrar gönder" bağlantısı yok. |

---

## 2. Modüller Arası MRP Entegrasyonu ("Ekibini Kur" Zinciri Kontrolü)

### 2.1 E-Ticaret → Kurumsal

| Adım | Kod | Sonuç |
|---|---|---|
| Köprü hedefi | `components/kernel/contextual-bridge-presets.tsx:30` → `bridges.ts:18-22` | `/kurumsal/ilanlar?pozisyon=E-Ticaret+Operasyon+Sorumlusu&kaynak=e-ticaret` |
| Başlık ön-doldurma | `app/(kernel)/kurumsal/ilanlar/page.tsx:29` → `ops-deck.tsx:34` → `screening-cockpit.tsx:92` | ✅ Çalışıyor. |
| **Sektör / uzmanlık ön-doldurma** | yok | ❌ `vertical` **her zaman** `"ECOMMERCE"` (`screening-cockpit.tsx:93`). E-Ticaret için tesadüfen doğru; köprüde hiçbir taşıma yok. |
| `kaynak` okuması | `ilanlar/page.tsx:34-35` | ✅ Döngü kırma çalışıyor (denetim notu `:30-34`). |

**Bulgu 2.1 (P1): Köprü "pozisyon" taşıyor, "uzmanlık" taşımıyor.** Parametre sözleşmesi `kaynak`, `pozisyon`, `konu` ile sınırlı (`lib/kernel/contextual-bridge-params.ts:92`). `BRIDGE_QUERY_KEYS`'e `uzmanlik` (allowlist'li, `ECOMMERCE|GRANT|MARKETING|OFFICE|SOFTWARE`) eklenmeden bu sınıf hata her köprüde tekrar eder. E-Ticaret bugün şans eseri doğru; yarın köprü metni değişirse sessizce yanlış sınava düşer.

### 2.2 YetkinHibe → Kurumsal

| Adım | Kod | Sonuç |
|---|---|---|
| Köprü hedefi | `bridges.ts:36-41` | `/kurumsal/ilanlar?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe` |
| Başlık | `screening-cockpit.tsx:92` | ✅ "Teşvik ve Proje Uzmanı" yazılı geliyor. |
| **Uzmanlık** | — | ❌ **E-Ticaret** kalıyor (`:93`). |
| **Ağırlık listesi** | `openingKeys(skills.ECOMMERCE)` (`:98-99`), `presetWeights` (`:41-48`) | ❌ İlk 3 e-ticaret becerisi %50/%30/%20 ile seçili gelir. |
| **Sınav bankası** | `kurumsal-screening-load.ts:534-537` → `kurumsalYetkinVertical(job.vertical)` | ❌ Aday "Teşvik ve Proje Uzmanı" ilanında **e-ticaret** vakaları çözer. |

**Bulgu 2.2 (P0): Hibe köprüsü ürünü bozuyor.** Teşvik uzmanı ilanının kriterleri `ECOMMERCE` becerileri olur; `weightedScreeningScore` bu becerilerden hesaplanır (`lib/sales/kurumsal-screening.ts:161-186`); adayın "hibe" yetkinliği hiç ölçülmez, e-ticaret puanı ölçülür. İşveren bunu **göremez** (ekranda yalnız "E-Ticaret" etiketi ve beceri adları var, `screening-cockpit.tsx:470`). Hibe tarafındaki plan da bunu "P1-5 tamam" diye kapatmış (`docs/TEDAVI_2_HIBE.md:39`); gerçekte yalnız URL üretilmiş.

### 2.3 Tezgâh → Kurumsal ("eleme soruları oluştur" köprüsü)

| Adım | Kod | Sonuç |
|---|---|---|
| Düğme | `components/tezgah/workbench.tsx:1903-1912` "Bu proje için aday eleme soruları oluştur" | Görünür ve doğru yerde (teklif çıktısı yanında). |
| Hedef | `lib/tezgah/proposal/bridges.ts:25-36` | `/kurumsal/ilanlar?kaynak=tezgah&pozisyon=<expertise veya jobPost ilk 80>` |
| Misafir | `buildCitizenRegisterHref(path)` (`:34`) | ✅ Oturum yoksa kayıt → `next` korunur (`require-page-session.ts:16-24`). |
| **Vaadin karşılığı** | — | ❌ **Soru üretilmiyor.** Hedef, boş bir 10 alanlık form (şirket, VKN, pozisyon, uzmanlık, 3-5 yetkinlik + ağırlık, tarih, tanım, baraj, kontenjan). Düğme "sorular **oluştur**" diyor, ürün "yetkinlik seç ve ağırlık gir" istiyor. |
| Geri dönüş | yok | ❌ Tezgâh'a dönüş köprüsü yok; `WORKFLOW_CHAIN` tezgâh'ı zincirin başı sayıyor (`workflows.ts:91-96`). |

**Bulgu 2.3 (P1): Düğme adı ile teslimat uyuşmuyor.** İşveren "aday eleme soruları" bekliyor; ekranda 3-5 yetkinlik seçip **%100'e tamamlaması** gereken bir ağırlık matrisi buluyor (`screening-cockpit.tsx:373-413`). Bu, tezgâh çıktısındaki pozisyon metninden **öneri** üretilerek kapatılabilir (ör. `jobPost`'tan 3 beceri öner + ağırlık önerisi). Bugün `jobPost` alanı yalnız `pozisyon` (80 karakter) olarak taşınıyor.

### 2.4 Kurumsal ↔ Kariyer

| Akış | Kod | Durum |
|---|---|---|
| Açılan ilan `/career` eşleşme listesinde | `lib/career/job-match-load.ts:68-100` (`isActive` + deadline) | ✅ Çalışıyor; `take: 100` (sessiz tavan). |
| Doğrulanmış işveren rozeti eşleşme kartında | `job-match-panel.tsx:39-45` | ✅ **Düzeltilmiş** (TESHIS_4 Bulgu 2.8 kapandı). |
| Aday başvurusu işveren ekranına düşer | `kurumsal-screening-load.ts:593-599` → `loadOwnerKurumsalBoard:340-395` | ✅ Çalışıyor. |
| **İşveren adaya görüşme daveti** | — | ❌ **Yok.** |
| Adayın başvuru durumu | `lib/career/application-status.ts:37-77` + `application-status-cards.tsx` | ✅ "Kısa listedesin / Barajı geçti — yedek / Baraj altı / Test bekleniyor". |
| Doğrulanmış İşveren onay süreci | `app/api/(kernel)/admin/ops/employer-verify/route.ts` | ⚠️ Var ama **işletilemez** (bkz. 4.2). |
| İşverenin gördüğü "Doğrulama bağı" | `screening-cockpit.tsx:597-600` → `/vize/<certificateHash>` | ⚠️ **Yanlış sayfaya** gidiyor (bkz. Bulgu 2.6). |

**Bulgu 2.4 (P0): "Kısa listedesin" diyen adayı işveren arayamıyor.** Kokpitte davet düğmesi, davet metni alanı, mülakat saati alanı yok. Davet nesnesinin tek üreticisi `POST /api/career/contact` ve o rota **yayınlanmış YetkinCV mührü** + `contactOptInAt` istiyor (`app/api/career/contact/route.ts:61-77`). İlan başvurusundan doğan mühür (`sealYetkinCvSitting`) `sealedPublication: false` ile yazılır (`lib/career/yetkincv-store.ts:305-320` — alan hiç set edilmiyor → şema varsayılanı `false`, `prisma/schema/career.prisma:190`). Yani işveren, adayın **kendi ilanına** başvurusu üzerinden onunla iletişim kuramıyor; adayın ayrıca 290 TL'lik yayın satın almış olması gerekiyor.

**Bulgu 2.5 (P1): Davet edilse bile aynı nesne iki isimle anılıyor.** Form "İletişim Talebi Gönder", aday paneli "Görüşme davetleri" (TESHIS_4, Bulgu 2.7'nin devamı). Kurumsal taraf bu nesneye hiç bağlanmadığı için isim çelişkisi henüz görünmüyor — bağlanınca görünecek.

**Bulgu 2.6 (P1): "Doğrulama bağı" işvereni adayın reklam sayfasına götürüyor.** Kokpit satırı `row.verifyPath` basıyor (`screening-cockpit.tsx:597-600`), yani `/vize/<sha256>`. O sayfa (`app/(public)/vize/[id]/page.tsx:155-238`):
- Mührü bulur, `published: false` olduğu için **özet kart** basar (`:220-237`) — puan + top-3 beceri;
- işverene "bu mühür **benim ilanımın** sınavına ait, HMAC geçerli" demez (HMAC satırı yalnız `published` dalında, `:190-204`);
- üçüncü şahsa **290 TL'lik yayın CTA'sı** gösterir (`YetkinCvPublicationCta`), yani işverene adayın ürününü satar;
- `loadPublicContactGate` yalnız `published` dalında çağrılır (`:207-215`) → iletişim yok.

**Bulgu 2.7 (P1): Aynı aday iki farklı puanla anılır.** `/career` eşleşme kartı serbest sınavın 8 soruluk beceri kırılımından hesaplar (`job-match-load.ts:91-104`); başvuru ise ilanın kriterlerinden **yeni oturum** açar (`kurumsal-screening-load.ts:572-578`). İşveren 61 görürken aday 82 görmüş olabilir. `job-match-panel.tsx:18-20` farkı **bir cümleyle** açıklıyor — kurumsal tarafta böyle bir cümle yok; işveren iki sayıyı yan yana görürse (CSV + aday beyanı) hangisinin ne olduğunu bilemez.

### 2.8 MRP zinciri tablosu

| Bağ | Var mı | Veri akıyor mu | İşveren buluyor mu | Not |
|---|---|---|---|---|
| E-Ticaret → Kurumsal | ✅ | Başlık ✅ / uzmanlık ❌ | ✅ | Şans eseri doğru dikey. |
| Hibe → Kurumsal | ✅ | Başlık ✅ / uzmanlık ❌ | ✅ | **Yanlış sınav** (P0). |
| Tezgâh → Kurumsal | ✅ | Başlık ✅ / soru ❌ | ⚠️ | Düğme adı yanıltıcı. |
| Kurumsal → Tezgâh | ✅ | `kaynak=kurumsal` + mülakat şablonu (`contextual-bridge-seed.ts`, `bridges.ts:43-52`) | ✅ | Metin doğru: "yapılandırılmış mülakat soruları". |
| Kurumsal → Hibe | ✅ | `kaynak=kurumsal`, `arge` odağı | ⚠️ | Hibe tarafında analiz çalışmıyor (TESHIS_2). |
| Kurumsal → Kariyer/vitrin | ❌ | — | ❌ | "Vitrinden davet" adımı yok. |
| Kariyer → Kurumsal (başvuru) | ✅ | ✅ | ✅ | `/ilan/[slug]` + puan. |
| Kurumsal → Kariyer (davet) | ❌ | — | ❌ | **Zincirin son halkası kopuk.** |
| İşveren doğrulama | ⚠️ | ✅ (tek yön) | ❌ | Kuyruk yok, talep yok. |

---

## 3. `/rehber` Sayfası ile Birebir Uyum Denetimi

### 3.1 Temel bulgu: Rehberde Kurumsal modülü **yok**

`lib/rehber/workflows.ts` içindeki `WORKFLOW_MODULES` dizisi **dört** kayıt taşıyor: `ecommerce` (`:114-180`), `hibe` (`:181-242`), `tezgah` (`:243-289`), `career` (`:290-340`). `WorkflowModuleId` birleşimi `"ecommerce" | "hibe" | "tezgah" | "career"` (`:27`). `progress.ts` de aynı dört anahtarı döndürüyor (`:75-80`) ve `readWorkflowProgress` yalnız bu dördünü okuyor (`:72-113`).

Buna karşılık:

| Yer | Söylenen | Gerçek |
|---|---|---|
| `/rehber` hero | "**Dört aktif modülün** uçtan uca kurulum akışı" (`app/(public)/rehber/page.tsx:71`) | Sol rayda 5 oda + E-Ticaret (`sidebar-nav.tsx:104-113, 150-183`); komuta merkezi 5 kart (`command-center.ts:240-246`). |
| Akış haritası | "Üret → Sat → Finanse et → Kanıtla" (`workflow-flow-map.tsx:113`), 4 düğüm (`CHAIN_NODES`, `:29-67`) | Kurumsal ne "kanıtla" halkasında ne sonrasında. Zincir Kariyer'de bitiyor; **işveren tarafı hiç çizilmemiş**. |
| Modül sekmeleri | 4 sekme (`workflow-stepper.tsx:270-311`) | 5. sekme yok. |
| `/rehber` dürüstlük notu | "Bu sayfa kurulum sırasını ve **gerçek ekranları** gösterir" (`rehber/page.tsx:130`) | Kurumsal'ın hiçbir ekranı gösterilmiyor. |

**Bulgu 3.1 (P0): Rehber, platformun en pahalı ürününü anlatmıyor.** İşveren `/rehber`'e "kurumsal ilan nasıl açılır" diye gelirse e-ticaret, hibe, tezgâh veya kariyer akışı bulur. `/kurumsal`'a giden tek bağ, sayfa altındaki "Tek iş için kısa yol" listesidir ve orada da kurumsal rehber yok (`lib/copy/guides.ts` — 14 rehber, hiçbiri kurumsal/ilan değil).

**Bulgu 3.2 (P1): `WORKFLOW_CHAIN` yorumu ile gerçek zincir çelişiyor.** `:90-96` yorumu "modül zinciri (Tezgâh → E-Ticaret → Hibe → Kariyer)" diyor; `:95` dizisi `["tezgah","ecommerce","hibe","career"]`. Yorumdaki ok sırası ile dizi sırası uyuşuyor, ama `workflow-flow-map` "Üret → Sat → Finanse et → Kanıtla" diye **anlam** yüklüyor. Gerçek ürün akışında "kanıt" → "ilan başvurusu" → "işveren kararı" vardır; rehber bunu kesiyor.

### 3.3 Rehberdeki Kurumsal izleri (dolaylı)

Rehber Kurumsal'ı yalnız **başka modüllerin** içinde anıyor:

| Yer | Metin | Canlı karşılığı | Durum |
|---|---|---|---|
| Kariyer modülü `blurb` | "…işverene gösterebileceğiniz doğrulanabilir kanıt bağlantısına." (`:293`) | `/vize/<hash>` var | ✅ |
| Kariyer adım 3 | "CV'ye ve iş başvurusuna eklenebilir `/vize/[id]` bağlantısı" (`:331`) | ✅ | ✅ |
| Kariyer adım 3 ipucu | "Bağ herkese açıktır; CV metniniz ve kimlik bilgileriniz görünmez." (`:332`) | Özet kart puanı **gösterir** (`yetkincv-summary-card.tsx:31-44`), CV metni göstermez | ⚠️ "Herkese açık" doğru; "herkese açık **kart**" olduğu yazmıyor, ücretli tam kart ile özet kart ayrımı yok |
| Tezgâh adım 3 | "Kopyala, indir ve ilgili modüle aktar" (`:281`) | Tezgâh→Kurumsal köprüsü var ama **soru üretmiyor** | ⚠️ |

**Bulgu 3.3 (P1): Progres rozeti Kurumsal'ı hiç işaretlemiyor.** `readWorkflowProgress` `Partial<Record<WorkflowModuleId, …>>` döndürüyor (`progress.ts:70-72`); tip gereği `kurumsal` anahtarı **derleme zamanında imkânsız**. İşveren 3 ilan açıp 12 aday toplasa da `/rehber`'de hiçbir adımı "Tamamlandı ✓" olmaz (`workflow-stepper.tsx:88`).

### 3.4 Uyum tablosu (Kurumsal için olması gereken ↔ olan)

| # | Olması gereken rehber içeriği | Bugün | Durum |
|---|---|---|---|
| R-01 | Kurumsal modül kaydı (etiket, blurb, outcome, invite) | **Yok** | **Kırmızı** |
| R-02 | Adım 1: "Paketi al / lisansı tanımla" + süre + girdi (VKN) | Yok | **Kırmızı** |
| R-03 | Adım 2: "İlanı ve ağırlıkları kur" + süre + örnek ekran | Yok | **Kırmızı** |
| R-04 | Adım 3: "Başvuru bağlantısını paylaş" | Yok | **Kırmızı** |
| R-05 | Adım 4: "Adayları gör, kısa listeyi dışa aktar" | Yok | **Kırmızı** |
| R-06 | Adım 5: "Doğrulanmış işveren rozetini al" | Yok — **ve ürün de yok** | **Kırmızı** |
| R-07 | Derin bağlantılar (`/kurumsal/ilanlar`, `/ilan`) | Yok | **Kırmızı** |
| R-08 | İlerleme rozeti (ilan var / başvuru var / doğrulandı) | Yok | **Kırmızı** |
| R-09 | "Kota: paket başına 3 ilan" bilgisi | Rehberde yok, yalnız satış kartında (`kurumsal/page.tsx:132`) | **Sarı** |
| R-10 | Akış haritasında 5. halka (İşveren / İşe al) | 4 halka | **Kırmızı** |
| R-11 | Kariyer → Kurumsal başvuru geçişi | Haritada yok | **Kırmızı** |

**Not:** `WORKFLOW_MODULES`'a kurumsal eklenirse `workflowStepHref`/`workflowInviteHref` doğru çalışır (`/kurumsal` korumalı değil, `/kurumsal/ilanlar` `PROTECTED_KERNEL_PATHS`'te → `next`'li kayıt yolu üretilir, `edge-guard.ts:62-63, 268`). Yani altyapı hazır; eksik olan **veri**.

---

## 4. Operasyonel Eksikler, Kota/Paket Şeffaflığı ve Güvenilirlik

### 4.1 Kota ve paket şeffaflığı

| Konu | Durum | Kanıt |
|---|---|---|
| Paket başına ilan hakkı | ✅ 3, satış kartında yazıyor | `kurumsal-screening-purpose.ts:29`, `kurumsal/page.tsx:132` |
| **Kalan hak göstergesi** | ❌ Hiç yok | `remainingJobs` yalnız `kurumsal-screening-entitlement.ts:89,118,176`; bileşen okuması yok |
| Kota dolduğunda ne olur | ⚠️ Doğru mesaj, **düğmesiz** | `kurumsal-screening-load.ts:221` → `json.ts:177-179` (`purchasePath` düşüyor) |
| Lisans yokken form açık mı | ❌ Evet — 12 alan doldurulur, sonra 402 | `screening-cockpit.tsx:335-455` (form koşulsuz), kapı yalnız POST'ta (`:213-218`) |
| Kapatılan ilan kotadan düşer mi | ❌ Düşmez (bilinçli) | `kurumsal-screening-entitlement.ts:103-108` — **ama kullanıcıya söylenmiyor** |
| Zaten hakkı varken satın alma | ⚠️ Düğme her zaman görünür | `screening-cockpit.tsx:311-329` — kota varsa da "Paketi satın al" basılı |
| Fiyat dürüstlüğü | ✅ Katalog yoksa "Özel Teklif Al" | `kurumsal-offers.ts:32-54`, `showcase-price.ts:16` |

**Bulgu 4.1 (P0): İşveren kaç ilan hakkı kaldığını hiçbir yerde göremiyor.** Üç ilanını açmış işveren dördüncüyü doldurup 402 alana kadar durumu bilmiyor. Panelde "3 ilan hakkından 3'ü kullanıldı · yeni paket" satırı **yok**.

**Bulgu 4.2 (P0): Kota dolduğunda çıkmaz sokak.** `PaymentRequiredError` mesajı `"İlan kotası doldu (3/3). Yeni paket satın al."` (`kurumsal-screening-load.ts:221`) ve istemci bunu düz metin basıyor (`screening-cockpit.tsx:188`). `purchasePath` (`/kurumsal#kurumsal-teklif`) taşınmadığı için işveren "satın al" cümlesini okuyor ama **satın alamıyor**. Dahası o adres bir **ön talep formu** (`kurumsal/page.tsx:169-181`), gerçek kasa değil — gerçek kasa aynı ekranda, üstte (`screening-cockpit.tsx:311`).

### 4.2 "Doğrulanmış İşveren" süreci

| Bileşen | Var mı | Not |
|---|---|---|
| Kolon + miras | ✅ | `b2b.prisma:129-132`; aynı owner+VKN altındaki ilanlara miras (`kurumsal-screening-load.ts:244-253, 266`) |
| VKN/TCKN checksum | ✅ | `kurumsal-screening.ts:342-404` (mod-9/mod-11 + sentetik dizi reddi) |
| Çapraz sahiplik reddi | ✅ | `kurumsal-screening-load.ts:230-243` |
| Süper yönetici rotası | ✅ | `employer-verify/route.ts:29-95` (denetim mührü, fail-closed) |
| **Bekleyen doğrulama kuyruğu** | ❌ | Operatör `jobId`'yi **elle** yazıyor (`admin-ops-actions.tsx:205-214`). İlan listesi yok, arama yok, "bekleyenler" sayacı yok. |
| **İşverenin talep yolu** | ❌ | `/kurumsal` ve kokpitte "doğrulama talep et" düğmesi yok; metin yalnız "Kimlik doğrulaması beklemede" (`screening-cockpit.tsx:471`). |
| SLA / süre bilgisi | ❌ | Hiçbir yerde "1 iş günü" yazmıyor. |
| İşverene görünen sonuç | ⚠️ | Rozet görünür ama **nasıl alınacağı** yazmıyor; `noindex` sonucu (Google'da görünmeme) işverene söylenmiyor. |

**Bulgu 4.3 (P0): Vaat edilen rozet fiilen alınamıyor.** Fiyat kartı "Doğrulanmış işveren rozeti ve kamu dizininde görünürlük" diyor (`kurumsal/page.tsx:133`). Ürün tarafında `verifiedEmployerAt` yalnız `admin/ops` formundan yazılabiliyor; o formun girdisi 8–40 karakterlik **cuid**. Operatörün bunu bilmesinin tek yolu veritabanı. Pratikte rozet **hiç basılmaz** → `listSitemapKurumsalJobSlugs` boş kalır (`kurumsal-screening-load.ts:754-772`) → hiçbir ilan Google'a girmez → satılan "kamu dizininde görünürlük" gerçekleşmez.

**Bulgu 4.4 (P1): Doğrulanmamış ilanla ilgili çelişkili mesajlar.** `/ilan` "Yeni ilanlar işveren doğrulamasından sonra burada görünür" diyor (`ilan/page.tsx:77-78`) ama doğrulanmamışları **listeliyor** (`:96-107`). İlan sayfası adaya "Kurumsal kimlik doğrulaması beklemede" uyarısı basıyor (`ilan/[slug]/page.tsx:98-100`) — dürüst, ama adayın yapabileceği bir şey yok.

### 4.3 Güvenilirlik: veri dürüstlüğü hataları

**Bulgu 4.5 (P0): 80'den fazla başvuruda kokpit bandı yanlış olabiliyor.**
`loadOwnerKurumsalBoard` başvuruları `createdAt: "asc"` + `take: 80` ile çekiyor (`kurumsal-screening-load.ts:359-363`), sonra `rankJobApplications(job.applications, …)` **yalnız bu 80 satır** üzerinden band/rank üretiyor (`:379`). Kalıcı durum ise `persistBands` ile **tüm** başvurular üzerinden yazılıyor (`:424-468`). Sonuç: 81. aday en yüksek puanı aldığında kokpitte ilk 80'den 5 kişi "Mülakata Uygun" görünür; adayın kendi ekranı ise tümü üzerinden hesaplandığı için (`application-status.ts:63-65`) farklı band gösterebilir. **İşveren yanlış kişiyi mülakata çağırır.** Ekranda "ilk 80 gösteriliyor" notu da yok.

**Bulgu 4.6 (P0): 2.900 TL ödeyen işveren cüzdan sayfasında kalıyor, "masa" bağı ölü.**
PayTR tarayıcı dönüşü daima `/cuzdan`'a iner (`PAYTR_MERCHANT_WALLET_RETURN_PATH = "/cuzdan"`, `checkout.ts:36`; `buildPaytrMerchantBrowserReturnUrl` `:432-448`). `/cuzdan` sayfası dönüşü `CuzdanReturnSignal` ile basıyor (`app/(kernel)/cuzdan/page.tsx:64`), ama o bileşenin masa haritası **kurumsalı tanımıyor**:

```26:40:components/kernel/cuzdan-return-signal.tsx
const RETURN_HREF = {
  tezgah: "/tezgah",
  "e-ticaret": "/panel/e-ticaret",
  hibe: "/panel/hibe",
  junior: "/junior",
  cuzdan: "/cuzdan",
} as const satisfies Record<string, Route>;
```
`cuzdanReturnDesk` yalnız `e-ticaret | hibe | junior | tezgah` eşliyor, gerisi `"cuzdan"` (`:46-60`). Üstelik `masa` hiç gelmese bile sunucu niyetten türetiyor (`cuzdan/page.tsx:46`) — ama `deskForPurpose` de kurumsalı bilmiyor (`lib/kernel/payments/verified-purchase.ts:88-114`: yalnız tezgah / commerce / junior / grant).

Sonuç zinciri:

1. İşveren paketi satın alır, PayTR `/cuzdan?sonuc=ok&masa=kurumsal&merchant_oid=…`'a döner.
2. `cuzdanReturnDesk("kurumsal")` → `"cuzdan"`; düğme **"Cüzdanda Kal"** (`:39`), etiket haritasında kurumsal yok.
3. Ekran **"Bakiyen ve satın aldığın paket hesabına işlendi."** diyor (`:118`) — **yanlış**: bu ürün cüzdan bakiyesi yazmaz (`ledgerCreditLineForOrder` kurumsal için `kurumsal-screening` satırı yazar, `order-purpose.ts:220-226`), lisans hakkı verir.
4. GA4 `purchase` olayı `itemId: "cuzdan"` ile basılır (`:89`) — kurumsal satış cüzdan yüklemesi gibi ölçülür.
5. İşverenin `/kurumsal/ilanlar`'a dönen tek yolu yok; elle gitmesi gerekir. Pano zaten tazelenmediği için (aşağıdaki madde) hak görünmez.

**Doğru eşleme yazılmış ama kullanılmıyor:** `components/kernel/kasa-return-panel.tsx:14-33` hem `kurumsal: "/kurumsal/ilanlar"` hem `"İlanlar ve Kısa Listeye Geç"` etiketini taşıyor; `checkout.ts:56-65` `PAYTR_RETURN_DESKS`'e `"kurumsal"` ekliyor. Ama `KasaReturnPanel` yalnız `/kasa/donus`'ta render ediliyor (`app/(public)/kasa/donus/page.tsx:57`) — tarayıcı oraya hiç dönmüyor. Yani kurumsal masa eşlemesi **ölü kod**; `docs/TEDAVI_RAPORU.md:37` ve `checkout.ts:44-55` yorumlarındaki "düzeltildi" iddiası yalnız `?masa=` parametresinin **üretilmesini** kapsıyor, **tüketilmesini** kapsamıyor.

**Bulgu 4.7 (P0): Ödeme sonrası pano tazelenmiyor.** Kokpitteki `PaytrCheckoutIframe` **`onReturn` almıyor** (`screening-cockpit.tsx:327`); karşılaştır: `wallet-top-up-form.tsx:244-252` `onReturn` ile `setIframeUrl(null)` + `router.refresh()` yapıyor. Aynı eksik `upgrade-card.tsx:136` ve `license-checkout.tsx:367`'de de var. Bedeli: işveren ödemeyi yapar, aynı ekranda kalır, hak yazılmamış görünür, "İlanı aç"a basınca **402** alır (üstüne bir de Bulgu 4.6'daki yanlış dönüş).

**Bulgu 4.8 (P1): Başvuru yok, bildirim yok.** `kurumsalJobApplication.create` (`:593-599`) hiçbir bildirim/iş (inngest) tetiklemiyor; `lib/kernel/jobs/inngest.ts` içinde kurumsalın tek işi 90 günlük anonimleştirme (`:832-849`). İşveren yeni başvuruyu ancak sayfayı açınca görür. "İlan açtım, kimse başvurmadı" sanır.

**Bulgu 4.9 (P1): Aday reddedilirse aynı ilana bir daha giremiyor, kimse söylemiyor.** `@@unique([jobId, candidateUserId])` (`b2b.prisma:168`) + `startKurumsalJobExam` mevcut test skorunu idempotent döndürüyor (`:544-557`). Baraj altı aday aynı ilana **yeniden başvuramaz**; ne aday ekranında ne ilan sayfasında bu yazıyor.

**Bulgu 4.10 (P1): "Kısa liste CSV" aslında tüm panoyu indiriyor.** Düğme "Kısa listeyi CSV indir" (`screening-cockpit.tsx:500`), rota tüm başvuruları (test bekleyen, baraj altı dahil) yazıyor (`kurumsal-screening-load.ts:876-888`). Dosya adı da `kisa-liste-*.csv` (`kurumsal-shortlist-csv.ts:131`). İşveren "kısa liste" sanıp 80 satır PII indirir.

### 4.4 İşverenin takılacağı kör noktalar (özet)

| # | Kör nokta | Sonuç |
|---|---|---|
| K-01 | Kaç ilan hakkı kaldığını göremiyor | Doldur → 402. |
| K-02 | Lisans yokken form açık, 10 alan doldurulur | Boşa emek; hata ancak POST'ta. |
| K-03 | Ödeme sonrası cüzdanda kalıyor, pano tazelenmiyor | "Ödedim, açılmadı" + "bakiyen işlendi" yalanı. |
| K-04 | VKN geçersizse **alan altı** uyarı yok, yalnız POST 400 | 10-11 hane deneme yanılma. |
| K-05 | Doğrulanmış rozeti talep edemiyor | noindex, Google'da yok. |
| K-06 | 80+ başvuruda sıralama eksik | Yanlış kısa liste. |
| K-07 | Adaya ulaşamıyor | "Kısa listedesin" ama görüşme yok. |
| K-08 | Başvuru geldiğinde haber yok | İlan ölü sanılır. |
| K-09 | Uzmanlığı yanlış seçerse (hibe köprüsü) ilan sessizce bozulur | Yanlış sınav, yanlış puan. |
| K-10 | Kapalı ilan kotadan düşmüyor, yazmıyor | "Neden 4. ilanı açamıyorum?" |
| K-11 | "Doğrulama bağı" adayın reklam sayfasına gidiyor | İşveren adayın ürününü satın alması için CTA görür. |
| K-12 | CSV "kısa liste" diyor, tüm başvuruları indiriyor | Gereksiz PII indirme. |

---

## 5. Somut Tedavi Önerileri (Önceliklendirilmiş)

### P0 — Kritik UX / Veri / Uyum

| # | Öneri | Dosya / hedef | Kabul ölçütü |
|---|---|---|---|
| P0-1 | **Rehbere Kurumsal modülü ekle.** `WorkflowModuleId`'ye `"kurumsal"`, `WORKFLOW_MODULES`'a 5 adımlı kayıt (paket → ilan+ağırlık → bağlantı paylaş → kısa liste → doğrulanmış rozet), `WORKFLOW_CHAIN`'e 5. halka. | `lib/rehber/workflows.ts:27, 91-96, 112-341`; `workflow-flow-map.tsx:28-67`; `progress.ts:74-113` | `/rehber?modul=kurumsal` 5 adım basar; haritada 5 düğüm var; `/rehber` metni "dört" demez. |
| P0-2 | **Köprüye uzmanlık taşı.** `BRIDGE_QUERY_KEYS`'e `uzmanlik` + `parseBridgeUzmanlik` (allowlist). `screening-cockpit` başlangıç `vertical`'ını buradan okusun; `bridges.ts` hibe → `uzmanlik=GRANT`, e-ticaret → `ECOMMERCE`. | `contextual-bridge-params.ts:92-125`; `bridges.ts:18-41`; `screening-cockpit.tsx:93` | `?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe&uzmanlik=GRANT` → formda "Hibe & Proje" seçili, beceri listesi grant. |
| P0-3 | **Kota göstergesi.** Panoya "3 ilan hakkından N kullanıldı · M kaldı" satırı; yetki yoksa formu **kapat**, yerine tek CTA (satın al / ön talep). | `kurumsal/page.tsx` + `ilanlar/page.tsx` → `loadOwnerKurumsalBoard` yanında `assertKurumsalScreeningEntitlementStandalone`; `screening-cockpit.tsx:294-460` | Lisanssız kullanıcı form yerine tek düğme görür; hak varsa sayaç görünür. |
| P0-4 | **402/403 hatalarını eyleme çevir.** `jsonFromUnknown`'a `purchasePath` taşı veya kokpitte hata kodunu (`quota-exhausted` / `license-missing`) eşle → satın alma düğmesi. Hata metinlerindeki `job-screening-pack` / "katalog" jargonunu kaldır. | `lib/kernel/http/json.ts:156-179`; `kurumsal-screening-load.ts:216-230`; `screening-cockpit.tsx:186-190` | Kota dolunca ekranda ürün adıyla satın alma düğmesi çıkar. |
| P0-5 | **Ödeme dönüşünü kurumsala bağla (iki katman).** (a) `cuzdanReturnDesk` + `RETURN_HREF`/`RETURN_LABEL` haritalarına `kurumsal: "/kurumsal/ilanlar"` ve `deskForPurpose`'a `kurumsal-license:` önekini ekle; cümleyi ürüne göre değiştir ("Paketin hesabına işlendi" ↔ "Bakiyen işlendi"). (b) Kokpitteki iframe'e `onReturn` ver: `setIframeUrl(null)` + `router.refresh()`. | `components/kernel/cuzdan-return-signal.tsx:26-60, 118`; `lib/kernel/payments/verified-purchase.ts:88-114`; `screening-cockpit.tsx:327` (desen: `wallet-top-up-form.tsx:244-252`) | Ödeme sonrası ekranda "İlanlar ve Kısa Listeye Geç" düğmesi; pano hak sayısını gösterir; GA4 `itemId` = `kurumsal`. |
| P0-6 | **80 satır tavanını dürüstleştir.** Ya `take`'i kaldır (sayfalı), ya band hesabını sunucuda `persistBands` ile aynı kaynaktan oku (`status` kolonu), ya da "ilk 80 gösteriliyor" uyarısı + toplam sayı bas. | `kurumsal-screening-load.ts:66-68, 340-395` | 100 başvurulu ilanda kokpit bandı = aday ekranı bandı. |
| P0-7 | **Görüşme daveti.** Kokpit satırına "Görüşmeye çağır" → yeni `POST /api/kurumsal/ilanlar/[id]/davet` (sahiplik + aday `candidateUserId`) → `careerContactRequest` benzeri kayıt; aday panelinde aynı nesne. | `screening-cockpit.tsx:554-607`; yeni rota; `interview-invite.ts` | "Kısa listedesin" diyen aday, işverenin davetini `/career`'de görür. |
| P0-8 | **Doğrulanmış işveren kuyruğu + talep.** `/admin/ops`'a "bekleyen doğrulamalar" listesi (ilan seçmeli, cuid elle yazılmaz). İşverene kokpitte "Doğrulama talep et" (tek tık, durum: beklemede/doğrulandı). | `admin-ops-actions.tsx:200-222`; `ops-desk.ts:213-236`; kokpit `:471` | Rozet satın alınan paketin **çalışan** parçası olur. |

### P1 — MRP Akışı & Modül Entegrasyonu

| # | Öneri | Dosya | Kabul ölçütü |
|---|---|---|---|
| P1-1 | **Tezgâh köprüsü gerçekten soru önersin.** `jobPost`'tan 3 beceri + ağırlık önerisi üret (deterministik eşleme, AI'sız), formda "önerilen" rozetiyle ön-dolu gelsin. Düğme adı "Bu kapsam için eleme kriteri öner". | `lib/tezgah/proposal/bridges.ts:25-36`; `screening-cockpit.tsx:98-99` | Tezgâh → Kurumsal geçişinde 3 kriter hazır ve %100. |
| P1-2 | **Kurumsal → vitrin köprüsü.** Kokpite "Rozetli uzmanlara bak" (`/career/vitrin`) hedefi ekle. | `contextual-bridge-presets.tsx:60-81` | "Vitrinden davet et" adımının bir yüzeyi olur. |
| P1-3 | **"Doğrulama bağı" doğru sayfaya gitsin.** Başvuruya özel `/ilan/<slug>/aday/<token>` özeti: aday adı, ilan kriterleri, ağırlıklı puan, HMAC durumu, "bu puan bu ilanın sınavına aittir". `/vize`'nin ücretli yayın CTA'sı burada gösterilmesin. | `screening-cockpit.tsx:597-600`; yeni sayfa | İşveren tek tıkla "kim, hangi ilan, hangi puan, imza geçerli mi" görür. |
| P1-4 | **Yeni başvuru bildirimi.** Başvuru yazıldıktan sonra işverene e-posta + panel rozeti (inngest işi). | `kurumsal-screening-load.ts:593-599`; `lib/kernel/jobs/inngest.ts` | Panelde "3 yeni başvuru". |
| P1-5 | **İki puanı tek cümleyle uzlaştır.** Kokpit tablosunda "İlan sınavı" ile "serbest YetkinCV" ayrı sütun; farkın nedeni tek satır. | `screening-cockpit.tsx:545-580` | İşveren iki sayıyı görünce açıklama görür. |
| P1-6 | **VKN alanında canlı doğrulama.** `isKurumsalTaxNumber` istemci tarafında da çalışsın; alan altında "VKN 10 hane · TCKN 11 hane" ve anlık hata. | `screening-cockpit.tsx:341-352` | Hatalı numara POST'tan önce yakalanır. |
| P1-7 | **E-posta onayı çıkmaz sokağını kapat.** `KURUMSAL_EMAIL_CONFIRM_REQUIRED` hatasında "Doğrulama e-postasını tekrar gönder" düğmesi. | `job-apply-gate.tsx:251` | Aday çıkmazda kalmaz. |
| P1-8 | **CSV'yi adına uygun yap.** Varsayılan yalnız `SHORTLISTED`; "tüm başvurular" ayrı düğme; başlık "Durum" (Band değil). | `kurumsal-shortlist-csv.ts:76-101`; `screening-cockpit.tsx:500` | Dosya adı ve içerik uyuşur. |
| P1-9 | **Kapalı ilan kotayı tüketir** bilgisini panoya yaz. | `screening-cockpit.tsx:468-505` | "İlanı kapatmak hakkı geri vermez" notu görünür. |

### P2 — Cilalama

| # | Öneri | Dosya |
|---|---|---|
| P2-1 | "Ana sütun" → "Adım 1 · İlanı kur"; "Sıralama" → "Adım 2 · Adaylar"; iki kolona 1/2 rozeti. | `screening-cockpit.tsx:299, 513` |
| P2-2 | "Top 5" → "ilk 5"; "Alt kırılım" → "Beceri puanları"; "kontenjan" → "görüşmeye çağıracağın aday". | `screening-cockpit.tsx:57, 550, 536` |
| P2-3 | `/kurumsal`'a 3 adımlı numaralı şerit: "1 İlanı kur · 2 Adayları gör · 3 70+ ile görüş". | `app/(public)/kurumsal/page.tsx:83-104` |
| P2-4 | Tek hitap: form genelinde **sen** ("Talebini bırak", "İşaretli alanları düzelt"). | `offer-form.tsx:98, 218, 235` |
| P2-5 | "Self-servis" → "Kendin başlat". | `kurumsal/page.tsx:173, 177` |
| P2-6 | Teklif formundan "E-ticaret ajans paketi" seçeneğini çıkar. | `kurumsal-offer-packages.ts:5` |
| P2-7 | `/ilan/[slug]` sayfasında kriterler üç kez basılıyor (PageHeader açıklaması `:116`, liste `:121-129`, `criteriaLine` `:131`, baraj listesi `:134-137`) — tek blok. | `ilan/[slug]/page.tsx:112-138` |
| P2-8 | `/ilan` boş durum cümlesini gerçeğe uydur ("Doğrulanmamış ilanlar listede görünür, aramada çıkmaz"). | `ilan/page.tsx:77-78` |
| P2-9 | Kokpitte "Bu ilana henüz başvuru yok" altına başvuru bağlantısı + "kopyala". | `screening-cockpit.tsx:540` |
| P2-10 | Pano okunamadı / kısa liste okunamadı durumlarına "Yeniden dene" (`router.refresh`). | `screening-cockpit.tsx:461, 508` |
| P2-11 | İlan sayfasında barajı "70/100" yerine "70 ve üzeri puana ulaşan adaylar" gibi sadeleştir. | `ilan/[slug]/page.tsx:116` |

---

## 6. Kanıt Özeti (tek tablo)

| İddia | Kanıt |
|---|---|
| Rehberde kurumsal modülü yok | `lib/rehber/workflows.ts:27, 91-96, 112-341`; `progress.ts:70-113` |
| Hibe köprüsü uzmanlık taşımıyor | `bridges.ts:36-41`; `screening-cockpit.tsx:93` |
| İşveren adaya davet gönderemiyor | `interview-invite.ts:41-50`; `career/contact/route.ts:61-77`; kokpitte davet düğmesi yok |
| Rozet istenemiyor, kuyruk yok | `employer-verify/route.ts:29-84`; `admin-ops-actions.tsx:200-222` |
| Kota görünmüyor | `remainingJobs` yalnız `kurumsal-screening-entitlement.ts:89,118,176` |
| 402'de satın alma yolu düşüyor | `kurumsal-screening-load.ts:216-230` → `json.ts:157-159` |
| 80 satır tavanı bandı bozuyor | `kurumsal-screening-load.ts:66-67, 359-363, 379`; `:425-469` |
| Ödeme sonrası pano tazelenmiyor | `screening-cockpit.tsx:327` (onReturn yok) ↔ `wallet-top-up-form.tsx:244-252` |
| Ödeme dönüşü kurumsalı tanımıyor | `paytr/checkout.ts:36`; `cuzdan-return-signal.tsx:26-60, 118`; `verified-purchase.ts:88-114`; `kasa-return-panel.tsx:19,30` (ölü eşleme) |
| "Kısa liste CSV" tüm başvuruları yazar | `kurumsal-screening-load.ts:875-888`; `kurumsal-shortlist-csv.ts:76-101` |
| `/ilan` boş durum metni kodla çelişiyor | `ilan/page.tsx:77` ↔ `kurumsal-screening-load.ts:704-746` |
| Jargon örnekleri | `kurumsal-screening-load.ts:219, 222`; `screening-cockpit.tsx:299, 512`; `kurumsal-screening.ts:254, 508` |
| Hitap karışıklığı | `offer-form.tsx:98, 218, 235` |
| "Band" CSV başlığı | `kurumsal-shortlist-csv.ts:82` |
