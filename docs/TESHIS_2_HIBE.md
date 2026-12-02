# Teşhis 2 — YetkinHibe Kokpiti ve `/rehber` Uyum Denetimi

- **Tarih:** 2 Aralık 2026
- **Tür:** Teşhis. Bu turda **hiçbir kaynak dosya değiştirilmedi**; yalnız bu belge yazıldı.
- **Kapsam:** `app/(kernel)/panel/hibe/page.tsx`, `components/hibe/*` (`os-cockpit`, `project-desk`, `lifecycle-desk`, `agency-desk`, `grant-dossier-buy`, `prep-plan-card`, `grant-eligibility-widget`), `lib/yetkinhibe/*` (os-brief, os-load, program-fit, match-grant-programs-for-brief, grant-catalog-core/live/verify, grant-lifecycle, lifecycle-reminders, master-plan, store-prefill, application-service, agency-match, public-eligibility), `lib/copy/sen-voice/bridges.ts`, `lib/rehber/workflows.ts`, `lib/rehber/progress.ts`, `lib/kernel/contextual-bridge-seed.ts`, `lib/commerce/os-growth.ts`, `lib/tezgah/proposal/bridges.ts`, `lib/career/talent-directory.ts`.
- **Soru:** Kullanıcı `/panel/hibe` ekranını ilk kez açtığında "kullanımı son derece kolay, etkisi mükemmel, tüm modüller birbirine tam entegre bir MRP" hissini yaşıyor mu? `/rehber` bu ekranı doğru anlatıyor mu?

## 0. Yönetici özeti

| Boyut | Durum | Tek cümle |
|---|---|---|
| İlk bakış / sıfır jargon | **Kırmızı** | İlk ekranda 4 katman (fiyat bandı → 4 ölü KPI → köprü → 6 sekme) üst üste biniyor; ilk eylem 10 alanlı form; "1-2-3" sırası hiçbir yerde yok. |
| Kullanım kolaylığı (ilk sonuç) | **Kırmızı** | E-Ticaret'ten gelen "otomatik analiz" köprüsü **her zaman** kırmızı hata cümlesine düşüyor (`hesap=1` + eksik parametre). |
| MRP entegrasyonu | **Kırmızı** | E-Ticaret cirosu hiç okunmuyor, ihracat bayrağı **sabit `evet`** yazılıyor; hibe → danışman köprüsü, danışmanın bulunamayacağı bir dizine gidiyor. |
| `/rehber` uyumu | **Kırmızı** | 3 adımın 3'ünde de canlı arayüzde olmayan vaat var (son başvuru tarihi satırı, "3 açık çağrı size uyuyor" başlığı, derin bağlantı); ilerleme rozeti 3/3'te 2/3 gösteriyor. |
| Operasyonel bütünlük / dürüstlük | **Sarı/Kırmızı** | Tazelik damgası kendi kendine vuruluyor ("resmî kaynak doğrulandı" ≠ dış kontrol); son tarih, katalogda varken kullanıcıya tekrar yazdırılıyor. |
| Ücretli hat (para) | **Kırmızı** | Tam dosya sihirbazı yalnız **ücretsiz taslak başarılıysa** render ediliyor → günlük/aylık kota bitince ödeyen kullanıcı dosyayı **hiç** üretemiyor. |

**Sonuç:** Bugünkü hâli "iyi niyetli ama dağınık bir hibe rehberi" hissi veriyor; "tam entegre MRP" hissi vermiyor. En pahalı dört sorun:

1. **E-Ticaret → Hibe otomatik analizi çalışmıyor** (P0, ilk izlenimi tek başına yıkıyor).
2. **Ücretli dosya hattı kota kapısının arkasında kilitli** (P0, gelir + güven).
3. **`/rehber` ürünün yapmadığı üç şeyi vaat ediyor**; rozet 3. adımı hiç kapatmıyor (P0, uyum).
4. **Hibe → danışman köprüsü yapısal olarak boş** (P1, MRP zinciri kopuk).

---

## 1. İlk Bakış & Kullanım Kolaylığı (Sıfır Bürokrasi / Sıfır Jargon Denetimi)

### 1.1 İlk açılışta ekranın dikey sırası

`HibeOsCockpit` render sırası (`components/hibe/os-cockpit.tsx`):

| # | Katman | Kaynak | İlk izlenim etkisi |
|---|---|---|---|
| 1 | "Tam Proje Dosyası" fiyat bandı + "Tam Dosyayı Satın Al (PayTR)" + mesafeli satış onay kutusu | `os-cockpit.tsx:122-151`, `grant-dossier-buy.tsx:63-84` | Kullanıcı **hiçbir değer görmeden** fiyat ve hukuk metniyle karşılaşıyor. Üstelik bu buton dosya **üretmiyor**, cüzdana bakiye yüklüyor. |
| 2 | 4 KPI kartı | `os-cockpit.tsx:153-158` | Hepsi pasif ve ilk açılışta üçü `—`: "Analiz edilen firma profili —", "Eşleşen destek programı —", "En yüksek tek program tavanı —". Üç tire, "burada bir şey yok" hissi. |
| 3 | Köprü şeridi (Tezgâh + Yetenek Vitrini) | `os-cockpit.tsx:159` | Kullanıcı henüz profili girmeden "sonraki adım" öneriliyor. |
| 4 | 6 sekme | `os-cockpit.tsx:161-177`, `HIBE_TABS` = `os-brief.ts:13` | "Ajans Modu" tek kişilik KOBİ'ye de görünüyor; `aria-current` yok. |
| 5 | 10 alanlı analiz formu | `os-cockpit.tsx:196-301` | İlk gerçek eylem: **doldur**. Alanların 6'sı KOBİ sahibinin ezbere bilmediği eksen. |
| 6 | (sonuç varsa) çağrı listesi | `os-cockpit.tsx:305-350` | Değer burada; ama ilk açılışta görünmüyor. |

**Bulgu 1.1 (P0):** Boş profil ile 5 dosyası olan kullanıcı **aynı** ekranı görüyor. `data.archive.length === 0` yalnız "Proje Dosyalarım" sekmesinin içinde ele alınıyor (`os-cockpit.tsx:423-424`); ilk ekranda "ilk kez misin / devam mı ediyorsun" ayrımı yok.

**Bulgu 1.2 (P0):** İlk ekranda **"1 → 2 → 3"** sırası yok. Ne bir adım göstergesi, ne "başla" kartı, ne de `/rehber`'e bağlantı var (`components/hibe/` içinde `rehber` kelimesi geçmiyor; yalnız `page.tsx:78` açıklama metninde "destek rehberi" ifadesi var — o da sekme adı, bağlantı değil).

**Bulgu 1.3 (P1):** Sekme sırası iş akışıyla çelişiyor: `analiz → programlar → proje → arsiv → basvuru → ajans`. Ürün mantığı `analiz → programlar → proje → başvuru → arşiv` olmalı; "Proje Dosyalarım" (arşiv) ile "Proje Dosyası" (üretim) yan yana ve ayırt edilemiyor.

**Bulgu 1.4 (P1):** Sekme bağlantıları (`tabHref`, `os-cockpit.tsx:54-59`) **tüm sorgu parametrelerini düşürüyor**. Sonuç: (a) hesaplanmış analiz listesi sekme değişince kayboluyor ve kullanıcı "Hesapla"ya tekrar basmak zorunda; (b) `?odeme=` (satın alma anahtarı) ve `?kaynak=` (köprü bağlamı) ilk sekme tıklamasında sessizce ölüyor.

### 1.2 Jargon envanteri (KOBİ/esnaf sahibi için yabancı)

