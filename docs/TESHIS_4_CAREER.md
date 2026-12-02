# Teşhis 4 — `/career` İlk Kullanım, MRP Entegrasyonu ve `/rehber` Uyum Denetimi

- **Tarih:** 2 Aralık 2026
- **Tür:** Teşhis. Bu turda **hiçbir kaynak dosya değiştirilmedi**; yalnız bu belge eklendi.
- **Kapsam:** `app/career/*`, `app/(public)/career/vitrin/page.tsx`, `app/(public)/vize/[id]/page.tsx`, `app/(kernel)/pasaport/page.tsx`, `components/career/*` (25 dosya), `lib/career/*` (yetkincv, yetkincv-store, yetkincv-bank, yetkincv-options, job-matcher, job-match-load, talent-directory, talent-directory-load, k-anonymity, public-talent, public-talent-load, tezgah-portfolio, desk-brief, desk-load, desk-sync, hibe-proof, cv-store, cv-privacy, cv-model, live, load, engine, engine runtime, action-plan, roadmap, swot, stamp-surface), `lib/copy/sen-voice/career.ts`, `lib/copy/sen-voice/career-coach.ts`, `lib/copy/sem-keywords.ts`, `lib/rehber/workflows.ts`, `lib/rehber/progress.ts`, `components/rehber/*`, `lib/kernel/proof/*`, `lib/kernel/passport/*`, `lib/sales/kurumsal-screening*.ts`, `components/commerce/os-cockpit.tsx`, `components/tezgah/pro-studio-preview.tsx`, `components/kurumsal/job-apply-gate.tsx`.
- **Soru:** Aday `/career` ekranını ilk kez açtığında "kullanımı son derece kolay, etkisi mükemmel, tüm modüller birbirine tam entegre bir MRP" hissini yaşıyor mu? `/rehber` bu ekranı doğru anlatıyor mu?

## 0. Yönetici özeti

| Boyut | Durum | Tek cümle |
|---|---|---|
| İlk bakış / 5 saniyede akış | **Kırmızı** | Ekranda sıra yok: 12 bölüm art arda yığılıyor, "dikey" kelimesi hiç geçmiyor, vitrine giden birincil bağ yok. |
| Sıfır jargon | **Kırmızı** | "Mühürlü puan kartı", "vize", "sicil", "damga", "dikey", "baraj", "ağırlık matrisi", "Teklif Kapısı", "görev paketi" ve sunucu hatası olarak ekrana çıkan **"v1 zarfı okunamadı."** |
| MRP entegrasyonu | **Kırmızı** | Sınavı geçmek **rozet üretmiyor**; çalışma odası görevlerinin **2/4'ü teslim edilemiyor**; Hibe tarafında çalışma odası **hiç yok**; işveren adaya **mesaj gönderemiyor**. |
| `/rehber` uyumu | **Kırmızı** | Rehber "Kayıt Gerekmez" diyor, sınav **giriş istiyor**; "1 dakikada rozet" diyor, **rozet yok**; "kanıt bağını al → `/pasaport`" diyor, **YetkinCV mühürü pasaportta görünmüyor**. |
| Gizlilik / KVKK | **Kırmızı** | "Verilerimi sil" **vize damgalarını silmiyor**; tezgâh çıktı gövdesi kamu kartında **maskesiz** yayınlanıyor; vitrin görünürlüğünün **ücretli** olduğu hiçbir yerde yazmıyor. |
| Operasyonel dürüstlük | **Sarı** | Deneme hakkı (3/30 gün), süre (45 dk), yayın mührü ve K-anonimlik kuralı kullanıcıya anlatılmıyor; vitrin boş durumu **"60 soruluk sınav"** diyor (gerçek: 8). |

**Sonuç:** Bugünkü hâli "çok kartlı, birbirine link veren bir kariyer panosu". "Kanıtla ve eşleş" bandı için üç şey eksik: **(1)** sınavı geçmenin *ürün çıktısı* olmaması (rozet doğmuyor), **(2)** çıktının vitrine ve ilana *aktarılmaması*, **(3)** rehberin anlattığı ile ekranın aynı olmaması.

En pahalı üç kusur:

1. **Sınavı geçen aday eli boş kalıyor.** `sealYetkinCvSitting` yalnız `YetkinCvSeal` satırı yazar; "rozet" bandını besleyen `CareerVisaStamp` **hiçbir zaman YetkinCV'den üretilmez** (`lib/kernel/proof/prisma-read.ts:224-242` yalnız akademi sertifikası, freelancer teslimi ve hibe başvurusu listeler). 82 alan aday "Mühürlü puan kartı" görür, hemen altındaki "Rozet özeti" **"Henüz YetkinCV puanın yok"** der (`components/career/merit-seal-band.tsx:23-44`).
2. **Vitrin ücretli, kimse söylemiyor.** `/career/vitrin` yalnız `sealedPublication: true` + `score >= 70` satırları okur (`lib/career/talent-directory-load.ts:76-82`); bu bayrağı açan tek yol `POST /api/career/yetkincv/purchase` (katalog tutarı). `/career` bu ürünü **hiç anmıyor**; rehber "≈ 1 dk · otomatik" diyor.
3. **Raporun sorduğu 3 adımın 3'ü de kırık.** "Dikey seç" → ekranda "dikey" yok; "sınavı geç" → rozet yok; "roz etini vitrine taşı" → `/career` içinde `/career/vitrin` bağı yok (yalnız 90 gün kartında, yalnız damga varsa).

---

## 1. İlk Bakış & Kullanım Kolaylığı (Sıfır Jargon & Aday Yolculuğu Denetimi)

### 1.1 `/career` girişli görünümün gerçek sırası

`app/career/page.tsx:190-275` tek bir dikey yığın basıyor. Bölüm sırası:

| # | Bölüm | Kaynak | İlk izlenim |
|---|---|---|---|
| 1 | Başlık + 2-4 buton (Yetkinlik kartı / Uzmanlık Portföyü / Tezgâh / Freelancer) | `page.tsx:192-216` | Dört farklı yön; hangisinin "ilk adım" olduğu yazmıyor. |
| 2 | **YetkinCV istasyonu** (kendi içinde "Adım 1/2/3") | `page.tsx:220` | Sayfanın tek numaralı akışı burada; dışarıda numara yok. |
| 3 | YetkinCV stüdyosu (yapılandırılmış CV formu) | `page.tsx:221` | İkinci "YetkinCV" başlığı: kullanıcı hangisinin asıl olduğunu bilmiyor. |
| 4 | Başvuru durumun (boşsa **hiç basılmaz**) | `page.tsx:222` | Yeni aday için görünmez. |
| 5 | Görüşme davetleri (boşsa **hiç basılmaz**) | `page.tsx:223` | Yeni aday için görünmez. |
| 6 | Rozet özeti (Liyakat bandı) | `page.tsx:224-228` | Sınavdan önce "puanın yok" diyen kart. |
| 7 | **Köprü şeridi** (Kurumsal / E-Ticaret) | `page.tsx:229` | Akışın ortasında "başka odaya git" daveti. |
| 8 | Portföy çıktıları (Tezgâh kayıtlı) | `page.tsx:230-241` | Yalnız doluysa; boş durumu yok. |
| 9 | Sana uygun kurumsal ilanlar | `page.tsx:242` | Puan yoksa "YetkinCV puanını aç" butonu. |
| 10 | SWOT + 30/60/90 | `page.tsx:243` | Kanıt yokken de basılıyor (boş kadran). |
| 11 | Çalışma odası görevleri | `page.tsx:244` | Genelde boş: "Aktarılmış görev paketi yok." |
| 12 | AI kariyer koçu | `page.tsx:245` | Üçüncü "CV" yüzeyi. |
| 13 | Gizlilik (KVKK) | `page.tsx:246` | Akışın en altında, yıkıcı aksiyon. |
| 14 | Paylaşım rehberi butonları + paylaşım rehberi + dipnot + SSS | `page.tsx:248-274` | Aynı mesaj iki kez (bkz. 1.4). |

**Bulgu 1.1 (P0): Global sıra yok.** Kullanıcının 5 saniyede cevaplaması gereken "ben şimdi ne yapacağım?" sorusunun tek cevabı, 2. bölümün içindeki mikro adımlar: `"CV girişi → Vaka testi → Mühürlü kart"` (`components/career/yetkincv-station.tsx:121`). Bu sıra, ürünün gerçek hunisiyle de çelişiyor: ürün "dikey seç → sınav → rozet → vitrin → ilan" diyor, ekran "önce CV metnini yaz" diyor. Aday CV'si hazır değilse ilk kapıda durur.

**Bulgu 1.2 (P0): "Dikey" kavramı ekranda yok.** İstenen akışın 1. adımı "Dikeyini seç". Canlı ekranda aynı şey üç ayrı adla geçiyor:

| Yüzey | Etiket | Kaynak |
|---|---|---|
| Sınav formu | "Uzmanlık" (select) | `yetkincv-station.tsx:151-153` |
| Vitrin filtresi | "**Dikey**" (select) | `app/(public)/career/vitrin/page.tsx:105-108` |
| Rehber | "uzmanlık alanı" | `lib/rehber/workflows.ts:305` |
| API hatası | "Uzmanlık listeden seçilir." | `lib/career/yetkincv.ts:529` |

**Bulgu 1.3 (P1): İki ayrı dikey listesi birbirini tutmuyor.** Sınav 5 dikey sunuyor (`lib/career/yetkincv-options.ts:9-15`): E-Ticaret, **Hibe & Proje Yönetimi**, **Dijital Pazarlama**, **Ofis & Operasyon**, **Yazılım/AI**. Vitrin 6 dikey sunuyor (`lib/career/talent-directory.ts:27-34`): E-Ticaret, **Ofis & Veri**, **Sosyal Medya**, **Chatbot**, Prompt, **Hibe & Proje Yönetimi**. Aday "Dijital Pazarlama" sınavına girer, vitrinde "Sosyal Medya" etiketiyle çıkar (`SLUG_VERTICAL` eşlemesi: `marketing → sosyal`), "Yazılım/AI" sınavına giren "Chatbot" altında listelenir. Aday kendi kartını aradığı etiketi bulamaz.

**Bulgu 1.4 (P1): Aynı mesaj iki kez, boşa tıklama.** `SealShareGuideButtons` (`page.tsx:248-250`) ve `SealShareGuides` (`page.tsx:251-253`) ikisi de rozet yokken "Önce YetkinCV vaka testini geç…" basıyor (`seal-share-guides.tsx:117-129` ve `:170-179`). Rozet varken de üstteki iki buton sadece aynı sayfadaki çapaya kaydırıyor (`href="#career-seal-guides"`) — kullanıcı için "tıkladım, hiçbir şey olmadı".

**Bulgu 1.5 (P0): Alt bantta çıplak modül adları.** `page.tsx:263-271` iki buton: sadece "E-ticaret" ve "YetkinHibe". Neden orada oldukları, ne yapacakları yazmıyor.

**Bulgu 1.6 (P1): Kabuk değişiyor.** `/career` `AppShell` (kenar çubuğu) içinde (`app/career/layout.tsx:5-10`), ama alt yol `/career/vitrin` `(public)` grubunda ve `PublicTopBar` ile basılıyor (`app/(public)/layout.tsx:17-22`). Aynı ürünün ana yüzeyinden alt yüzeyine geçerken navigasyonun tamamı değişiyor.

### 1.2 Jargon envanteri (adaya/işverene yabancı)

| # | Canlı metin | Yer | Neden sorunlu | Öneri |
|---|---|---|---|---|
| J-01 | **"v1 zarfı okunamadı."** | `lib/ui/parse-rail-json.ts:29-31` → `yetkincv-station.tsx:58`, `career-cv-editor.tsx:65`, `ai-career-studio.tsx:93` | Sunucu sözleşmesi terimi **doğrudan adaya** basılıyor. | Kullanıcıya: "İşlem tamamlanamadı, yeniden dene." Teknik kod log'a. |
| J-02 | "Mühürlü puan kartı" | `components/career/yetkincv-card.tsx:9` | "Mühür" bir metafor; aday ne kazandığını anlamıyor. | "Doğrulanmış puan kartın" |
| J-03 | "Baraj 70 geçildi." / "Baraj 70 altı. **Bu kayıt geçiş değildir.**" | `yetkincv-card.tsx:18-19`; `yetkincv-summary-card.tsx:38-39` | "Baraj" + "kayıt geçiş değildir" iki teknik kavram tek satırda. | "70 barajını geçtin — puanın doğrulandı." / "Puanın 70'in altında; bu sonuç belge sayılmaz." |
| J-04 | "Ağırlıklı puan, YetkinCV **alt beceri puanın** ile ilanın **ağırlık matrisinden** hesaplanır." | `components/career/job-match-panel.tsx:18-20` | "Alt beceri", "ağırlık matrisi" — İK mühendisliği dili. | "İlanın istediği becerilerle puanını karşılaştırdık." |
| J-05 | Rozet: **"Geliştirilebilir / Koçluk Fırsatı"**, **"Baraja 8 Puan Kaldı · Son 12 Gün"** | `lib/career/job-matcher.ts:10-11, 90-92` | "Koçluk fırsatı" aday için olumsuz/soyut; "baraja" jargon. | "Bu ilan için 8 puan eksiksin · 12 gün kaldı" |
| J-06 | **"YetkinCV Puanın Uygun (82/70)"** | `lib/career/job-matcher.ts:88-90` | Parantez "82 bölü 70" gibi okunuyor. | "Puanın uygun · 82 (baraj 70)" |
| J-07 | "**YetkinCV stüdyosu**", "Başlık / hedef rol", "**Yetkinlik etiketleri (virgülle)**" | `career-cv-editor.tsx:80-92, 124` | "Stüdyo" form için ağır metafor; "virgülle" bir ayraç talimatı. | "CV bilgilerin"; etiket alanı çip girişi. |
| J-08 | "**Kamu kartında iletişim talebi formuna izin ver (KVKK)**" | `career-cv-editor.tsx:132` | Onay kutusunda mevzuat kısaltması. | "İşveren bana buradan mesaj gönderebilsin" + küçük "KVKK aydınlatma" bağı. |
| J-09 | "**Portföy Çıktıları (Tezgâh Kayıtlı)**" | `page.tsx:231` | Parantez içi sistem etiketi. | "Tezgâh'ta ürettiklerin" |
| J-10 | "Bu paketler yalnız senin odandadır. Kamu ilanı açılmaz. Kısayol **ilgili teknik tezgâhı** açar." | `components/career/desk-board.tsx:11-14` | "Teknik tezgâh" + ne olduğunu değil ne olmadığını söyleyen cümle. | "Bu görevler yalnız sana görünür." |
| J-11 | "Hibe başvurusu **vize damgası**, **sicil**, **kamuya açık kanıt bağı**" | `lib/kernel/passport/display.ts`, `stamp-surface.ts` üzerinden `merit-seal-band.tsx`, `seal-share-guides.tsx` | Aynı nesne (doğrulanmış kayıt) dört adla: mühür / damga / vize / rozet / kanıt bağı. | Tek sözlük: **rozet** = tek kayıt, **doğrulama bağı** = link. |
| J-12 | "**Teklif Kapısı**", "**Erişim Hakkı** açık/kapalı", "**8 ders + baraj 70**" | `lib/copy/sen-voice/career.ts:48-56` | Ölü metin: `VisaScopeBoard`/`EmployerGateway` hiçbir sayfada render edilmiyor (bkz. 1.5). | Sil veya canlı yüzeye taşı; bugünkü hâliyle yanıltıcı. |
| J-13 | "Sınav oturumu bulunamadı.", "Şık indeksi geçersiz.", "Mühür kaydı okunamadı.", "**Sınav motoru puanı uyuşmadı.**" | `lib/career/yetkincv.ts:531-562`, `yetkincv-store.ts:214-312` | Bunlar 400 gövdesi olarak istemciye dönüyor; istemci `parsed.error`'ı basıyor. | Kullanıcı metni + ayrı `code`. |
| J-14 | "Cevap listesi geçersiz." | `yetkincv.ts:561` | Form hatası değil, protokol hatası gibi. | "Cevapların bir kısmı eksik. Her soruda bir şık seç." |

### 1.3 Sınav / rozet akışının gerçek davranışı