| # | Canlı metin | Yer | Neden sorunlu | Öneri |
|---|---|---|---|---|
| J-01 | "**Hibe İşletim Sistemi**" | `page.tsx:76` | "İşletim sistemi" mühendislik metaforu; KOBİ "panel" der. | "Hibe Masası" |
| J-02 | "**Katalog tutarı veritabanından okunur.**" | `page.tsx:78` | Cümle kullanıcıya değil, geliştiriciye yazılmış. | Kaldır; yerine "Fiyat katalogdan gelir, sabit değildir." |
| J-03 | "Katalog satırı açık değil. **Tutar uydurulmaz.**" | `os-cockpit.tsx:137` | "Katalog satırı" + "uydurulmaz" iç mimari dili. | "Fiyat şu an yayınlanmadı. Ücretsiz taslak çalışmaya devam eder." |
| J-04 | "**Dosya kataloğu:** 1.490,00 ₺ / YetkinHibe dosya" | `os-cockpit.tsx:140-142`, `os-load.ts:186` | Üç farklı fiyat etiketi aynı bantta ("Tam Proje Dosyası", "Dosya kataloğu", ürün adı) — hangisi ne, belirsiz. | Tek tutar, tek etiket. |
| J-05 | "**Kısıtlı kriter 4/6**", "**Kısıt yok: 6**", "Kısıtlı kriter uyumu. **Kısıtsız kriter yüzdeye eklenmez.**" | `os-cockpit.tsx:326-333` | Üç satır matematik dili; KOBİ "neyi karşılıyorum, neyi karşılamıyorum" ister. | "6 şartın 4'ü uyuyor · 2 şart eksik: Ar-Ge, patent" |
| J-06 | "**Katalog tavanı:** 1.500.000 ₺" | `os-cockpit.tsx:334` | "Tavan" + "katalog" birlikte; kullanıcı "bana 1,5 milyon mu verilecek" diye okur. | "Program üst limiti (senin alacağın tutar değil)" |
| J-07 | "**katalog kaydı, başvuru penceresi kapalı**" / "…resmî kaynak doğrulanmadı" | `grant-project-notes.ts:13-17` | Cümle değil, etiket. "Ne yapmalıyım?" cevabı yok. | "Bu çağrının başvurusu kapandı — kalan gün 0. Benzer açık çağrı: …" |
| J-08 | "**Perakende (NACE 47)** ve ihracat odağı önceden seçildi." | `bridges.ts:92-94` | Ham NACE kodu kullanıcıya sızıyor. | "Sektörün perakende, odağın ihracat olarak seçildi." |
| J-09 | "**Uyum Yükseltme & Danışmanlık**" + "**90 Günlük Master Plan Hazırla**" | `prep-plan-card.tsx:51-54, 91` | "Master plan" İngilizce + jargon; "uyum yükseltme" bir hizmet adı gibi değil, sistem mesajı gibi. | "Eksikleri kapatma planı (90 gün)" |
| J-10 | "**Belge planıyla kapanmayan şart:** İl uyumu, Patent" | `prep-plan-card.tsx:81-84` | "Kapanmayan şart" ne demek? | "Bu şartı belgeyle kapatamazsın: İl uyumu" |
| J-11 | "**Destek ve Kredi Rehberi**" | `os-cockpit.tsx:27` | Ekranda **kredi (finansman) ürünü yok**; katalog yalnız hibelerden oluşuyor (`types.ts:9-18`). Sekme adı olmayan bir ürün vaat ediyor. | "Açık Destek Programları" |
| J-12 | "**Destek Dosyasını Derinleştir (Kuruma Özel Ek Bilgiler)**" | `grant-detail-wizard.tsx:137` | 7 kelimelik isim tamlaması; açılır olduğu da görünmüyor. | "Programa özel bilgileri ekle (isteğe bağlı)" |
| J-13 | "**Hazırlayan**" | `project-desk.tsx:246-247` | Kim? KOBİ sahibi mi, danışman mı? Zorunlu alan ve **asla ön-doldurulmuyor** (oturumdaki ad yüklenmiyor, Tezgâh'ta yükleniyor: `app/tezgah/page.tsx:64-68`). | "Dosyayı hazırlayan kişi" + oturum adıyla ön-doldur. |
| J-14 | "**Müşteri kartı**" | `lifecycle-desk.tsx:104-116` | Bireysel KOBİ'nin "müşteri kartı" yok; bu bir ajans kavramı ama form herkese basılıyor. | Bireysel modda alanı gizle. |
| J-15 | "**Evrak kasasına ekle**", "**Referans kodu**", "**https:// dosya adresi**" | `lifecycle-desk.tsx:243-248` | Dosya **yükleme yok**; kullanıcıdan dışarıda barındırılmış URL isteniyor. "Evrak kasası" metaforu da yanıltıcı. | Dosya yükle; en azından "Belge bağlantısı (Drive/ıslak imza)" de. |
| J-16 | "**Ajans portföyü**", "**Kitle**", "**eksik kovasında tek tek görünür**" | `agency-desk.tsx:86-101` | "Kova" tamamen iç mimari. | "Uygun olmayan çağrılar (sebebiyle)" |
| J-17 | "**Matris** yalnız açık ve doğrulanmış çağrıları yazar" | `agency-desk.tsx:89` | "Matris" — tabloya matris denmez. | "Tablo yalnız açık ve doğrulanmış çağrıları gösterir." |
| J-18 | "Ar-Ge: **Yerleşik**" | `grant-brief-axes.ts:22-23` | "Yerleşik Ar-Ge" KOBİ'nin kendi kendine cevaplayamayacağı bir olgunluk seviyesi; açıklama yok. | "Düzenli Ar-Ge yapıyoruz (ekip + bütçe var)" |
| J-19 | "**Sektör / NACE**" + 16 kapalı grup | `os-cockpit.tsx:218-231` | Etiket iki kavramı birleştiriyor; kullanıcı "NACE"yi bilmek zorunda bırakılıyor. | "Faaliyet alanın" + arama kutusu |
| J-20 | "**Kısıtlı kriter yok**" / "**Kısıt yok: 6**" | `os-cockpit.tsx:326-330` | Aynı ekranda iki farklı ifade aynı şeyi anlatıyor; ikisi de insan dili değil. | Tek dil: "Özel şart yok" |

> Not: J-05 ve J-06 metinleri testlerde kilitli (`tests/yetkinhibe-core/master-plan.test.ts`, `tests/yetkinhibe-core/faz2b-lifecycle.test.ts`). Metin düzeltmesi test güncellemesiyle birlikte yapılmalı.

### 1.3 Boş durum (empty state) denetimi

| Sekme / blok | Metin | Yönlendirme | Sorun |
|---|---|---|---|
| Analiz (sonuç yok) | `analysisNote`: "Firma alanlarını listeden seç. Çalışan ve yaş tam sayı olsun." (`os-load.ts:344`) | Yok | **Hangi alan** eksik söylenmiyor. Formda `nace` ve `il` `required` değil (`os-cockpit.tsx:219-241`) → kullanıcı boş bırakıp gönderir, kırmızı cümle alır, sebebini öğrenemez. |
| Analiz (çağrı yok) | "Katalogda bu profil için çağrı listelenmedi." (`os-cockpit.tsx:309`) | Yok | "Ne yapmalıyım?" yok: hangi ekseni değiştirirse çağrı açılır, söylenmiyor. |
| Programlar | "Belge listesi bu satırda yok. Kurum ilanına bak." (`os-cockpit.tsx:380`) | Kısmi | Aynı satırda zaten "Resmî ilan" bağlantısı var → cümle gereksiz. |
| Proje Dosyalarım | "Kayıtlı hibe analizi veya proje dosyası yok." (`os-cockpit.tsx:424`) | Yok | Yönlendirme yok; "Proje Dosyası" sekmesine çağrı yok. |
| Başvurularım | "Kayıtlı başvurun yok." (`lifecycle-desk.tsx:132`) | Yok | Üstteki form zorunlu; ama neden gerekli olduğu (takip/hatırlatma) anlatılmıyor. |
| Ajans | "Müşteri portföyün boş." (`agency-desk.tsx:248`) | Yok | — |
| Katalog okunamadı | "Hibe kataloğu okunamadı. Tutar, tarih ve belge listesi uydurulmaz." (`os-load.ts:336-338`) | Yok | Doğru dürüstlük, ama kullanıcıya "birazdan tekrar dene / bize yaz" çıkışı yok. |

### 1.4 "Şimdi ne yapmalıyım?" sorusunun cevabı var mı?

**Hayır.** Kanıt:

- Panelde adım göstergesi, ilerleme çubuğu veya "sıradaki iş" kartı yok (`components/hibe/` içinde `step`, `progress`, `next` desenli bir bileşen yok).
- İlk CTA "Hesapla" (`os-cockpit.tsx:302-304`) bir **hesaplama** eylemi; kullanıcı bunun sonunda ne elde edeceğini (çağrı listesi → proje dosyası → başvuru takibi) ekranda görmüyor.
- Rehber'deki 3 adım (`workflows.ts:193-227`) ürüne **hiç** taşınmamış: panelde "1. İşletmeni tanıt · 2. Çağrıları gör · 3. Dosyayı üret" gibi bir şerit yok.

**Öneri (P0):** İlk açılışta, `data.savedProfile === null` ise 3 maddelik tek kart: "① İşletmeni tanıt (4 dk) → ② Sana uyan açık çağrıyı seç → ③ Proje dosyasını üret". Profil varsa aynı kart "②'den devam et" durumuna döner. Fiyat bandı bu kartın **altına** iner.

### 1.5 Erişilebilirlik / mobil

| # | Sorun | Yer |
|---|---|---|
| A-1 | Aktif sekme yalnız renkle belirtiliyor; `aria-current` yok. Ekran okuyucu hangi sekmede olduğunu bilmiyor. | `os-cockpit.tsx:163-177` |
| A-2 | 6 uzun sekme etiketi yatay kaydırmada (`overflow-x-auto`); mobilde "Başvurularım & Evraklar" ve "Ajans Modu" ilk ekranda görünmüyor, kaydırma ipucu yok. | `os-cockpit.tsx:161` |
| A-3 | KPI etiketleri 11px büyük harf + `tracking-[0.14em]`; değerler 2xl. Okunabilirlik sınırında. | `os-cockpit.tsx:80-85` |
| A-4 | Analiz formundaki `select`'ler `EmptyAwareSelect` ile tutarlı, ama form genelinde tek bir "neden bu alan?" yardım metni yok. | `os-cockpit.tsx:196-301` |

---

## 2. Modüller Arası MRP Entegrasyonu ("Taş Yerinde Ağırdır" Kontrolü)

### 2.1 E-Ticaret ↔ YetkinHibe

**Ekranda ne var:** E-Ticaret kokpitinde "Otonom Hibe & Destek" kartı ve "Proje dosyasını hazırla" bağlantısı (`components/commerce/os-cockpit.tsx:1183-1210`) → `grantDossierHrefForStore()`.

**Ne taşınıyor (gerçek):**

| Veri | Taşınıyor mu | Kanıt |
|---|---|---|
| Mağaza adı | ✅ `ad` | `os-growth.ts:66` |
| Ürün kategorisi → NACE (metin sezgisi) | ⚠️ yalnız ön-doldurma | `store-prefill.ts:6-21, 62-77` |
| Ürün sayısı → ölçek (≥25 ürün = KOBİ) | ⚠️ sezgi, kullanıcıya "Geniş ürün kataloğu" notu | `store-prefill.ts:73-77` |
| **Ciro** | ❌ hiç okunmuyor | `readStoreHibePrefill` yalnız `name` + `products.category` seçiyor: `store-prefill-live.ts:13-22` |
| **İhracat durumu** | ❌ **sabit `evet` yazılıyor** | `contextual-bridge-seed.ts:110` (`ihracat: "evet"`), `store-prefill.ts:29` (`yatirim: "ihracat"` sabit) |
| Çalışan sayısı / şirket yaşı | ❌ (uydurulmuyor — doğru karar, ama zorunlu alan) | `page.tsx:63-65` |

**Bulgu 2.1 (P0) — "Otomatik analiz" köprüsü her zaman hata veriyor.** `grantDossierHrefForStore` şu parametreleri yazıyor: `sekme=analiz, hesap=1, ad, yatirim, store` (`os-growth.ts:63-74`). Sayfa `parseHibeAnalysis(params)` çağırıyor ve bu fonksiyon **yalnız URL parametrelerine** bakıyor (`os-brief.ts:64-100`). `isletme`, `nace`, `calisan`, `yas` URL'de **yok** → `parseHibeAnalysis` `null` döner → `loadHibeCockpit`'te `params.hesap === "1" && !parsed` dalı çalışır ve ekrana şu kırmızı satır basılır:

```
"Firma alanlarını listeden seç. Çalışan ve yaş tam sayı olsun."   // os-load.ts:344
```

Yani E-Ticaret'ten "Proje dosyasını hazırla" diyen kullanıcı, form **görsel olarak dolu** olmasına rağmen (mağaza adı, sektör, odak ön-doldurulmuş: `page.tsx:57-70`) **hiç analiz görmeden hata cümlesi** okuyor. `storeSeed` yalnız `defaults`'a yazılıyor (görüntü), `parse`'a girmiyor. Yorum satırındaki vaat ("hesap=1 analizi otomatik çalıştırır; kullanıcı formu baştan doldurmaz", `os-growth.ts:31-34`) kodla **çelişiyor**. Testler bu davranışı kilitliyor (`tests/yetkinhibe-core/faz3-command-radar-port.test.ts:148-165`).

**Bulgu 2.2 (P1) — İhracat beyanı kullanıcı adına yazılıyor.** `kaynak=e-ticaret` köprüsü `ihracat: "evet"` yazıyor (`contextual-bridge-seed.ts:107-112`); `StoreHibePrefill.yatirim` de sabit `"ihracat"` (`store-prefill.ts:29, 75-76`). Mağazasında tek bir yurt dışı satışı olmayan e-ticaret satıcısı, kendisi görmeden "İhracat: Evet" ile ihracat şartlı çağrılara **uygun** sayılıyor. Bu, ürünün kendi dürüstlük ilkesiyle ("varsayılan senin yerine gerçek yazılmaz", `grant-eligibility-widget.tsx:211-213`) çelişen tek yerdir ve sessizce yanlış eşleşme üretir.

**Bulgu 2.3 (P1) — Ön-doldurma notu çıplak metin.** `storeNote` yalnız "Geniş ürün kataloğu." gibi bir paragraf olarak basılıyor (`os-cockpit.tsx:191-195`); hangi alanın nereden geldiği işaretlenmiyor. Kullanıcı "bu NACE benim mi, sistem mi yazdı" ayrımını yapamıyor.

**Ters yön (Hibe → E-Ticaret):** Yok. `HibeContextualBridges` yalnız `tezgah` + `kariyer/vitrin` hedefliyor (`contextual-bridge-presets.tsx:35-56`). Hibe dosyası üreten kullanıcıya "bu ürünü mağazanda sat" köprüsü basılmıyor. Çift yönlülük **tek yönlü**.

### 2.2 Tezgâh ↔ YetkinHibe

**Tezgâh → Hibe:** `proposal` aracının çıktı altında "Bu Proje Kapsamıyla Hibe Ara" (`workbench.tsx:1687-1697`) → `proposalHibeAnalysisHref`:

```7:19:lib/tezgah/proposal/bridges.ts
export function proposalHibeAnalysisHref(input) {
  const title = (input.expertise.trim() || "Proje teklifi").slice(0, 80);
  const idea = input.jobPost.trim().slice(0, 120);
  const params = new URLSearchParams({
    sekme: "analiz",
    ad: idea ? `${title} — ${idea}`.slice(0, 80) : title,
  });
```

**Bulgu 2.4 (P1):** Proje fikri, **"Firma adı" alanına** yazılıyor (`ad`). Kullanıcı "Uzmanlık — iş tanımı" metnini firma adı kutusunda görür; kaydettiğinde `hibe_company_profiles.business_name` bu metin olur ve **proje dosyasının kapağında firma adı olarak** basılır (`master-plan.ts:530`, `report.businessName`). Ayrıca `hesap=1` yazılmadığı için analiz **çalışmaz** — kullanıcı formu doldurup "Hesapla"ya basmak zorunda. Yani "tek tık" değil, "iki tık + bir yanlış alan".

**Hibe → Tezgâh:** `SEN_VOICE.bridges.hibe.tezgah` → `/tezgah?kaynak=hibe` (`bridges.ts:28-31`). Tezgâh tarafında tohum yalnız `proposal` aracında ve yalnız boş alanlara yazılıyor (`contextual-bridge-seed.ts:44-62`), içerik **genel bir kalıp cümle**:

> "Hibe proje özeti ve bütçe gerekçesi taslağı üret. Kapsam, hedefler, kalemler ve gerekçe maddelerini net yaz." (`bridges.ts:70-72`)

**Bulgu 2.5 (P1):** Seçilmiş çağrı, tavan, sektör, bütçe kalemleri **taşınmıyor**; `grantId` parametresi yok. Kullanıcı Tezgâh'ta aynı bilgileri **yeniden** yazıyor. "Taş yerinde ağırdır" testi burada düşüyor: hibe masası zaten proje özeti + iş paketleri + bütçe üretiyor (`GrantProjectReportView`, 5 bölüm + iş paketi takvimi), Tezgâh ise ayrı bir genel teklif yazıcı. **İki motor aynı işi iki farklı yerden yapıyor, veri paylaşmıyor.**

**Niyet mektubu:** Kod tabanında `niyet mektubu` / `intent letter` diye bir üretim **yok** (grep boş). Rehber/proje dosyası da böyle bir bölüm üretmiyor. Kullanıcının sorduğu çıktı bugün mevcut değil.

### 2.3 Kurumsal & YetkinCV ↔ YetkinHibe

**Hibe → danışman köprüsü:** `HibeContextualBridges` ikinci hedefi `/career/vitrin` ("Yetenek Vitrini") — CTA: *"Proje ekibin için rozetli uzmanları incele"* (`bridges.ts:32-35`).

**Bulgu 2.6 (P0/P1) — Köprü, danışmanın **bulunamayacağı** bir dizine gidiyor.** YetkinCV sınavında "Hibe & Proje Yönetimi" dikeyi **var** (`yetkincv-options.ts:11`, `practiceHref: /panel/hibe`), yani kullanıcı bu dikeyde sınava girip mühür alabiliyor. Ama kamu dizininin dikey listesinde bu dikey **yok**:

```27:33:lib/career/talent-directory.ts
export const TALENT_DIRECTORY_VERTICALS = [
  { id: "eticaret", label: "E-Ticaret", slugs: ["02_ecommerce_ai", "ecommerce"] },
  { id: "ofis", label: "Ofis & Veri", slugs: ["01_office_ai", "01_office_ai_ileri", "office"] },
  { id: "sosyal", label: "Sosyal Medya", slugs: ["03_social_media_ai", "marketing"] },
  { id: "chatbot", label: "Chatbot", slugs: ["04_chatbot_nocode", "software"] },
  { id: "prompt", label: "Prompt", slugs: ["05_prompt_practice"] },
] as const;
```

`SLUG_VERTICAL` eşlemesi `courseSlug` üzerinden kuruluyor (`talent-directory.ts:172-177, 245`). `"grant"` slug'ı bu haritada **olmadığı için** hibe mühürlü uzmanın `verticalIds` dizisi **boş** kalır → dikey filtresiyle **asla** listelenmez (`talent-directory.ts:319-322`) ve kartında dikey etiketi çıkmaz. Yani "hibe başvurusunu yazacak uzman bul" köprüsü **yapısal olarak** sonuç üretemez.

Ek olarak dizin K-kuralı gereği bir dilimde en az `TALENT_DIRECTORY_K_MIN` kişi istiyor (`talent-directory.ts:328-330`); bugün bu eşiği geçen hibe dilimi hiç oluşamaz.

**Kurumsal → Hibe:** var (`bridges.ts:46-50`, `/panel/hibe?kaynak=kurumsal`), `arge` odağı önceden seçiliyor (`contextual-bridge-seed.ts:114-118`) ve `hesap=1` **yok** → analiz çalışmıyor ama en azından form dolu geliyor (J-08'deki NACE cümlesiyle).

**Hibe → Kurumsal:** **yok.** Hibe ekranında "teşvik danışmanı / proje uzmanı ilanı aç" veya "ilan ver" köprüsü hiç basılmıyor. `KurumsalContextualBridges` hibe'ye gidiyor (`contextual-bridge-presets.tsx:58-77`) ama dönüş yolu yok.

### 2.4 Ödeme → dosya üretimi komut zinciri

**Bulgu 2.7 (P0) — Ücretli dosya sihirbazı, ücretsiz kota kapısının arkasında.**

```357:378:components/hibe/project-desk.tsx
      {report ? (
        <div className="space-y-4">
          <GrantProjectReportView report={report} />
          ...
          <GrantDetailWizard ... onSubmit={(details) => void produce(details)} />
        </div>
      ) : null}
```

`GrantDetailWizard` — "Tam Proje Dosyasını Oluştur" butonunu taşıyan tek yüzey — **yalnız `report` varsa** render ediliyor. `report` ise yalnız ücretsiz `produce()` başarılıysa doluyor. Ücretsiz taslak `lite` havuzundan düşüyor (`engine.ts:239-247`); misafirde `TEZGAH_GUEST_DAILY_LIMIT` (3/gün), üyede `TEZGAH_FREE_MONTHLY_CREDITS` (30/ay) (`quota.ts:396-402`). Sonuç:

1. Kotası dolmuş üye **parayı ödeyebiliyor** (PayTR bandı her sekmede, `grant-dossier-buy.tsx`),
2. ama **dosyayı üretemiyor** — sihirbaz hiç görünmüyor; üstelik sayfa yenilendiğinde `report` state'i sıfırlanıp sihirbaz kayboluyor.
3. 429 hatası yalnız "Cüzdana bakiye yükle" bağlantısı basıyor (`project-desk.tsx:352-356`) — **yanlış çıkış**: sorun bakiye değil, ücretsiz hak.

**Bulgu 2.8 (P1) — Satın alma anahtarı sekme tıklamasında ölüyor.** `/cuzdan` dönüşü `?odeme=<merchantOid>` taşıyor (`cuzdan-return-signal.tsx:104-107`) ve `page.tsx:48` bunu okuyup `paymentCommandKey` olarak masaya veriyor. Ama:

- `?odeme=` tek başına gelir; `sekme` yok → `parseHibeTab` **"analiz"** döner (`os-brief.ts:29-31`). Ödeme yapan kullanıcı **analiz sekmesine** düşer, dosya sekmesine değil.
- "Proje Dosyası" sekmesine geçmek için tıklanan bağlantı `tabHref("proje")` yalnız `sekme=proje` yazıyor (`os-cockpit.tsx:54-59`) → **`odeme` düşer**.
- `paymentCommandKey` kaybolduğu için `Idempotency-Key` yeni `crypto.randomUUID()` olur (`project-desk.tsx:131-133`) → Ş3'teki "aynı komuta bağlanır" sözü pratikte tutmuyor.

**Bulgu 2.9 (P2) — Banttaki "Tam Dosyayı Satın Al" butonu dosya üretmiyor.** `kind: "grant-dossier"` checkout'u cüzdana **bakiye** yazıyor (`paid-lane.ts:528-539`, dönüş `clearing_credited`), dosyayı üretmiyor. Kullanıcı ödeme sonrası "dosyam nerede" diye arıyor; ekranda "önce taslak üret, sonra dosyayı oluştur" sırası yazmıyor.

### 2.5 Entegrasyon matrisi

| Yön | Bağlantı var mı | Veri taşınıyor mu | Sonuç |
|---|---|---|---|
| E-Ticaret → Hibe | ✅ | `ad`, `yatirim`, sektör sezgisi | **Kırık**: `hesap=1` hata veriyor (2.1) |
| Hibe → E-Ticaret | ❌ | — | Tek yönlü |
| Tezgâh → Hibe | ✅ | yalnız `ad` (fikir, yanlış alana) | **Yanlış**: firma adı kirleniyor (2.4) |
| Hibe → Tezgâh | ✅ | genel kalıp cümle | Zayıf: çağrı/bütçe taşınmıyor (2.5) |
| Kurumsal → Hibe | ✅ | `yatirim=arge` | Kısmi (analiz çalışmıyor) |
| Hibe → Kurumsal | ❌ | — | Yok |
| Kariyer → Hibe | ✅ | `practiceHref` + link | Var (sınav dikeyi) |
| Hibe → Kariyer (danışman) | ✅ | — | **Yapısal olarak boş** (2.6) |
| Cüzdan → Hibe (ödeme) | ✅ | `odeme` anahtarı | **Kayboluyor** (2.8) |

---

## 3. `/rehber` Sayfası ile Birebir Uyum Denetimi

`lib/rehber/workflows.ts:180-228` (hibe modülü) ve `lib/rehber/progress.ts:64-77` (rozet kuralları) satır satır karşılaştırıldı.

### 3.1 Adım adım uyum tablosu

| # | Rehberde yazan | Canlı `/panel/hibe` gerçeği | Durum |
|---|---|---|---|
| R-01 | Adım 1 girdisi: "Faaliyet alanınız (NACE), **ölçeğiniz**, iliniz ve çalışan sayınız" (`workflows.ts:197`) | Formda "ölçek" diye bir alan **yok**; karşılığı "İşletme türü" (Esnaf/KOBİ/Startup/Danışmanlık Firması) (`os-brief.ts:20-25`). Ayrıca zorunlu 6 alan daha var: yatırım amacı, şirket yaşı, Ar-Ge, ihracat, patent. | **Tutarsız** |
| R-02 | Adım 1 ipucu: "**NACE kodunu vergi levhanızdakiyle aynı yazın.** Yanlış kod, size uyan çağrıyı kaçırmanıza yol açar." (`workflows.ts:198`) | NACE **serbest metin değil**, 16 seçenekli kapalı liste (`os-cockpit.tsx:218-231`, `grant-brief-axes.ts:27-45`). Tam NACE kodu (ör. `47.91.01`) **girilemez**; kullanıcı yazamaz, seçer. | **İmkânsız talimat** |
| R-03 | Adım 2 çıktısı: "KOSGEB, TÜBİTAK ve diğer devlet desteklerinden size filtrelenmiş **açık çağrı listesi**" (`workflows.ts:209`) | Analiz listesi **kapalı ve doğrulanmamış** çağrıları da basıyor (yalnız `reasons` içinde not düşerek): `program-fit.ts:80-87` tüm çağrıları döner, `os-load.ts:352` ilk 8'i alır. | **Kısmen tutarsız** |
| R-04 | Adım 2 örnek ekran: "**«3 açık çağrı size uyuyor»** listesi; her satırda kurum, **son başvuru tarihi** ve uygunluk özeti" (`workflows.ts:211-212`) | Böyle bir başlık **yok**. Satırda başlık, `%uyum`, `Kısıtlı kriter X/Y`, `Kısıt yok: N`, tavan var. **Son başvuru tarihi analiz satırında hiç yok** — `GrantProgramFit` tipinde tarih alanı bulunmuyor (`program-fit.ts:21-36`). | **Uydurma önizleme** |
| R-05 | Adım 2 "≈ 2 dk" (`workflows.ts:207`) | Analiz, katalog okuma + 33 satır eşleştirme ile senkron GET; süre iddiası ölçülmemiş. Katalog hatasında süre tanımsız. | Ölçümsüz |
| R-06 | Adım 3 çıktısı: "Tek seferlik hibe başvuru taslağı ve **kontrol listesi**" (`workflows.ts:224`) | Üretilen raporda (5 bölüm + iş paketi takvimi + bütçe + ekip matrisi) **belge kontrol listesi yok**; `GrantProjectReport` tipinde belge alanı bulunmuyor (`lib/tezgah/grant/types.ts:99-121`). Kontrol listesi yalnız **master plan** içinde (`master-plan.ts:290-305`) ve o da analiz sekmesinde. | **Eksik vaat** |
| R-07 | Adım 3 örnek ekran: "bölüm bölüm başvuru taslağı, eksik belge kontrol listesi ve **«İndir / kopyala»** düğmeleri" (`workflows.ts:226-227`) | İndir/kopyala **var** (docx/pdf/md + kopyala, `grant-project-report.tsx:295-315`) — ama sihirbaz kapalı `report` bloğunun içinde (bkz. 2.7). Ücretsiz taslak üretilemezse bu ekran **hiç açılmaz**. | Kısmen |
| R-08 | Üç adımın `href`'i de `/panel/hibe` (`workflows.ts:201, 213, 225`) | Adım 2 ve 3'ün doğru hedefi `?sekme=programlar` / `?sekme=proje`. Derin bağlantı **yok**; tıklayan kullanıcı **analiz** sekmesine düşer. Diğer modüllerde `?sekme=` kullanılıyor (`workflows.ts:138-175`). | **Tutarsız** (testle kilitli: `tests/ui/rehber-workflow-surface.test.ts:130`) |
| R-09 | Modül toplamı: 4+2+15 = **≈ 21 dk** (`moduleTotalLabel`) | Davet kartı: "Uygun çağrıyı bulmak **ortalama 20 dakikanızı** alır" (`workflows.ts:188-189`) | Çelişki (21 vs 20) |
| R-10 | Rehberde **3 adım** ("3 adım · ≈ 21 dk", `workflow-stepper.tsx:304`) | Panelde **6 sekme**: analiz, programlar, proje, arşiv, **başvurular & evraklar**, ajans (`os-brief.ts:13`). Başvuru sonrası yaşam döngüsü (5 faz, 7/3/1 gün hatırlatma, evrak kutusu) rehberde **hiç yok**. | **Kapsam eksiği** |
| R-11 | Modül çıktısı: "Sektörünüze uyan açık destek çağrıları ve **kuruma taşıyabileceğiniz proje dosyası taslağı**" (`workflows.ts:185`) | Doğru. Ancak "ajans modu", "arşiv", "ödeme" hiç anlatılmıyor; kullanıcı ücretli ürünü rehberden öğrenemiyor. | Kısmen |

### 3.2 İlerleme rozeti kuralları

```64:77:lib/rehber/progress.ts
    hibe:
      hibe.live && hibe.profiles > 0
        ? progressFrom({
            completed: [1, 2],
            note:
              hibe.dossiers > 0
                ? `${hibe.profiles} işletme profili, ${hibe.dossiers} proje dosyası hazır.`
                : `${hibe.profiles} işletme profili kayıtlı. Eşleştirme hazır.`,
          })
        : GUEST,
```

| # | Kural | Sorun |
|---|---|---|
| P-1 | Profil satırı varsa **hem 1 hem 2** tamam sayılıyor | Adım 2 "Size uyan destek çağrılarını görün". Profil kaydetmek **çağrı görmek değildir**; katalog boş/okunamazken bile rozet yeşil. |
| P-2 | **Adım 3 asla tamamlanmıyor** | `dossiers > 0` yalnız `note` metnini değiştiriyor; `completed` her zaman `[1,2]`. Dosyasını üretmiş kullanıcı "2 / 3" görüyor, notta ise "1 proje dosyası hazır" yazıyor → **ekran kendisiyle çelişiyor**. |
| P-3 | Rozet eşiği canlı veriden bağımsız | Profil kaydı `saveHibeCompanyProfile` ile **her `hesap=1` GET'inde** yazılıyor (`page.tsx:38-41`) → "Hesapla"ya basan herkes adım 2'yi kazanıyor. |
| P-4 | Not metni "Eşleştirme hazır" | Katalog okunamadığında da aynı cümle basılıyor (canlı kontrol yok). |

### 3.3 Rehber ↔ ürün isim tutarlılığı

| Rehber | Ürün | Not |
|---|---|---|
| "YetkinHibe" | "YetkinHibe / Hibe İşletim Sistemi" | Başlık iki isim taşıyor. |
| "Size uyan destek çağrılarını görün" | Sekme: "Destek ve Kredi Rehberi" | Rehber "çağrı" diyor, ürün "kredi rehberi" diyor (J-11). |
| "Proje dosyası taslağını üret" | Sekme: "Proje Dosyası" / "Proje Dosyalarım" | İki sekme aynı kelimeyle başlıyor. |
| "kontrol listesi" | "Master plan" / "belge planı" | Aynı şey üç adla. |

---

## 4. Operasyonel Eksikler ve Dürüstlük / Tazelik Kontrolü

### 4.1 Tazelik: `GRANT_VERIFICATION_MAX_AGE_MS` gerçekten neyi koruyor?

Mekanizma doğru kurulmuş:

- `GRANT_VERIFICATION_MAX_AGE_MS = 30 gün` (`grant-catalog-core.ts:25-27`)
- `GRANT_REVERIFY_AFTER_DAYS = 25` — haftalık cron 30 günlük pencereyi kırmıyor (`grant-catalog-core.ts:32-35`)
- `isGrantVerificationFresh` eşiği aşan satırı uygun saymıyor (`grant-catalog-core.ts:228-239`)
- `matchGrantProgramsForBrief` açık + tazeyi `eligible`, diğerlerini `closed`/`unverified` kovalarına atıyor (`match-grant-programs-for-brief.ts:330-370`)
- Kapanmış pencere **tazelenmiyor** (`grant-catalog-core.ts:76-95`, `grant-catalog-verify.ts:47-57`)

**Bulgu 4.1 (P0/P1) — Tazelik damgası kendi kendine vuruluyor.** Haftalık bakımın "yeniden doğrulama" adımı şunu yapıyor:

```62:66:lib/yetkinhibe/grant-catalog-verify.ts
  for (const row of [...plan.refresh, ...plan.unverified]) {
    staleWarnings += 1;
    try {
      const result = await verifyGrantCall(row.id, null, now);
```

`verifyGrantCall` → `touchGrantCall(..., "VERIFY", { sourceVerifiedAt: now, isPublished: true })` (`grant-call-admin.ts:258-262`). Yani **hiçbir resmî kaynak okunmadan** `sourceVerifiedAt = now` yazılıyor. 25 günü geçen her satır, cron çalıştığı sürece **sonsuza kadar "doğrulanmış"** kalır. `isGrantVerificationFresh` bu yüzden pratikte "cron son 30 günde koştu mu" sorusuna dönüşüyor — "ilan hâlâ geçerli mi" sorusuna değil.

Kullanıcıya görünen metin ise şu: *"katalog kaydı, resmî kaynak doğrulanmadı"* (`grant-project-notes.ts:17`). Tersi okunduğunda "doğrulandı" ifadesi **dış kontrol** ima ediyor. Bu, ürünün kendi dürüstlük çizgisiyle (A5) çelişen tek noktadır.

**Bulgu 4.2 (P1) — Doğrulama yaşı hiçbir yerde gösterilmiyor.** `sourceVerifiedAt` katalogdan geliyor (`grant-catalog-live.ts:57`) ama ne analiz satırında ne program kartında ne de proje dosyasında basılıyor. Kullanıcı "bu tarih ne zaman kontrol edildi" sorusunu **soramıyor**.

### 4.2 Süresi geçmiş hibeler eleniyor mu?

| Yüzey | Davranış | Değerlendirme |
|---|---|---|
| Eşleştirme (`eligible`) | `isMatchableGrantCall` + tazelik kapısı → kapalı çağrı **girmez** (`match-grant-programs-for-brief.ts:330-345`) | ✅ Doğru |
| Analiz listesi | **Kapalı çağrılar da listelenir**, yalnız `reasons` içinde "katalog kaydı, başvuru penceresi kapalı" notu düşer; sıralamada `eligible` öne alınır (`program-fit.ts:103-113`) | ⚠️ Rehber "Kapanmış çağrı açık gibi gösterilmez" diyor (`workflows.ts:210`); teknik olarak açık **gibi** gösterilmiyor ama **listede** duruyor ve görsel ayrım tek küçük gri satır. |
| "Destek ve Kredi Rehberi" | **Tüm** yayımlı çağrılar, `windowLabel` ile; sıralama **kaynak kuruma göre**, tarihe göre değil (`os-load.ts:149-165`). Filtre yok. | ❌ 33 kartlık dikey liste; "açık olanlar" öne çıkmıyor, kapanmış olanlar aynı ağırlıkta. |
| Ajans matrisi | `openVerified` kapısı var (`agency-match.ts:117-119`) | ✅ Doğru |
| Kamu widget'ı | `openCallCount` tazelik + açıklık süzgeciyle (`public-eligibility.ts:178-181`) | ✅ Doğru |
| Arşiv | Üretilmiş dosya, üretim anındaki katalogla duruyor; sonradan kapanan çağrı **uyarılmıyor** | ❌ Sessiz eskime |

### 4.3 Son başvuru tarihleri ve bütçe limitleri

**Bulgu 4.3 (P1) — Son tarih, katalogda varken kullanıcıya tekrar yazdırılıyor.** Yeni başvuru formunda "Son tarih" boş bir `type="date"` alanı (`lifecycle-desk.tsx:117-119`) ve `nextDeadlineAt` kullanıcı girdisinden geliyor (`application-service.ts:209-215`). Seçilen çağrının `applicationDeadline` değeri **formda gösterilmiyor, taşınmıyor, doğrulanmıyor**. Sonuç:

- Kullanıcı yanlış/eksik tarih yazarsa 7-3-1 hatırlatması (`grant-lifecycle.ts:229-241`) **hiç** gelmez,
- Katalog tarihi ile kullanıcı tarihi çelişirse sistem hangisinin doğru olduğunu bilmiyor,
- "MRP" vaadi burada kırılıyor: veri sistemde var, kullanıcıya yeniden yazdırılıyor.

**Bulgu 4.4 (P2) — Havuz (bütçe) hiç gösterilmiyor.** Tüm seed satırlarında `poolAmountMinor: null` (`grant-call-seed-2027.ts:19`) — dürüst ("ilan edilmemiş havuz sıfır yazılmaz", `grant-catalog-core.ts:405-409`) ama kullanıcı "bu programın toplam bütçesi ne" sorusunu ekranda hiç cevaplayamıyor. Gösterilen tek tutar `maxSupportMinor` → "Katalog tavanı" ve KPI "En yüksek tek program tavanı" (`os-load.ts:396`), ki bu **program üst limiti**, kullanıcının alacağı tutar değil. Etiket bunu söylemiyor.

**Bulgu 4.5 (P2) — Destek oranı (`supportRatioBps`) analizde yok.** Katalogda var, yalnız üretilen dosyada basılıyor (`lib/tezgah/grant/types.ts:17`). Karar verirken en çok merak edilen sayı (ör. %60 destek) ilk ekranda görünmüyor.

### 4.4 Dürüstlük beyanları yeterli mi?

| Beyan | Yer | Değerlendirme |
|---|---|---|
| "Resmî onay değildir" | Fiyat bandı (`os-cockpit.tsx:148-150`), analiz satırı (`:332`), proje notu (`grant-project-notes.ts:6`), dosya (`:20-21`) | ✅ Yaygın |
| "Resmî onay oranı değildir" | Analiz satırı, **8-10px gri** (`os-cockpit.tsx:332`) | ⚠️ Ama hemen üstünde **2xl puntoyla `%83`** duruyor ve yanında hiçbir "ön uygunluk" etiketi yok. Baskın görsel sinyal yüzde; uyarı dekor. |
| "Kısıtsız kriter yüzdeye eklenmez" | Analiz satırı | ⚠️ Teknik doğru, kullanıcı için anlamsız |
| "Bu kayıt kurum kararı değildir" | Başvuru formu (`lifecycle-desk.tsx:88-90`) | ✅ |
| "Dosya bedeli…" / "Fiyat katalogdan" | Bant | ⚠️ "Tam Dosyayı Satın Al" → dosya değil bakiye yüklüyor (2.9); etiket ile sonuç uyuşmuyor |
| Verinin ne zaman doğrulandığı | **Hiçbir yerde** | ❌ (4.2) |

### 4.5 Bir KOBİ'nin takılacağı kör noktalar (uçtan uca yolculuk)

| Adım | Kullanıcı ne yapar | Nerede takılır | Kaynak |
|---|---|---|---|
| 1. Hibe bul | Analiz formunu doldurur | NACE/İl `required` değil → boş gönderir → "Firma alanlarını listeden seç" (hangi alan?) | `os-cockpit.tsx:219-241`, `os-load.ts:344` |
| 2. Hibe bul (E-Ticaret'ten) | "Proje dosyasını hazırla"ya basar | **Her zaman** hata cümlesi; analiz hiç çalışmaz | 2.1 |
| 3. Uygunluk kontrolü | `%83` görür | Yüzdenin ne olduğunu, kalan 2 şartın adını **okuyamaz** (sadece reason listesinde varsa) | `os-cockpit.tsx:323-333` |
| 4. Çağrı seçimi | Programlar sekmesine geçer | Kartlarda **hiç buton yok** — yalnız "Resmî ilan". Buradan proje başlatılamaz. | `os-cockpit.tsx:366-389` |
| 5. Proje dosyası | Proje sekmesini doldurur | "Hazırlayan" zorunlu ve boş; hata mesajı "İş fikrini yaz, sektörü ve ili seç" diyor (dolu alanları işaret ediyor) | `project-desk.tsx:20, 104-121` |
| 6. Ücretsiz taslak | "Taslak dosyayı üret" | Kota bittiyse 429 → tek çıkış "Cüzdana bakiye yükle" | `project-desk.tsx:124-153, 352-356` |
| 7. Tam dosya | Sihirbazı açar | Sihirbaz **ancak** 6 başarılıysa görünür → kota bittiyse **ulaşılamaz** | 2.7 |
| 8. Ödeme | Banttan satın alır | Bakiye yüklenir, dosya üretilmez; dönüş `?odeme=` ile **analiz** sekmesine düşer | 2.8, 2.9 |
| 9. Başvuru takibi | "Başvurularım" sekmesi | Son tarihi **elle** yazar (katalogda var); evrak için **dosya yükleyemez**, https URL ister | 4.3, J-15 |
| 10. Danışman bul | "Yetenek Vitrini"ne gider | Dizinde hibe dikeyi **yok** → sonuç çıkmaz | 2.6 |
| 11. Süreç sonu | 5 fazı tıklar | Faz ilerlemesi kendi beyanına bağlı; son tarih geçince hiçbir uyarı yok (hatırlatma yalnız 7/3/1 ve yalnız `nextDeadlineAt` doluysa) | `grant-lifecycle.ts:229-241`, `lifecycle-reminders.ts:36-58` |

**Ek kör nokta (P2):** `hesap=1` bir **GET** isteğiyle profil **yazıyor** (`page.tsx:38-41`). Tarayıcı geri/ileri, ön yükleme veya paylaşılan bağlantı profili habersiz güncelleyebilir. Durum değiştiren GET, MRP disiplinine aykırı.

---

## 5. Somut Tedavi Önerileri (Önceliklendirilmiş)

### P0 — Kritik UX / Veri / Uyum (bu hafta)

| # | Öneri | Dosya | Kabul ölçütü |
|---|---|---|---|
| P0-1 | **Köprü ön-doldurmasını analize sok.** `storeSeed`/`bridge defaults` birleşik bir "etkin brief" üretip `parseHibeAnalysis`'a ver; `hesap=1` geldiğinde eksik alan varsa hata cümlesi yerine **kalan 2 alanı soran** kısa kart bas. | `app/(kernel)/panel/hibe/page.tsx`, `lib/yetkinhibe/os-load.ts` | E-Ticaret → Hibe tıklamasında analiz listesi VEYA "şu 2 alanı doldur" kartı çıkar; kırmızı "Firma alanlarını listeden seç" yalnız gerçek boş formda görünür. |
| P0-2 | **Ücretsiz kota, ücretli hattı kilitlemesin.** `GrantDetailWizard`'ı `report` durumundan ayır; proje sekmesinde her zaman erişilebilir olsun. 429'da "bakiye yükle" yerine "ücretsiz hakkın doldu; tam dosyayı doğrudan oluşturabilirsin" çıkışı ver. | `components/hibe/project-desk.tsx:116-160, 352-378` | Kota dolu üye tam dosyayı **satın alıp üretebiliyor**; 429 mesajı doğru çıkışı gösteriyor. |
| P0-3 | **İhracat beyanını kullanıcıya bırak.** `hibeBridgeContext` ve `StoreHibePrefill`'den sabit `ihracat: "evet"` / `yatirim: "ihracat"` kaldır; mağaza verisinden **çıkarılamıyorsa boş bırak** ve formda "beyan gerekli" işareti göster. | `lib/kernel/contextual-bridge-seed.ts:107-112`, `lib/yetkinhibe/store-prefill.ts:26-30, 73-77` | İhracatı olmayan mağaza `ihracat=hayir` görüyor; ihracat şartlı çağrıya yanlışlıkla "uygun" denmiyor. |
| P0-4 | **`?odeme=` anahtarını sekmeler arası taşı ve doğru sekmeye in.** Dönüş adresine `sekme=proje` ekle; `tabHref` `odeme`/`kaynak`/`grantId` gibi bağlam anahtarlarını koru. | `app/(kernel)/panel/hibe/page.tsx:48`, `components/hibe/os-cockpit.tsx:54-59` | Ödeme sonrası kullanıcı **proje** sekmesinde, doldurulmuş formla, aynı `Idempotency-Key` ile açılır. |
| P0-5 | **Rehberi ürüne eşitle (veya ürünü rehbere).** R-01…R-08: "ölçek" → "işletme türü"; NACE ipucunu "listeden seç, vergi levhandaki 2 haneli grup" yap; "3 açık çağrı size uyuyor" ve "son başvuru tarihi satırı" önizlemelerini gerçek ekranla değiştir; adım 2/3 `href`'lerine `?sekme=` ekle; "kontrol listesi" vaadini master plan ile eşle veya dosyaya checklist ekle. | `lib/rehber/workflows.ts:193-227`, `tests/ui/rehber-workflow-surface.test.ts:124-131` | Rehberdeki her cümle canlı ekranda **birebir** bulunuyor; derin bağlantılar doğru sekmeye iniyor. |
| P0-6 | **Rozet kurallarını düzelt.** Adım 2 yalnız "en az bir açık+doğrulanmış çağrı eşleşti" ise tamam; Adım 3 `dossiers > 0` ise tamam. | `lib/rehber/progress.ts:64-77` | Dosyası olan kullanıcı **3/3** görüyor; içerik ile rozet çelişmiyor. |
| P0-7 | **Analiz satırında son tarihi göster.** `GrantProgramFit`'e `applicationDeadline` + `remainingDays` ekle; satırda "Son başvuru: 15 Ocak 2027 · 44 gün" bas. | `lib/yetkinhibe/program-fit.ts:21-36`, `components/hibe/os-cockpit.tsx:305-350` | R-04 vaadi karşılanıyor; kullanıcı süresi geçmiş çağrıyı ilk bakışta ayırıyor. |
| P0-8 | **Yüzdeyi dürüstçe etiketle.** 2xl `%83` rakamının yanına "ön uyum" yaz; kalan şartların **adlarını** Türkçe cümleyle bas ("2 şart eksik: Ar-Ge faaliyeti, patent"). | `components/hibe/os-cockpit.tsx:323-340` | Yüzde, resmî skor gibi okunmuyor; eksikler tek bakışta anlaşılıyor. |

### P1 — MRP Akışı & Modül Entegrasyonu

| # | Öneri | Dosya | Kabul ölçütü |
|---|---|---|---|
| P1-1 | **E-Ticaret verisini gerçekten taşı.** Mağazadan ciro/sipariş/ihracat sinyali oku (varsa `SalesOrder`, kanal ülkesi); çalışan sayısı ve şirket yaşı için "E-Ticaret'ten gelmedi — sen yaz" etiketli iki alan bırak. | `lib/yetkinhibe/store-prefill-live.ts`, `store-prefill.ts` | Aynı bilgi iki kez istenmiyor; her ön-doldurma alanı **kaynağıyla** işaretli. |
| P1-2 | **Program kartlarını eyleme bağla.** Her program kartına "Bu çağrıyla proje hazırla →" (analizdeki `projectHref` ile aynı) ekle; sekmeye `sadece açık` filtresi ve tarih sıralaması koy. | `components/hibe/os-cockpit.tsx:353-390`, `lib/yetkinhibe/os-load.ts:149-165` | Programlar sekmesi çıkmaz sokak değil; 33 kart filtrelenebilir. |
| P1-3 | **Tezgâh köprüsünü doğru alana yaz.** `proposalHibeAnalysisHref` proje fikrini `ad` yerine ayrı `fikir` parametresine yazsın; hibeden gelen `grantId`, tavan, sektör, bütçe kalemleri Tezgâh tohumuna taşınsın. | `lib/tezgah/proposal/bridges.ts:7-19`, `lib/kernel/contextual-bridge-seed.ts:44-62` | Firma adı alanı kirlenmiyor; Tezgâh'ta alanlar **hibe verisiyle** dolu geliyor. |
| P1-4 | **Danışman köprüsünü onar.** `TALENT_DIRECTORY_VERTICALS`'a `{ id: "hibe", …, slugs: ["grant"] }` ekle; K-min eşiği altındaysa vitrin yerine "hibe danışmanı **ilanı** aç" (Kurumsal) köprüsü bas. | `lib/career/talent-directory.ts:27-33`, `components/kernel/contextual-bridge-presets.tsx:35-56` | `/career/vitrin?dikey=hibe` sonuç üretiyor VEYA kullanıcı doğru alternatife yönleniyor. |
| P1-5 | **Hibe → Kurumsal köprüsü ekle.** "Bu proje için teşvik danışmanı / proje uzmanı ilanı aç" → `/kurumsal/ilanlar?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe`. | `lib/copy/sen-voice/bridges.ts:24-36` | Çift yönlü köprü tamamlanıyor (Kurumsal ↔ Hibe). |
| P1-6 | **Başvuru takibini katalogdan besle.** Çağrı seçilince `applicationDeadline` otomatik `nextDeadlineAt` olsun, kullanıcı yalnız **değiştirebilsin**; evrak listesine katalog `requiredDocuments` satırları "eksik" olarak önceden düşsün. | `components/hibe/lifecycle-desk.tsx:65-127`, `lib/yetkinhibe/application-service.ts:195-260` | Kullanıcı sistemde olan tarihi **tekrar yazmıyor**; evrak kutusu boş değil, katalog listesiyle açılıyor. |
| P1-7 | **Evrak yükleme.** `https://` URL zorunluluğunu kaldır; dosya yükleme (veya en azından "sonra ekle" durumu) ekle. | `components/hibe/lifecycle-desk.tsx:243-249`, `lib/yetkinhibe/application-service.ts:101-110` | KOBİ belgeyi platformdan yükleyebiliyor. |
| P1-8 | **İlk açılış onboarding kartı.** Profil yoksa 3 maddelik "① tanıt → ② çağrı seç → ③ dosya üret" kartı; fiyat bandı onun altına. | `components/hibe/os-cockpit.tsx:120-160` | İlk ekranda "şimdi ne yapmalıyım" sorusunun tek cevabı var. |
| P1-9 | **Tazelik damgasını gerçek kontrole bağla veya dili düşür.** Cron yalnız "son kontrol tarihi" damgası vursun ve UI "son kontrol: 9 gün önce" desin; "resmî kaynak doğrulandı" ifadesi yalnız elle doğrulanmış satırlarda kalsın. | `lib/yetkinhibe/grant-catalog-verify.ts:62-66`, `lib/yetkinhibe/grant-project-notes.ts:17` | Kullanıcı gördüğü tazelik iddiasının **kim** tarafından doğrulandığını biliyor. |
| P1-10 | **Başvuru sonrası yaşam döngüsünü rehbere ekle.** 4. adım: "Başvur, evrakı yükle, ara raporu ver, ödemeyi al" + 7/3/1 hatırlatma. | `lib/rehber/workflows.ts:180-228` | Rehber 3 değil **4** adım; ürünün 6 sekmesiyle eşleşiyor. |

### P2 — Cilalama

| # | Öneri | Dosya |
|---|---|---|
| P2-1 | Jargon temizliği J-01…J-20: "Hibe İşletim Sistemi"→"Hibe Masası", "katalog satırı/tutar uydurulmaz"→kullanıcı dili, "kısıtlı kriter X/Y"→"6 şartın 4'ü uyuyor", "Master Plan"→"90 günlük hazırlık planı", "Kova/Matris"→"liste/tablo". | `os-cockpit.tsx`, `prep-plan-card.tsx`, `agency-desk.tsx`, `page.tsx` |
| P2-2 | Sekme sırası: `analiz → programlar → proje → başvuru → arşiv → ajans`; "Ajans Modu" yalnız ajans paketi olana görünsün (bugün herkese görünüyor ve sekmeyi açmak localStorage'a ajans modu yazıyor: `agency-desk.tsx:37-39`). | `os-cockpit.tsx:24-31`, `agency-desk.tsx` |
| P2-3 | Sekmelere `aria-current="page"` + mobilde kaydırma gölgesi. | `os-cockpit.tsx:161-177` |
| P2-4 | "Destek ve Kredi Rehberi" → "Açık Destek Programları" (kredi ürünü yok). | `os-cockpit.tsx:27` |
| P2-5 | `ORIENTATION` statik kartları programa listesinin altına al veya katlanır yap; ilk açılışta 4 kart yerine tek satır özet. | `os-cockpit.tsx:33-52, 353-364` |
| P2-6 | "Hazırlayan" alanını oturumdaki `displayName` ile ön-doldur (Tezgâh'ta yapılıyor: `app/tezgah/page.tsx:64-68`). | `project-desk.tsx:245-249` |
| P2-7 | `EMPTY_BRIEF_MESSAGE`'ı alan bazlı yap: "Hazırlayan adını yaz", "Proje fikrini yaz" vb. | `project-desk.tsx:20, 116-121` |
| P2-8 | Bantta tek fiyat etiketi + "önce taslak, sonra tam dosya" sırası; "Tam Dosyayı Satın Al" butonunu "Bakiye yükle ve dosyayı oluştur" olarak yeniden adlandır. | `os-cockpit.tsx:130-151`, `grant-dossier-buy.tsx:73-84` |
| P2-9 | Rehber davet metni "20 dakika" → `moduleTotalLabel` ile **tek kaynaktan** üretilsin (21 dk). | `lib/rehber/workflows.ts:188` |
| P2-10 | Analiz satırında destek oranını (%X) ve havuz durumunu ("havuz ilan edilmedi") bas. | `program-fit.ts`, `os-cockpit.tsx:334` |
| P2-11 | `hesap=1` GET'ini POST'a veya en azından yalnız kullanıcı submit'inde yazmaya çevir (ön yükleme/geri tuşu profili ezmesin). | `app/(kernel)/panel/hibe/page.tsx:38-41` |
| P2-12 | Arşivde üretilmiş dosyanın çağrısı kapandıysa "bu çağrı kapandı" uyarısı bas. | `os-cockpit.tsx:421-446`, `os-load.ts:263-289` |
| P2-13 | 7/3/1 hatırlatması kaçırılırsa (cron düştü) telafi: "son 3 gün içinde eşik geçildiyse de gönder" kuralı. | `lib/yetkinhibe/grant-lifecycle.ts:229-241` |

---

## Ek — Kanıt dosya indeksi

| Dosya | Bu raporda geçen satırlar |
|---|---|
| `app/(kernel)/panel/hibe/page.tsx` | 38-41, 48, 57-70, 76-78 |
| `components/hibe/os-cockpit.tsx` | 24-31, 33-52, 54-59, 62-75, 120-158, 161-177, 191-195, 196-301, 305-350, 353-390, 421-446 |
| `components/hibe/project-desk.tsx` | 20, 104-121, 124-160, 245-249, 352-378 |
| `components/hibe/lifecycle-desk.tsx` | 65-127, 209-218, 243-249 |
| `components/hibe/agency-desk.tsx` | 37-39, 86-101, 248 |
| `components/hibe/prep-plan-card.tsx` | 51-54, 81-91 |
| `components/hibe/grant-dossier-buy.tsx` | 63-84 |
| `lib/yetkinhibe/os-brief.ts` | 13, 20-25, 29-31, 64-100 |
| `lib/yetkinhibe/os-load.ts` | 149-165, 203-208, 336-344, 348-370, 396 |
| `lib/yetkinhibe/program-fit.ts` | 21-36, 56-113 |
| `lib/yetkinhibe/match-grant-programs-for-brief.ts` | 330-370 |
| `lib/yetkinhibe/grant-catalog-core.ts` | 25-35, 76-95, 228-251, 405-409 |
| `lib/yetkinhibe/grant-catalog-verify.ts` | 47-57, 62-66 |
| `lib/yetkinhibe/grant-call-admin.ts` | 258-262 |
| `lib/yetkinhibe/grant-call-seed-2027.ts` | 8-9, 19 |
| `lib/yetkinhibe/grant-lifecycle.ts` | 155-160, 229-241 |
| `lib/yetkinhibe/lifecycle-reminders.ts` | 36-58 |
| `lib/yetkinhibe/master-plan.ts` | 290-305, 530 |
| `lib/yetkinhibe/store-prefill.ts` / `-live.ts` | 6-21, 26-30, 57-78 / 13-22 |
| `lib/yetkinhibe/application-service.ts` | 101-110, 195-260 |
| `lib/yetkinhibe/agency-match.ts` | 117-119 |
| `lib/yetkinhibe/public-eligibility.ts` | 178-181 |
| `lib/yetkinhibe/grant-project-notes.ts` | 6, 13-21 |
| `lib/kernel/contextual-bridge-seed.ts` | 44-62, 107-119 |
| `lib/copy/sen-voice/bridges.ts` | 24-36, 67-79, 90-99 |
| `lib/commerce/os-growth.ts` | 31-34, 63-74 |
| `lib/tezgah/proposal/bridges.ts` | 7-19 |
| `lib/career/talent-directory.ts` | 27-33, 172-177, 245, 319-330 |
| `lib/career/yetkincv-options.ts` | 9-15 |
| `lib/rehber/workflows.ts` | 180-228 |
| `lib/rehber/progress.ts` | 64-77 |
| `components/rehber/workflow-stepper.tsx` | 190-260 |
| `tests/ui/rehber-workflow-surface.test.ts` | 124-131 |
| `tests/yetkinhibe-core/faz3-command-radar-port.test.ts` | 148-165 |