| Adım | Ekranda görünen | Gerçek |
|---|---|---|
| Hedef pozisyon | 3 seçenek: Kurumsal Çalışan / Uzman / Freelancer | Serbest sınavda **hiçbir hesaba girmez**; yalnız karta yazılır. |
| Uzmanlık | 5 dikey | 12 soruluk bankadan **8 soru** seçilir (`lib/career/yetkincv.ts:46`). |
| Süre | **Gösterilmiyor** (`expiresAt` state'e alınıyor ama hiç basılmıyor: `yetkincv-station.tsx:31, 73`) | 45 dakika (`YETKINCV_SITTING_MS`). Süre dolunca **tüm cevaplar kaybolur**, hata ancak submit'te: "Sınav süresi doldu. Yeniden başlat." (`yetkincv-store.ts:224-226`). |
| Deneme hakkı | **Gösterilmiyor** | Dikey başına 30 günde **3**. 4. denemede hata (`yetkincv-store.ts:133-147`). |
| CV özeti | "CV özeti" alanı, min/max yazmıyor | 40–6000 karakter; hata ancak submit'te (`yetkincv.ts:541-545`). |
| Baraj | Kart: "Baraj 70 geçildi/altı" | 8 soruda üretilebilen puanlar 0/12/25/37/50/62/75/88/100. **70 hiçbir zaman elde edilemez**; gerçek eşik 6/8 = 75. "70" ile "62" arasında ara basamak yok. |
| Rozet | Rehber: "rozet kazanılır" | **Rozet üretilmez** (bkz. 2.1). Kart yalnız puan + beceri kırılımı gösteriyor. |
| Vitrin | Hiç anılmıyor | **Ücretli** yayın mührü gerekiyor (`sealedPublication`). |

**Bulgu 1.7 (P0): Misafirin emeği çöpe gidiyor.** Oturumsuz `/career` de aynı istasyonu basıyor (`public-career-panel.tsx:39`). Misafir hedef pozisyonu seçip 6000 karaktere kadar CV yazabiliyor; ancak buton "Giriş yap ve testi başlat" (`yetkincv-station.tsx:183-190`) ve `next=/career`'a dönüyor — **yazdığı metin kayboluyor**. Buton, formun en altında ve ancak doldurduktan sonra fark ediliyor.

**Bulgu 1.8 (P2): Yeniden çözmede dikey sıfırlanıyor.** `initialCard` dolu geldiğinde "Testi yeniden çöz" kartı temizliyor ama `roleId`/`verticalId` state'i varsayılan `corporate`/`ecommerce`'te kalıyor (`yetkincv-station.tsx:37-38, 236-241`). Hibe sınavını tekrarlamak isteyen aday sessizce e-ticaret sınavına girer.

**Bulgu 1.9 (P1): Boş durumlar birbirini tutmuyor.**

| Yüzey | Boş metni | Sorun |
|---|---|---|
| Rozet bandı | "Henüz YetkinCV puanın yok. CV özetini yapıştır, uygulamalı vaka testini çöz; **doğrulama bağın burada görünür.**" (`merit-seal-band.tsx:40-43`) | Kart **bağ basmıyor**, rozet listeliyor. Söz tutulmuyor. |
| Rozet bandı (dolu) | "Henüz kanıt satırı yok" (`career.ts:106`) — tezgâh çıktısı 3 tane olsa bile | `proofCount` yalnız **vizeye bağlı** satırları sayıyor (`lib/career/live.ts:40-44`), tezgâh çıktıları dışarıda. Aynı sayfada alt kartta 3 çıktı listelenirken üstte "yok" deniyor. |
| Çalışma odası | "Aktarılmış görev paketi yok." (`desk-board.tsx:16`) | Nasıl görev açılacağı yazmıyor (e-ticarette gizli). |
| Başvurular / davetler | **hiç basılmıyor** (`application-status-cards.tsx:11-13`, `interview-invite-panel.tsx:60-62`) | Aday davet geldiğinden haberdar olmuyor; bölüm yoksa yok. |
| Vitrin | "Henüz yayınlanmış profil yok. İlk profili sen oluştur: **60 soruluk** sınavı çöz." | Sayı yanlış (8); ücret hiç yok (bkz. 4.1). |

### 1.4 5 saniye testi

**Cevap: Hayır, geçmiyor.** Üç somut neden:

1. **Sıra yok.** Sayfada tek bir "1." numarası var, o da sınavın *içinde* ve yanlış sırada ("CV girişi" önce).
2. **Kelime yok.** "Dikey" ekranda geçmiyor; "Uzmanlık" deniyor ve iki farklı listede iki farklı kümeye karşılık geliyor.
3. **Hedef görünmüyor.** "Rozetini vitrine taşı" adımının hedefi (`/career/vitrin`) bu sayfadan bağlanmıyor; görünür tek bağ üst menüdeki "Yetenek Vitrini" ve 90 gün kartındaki "Yetenek vitrinine bak" (`lib/career/roadmap.ts:84`, yalnız `stampTitles.length > 0` iken).

---

## 2. Modüller Arası MRP Entegrasyonu ("Kanıtla ve Eşleş" Kontrolü)

### 2.1 Tezgâh ↔ Kariyer

| Akış | Kod | Durum |
|---|---|---|
| Tezgâh çıktısını portföye ekle | `components/tezgah/output-portfolio.tsx:119-162` → `POST /api/career/portfolio` → `lib/career/tezgah-portfolio.ts:21-64` | **Çalışıyor.** `sourceKey: tezgah:<id>`, `outputHash = sha256(gövde)`, idempotent. |
| `/career`'de görünme | `page.tsx:230-241` + `lib/career/tezgah-portfolio.ts:68-78` | Başlık + 280 karakterlik gövde. |
| Doğrulama izi | `outputHash` alanı yazılıyor ama **hiç basılmıyor** | Aday "doğrulanmış kanıt" göremiyor; kriptografik iz yalnız veritabanında. |
| Tekrar açma | yok | Portföy satırından çıktıya geri bağ yok; kullanıcı `/tezgah` arşivine kendi gidiyor. |
| Sınava hazırlık köprüsü | `TEZGAH_SEAL_LABEL` = "YetkinCV ile Doğrula →" (`lib/tezgah/catalog.ts:859-877`), hedef her araçta `/career#yetkincv` | Köprü var ama **veri taşımıyor**: çıktı metni CV özetine ön-dolmuyor; aday aynı işi yeniden yazıyor. |
| Kamu kartında görünme | `lib/career/public-talent-load.ts:58-70` | Tezgâh çıktıları **kullanıcının tüm damgalarının kartında** (featured damgaya bağlı değil) çıkıyor. |

**Bulgu 2.1 (P0): Sınavı geçmek rozet üretmiyor.** Zincir şu: `sealYetkinCvSitting` → `YetkinCvSeal` (puan kaydı). "Rozet" olarak sayılan tek nesne `CareerVisaStamp`; onu üreten tek yol `issueCareerVisaStamp` ve kaynağı yalnız üç kanıt türü: `ACADEMY_CERTIFICATE`, `FREELANCER_RELEASE`, `YETKINHIBE_PROJECT` (`lib/kernel/proof/prisma-read.ts:224-242`). YetkinCV mührü bu listede yok. Sonuç:

- 82 alan aday → "Mühürlü puan kartı 82/100 · Baraj 70 geçildi" görür.
- Hemen altındaki bant: "Henüz YetkinCV puanın yok" (`merit-seal-band.tsx:40-43`).
- AI koç: "Bağlanacak doğrulanmış rozet yok." (`ai-career-studio.tsx:206-207`).
- `/rehber` ilerlemesi: Kariyer 1-2 **tamamlanmamış** görünür (`lib/rehber/progress.ts:108-114`).

Yani ürünün ana vaadi ("sınavı geç → rozet") **hiçbir yerde kodlanmamış**; sadece metinlerde var.

**Bulgu 2.2 (P1): Tezgâh çıktısı "kanıt" sayılmıyor, "rozet" sayılmıyor, sınava girmiyor.** Üç ayrı portföy kavramı var ve hiçbiri diğerine dönüşmüyor:

| Kavram | Tablo | Nerede görünür | Ne işe yarar |
|---|---|---|---|
| Tezgâh çıktısı | `tezgahOutput` | `/tezgah` arşivi | Hiçbir şey |
| Kamu portföyü (tezgâh) | `careerPortfolioItem` (`visaStampId = null`) | `/career` alt kart + `/vize/<stampId>` | Vitrin dizinine **girmez** (`talent-directory-load.ts` yalnız `yetkinCvSeal` okur) |
| Vize portföyü | `careerPortfolioItem` (`visaStampId` dolu) | Rozet bandı, pasaport | Yalnız akademi/freelancer/hibe damgasıyla doğar |

### 2.2 E-Ticaret & Hibe ↔ Kariyer (çalışma odası)

| Akış | Kod | Durum |
|---|---|---|
| E-Ticaret kokpitinden görev aç | `components/commerce/os-cockpit.tsx:1214-1260` → `lib/commerce/os-service.ts:1117-1190` → `careerDeskTask` | **Çalışıyor.** 4 görev türü. |
| Kariyer ekranında bulma | `page.tsx:244` → `desk-board.tsx:9-43` | Kart sayfanın **11. bölümü**; AI koçun üstünde, KVKK'nın üstünde. Görev yoksa tek satır. |
| Üretime alma | `desk-start-button.tsx:13-53` → `POST /api/career/desk` | **Çalışıyor** (OPEN → IN_PROGRESS). |
| Tezgâha gitme | `careerDeskBenchLinks` → `/tezgah?tool=…&desk=<id>` (`catalog.ts:684-691`) | Bağ var. |
| **Teslim etme** | `readCareerDeskDelivery` yalnız 3 aracı kabul ediyor (`desk-brief.ts:214-222`); tezgâhta "Teslimat Olarak Ekle" yalnız `pro-studio-preview` içinde (`pro-studio-preview.tsx:242-244, 537-539`) | **Kırık.** |

**Bulgu 2.3 (P0): 4 görev türünün 2'si asla teslim edilemiyor.** `CAREER_DESK_BENCHES` eşlemesi (`desk-brief.ts:24-31`):

| Görev türü | Tezgâh | Teslim düğmesi var mı? |
|---|---|---|
| `PHOTO_STUDIO` | studio-photo / technical-drawing | ✅ |
| `SITE_EDIT` | saas-builder | ✅ |
| `MARKETPLACE_SEO` | **pazaryeri** | ❌ (pazaryeri aracında desk teslimi yok) |
| `ADS_MANAGEMENT` | **reklam** | ❌ |

İki görev `IN_PROGRESS`'te sonsuza kadar kalır; `planCareerDeskMutation` DELIVERED dışındaki her geçişi kapalı sayar (`desk-brief.ts:259-273`) → "Bu durum geçişi kapalı." (409, `desk-sync.ts:41-44`). E-ticaret kokpitinde "Çalışma odasında aç →" diyen işveren/esnaf, kariyer ekranında çıkmaz sokak bulur.

**Bulgu 2.4 (P0): Hibe tarafında çalışma odası yok.** `attachHibeApplicationAsCareerProof` (`lib/career/hibe-proof.ts:20-50`) ve `POST /api/career/hibe-proof` (`app/api/career/hibe-proof/route.ts:17-53`) **hiçbir istemciden çağrılmıyor** (tüm ağaçta tek eşleşme: kendi tanımı ve testi). Yani "Hibe panelinden açılan çalışma odası görevi" diye bir yüzey **yok**. Hibe'nin kariyere tek bağı `HibeContextualBridges` → `/career/vitrin?dikey=hibe` (`lib/copy/sen-voice/bridges.ts:32-35`): işletme sahibini *başkasının* uzman kartına götürüyor — kendi kanıtına değil.

**Bulgu 2.5 (P1): Hibe başvurusu otomatik "rozet" oluyor.** `syncCareerVisaStamps` her `/career` açılışında **tüm** hibe başvurularını vize damgasına çeviriyor (`lib/kernel/proof/prisma-read.ts:188-203` + `lib/career/load.ts:17-26`). Başvuru durumu filtrelenmiyor (taslak mı, gönderildi mi?). Sonuç: "Rozet özeti" bandında "3 doğrulanmış rozet" yazıp altında 3 hibe taslağı listelenebiliyor. Dahası `/rehber` Kariyer 1-2 adımını **tamamlandı** işaretliyor (bkz. 3.2) — sınava hiç girmemiş kullanıcıda.

### 2.3 Kariyer ↔ Kurumsal

| Akış | Kod | Durum |
|---|---|---|
| 70+ kartın vitrinde görünmesi | `talent-directory-load.ts:75-82` (`sealedPublication: true` + `score >= 70`) | **Ücret şartı var**; 70+ tek başına yetmiyor. |
| Vitrinden karta gitme | `vitrin/page.tsx:188-195` | `/vize/<stampId>` (damga) — **YetkinCV kartı değil**. |
| Açık ilana başvuru | `job-match-panel.tsx:52-57` → `/ilan/<slug>` | Bağ var. |
| Eşleşme puanı | `lib/career/job-match-load.ts:63-104` → `loadLatestYetkinCvCard` becerileri | Serbest sınavın **8 soruluk** kırılımı. |
| Başvuru puanı | `startKurumsalJobExam` ayrı oturum açar, yalnız ilanın kriter becerilerini sorar (`kurumsal-screening-load.ts:571-578`) | **İkinci sınav**. |
| Sonuç | `submitKurumsalJobExam` → `weightedScreeningScore` (`:653-687`) | İlan ağırlıklarıyla **yeniden** hesaplanır. |
| İşverenin adaya ulaşması | `POST /api/career/contact` → `careerContactRequest` | **Kırık** (bkz. 2.7). |

**Bulgu 2.6 (P0): Aynı aday için iki farklı puan.** `/career` "YetkinCV Puanın Uygun (**82**/70) — Hemen Başvur" diyor (`job-matcher.ts:172-186`). Aday ilana gidip başvuruyor; sistem 4-6 becerilik yeni bir sınav açıyor ve ağırlıklı puan **61** çıkıyor → "Baraj 70. Ağırlıklı puanın kayda geçti." (`job-apply-gate.tsx:180-184`). Adayın gördüğü tek sayı ile sonuç arasında kopukluk var; "neden düştü?" sorusunun cevabı ekranda yok. Ayrıca ilan kartındaki koçluk planı (`buildJobGapRoadmap`) "X puanını +N artırmalısın" diyor — bu artış ancak **serbest** sınavda mümkün; ilan başvurusunda aynı sorular sorulduğu için aday aynı soruyu bilmiyorsa puanı değiştiremiyor.

**Bulgu 2.7 (P0): İşveren adaya mesaj gönderemiyor.** Vitrin başlığı "**İletişim doğrudan kart sahibiyle.**" diyor (`vitrin/page.tsx:93-96`). Ama:

- `/vize/<stampId>` sayfası `PublicTalentBoard`'u `contactEnabled` **vermeden** basıyor (`app/(public)/vize/[id]/page.tsx:307`) → `contactEnabled=false` varsayılanı (`public-talent-board.tsx:74-82`) → `TalentContactForm` hiç render edilmiyor.
- `/vize/<sha256>` yolunda form var ama iki şart: oturum + adayın opt-in'i (`vize/[id]/page.tsx:208-210`). Yani **hesabı olmayan işveren** (kamu ziyaretçisi) mesaj atamıyor.
- Form "İletişim Talebi Gönder" diye adlandırılmış (`talent-contact-form.tsx:70`), adayın ekranında ise "**Görüşme davetleri**" başlığıyla çıkıyor (`interview-invite-panel.tsx:64`). Aynı nesne iki farklı isimle: bir tarafta talep, diğer tarafta davet.

**Bulgu 2.8 (P1): "Doğrulanmış işveren" ile eşleşme arasında bağ yok.** İlan sahibinin `employerVerified` durumu ilan sayfasında rozet olarak var (`ilan/[slug]/page.tsx:98-110`), ama kariyer eşleşme kartında hiç gösterilmiyor (`job-match-panel.tsx:28-48`). Aday, "Doğrudan Başvuruya Uygun" dediği ilanın kimliği doğrulanmamış olabileceğini göremiyor.

### 2.4 MRP skoru (modül × modül)

| Bağ | Var mı | Veri akıyor mu | Kullanıcı buluyor mu | Not |
|---|---|---|---|---|
| Tezgâh → Portföy | ✅ | ✅ | ✅ (düğme çıktı yanında) | Hash gösterilmiyor |
| Tezgâh → Sınav | ⚠️ bağ var | ❌ | ✅ | Metin taşınmıyor |
| Tezgâh çıktısı → Rozet | ❌ | ❌ | — | Kanıt zinciri kopuk |
| E-Ticaret → Görev | ✅ | ✅ | ⚠️ (11. bölüm) | 2/4 tür teslim edilemez |
| Görev → Tezgâh | ✅ | ✅ | ✅ | Sadece 3 araç |
| Hibe → Görev | ❌ | ❌ | — | Yüzey yok |
| Hibe → Rozet | ✅ (otomatik) | ✅ | ⚠️ | Durum filtresi yok |
| Sınav → Rozet | ❌ | ❌ | — | **Ana vaat kırık** |
| Sınav → Vitrin | ⚠️ ücretli | ✅ | ❌ | Ekranda anılmıyor |
| Vitrin → İlan | ⚠️ | — | ⚠️ | Kartta ilan bağı yok |
| İlan → Sınav | ✅ | ✅ | ✅ | İkinci sınav |
| İşveren → Aday | ⚠️ API var | — | ❌ | Form render edilmiyor |

---

## 3. `/rehber` Sayfası ile Birebir Uyum Denetimi

Kaynak: `lib/rehber/workflows.ts:290-341` (career modülü), `lib/rehber/progress.ts:104-114, 196-206`.

### 3.1 Adım adım karşılaştırma

| # | Rehber ne diyor | Canlı ne var | Durum |
|---|---|---|---|
| Modül `blurb` | "Ücretsiz yetkinlik testinden, işverene gösterebileceğiniz doğrulanabilir kanıt bağlantısına." | Puan ücretsiz ✅, bağ ücretsiz ✅ (özet kart), kamu görünürlüğü ücretli ❌ | **Kısmen** |
| Modül `outcome` | "Sunucuda hesaplanmış yetkinlik puanı, **onaylı rozet** ve işverene gönderilebilir doğrulama bağı." | Puan ✅, doğrulama bağı ✅, **rozet ❌** | **Kırmızı** |
| `invite.headline` | "≈ 10 dakikada puanınızı alın; eşiği geçerseniz **rozet ve paylaşılabilir kanıt bağı oluşur**." | Bağ oluşur ✅, rozet oluşmaz ❌ | **Kırmızı** |
| `invite.cta` | "Ücretsiz Yetkinlik Testine Başla" → `/career` | Oturumsuz: sınav başlatılamaz ❌ | **Kırmızı** |
| Adım 1 başlık | "Ücretsiz yetkinlik değerlendirmesini **çöz**" | ✅ | — |
| Adım 1 süre | "≈ 10 dk" | 8 soru, 45 dk limit | **Sarı** |
| Adım 1 girdi | "Seçtiğiniz **uzmanlık alanı** ve uygulamalı vaka testi." | Ekranda "Uzmanlık"; vitrinde "Dikey" | **Sarı** (sözlük) |
| Adım 1 çıktı | "Sunucuda hesaplanmış 0–100 puan." | ✅ | — |
| Adım 1 ipucu | "Test bir kez değil; alan bazında **tekrarlanabilir**." | 30 günde **3** deneme. Limit yazmıyor. | **Kırmızı** (eksik bilgi) |
| Adım 1 buton (misafir) | `workflow-stepper.tsx:133-138` → `isOpenGuestTryPath("/career")` = true → **"Ücretsiz Dene (Kayıt Gerekmez)"** | Tıklayınca `/career`; sınav için giriş zorunlu | **P0 kırmızı** |
| Adım 2 başlık | "YetkinCV **onaylı yetenek rozetini kazan**" | Rozet üretilmiyor | **P0 kırmızı** |
| Adım 2 süre | "≈ 1 dk · otomatik" | Yok (rozet yok) | **Kırmızı** |
| Adım 2 çıktı | "Rozet ve beceri kırılımı" | Beceri kırılımı ✅, rozet ❌ | **Kırmızı** |
| Adım 2 ipucu | "Rozet elle basılmaz. Eşiğin altındaki sonuç rozet üretmez; yeniden deneyebilirsiniz." | 70 altı puan da kalıcı `YetkinCvSeal` satırı + `/vize/<hash>` özet sayfası üretiyor; sonraki deneme 3 hakla sınırlı | **Sarı** |
| Adım 3 başlık | "Doğrulanabilir kamu kanıt linkini paylaş" | ✅ (kart içindeki "Doğrulama bağını aç") | — |
| Adım 3 süre | "≈ 1 dk" | ✅ | — |
| Adım 3 çıktı | "CV'ye eklenebilir `/vize/[id]` bağı" | ✅ (özet + ücret CTA) | **Sarı** |
| Adım 3 ipucu | "Bağ herkese açıktır; CV metniniz ve kimlik bilgileriniz görünmez." | Bağ açık ✅; ama tezgâh çıktı **gövdeleri** görünüyor (bkz. 4.2) | **Kırmızı** |
| Adım 3 buton | `href: "/pasaport"`, "Kanıt bağını al" | `/pasaport` yalnız `CareerVisaStamp` listeliyor; **YetkinCV mührü orada yok** (`app/(kernel)/pasaport/page.tsx:44-100`, `lib/kernel/passport/load.ts:27-48`) | **P0 kırmızı** |
| Adım 3 vurgu | `emphasis: "outline"` | ✅ | — |
| Modül toplam süre | ≈ 12 dk ("≈ 12 dk") | Gerçek: 45 dk sınav limiti + 3 deneme bekleme | **Sarı** |
| Şerit ilerleme rozeti | `progress.ts:108-114`: damga varsa **1 ve 2** tamam | Damga akademi/hibe/freelancer'dan gelir; sınava girmeden 2 adım yeşil | **P0 kırmızı** |

### 3.2 İlerleme (progress) mantığının kırığı

```104:114:lib/rehber/progress.ts
    career:
      career > 0
        ? progressFrom({
            completed: [1, 2],
            note: `${career} doğrulanmış damga sicilde.`,
          })
        : GUEST,
```

`career` = `loadCareerLivePulse(userId).visaCount` = `careerVisaStamp` satırı sayısı (`lib/career/load.ts:29-37`, `lib/career/live.ts:47-53`). Sonuçlar:

- **Akademi sertifikası olan** (sınava hiç girmemiş) kullanıcı: Kariyer 1-2 **tamamlandı**.
- **Tek bir hibe başvurusu** yapan kullanıcı: Kariyer 1-2 **tamamlandı** (otomatik damga, bkz. 2.5).
- **YetkinCV'de 95 alan** kullanıcı (damga yok): Kariyer **0/3**.
- **3. adım hiçbir koşulda tamamlanmıyor**: `completed` dizisine 3 hiç eklenmiyor.

Ayrıca `loadCareerLivePulse` heal yapmıyor (yorum: `lib/career/load.ts:29`). Damgalar yalnız `/career` veya `POST /api/career/portfolio` sırasında senkronlanıyor (`lib/career/load.ts:18-26`). Yani kullanıcı hibe başvurusu yapıp doğrudan `/rehber`'e giderse **0/3**, önce `/career`'e uğrarsa **2/3** görür.

### 3.3 Rehber ↔ canlı uyum tablosu (özet)

| Boyut | Rehber | Canlı | Fark |
|---|---|---|---|
| Puan eşiği | 70+ | 70+ (ama 8 soruda 70 üretilemez; etkin eşik 75) | Sayı aynı, davranış farklı |
| Rozet | Var, otomatik | **Yok** | Kritik |
| Süre | ≈ 10 dk / ≈1 dk / ≈1 dk | 45 dk limit, 3/30 gün | Eksik |
| Derin bağ (`/career`) | Çalışır | Misafirde giriş duvarı | Kritik |
| Derin bağ (`/pasaport`) | "Kanıt bağını al" | YetkinCV kaydı yok | Kritik |
| Misafir modu | "Kayıt gerekmez" | Giriş zorunlu | Kritik |
| Ücret | Hiç yok | Vitrin için yayın mührü | Sessiz |
| İlerleme rozeti | Damga = 1-2 tamam | Sınavla ilgisiz | Kritik |
| SSS (`CAREER_LANDING_FAQ`) | 3 soru: puan, doğrulama, yükseltme | Doğru | ✅ |

**Bulgu 3.1 (P1): SSS, ürünün en kritik sorusunu atlıyor.** "Vitrinde nasıl görünürüm?", "Kaç deneme hakkım var?", "Sonucum ne kadar geçerli?", "Yayın ücretli mi?" — dördü de yok (`lib/copy/sem-keywords.ts:115-139`).

---

## 4. Operasyonel Eksikler, Gizlilik/KVKK ve Dürüstlük Kontrolü

### 4.1 Kullanıcıya anlatılmayan kurallar

| Kural | Kod | Ekranda yazıyor mu? |
|---|---|---|
| 45 dakikalık oturum | `YETKINCV_SITTING_MS` (`yetkincv.ts:43`) | ❌ (`expiresAt` state'e alınıp basılmıyor) |
| 30 günde 3 deneme / dikey | `YETKINCV_MAX_ATTEMPTS` (`yetkincv.ts:48`, `yetkincv-store.ts:133-147`) | ❌ yalnız 4. denemede hata |
| 12 soruluk bankadan 8 soru | `YETKINCV_SESSION_SIZE`, `YETKINCV_BANK_MIN` | ❌ |
| Kamu vitrini için **ücretli yayın** | `talent-directory-load.ts:76-82`, `yetkincv-publication.ts:14-33` | ❌ `/career`'de hiç yok; yalnız `/vize/<hash>` özet kartında |
| Vitrin için ülke geneli **5 kişi** eşiği | `k-anonymity.ts:8` | ❌ (yalnız sohbet/glossary'de geçiyor) |
| İl filtresi CV'deki `city` alanına bağlı | `talent-directory-load.ts:101-113` | ⚠️ CV editöründe "İl filtresi şehir alanını okur" (`career-cv-editor.tsx:82-84`) — teknik ama dürüst |
| Rozet, kaynağı iptal edilirse **sessizce düşer** | `bindLivePassportStamps` (`lib/kernel/passport/live.ts:26-33`) | ❌ |
| KVKK silme sonrası **vize damgası kalır** | bkz. 4.4 | ❌ |

### 4.2 Kamu vitrini ve kişisel veri

**Bulgu 4.1 (P0): Tezgâh çıktısının ham gövdesi kamuya açık.** `loadPublicTalentCard` kullanıcının **tüm** tezgâh portföyünü çekiyor (damga bazlı değil):

```58:70:lib/career/public-talent-load.ts
      prisma.careerPortfolioItem.findMany({
        where: { userId: featured.userId, sourceKey: { startsWith: "tezgah:" } },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { title: true, body: true },
      }),
```

`PublicTalentBoard` bunu başlık + `detail` (280 karakter gövde) olarak basıyor (`public-talent-board.tsx:127-142`). Tezgâh çıktıları teklif, ürün kartı, hibe özeti, reklam metni — içinde müşteri adı, fiyat, tedarikçi, IBAN parçası olabilir. **Maskeleme yok, önizleme/onay yok, geri alma yok.** Aday "Kamu Portföyüme Ekle" düğmesine bastığında ne yayınlandığını görmüyor (`output-portfolio.tsx:119-160`).

**Bulgu 4.2 (P0): Bir bağ, tüm portföyü açıyor.** Aynı sorgu `userId` ile çalıştığı için, adayın **herhangi bir** damgasını paylaşması (ör. tek bir akademi sertifikası) 8 tezgâh çıktısını birden kamuya açar. Damga bazlı bir yayın denetimi yok.

**Bulgu 4.3 (P1): Vitrin adı maskesiz.** `publicDisplayName` yalnız 2 karakterden kısa, e-posta veya URL içeren adı "Rozet sahibi"ne düşürüyor (`talent-directory.ts:204-209`). Gerçek ad-soyad olduğu gibi yayınlanıyor; adayın buna **rıza** verdiği bir akış yok (yayın ücreti ödenirken tek onay "mesafeli satış + dijital ifa", `yetkincv-publication-cta.tsx:119-126`).

**Bulgu 4.4 (P0): "Verilerimi sil" kamu kartını silmiyor.** `eraseCareerPersonalData` şunları siliyor: `careerCv`, `yetkinCvSeal`, `yetkinCvSitting`, `careerPortfolioItem`, adayın aldığı iletişim talepleri, kurumsal başvuru kişisel alanları (`lib/career/cv-privacy.ts:14-40`). Silmediği: **`careerVisaStamp`**. Sonuç: akademi sertifikası olan kullanıcı "Kişisel verilerin silindi" mesajını görür (`career-privacy-panel.tsx:45-47`) ama `/vize/<stampId>` kartı **çalışmaya devam eder** (sertifika adı, veriliş tarihi, doğrulama hash'i). Hibe başvurusu da silinmiyor → hibe damgası da ayakta.

**Bulgu 4.5 (P1): Panel metni yanlış kapsam vaat ediyor.** "CV'ni, YetkinCV mühürlerini, portföy kayıtlarını silebilir; kurumsal başvurulardaki ad, e-posta ve CV özetini anonimleştirebilirsin." (`career-privacy-panel.tsx:41-45`) — sertifika/damga kapsamı yazmıyor, oysa silinmiyor.

**Bulgu 4.6 (P1): K-anonimlik kamu yüzeyinde anlatılmıyor.** Vitrin boş durumu "İlk profili sen oluştur" diyor (`talent-directory.ts:22-23`). 5 kişi eşiği yüzünden **tek başına kimse yayınlanmaz**; yani boş durum, imkânsız bir eylemi öneriyor. Üstelik aynı cümle ücret şartını da atlıyor.

**Bulgu 4.7 (P1): K-anonimlik eşiği sayfalamada kayıyor.** `loadTalentDirectory` önce `take/skip` ile mühürleri çekiyor (`:75-82`), sonra `projectTalentDirectory` kişi bazında gruplayıp 5 eşiğini uyguluyor (`talent-directory.ts:313-331`). 40'lık sayfada 5 farklı kullanıcı yoksa sayfa **boş** görünür; toplamda 200 kişi olsa bile. İstatistik çipleri de yalnız o sayfadan hesaplanıyor. Ayrıca vitrin sayfasında **sayfalama bağı yok** (`vitrin/page.tsx` yalnız `pageSize`/`page` parametrelerini kabul ediyor, `:39-42`): 41. profil erişilemez.

**Bulgu 4.8 (P2): Geçersiz il filtresi "profil yok" diyor.** `parseTalentCity` bilinmeyen ili `rejected` sayıp `emptyTalentDirectory("threshold")` döndürüyor (`talent-directory.ts:191-201, 317-320`) → "Henüz yayınlanmış profil yok." Kullanıcı filtresini düzeltmesi gerektiğini anlamıyor.

### 4.3 Dürüstlük (vaat ↔ kanıt)

| Vaat | Yer | Gerçek |
|---|---|---|
| "Sınavı 70+ ile geçince **işverenlere görünür olursun**." | `career.ts:51` (`scope.lead`) | Görünürlük **ücretli yayına** bağlı; ayrıca bu cümle hiçbir yüzeyde basılmıyor (ölü). |
| "İletişim **doğrudan** kart sahibiyle." | `vitrin/page.tsx:93-96` | Form render edilmiyor (2.7). |
| "**60 soruluk** sınav" | `talent-directory.ts:23`, `vitrin/page.tsx:33-35` | 8 soru. |
| "Rozet **kamuya açık** karta dönüşür" | `CAREER_SEN.ledger.lead` (`career.ts:45-46`) | Ledger bileşeni hiç render edilmiyor. |
| "30/60/90 planı pratiği Tezgâh, e-ticaret **ve** YetkinHibe üzerine yazar." | `sem-keywords.ts:129-131` | Plan tek `practiceHref`'e yazıyor (`roadmap.ts:34-58`). |
| "Taslağın **90 günlük hazırlık planındaki belge listesi**" | rehber hibe modülü | Hibe kapsamı; kariyerle karışmasın diye not: rehberin kariyer modülünde böyle bir vaat yok. ✅ |
| "Rozet **elle basılmaz**." | `workflows.ts:320-322` | Doğru — ama elle de basılmıyor, hiç basılmıyor. |

### 4.4 Adayın / işverenin takılacağı kör noktalar

1. **Aday:** Sınavı geçer, kart görür, "rozet" arar — bulamaz. Hangi ekranın "rozet" olduğunu anlatan hiçbir bağ yok.
2. **Aday:** Sınav ortasında sekme kapanır / 45 dk dolar → tüm cevaplar gider, uyarı yok, süre görünmüyor.
3. **Aday:** 3. denemeyi tüketir; 30 gün beklemesi gerektiğini ancak 4. denemede öğrenir.
4. **Aday:** Vitrinde görünmek ister; ücreti ve 5 kişi eşiğini hiçbir yerde bulamaz.
5. **Aday:** "Verilerimi sil"e basar, silindi sanır; kamu kartı açık kalır.
6. **Aday:** İşveren mesajı gelir ama yalnız `/career`'e uğrarsa görür; e-posta/bildirim yok. Davet kartı sayfanın 5. bölümü ve boşken görünmez.
7. **İşveren:** Vitrinde profil görür, "iletişim doğrudan" yazar, form yoktur. Hesap açsa bile aday opt-in vermemişse 403 ("Aday iletişim izni vermemiş.", `app/api/career/contact/route.ts:74-76`) — bu hata işverene hiç gösterilmiyor (form render edilmediği için).
8. **İşveren:** İlan açar, aday "Puanın Uygun" görüp başvurur, ağırlıklı puan düşer; iki puanın ilişkisini kimse açıklamıyor.
9. **Esnaf:** E-ticarette "Uzman Tezgâhı Köprüsü"nden görev açar, kariyerde bulur, tezgâhta teslim düğmesi bulamaz (2/4 tür).
10. **Esnaf:** Hibe başvurusu yapar; kariyerde otomatik "rozet" olur, rehberde iki adım yeşile döner — ne olduğunu anlamaz.

### 4.5 Ölü yüzeyler (kopya test ediliyor, ekran basılmıyor)

| Bileşen | Durum | Test |
|---|---|---|
| `components/career/visa-ledger.tsx` | hiçbir sayfada render edilmiyor | `tests/career/proof-portfolio-surface.test.ts:80-89` dosyanın **varlığını** ve metnini doğruluyor |
| `components/career/visa-scope-board.tsx` | render edilmiyor | aynı test |
| `components/career/employer-gateway.tsx` | render edilmiyor | aynı test |
| `CAREER_SEN.scope.*` ("Teklif Kapısı", "8 ders + baraj 70", "70+ geçince görünürsün") | yalnız ölü bileşenlerde | `proof-portfolio-surface.test.ts:154-166` metni **sabitliyor** |
| `CAREER_SEN.ledger.*` | yalnız `visa-ledger.tsx`'te | aynı test |

Sonuç: rehber/live uyumunu ölçen testler, **canlı ekranda olmayan** yüzeylerin metnini kilitliyor. "Testler geçiyor" sinyali, kullanıcı deneyimi hakkında bilgi vermiyor.

---

## 5. Somut Tedavi Önerileri (Önceliklendirilmiş)

### P0 — Kritik UX / Veri / Uyum

| # | Öneri | Dosya | Kabul ölçütü |
|---|---|---|---|
| P0-1 | **Sınavı geçmek rozet üretsin.** `sealYetkinCvSitting` sonrası `score >= 70` ise `YETKINCV_SEAL` kaynak türüyle `careerVisaStamp` + portföy satırı yaz; `/career` rozet bandı ve `/pasaport` bunu göstersin. | `lib/career/yetkincv-store.ts`, `prisma/schema/career.prisma` (enum), `lib/kernel/proof/prisma-read.ts` | 82 alan kullanıcı: rozet bandında 1 rozet, `/pasaport`'ta 1 damga, rehber 3/3. |
| P0-2 | **`/career` üstüne tek numaralı yol haritası koy:** "1 Uzmanlık seç · 2 Testi çöz (70+) · 3 Kartını yayınla · 4 İlanlara başvur". Aynı çubuk hangi adımda olduğunu göstersin. | `app/career/page.tsx`, yeni `components/career/career-path-bar.tsx` | 5 kullanıcı testinde "sıradaki adımım ne?" cevabı ≤5 sn. |
| P0-3 | **Vitrin bağını `/career`'e koy.** Rozet varsa "Kartını vitrine taşı" birincil butonu; ücret + 5 kişi eşiği tek cümlede. | `page.tsx`, `merit-seal-band.tsx` | Rozetli kullanıcı vitrine ≤1 tıkla ulaşır. |
| P0-4 | **Rehberdeki "Kayıt Gerekmez" yalanını kaldır.** `/career`'i `OPEN_GUEST_TRY_PATHS`'ten çıkar VEYA sınavı gerçekten misafire aç (cihaz anahtarıyla, tezgâh misafir deseniyle). | `lib/rehber/workflows.ts:101-107` | Oturumsuz rehber butonu ya "Giriş yap ve başla" der ya da sınav açılır. |
| P0-5 | **Rehber 3. adımın hedefini düzelt.** `/pasaport` yerine doğrudan `/vize/<hash>` ya da `/career#yetkincv`. Ya da `/pasaport`'a YetkinCV mühürlerini ekle. | `workflows.ts:331-338`, `lib/kernel/passport/load.ts` | "Kanıt bağını al" tıklayan kullanıcı kendi bağını görür. |
| P0-6 | **İlerleme rozetini gerçek veriye bağla.** `career` ilerlemesi `yetkinCvSeal` (puan) + `sealedPublication` (yayın) okusun; 3. adım yayınla tamamlansın. | `lib/rehber/progress.ts:104-114, 196-206` | Akademi sertifikası olan ama sınava girmemiş kullanıcı 0/3 görür. |
| P0-7 | **Çalışma odasının teslim boru hattını kapat.** `pazaryeri` ve `reklam` için de "Teslimat Olarak Ekle" (veya bu 2 türü tezgâh eşlemesinden çıkar). | `desk-brief.ts:24-31, 214-222`, `pro-studio-preview.tsx` | 4/4 görev türü OPEN → IN_PROGRESS → DELIVERED yürüyebilir. |
| P0-8 | **İşveren ↔ aday iletişimini çalıştır.** `/vize/<stampId>`'de `contactEnabled` ver; oturumsuz işverene "giriş yap" akışı; aday opt-in yoksa butonu gizle ve nedenini yaz. | `app/(public)/vize/[id]/page.tsx:307`, `public-talent-board.tsx:74-146` | Kamu kartından 3 tıkta talep oluşur; aday panelinde görünür. |
| P0-9 | **Vitrin boş durumundaki "60 soruluk" yalanını düzelt** ve ücret + 5 kişi eşiğini yaz. | `lib/career/talent-directory.ts:22-23`, `vitrin/page.tsx:30-36` | Metin 8 soru + yayın şartı + K-min içerir. |
| P0-10 | **KVKK silmesini tamamla.** `careerVisaStamp` satırlarını da sil (veya damgayı düşür); panel metnini gerçek kapsama eşitle. | `lib/career/cv-privacy.ts:14-40`, `career-privacy-panel.tsx:41-45` | Silme sonrası `/vize/<stampId>` 404; metin kapsamı birebir. |
| P0-11 | **Tezgâh gövdesini kamuya açmadan önce maskele/onayla.** Önizleme + "bu metin herkese açık olacak" onayı; varsayılan yalnız başlık. | `lib/career/tezgah-portfolio.ts`, `public-talent-board.tsx:127-142` | Varsayılan yayın = başlık; gövde opt-in. |
| P0-12 | **"v1 zarfı okunamadı." metnini kullanıcıdan sakla.** `parseRailClientJson` çağıranlarında generic kullanıcı mesajı + `code` log. | `lib/ui/parse-rail-json.ts:28-31` + 3 çağıran | Kamu yüzeyinde hiçbir `v1`/`zarf` metni yok (test ile kilit). |

### P1 — MRP Akışı & Modül Entegrasyonu

| # | Öneri | Dosya | Kabul ölçütü |
|---|---|---|---|
| P1-1 | **Dikey sözlüğünü tekilleştir.** Tek `CAREER_VERTICALS` listesi (id + sınav etiketi + vitrin etiketi + practiceHref). "Dikey" kelimesini kullanıcı diline sok veya tamamen kaldır. | `yetkincv-options.ts`, `talent-directory.ts` | İki listede aynı 5 id, aynı etiket. |
| P1-2 | **Tezgâh çıktısını sınava taşı.** `?fromOutput=<id>` ile CV özetini ön-doldur; "bu çıktıyı CV özetim yap" düğmesi. | `output-portfolio.tsx`, `yetkincv-station.tsx` | Çıktıdan sınava geçen kullanıcı CV alanını yeniden yazmaz. |
| P1-3 | **Portföy satırında doğrulama izini göster.** `outputHash` kısaltılmış + "tezgâh kaydı" etiketi; `/vize/<hash>` benzeri tekil bağ. | `page.tsx:230-241` | Her satırda görünür kanıt kodu. |
| P1-4 | **Hibe → Kariyer köprüsünü gerçek yap.** Ya `hibe-proof` API'sini hibe panelinden çağır ("Bu başvuruyu kariyer kanıtıma ekle"), ya otomatik damgalamayı kaldırıp açık butona çevir. | `app/api/career/hibe-proof/route.ts`, hibe paneli, `lib/career/load.ts:18-26` | Başvuru durumu filtrelenir; kullanıcı neyin damga olduğunu seçer. |
| P1-5 | **Tek puan modeli.** İlan başvurusunda serbest sınavın beceri kırılımı yeniden kullanılsın; ayrı sınav yalnız eksik beceri varsa açılsın. | `kurumsal-screening-load.ts:543-578` | Karttaki puan = başvurudaki puan; fark varsa ekranda açıklanır. |
| P1-6 | **Sınav oturumuna sayaç ve kurtarma.** Kalan süre, "cevaplarını sakla" ve süre bitmeden uyarı. | `yetkincv-station.tsx` | Süre dolduğunda cevap kaybı yok. |
| P1-7 | **Deneme hakkını önden göster.** "Bu dikeyde 2 deneme hakkın kaldı" + 30 gün penceresi. | `yetkincv-store.ts` (start yanıtı), `yetkincv-station.tsx` | 4. deneme sürpriz değil. |
| P1-8 | **`/career` bölüm sırasını akışa göre yeniden diz.** Öneri: Yol haritası → Sınav → Rozet/Vitrin → Eşleşen ilanlar → Başvurular/Davetler → CV → Çalışma odası → Koç → 30/60/90 → KVKK → SSS. | `page.tsx:190-275` | Yeni aday ilk ekranda 2 karar görür, 12 değil. |
| P1-9 | **Boş bölümleri gizleme yerine "sıradaki adım" kartına çevir.** Başvuru/davet boşsa "Henüz başvurun yok — eşleşen 3 ilan var" gibi. | `application-status-cards.tsx`, `interview-invite-panel.tsx` | Hiçbir bölüm sessizce kaybolmaz. |
| P1-10 | **Vitrin sayfalamasını ve K-min'i düzelt.** K-min'i sayfalama öncesi uygula; "sonraki sayfa" bağı ekle. | `talent-directory-load.ts:75-82`, `vitrin/page.tsx` | 41. profil erişilebilir; sayfa 0 kişi göstermez. |
| P1-11 | **`/career` ↔ `/career/vitrin` kabuğunu birleştir.** Vitrin de `AppShell` içinde açılsın veya `/career` kamu kabuğuna alınsın. | `app/career/layout.tsx`, `app/(public)/layout.tsx` | Geçişte navigasyon değişmez. |
| P1-12 | **Ölü yüzeyleri sil veya canlıya al.** `visa-ledger`, `visa-scope-board`, `employer-gateway`; testleri de gerçek render üzerinden yaz. | `components/career/*`, `tests/career/proof-portfolio-surface.test.ts` | Test, basılan ekranı doğrular. |
| P1-13 | **AI koç aktarımını veri kaybı yapmadan yap.** `onImportToCareerCv` `fullName`'e hedef rolü yazıyor, şehri/etiketleri sıfırlıyor. | `ai-career-studio.tsx:99-133` | Aktarım yalnız `summary` alanını doldurur; diğer alanlar korunur. |
| P1-14 | **İşveren kimliğini eşleşme kartına taşı.** "Doğrulanmış işveren ✓" rozeti `job-match-panel` kartında. | `job-match-panel.tsx:28-48` | Kartta doğrulama durumu görünür. |

### P2 — Cilalama

| # | Öneri | Dosya |
|---|---|---|
| P2-1 | Jargon sözlüğünü tek yerden geçir: mühür→rozet, baraj→eşik (veya tersi), sicil/damga/vize→tek terim. | `lib/copy/sen-voice/career.ts`, `career-coach.ts` |
| P2-2 | `YetkinCV stüdyosu` → "CV bilgilerin"; etiket alanı virgül yerine çip girişi. | `career-cv-editor.tsx:80-92, 122-127` |
| P2-3 | CV kaydetmeden PDF indirmeye basınca JSON hata sayfası yerine satır içi uyarı. | `career-cv-editor.tsx:141-151` |
| P2-4 | `window.confirm` yerine tasarım sistemi onay diyaloğu (KVKK). | `career-privacy-panel.tsx:15-18` |
| P2-5 | Çift paylaşım CTA'sını tekilleştir; üsttekini kaldır. | `page.tsx:248-253` |
| P2-6 | Alt banttaki çıplak "E-ticaret"/"YetkinHibe" butonlarına niyet cümlesi ekle. | `page.tsx:263-271` |
| P2-7 | Sınav sonucu kartında "70 barajı 8 soruda 6 doğru = 75" açıklaması. | `yetkincv-card.tsx` |
| P2-8 | Rozet bandındaki "kanıt satırı" sayımını tezgâh çıktılarıyla birleştir veya etiketi "vizeye bağlı kanıt" yap. | `merit-seal-band.tsx:100-112` |
| P2-9 | Geçersiz il filtresinde "Bu il listede yok" mesajı. | `talent-directory.ts:191-201` |
| P2-10 | `CAREER_LANDING_FAQ`'a 4 soru ekle: deneme hakkı, süre, vitrin görünürlüğü, veri silme. | `lib/copy/sem-keywords.ts:115-139` |

---

## Ek A — Kanıt dizini (dosya:satır)

| Bulgu | Kanıt |
|---|---|
| Sınav rozet üretmiyor | `lib/kernel/proof/prisma-read.ts:224-242`; `lib/career/engine.ts:136-166`; `lib/career/yetkincv-store.ts:276-299` |
| Vitrin ücret kapısı | `lib/career/talent-directory-load.ts:76-82`; `lib/career/yetkincv.ts:31-37`; `lib/career/yetkincv-publication.ts:14-33` |
| `/career`'de vitrin bağı yok | `app/career/page.tsx` (tam dosya taraması: `vitrin` eşleşmesi yok); tek bağ `lib/career/roadmap.ts:84` |
| Rehber misafir yolu | `lib/rehber/workflows.ts:101-107`; `components/rehber/workflow-stepper.tsx:124-146` |
| Rehber ilerleme kırığı | `lib/rehber/progress.ts:104-114, 196-206`; `lib/career/load.ts:29-37` |
| 8 soru / 3 deneme / 45 dk | `lib/career/yetkincv.ts:43-49`; `lib/career/yetkincv-store.ts:133-159` |
| Süre gösterilmiyor | `components/career/yetkincv-station.tsx:31` (yazılıyor), dosyada `expiresAt` render'ı yok |
| Çalışma odası teslim kırığı | `lib/career/desk-brief.ts:24-31, 214-222`; `components/tezgah/pro-studio-preview.tsx:242-244, 537-539` |
| Hibe proof ucu ölü | `lib/career/hibe-proof.ts:20-50`; `app/api/career/hibe-proof/route.ts` (istemci çağrısı yok) |
| İşveren mesaj atamıyor | `app/(public)/vize/[id]/page.tsx:307`; `components/career/public-talent-board.tsx:74-82` |
| Tezgâh gövdesi kamuya açık | `lib/career/public-talent-load.ts:58-70`; `components/career/public-talent-board.tsx:127-142` |
| KVKK damga bırakıyor | `lib/career/cv-privacy.ts:14-40` |
| "60 soruluk sınav" | `lib/career/talent-directory.ts:19-25`; `app/(public)/career/vitrin/page.tsx:30-36` |
| `v1 zarfı` sızıntısı | `lib/ui/parse-rail-json.ts:28-31` |
| Ölü bileşenler | `components/career/visa-ledger.tsx`, `visa-scope-board.tsx`, `employer-gateway.tsx` (render yok); `tests/career/proof-portfolio-surface.test.ts:49-89, 154-166` |
| İki farklı puan | `lib/career/job-match-load.ts:91-104`; `lib/sales/kurumsal-screening-load.ts:571-578, 653-687` |
| CV editörü tahribatı | `components/career/ai-career-studio.tsx:99-133` |
