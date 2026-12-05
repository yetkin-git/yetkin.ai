# Teşhis — Platform Geneli Metin Dili Denetimi

- **Tarih:** 5 Aralık 2026
- **Tür:** Teşhis. Bu turda **hiçbir kaynak dosya değiştirilmedi**; yalnız bu belge eklendi.
- **Rol:** Kıdemli Baş Metin Stratejisti (Principal UX Writer) / Marka Sesi Mimarı / B2B-B2C Dil Denetçisi.
- **Kapsam:** `app/` (public + kernel), `components/` (tezgah, hibe, commerce, career, kurumsal, rehber, dashboard, kernel, legal), `lib/copy/` (sen-voice, guides, glossary, seo, legal-launch, json-ld), `lib/tezgah/`, `lib/yetkinhibe/`, `lib/commerce/`, `lib/career/`, `lib/rehber/`, `lib/pricing/`.
- **Yöntem:** Statik metin envanteri. Kullanıcıya basılan dizgiler (`"..."` / JSX metni) ile geliştirici yorumları (`//`, `/* */`) **ayrı sayıldı**. Yorumlar dil karnesine girmez; yalnız köken gösterilir.
- **Çalışma ağacı notu:** Teşhis, mevcut çalışma ağacı üzerinde yapıldı. `app/(public)/rehber/page.tsx`, `components/rehber/workflow-flow-map.tsx`, `lib/rehber/workflows.ts` ve `tests/ui/rehber-workflow-surface.test.ts` bu turdan önce zaten değiştirilmiş durumda (örn. `workflows.ts:284` "Uydurma sayı ve vaat yazdırmayın" → "Fiyat, süre ve taahhüt içeren ifadeleri kendi verinizle kontrol edin"). Yani savunmacı dile karşı bir temizlik **başlamış**, ama `siz` hitabı ve kapı kapsamı düzeltilmemiş — aşağıdaki bulgular bu gerçeği yansıtır.

## 0. Yönetici özeti

| Boyut | Durum | Tek cümle |
|---|---|---|
| 1. Savunmacı / iddialaşmacı dil | **Kırmızı** | Ürün, kullanıcının sormadığı itirazı önce kuruyor, sonra reddediyor: "Resmî onay değildir" **5 dosyada 7 kez**, "…yazılmaz/basılmaz/uydurulmadı" **212 kullanıcı metni satırında** (253 satırı da geliştirici yorumu). |
| 2. Emir kipi / iç sistem dili | **Kırmızı** | Mühendislik notu kullanıcıya sızmış: "Puan **sunucudaki** vaka testinden yazılır", "site okunamadı. **Skor uydurulmadı**", "KURULUM_REHBERI.md dosyasını **okuyun**". |
| 3. Hitap ve ton kopukluğu | **Kırmızı** | `lib/rehber/workflows.ts` tek dosyada **39 satır `siz`** biçimi (41 metin satırı), 15 satır `sen` biçimi; aynı ekranda "Üye olduğunda karşına" (sen) ile "Üye olduğunuzda karşınıza" (siz) yan yana. |
| 4. Modül dil karnesi | **Sarı→Kırmızı** | En ağır: YetkinHibe (9,7k satırda 29 savunmacı metin), Rehber (1,9k satırda 39 `siz` satırı), Tezgâh (21k satırda 39 savunmacı metin). |
| 5. Toplu sadeleştirme planı | **Hazır** | 6 dalga (0–5), 2 kapı (`verify:copy-tone` yeni + `verify:sen-axis` kapsam onarımı), 14 test dosyasında metin hizalaması. |

**En pahalı üç kusur:**

1. **Kapı kör noktası.** `npm run verify:sen-axis` **geçiyor** (763 dosya, 46 kalıp) ama `lib/rehber/workflows.ts` içindeki 39 `siz` satırını görmüyor: `SCAN_DIRS` listesinde `lib/rehber` yok (`scripts/verify-sen-axis.ts:19`). Ayrıca kalıplar kök sözcük eşliyor (`sizin`, `yazınız`); **ekli biçimler** kaçıyor — "Sitenizin", "eksiklerinizi", "Cüzdanınızdaki", "kartınıza", "giriniz", "Ziyaretçilerinizi" hiçbiri yakalanmıyor. Ölçüm: kalıpları 11 gerçek kaçakla test ettim, **10'u kaçtı**.
2. **Dürüstlük, savunmaya dönüşmüş.** "Sahte ilan basılmaz", "Örnek aday yazılmaz", "Skor uydurulmadı", "Rakam uydurulmaz" cümleleri kullanıcıya *neyi yapmadığımızı* anlatıyor; *ne aldığını* anlatmıyor. Bir ürünün kendi kendine itiraz üretmesi, kullanıcıya "burada bir şey saklanıyor" hissi verir. Aynı refleks SSS'de **26 cevabı "Hayır." ile başlatıyor** — 26 kez "yanlış düşündün".
3. **İç jargon marka sesi sanılmış.** "Katalog" (30 satır), "vize" (26), "mühür" (24), "sicil" (19), "SHA-256" (14), "damga" (9) — kopya + UI katmanında toplam **124 satır**. Ürünün kendi sözlüğü (`.system_docs`) ile kullanıcı dili karışmış.

---

## 1. Savunmacı ve iddialaşmacı kalıplar ("X değil, Y" / kendi kendine itiraz)

### 1.1 Ölçüm

| Dizin | Savunmacı kalıp (yorum) | Savunmacı kalıp (kullanıcı metni) |
|---|---:|---:|
| `lib/copy/sen-voice` | 24 | **85** |
| `lib/tezgah` | 55 | **39** |
| `lib/yetkinhibe` | 29 | **29** |
| `lib/career` | 22 | **24** |
| `lib/commerce` | 53 | 13 |
| `lib/rehber` | 9 | **9** |
| `app/(public)` | 24 | 7 |
| `components/tezgah` | 8 | 2 |
| `components/hibe` | 11 | 1 |
| `components/commerce` | 5 | 1 |
| `components/kurumsal` | 6 | 1 |
| `components/career` | 6 | 0 |
| `app/(kernel)` | 1 | 1 |
| **Toplam (13 dizin)** | **253** | **212** |

Kalıp kümesi: `değil` / `değildir` · `yazılmaz` / `yazmaz` · `basılmaz` / `basılmadı` · `uydurma` / `uydurulmadı` / `uydurulmaz` · `yerine geçmez`.

### 1.2 Bulgular

| # | Dosya:Satır | Mevcut metin | Neden yorucu / savunmacı? | Sadeleştirilmiş karşılık |
|---|---|---|---|---|
| S-01 | `components/kurumsal/screening-cockpit.tsx:678` | "İlan açılınca testi bitiren adaylar ağırlıklı puana göre dizilir. **Örnek aday yazılmaz.**" | Kullanıcı örnek aday beklemiyor; cümle kendi kendine itiraz kuruyor. İkinci cümle bilgi taşımıyor, savunma taşıyor. | "İlan açılınca, testi bitiren adaylar ağırlıklı puana göre sıralanır." |
| S-02 | `app/(public)/ilan/page.tsx:74` | "İlan listesi şu an okunamadı. **Sahte ilan basılmaz.**" | Hata anında kullanıcıya suçlama tonu; "sahte" kelimesi kullanıcının aklında olmayan bir şüpheyi doğuruyor. | "İlan listesi şu an yüklenemedi. Sayfayı yenile." |
| S-03 | `app/(public)/ilan/[slug]/page.tsx:72` | "Kayıt şu an yüklenemedi. **Sahte ilan basılmaz.**" | Aynı kalıp ikinci kez; hata ekranında eylemsizlik. | "İlan şu an yüklenemedi. Birkaç saniye sonra yeniden dene." |
| S-04 | `app/(public)/ilan/[slug]/page.tsx:129` | "Bu ilanın yetkinlik ağırlığı tanımlı değil. **Sahte kriter yazılmaz.**" | "Sahte kriter" iç ilkesi; ilan sahibine hitap eden bir azar gibi duruyor. | "Bu ilanda yetkinlik ağırlığı henüz tanımlanmamış. Ağırlık tanımlanınca puanlama açılır." |
| S-05 | `components/tezgah/public-tetkik-form.tsx:43` ve `:48` | "Skor uydurulmadı." / "Site okunamadı. **Skor uydurulmadı.**" | Kullanıcı skor uydurulduğunu düşünmüyordu. Ayrıca cümle ne yapacağını söylemiyor. | "Site okunamadı. Adresi kontrol edip yeniden dene." |
| S-06 | `lib/tezgah/tetkik/public-report.ts:15` | `TETKIK_PUBLIC_READ_FAIL = "Site okunamadı. Skor uydurulmadı."` | Aynı metnin SSOT'u; 3 yerde basılıyor. | "Site okunamadı. Adresi kontrol et." |
| S-07 | `components/commerce/profit-engines-panel.tsx:581` | "**Kâr hesabı uydurma yapmaz.** Maliyeti TL, desiyi gram, oranı yüzde olarak sen girersin." | Açılış cümlesi ürünü savunuyor; işe yarar kısım ikinci cümlede. | "Maliyeti TL, desiyi gram, oranı yüzde olarak gir; kârı panel hesaplar." |
| S-08 | `components/commerce/profit-engines-panel.tsx:868` | "Zarar eden SKU'lar, kritik stok ve katalog boşlukları. **Rakam uydurulmaz.**" | Kart açıklaması, işlev yerine güvence veriyor. | "Zarar eden ürünleri, kritik stoğu ve katalog boşluklarını sabah özetler." |
| S-09 | `components/hibe/os-cockpit.tsx:52` | "İl ve bölge kısıtı çağrı satırındadır. Ajans ilanı resmî bağlantıdadır. **Bu ekran başvuru yapmaz.**" | Üçüncü cümle, kullanıcının hiç sormadığı bir yetkiyi reddediyor. | "İl ve bölge kısıtı çağrı satırında; resmî ilan bağlantısıyla birlikte." |
| S-10 | `components/hibe/os-cockpit.tsx:448` | "Program üst limiti (**senin alacağın tutar değil**): {tutar}" | Parantez içi itiraz; tutarı okumayı zorlaştırıyor. | "Program üst limiti: {tutar}. Alacağın tutar proje bütçesine göre hesaplanır." |
| S-11 | `components/hibe/os-cockpit.tsx:444` | "Ön uyum resmî onay oranı değildir." | Hibe yüzeyinde "resmî onay değildir" ifadesi **5 dosyada 7 kez** geçiyor (`os-cockpit.tsx:228, :444`; `grant-eligibility-widget.tsx:103, :255`; `hibe/page.tsx:22, :71`; `seo.ts:151`; `action-plan.ts:391`). Tekrar, uyarıyı gürültüye çeviriyor. | Ekranın bir yerinde tek kez: "Ön uyum, kurum kararı değildir." Diğerlerini sil. |
| S-12 | `components/hibe/grant-eligibility-widget.tsx:103` | "…Skor katalogdaki açık çağrılardan hesaplanır. **Resmî onay değildir.**" | Açılış cümlesi işlev anlatırken son cümle savunmaya düşüyor. | "İş fikrini, sektörünü, ilini ve ölçeğini yaz; açık çağrılara göre ön uyumunu gör." |
| S-13 | `components/hibe/grant-eligibility-widget.tsx:255` | "Ön uygunluk. **Resmî onay değildir.**" | Etiket + itiraz; sonuç kartının en görünür satırı savunma. | "Ön uygunluk" (tek başına) + alt satırda şart listesi. |
| S-14 | `app/(public)/hibe/page.tsx:22` (FAQ) | "Hayır. Başvuruyu kurumun kendi sistemi alır; **biz yalnız** uygunluk skorunu ve proje dosyasını hazırlarız. **Resmî onay değildir.**" | "Hayır" ile başlayan cevap, soruyu soranı azarlıyor; iki savunma üst üste. | "Başvuruyu kurumun kendi sistemi alır. Biz uygunluk skorunu ve proje dosyasını hazırlarız." |
| S-15 | `app/(public)/hibe/page.tsx:71` (meta) | "…Skor, açık çağrılardan hesaplanır. **Resmî onay değildir.**" | SERP açıklamasında savunma cümlesi; 155 karakterin ~25'ini harcıyor. | "KOSGEB, TÜBİTAK, TKDK ve bakanlık çağrılarını firma profiline göre eşleştir; açık çağrılara göre ön uyum skorunu gör." |
| S-16 | `components/hibe/project-desk.tsx:212` | "Taslak günlük hakla üretilir. Tam dosya katalogdaki tam proje tutarını cüzdandan düşer. **Resmî başvuru değildir.**" | Üç cümle üst üste; üçüncüsü savunma. | "Taslak günlük hakla üretilir. Tam dosya, katalogdaki tutarla cüzdandan düşer." |
| S-17 | `components/hibe/lifecycle-desk.tsx:113` | "Faz başvuru onayından başlar. Son tarih uyarısı 7, 3 ve 1 gün kala gelir. **Bu kayıt kurum kararı değildir.**" | Üçüncü cümle bilgi değil, sorumluluk reddi. | "Son tarih uyarısı 7, 3 ve 1 gün kala gelir." |
| S-18 | `lib/rehber/workflows.ts:224` | "Taslak, kurumun sistemine **sizin taşıyacağınız** metindir; **başvurunun yerine geçmez.** Destek tutarını cümleleriniz büyütmez." | İki savunma + `siz` hitabı bir cümlede. | "Taslağı kurumun şablonuna taşırsın. Tutar, proje bütçenden gelir." |
| S-19 | `lib/rehber/workflows.ts:236` | "…**Bu kayıt kurum kararı değildir.**" | S-17 ile aynı cümle, ikinci dosyada. | Sil (tek yerde kalsın) veya "Kurum kararı bu ekranda oluşmaz; başvuru kurumda sonuçlanır." |
| S-20 | `lib/rehber/workflows.ts:322` | "**Rozet elle basılmaz.** Eşiğin altındaki sonuç rozet üretmez; yeniden deneyebilirsiniz." | "Elle basılmaz" iç üretim detayı; sonra `siz`. | "Rozet 70 puanla oluşur. Eşiğin altındaysan yeniden deneyebilirsin." |
| S-21 | `lib/rehber/workflows.ts:310` | "Puan **satın alma ile değil**, test sonucuyla yazılır. Sınav için ücretsiz giriş gerekir." | Klasik "X değil, Y" kalıbı; kullanıcı satın almayla puan beklemiyordu. | "Puanı test sonucu belirler. Sınava girmek için ücretsiz giriş yeter." |
| S-22 | `lib/copy/guides.ts:222` | "**Yazma.** Stok değişir. Kart özellik taşır." | Emir kipi + eksiltili cümle; rehberde azarlama tonu. | "Stok bilgisi karta yazılmaz; sık değişir. Kart ürünün özelliklerini taşır." |
| S-23 | `lib/copy/guides.ts:218` | "Taslak yeter. Her panelin karakter sınırı ayrıdır; **yayından önce kırp.**" | "Kırp" emri. | "Taslak yeter. Her panelin karakter sınırı ayrı; yayından önce kısaltman gerekir." |
| S-24 | `lib/copy/guides.ts:385` | "**"Güzel yaz" talimat değildir.** Rol, bağlam, biçim ve kaynak sınırı yoksa cevap rastgele uzar." | Kullanıcının cümlesini tırnak içine alıp reddediyor; öğretici ama düşmanca. | "İyi bir talimat dört parça taşır: rol, bağlam, biçim ve kaynak sınırı." |
| S-25 | `lib/copy/guides.ts:463` | "Tek paragraf fikir, **dosya değildir.**" | Eksiltili "değil" kalıbı. | "Tek paragraf fikir bir dosya değildir; iş paketleri ayrı durur." |
| S-26 | `lib/copy/guides.ts:577` | "**Plan, her gün yeni stil denemek değildir.**" | Kullanıcının yapmadığı hatayı kurup reddediyor. | "Plan üç yayın ve dört ertelemeden oluşur." |
| S-27 | `lib/copy/guides.ts:81` | "Kurum, fikrin heyecanını **değil** problemin kimde durduğunu ve işin nasıl ölçüleceğini okur." | "değil" kalıbı + uzun cümle. | "Kurum, problemin kimde durduğuna ve işin nasıl ölçüleceğine bakar." |
| S-28 | `lib/copy/guides.ts:122` | "Bot, **menü ezberi değildir.**" | Aynı kalıp. | "Botun iki kararı kurulumu belirler: ne sorulacak, ne zaman insana devredilecek." |
| S-29 | `lib/copy/glossary.ts:51` | "Tezgâh taslağı **mühür değildir.** Mühür, uygulamalı testi geçtiğinde Kariyer Kartına işlenir." | Savunma + jargon ("mühür"). | "Tezgâh taslağı belge sayılmaz. Belge, uygulamalı testi geçince Kariyer Kartına işlenir." |
| S-30 | `lib/copy/glossary.ts:73` | "Rozetlerin ve doğrulama bağlarının toplandığı kimlik defteri. **Vatandaşlık belgesi değildir.**" | Alakasız itiraz (kimse vatandaşlık belgesi beklemiyor). | "Rozetlerini ve doğrulama bağlarını bir arada tutan kimlik defteri." |
| S-31 | `lib/copy/glossary.ts:110` | "…**Hazır cevap ezberi değildir.**" | Aynı kalıp. | "Durakta gördüğün tabloyu Tezgâh'ta kendi cümlenle yeniden üretirsin." |
| S-32 | `lib/copy/glossary.ts:131` | "…**Ücretli ilan tahtası değildir.**" | Aynı kalıp. | "Tezgâh; ürün kartı, teklif, hibe dosyası, reklam metni ve site analizi üreten çalışma masasıdır." |
| S-33 | `lib/copy/glossary.ts:143` | "İkisi de **ödeme kasası değildir.**" | Aynı kalıp. | "Uzman vitrini rozet kartıdır; mağaza vitrini dijital dükkân sayfasıdır." |
| S-34 | `lib/copy/glossary.ts:296` | "Rozetlerinin ve sınav barajının sakin özeti. **Okul karnesi değildir**; iş garantisi yazmaz." | İki itiraz üst üste. | "Rozetlerinin ve sınav barajının özeti. İş garantisi vermez." |
| S-35 | `lib/copy/glossary.ts:334` | "…bu bir **satış ortaklığı değildir.**" | Aynı kalıp. | "Çıktının altında üretim kredisi durur." |
| S-36 | `lib/copy/glossary.ts:355` | "…**Yetişkin uzmanlık rozetiyle aynı belge değildir.**" | Aynı kalıp. | "Genç öğrenme odasının ilerleme özeti; yetişkin rozetinden ayrı bir belgedir." |
| S-37 | `lib/copy/sen-voice/academy.ts:831, 839, 841, 859, 869, 879` | "Bu bir **kriptografik imza değildir**; sicil bütünlük kaydıdır." / "**Öğrenci parmak izi değildir.**" (6 satır) | Aynı itiraz altı kez, üstelik iki teknik terimle ("kriptografik imza", "parmak izi"). | Tek cümle: "Bu kod, kaydın değiştirilmediğini gösterir." Diğerlerini sil. |
| S-38 | `lib/copy/sen-voice/academy.ts:787` | "Sertifika, testi 70+ ile geçince basılır. **Satın alma tek başına belge değildir.**" | Kullanıcının kurmadığı beklenti. | "Sertifika, testi 70+ ile geçince oluşur." |
| S-39 | `lib/copy/sen-voice/career.ts:3` | "Bu plan bir aksiyon listesidir. **Sertifika haritası veya mülakat provası değildir.** İşe yerleşmeyi veya gelir elde etmeyi garanti etmez." | Üç olumsuzlama üst üste. | "Bu plan dört adımlık bir aksiyon listesidir. İşe yerleşme veya gelir garantisi vermez." |
| S-40 | `lib/copy/sen-voice/career.ts:83` | "Bu kart örnektir. **Canlı kayıt değildir.** Doğrulama sayfası bu örneği geçerli saymaz." | Üç cümle, üçü de olumsuz. | "Örnek kart. Doğrulama sayfası bu kartı geçerli saymaz." |
| S-41 | `lib/copy/sen-voice/freelancer.ts:234, 245, 271` | "…**mahkeme hükmü değildir**…**karar mercii platform yönetimi değildir**…" (3 satır) | Aynı itiraz üç yüzeyde. | "Sonuç bir tavsiye raporudur. Resmî yasal başvuru yolları açıktır." |
| S-42 | `lib/copy/sen-voice/freelancer.ts:37, 83` | "**Tohum ilan gerçek işveren işi değildir.**" / "**Bu ilan gerçek işveren işi değildir.**" | "Tohum ilan" iç terim; ikisi de aynı bilgiyi iki kez veriyor. | "Örnek ilan. Teklif ve ödeme modülü kapalıdır." |
| S-43 | `lib/copy/sen-voice/profil.ts:91` | "…Burada rozet basılmaz; **uydurma rozet yok.**" | İki savunma. | "Rozet sayısı ve kökeni Uzmanlık Portföyünden gelir." |
| S-44 | `lib/copy/sen-voice/profil.ts:92` | "Liyakat sicili şu an okunamadı. Biraz sonra yenile; **uydurma mühür basılmaz.**" | Hata mesajında savunma. | "Liyakat sicili şu an okunamadı. Biraz sonra yenile." |
| S-45 | `lib/copy/sen-voice/auth.ts:98` | "…Bu adres sistemde kayıtlı değilse e-posta gelmez; **hesap varlığını burada doğrulamayız.**" | Güvenlik gerekçesiyle yazılmış savunma; kullanıcı için fazlalık. | "Bağlantı gelmezse adresi kontrol et veya yeni bağlantı iste." |
| S-46 | `lib/copy/sen-voice/dashboard.ts:72` | "YetkinCV puanı vaka testinden türer; **satın alma tek başına puan basmaz.**" | Kullanıcı satın almayla puan beklemiyordu. | "YetkinCV puanı vaka testinden gelir." |
| S-47 | `lib/copy/sen-voice/magazam.ts:76` | "Mağaza taslak. **Vitrin bu adreste açılmaz.**" | İkinci cümle kullanıcıyı kapıya götürmüyor. | "Mağaza taslak. Vitrin, mağazayı açınca bu adreste yayına girer." |
| S-48 | `lib/copy/sen-voice/ux.ts:75, 91, 102, 104` | "**Platform cüzdanına usta payı yazılmaz.**" (4 kez) | Aynı cümle dört ayrı durumda. | "Ödeme modülü kapalı; bu iş için para hareketi oluşmaz." (tek yerde) |
| S-48b | `lib/copy/sen-voice/notice.ts:22` | "Teslim onaylandı. Platform cüzdanına usta payı yazılmaz." | S-48'in 5. kopyası, ayrı dosyada. | Aynı tek cümleye bağla. |
| S-49 | `lib/copy/legal-launch.ts:66` | "Ürünün her ekranında **savunma cümlesi yazmak yerine** üç ilkeyi tek yerde taşıyoruz." | Ürün kendi savunma dilini kabul ediyor ve "artık yapmıyoruz" diyor — ama bölümün altındaki üç ilke de olumsuz kurulmuş (`:68-70`). | "Üç ilke: gerçek veri, ölçülmüş sayaç, KDV dahil tek tutar." |
| S-50 | `lib/copy/legal-launch.ts:343` | "**Ücretsiz AI Tezgâh kotası satın alma değildir.** Kota dolunca ücretli hat katalogda ilan edilen fiyattan açılır; tutar bu metinde yazılmaz." | Üç savunma + "katalog" jargonu. | "Ücretsiz kota, satın alma sayılmaz. Kota dolunca ücretli hat, fiyat sayfasındaki tutarla açılır." |
| S-51 | `lib/copy/glossary.ts:261` | "Fatura için yazdığın ad ve vergi bilgisi. **Nüfus müdürlüğü sorgusu değildir.** TCKN kamu kartında gösterilmez." | Alakasız itiraz. | "Fatura için yazdığın ad ve vergi bilgisi. TCKN kamu kartında gösterilmez." |
| S-52 | `app/(public)/e-ticaret/page.tsx:216` | "Yenileme tutarı ödeme ekranında canlı listeden gelir; **sabit tutar yazılmaz.**" | Fiyatın neden görünmediğini savunuyor. | "Yenileme tutarı ödeme ekranında görünür." |
| S-53 | `app/(kernel)/panel/hibe/page.tsx:96` | "…Fiyat katalogdan gelir, **sabit değildir.**" | Aynı kalıp. | "Firma uygunluğu, hazırlık planı, açık destek programları ve proje dosyası." |
| S-54 | `lib/tezgah/catalog.ts:466` | "…Metin karakter sınırına sığar; **metrik vaadi vermez.**" | Araç açıklamasında vaat reddi. | "Üç metin seçeneği, Google/Meta CSV ve bütçe dağılımı. Metinler karakter sınırına sığar." |
| S-55 | `lib/tezgah/pro/saas-builder.ts:391, 813, 913, 988` | "**Fiyat uydurulmaz**; senin girdiğin rakamlar hesaplanır." / "**Anahtar bu sayfaya yazılmaz.**" / "**Fiyat yazılmaz.**" | Üretilen çıktının içine savunma cümlesi gömülüyor — kullanıcı bunu müşterisine gösteriyor. | "Hesaplama senin girdiğin rakamlarla yapılır." / "Anahtar sunucuda saklanır." / (fiyat cümlesini tamamen çıkar) |
| S-56 | `lib/copy/sen-voice/admin.ts:6, 7, 12, 127, 284` | "Satış fiyatı **kod sabiti değildir.**" / "**Sahte fiyat basılmaz.**" / "Satır açılmadan **fiyat basılmaz.**" / "**Tutar kodda durmaz.**" | Admin yüzeyi; yine de savunma diliyle yazılmış. | "Fiyatlar PriceCatalogEntry satırlarından okunur." |
| S-57 | `lib/pricing/trial-copy.ts:78, 90` + `lib/copy/sen-voice/magazam.ts:188` | "…**bakiyene yazılmaz ve iade taahhüdü değildir.**" (3 yüzey) | Üç yerde, üç farklı cümlede aynı itiraz. | "1,00 TL kart doğrulama bedelidir. Deneme, vergi kimliği başına bir kez açılır." |
| S-58 | `lib/copy/sen-voice/public.ts:223-232` | "Neden **Klasik Entegratörler Yerine** yetkin.ai?" + "**Yalnız stok eşitleme**…" | Rakip adı vermeden rakip tanımlayıp karşıtlık kurma; iddialaşmacı başlık. | "Trendyol, Hepsiburada, Amazon TR ve N11 stok ve siparişi tek panelde; ürün metni ve hibe taraması aynı yerde." |
| S-59 | `app/(public)/kurumsal/page.tsx:97` | "Doğru Adayı **Günler Değil**, Dakikalar İçinde Seç" | "X değil, Y" kalıbı hero'da. | "Doğru adayı dakikalar içinde seç" |
| S-60 | `lib/copy/seo.ts:79` | `// Makale değil: beş aktif modülün uçtan uca kurulum akışı` (yorum) + aynı kalıp `PAGE_SEO` başlığına sızmış: `lib/copy/platform-discovery.ts:11` "Görsel iş akışı ve süreç şeması" | Test bu cümleyi **korumak** için yazılmış (`tests/ui/rehber-workflow-surface.test.ts:261` `not.toContain("Makale değil, süreç şeması")`) — yani kalıp bir kez temizlenmiş, ama köken yorumda duruyor. | Yorumu da sadeleştir: "Beş aktif modülün uçtan uca kurulum akışı." |
| S-61 | `lib/copy/guides.ts` (23 cevap) + `lib/copy/seo.ts` (3 cevap) + `app/(public)/hibe/page.tsx:22` | **26 SSS cevabı "Hayır." ile başlıyor.** Örnek: `guides.ts:63` "Hayır. Metin üretir. Sıra, komisyon ve vitrin Trendyol'un kuralıdır." · `:178` "Hayır. Metni sen müşteriye gönderirsin." · `:330` "Hayır. Analiz ilk HTML'i okur." | Ürün, soruyu soranı her seferinde reddederek konuşmaya başlıyor. 26 kez "Hayır" = 26 kez "yanlış düşündün". | Cevabı olumlu kur: "Metni Tezgâh üretir; yayın Trendyol'un kuralıdır." / "Metni sen müşteriye gönderirsin." / "Analiz ilk HTML'i okur." |

### 1.3 Kalıp yoğunluğu (dosya bazlı, kullanıcı metni)

| Dosya | Savunmacı satır | Not |
|---|---:|---|
| `lib/copy/sen-voice/academy.ts` | 38 | 6'sı aynı SHA-256 itirazı |
| `lib/copy/sen-voice/admin.ts` | 25 | Yarısı fiyat savunması |
| `lib/copy/guides.ts` | 18 | Rehber sesi "yapma" üzerine kurulu |
| `lib/copy/legal-launch.ts` | 17 | Hukuki metin; **dokunulmaz** (bkz. §5.4) |
| `lib/rehber/workflows.ts` | 16 | 9'u kullanıcı metni |
| `lib/copy/seo.ts` | 14 | Meta açıklamalarda savunma |
| `lib/copy/glossary.ts` | 14 | Tanım kalıbı hep "…değildir" |
| `lib/copy/sen-voice/freelancer.ts` | 11 | Aynı itiraz 4 kez |
| `lib/career/yetkincv-bank.ts` | 10 | Vaka metinleri (sınav içeriği) |
| `lib/yetkinhibe/public-eligibility.ts` | 8 | Skor itirazı |

---

## 2. Emir kipi, kaba dil ve iç prompt / sistem dili sızıntısı

### 2.1 Bulgular — iç sistem dili

| # | Dosya:Satır | Mevcut metin | Neden yorucu? | Sadeleştirilmiş karşılık |
|---|---|---|---|---|
| J-01 | `components/kurumsal/job-apply-gate.tsx:284` | "Metin ilanı açan şirkete gider. Herkese açık dizine basılmaz. Puan **sunucudaki vaka testinden** yazılır." | "Sunucu" mimari terimi; adayın umurunda değil. | "Metin yalnız ilanı açan şirkete gider. Puan, çözdüğün uygulamalı testten gelir." |
| J-02 | `app/(public)/ilan/[slug]/page.tsx:136` | "Alt puanlar **sunucudaki YetkinCV vaka testinden** yazılır." | Aynı sızıntı, kamu sayfasında. | "Alt puanlar uygulamalı testten gelir." |
| J-03 | `components/career/yetkincv-summary-card.tsx:27` | "Puan **sunucudaki vaka testi** sonucundan doğar; satın alma bu puanı basmaz." | "Sunucu" + "basması" + savunma. | "Puan uygulamalı testten gelir." |
| J-04 | `lib/career/roadmap.ts:54` | "Bağ, **sunucudaki SHA-256 kaydıdır**." | Kriptografi terimi kullanıcıya. | "Bağ, kaydının değiştirilmediğini doğrular." |
| J-05 | `app/llms.txt/route.ts:104` | "Puan satın alınmaz; YetkinCV puanı **sunucudaki vaka testi** sonucundan doğar." | LLM dosyası; yine de ton tutarlı olmalı. | "Puanı uygulamalı test belirler." |
| J-06 | `lib/copy/sen-voice/academy.ts:824` | "**Hash biçimi SHA256 (64 hex) değil.**" | Doğrulama sayfasında kullanıcıya hex. | "Doğrulama kodu 64 karakter olmalı." |
| J-07 | `lib/copy/sen-voice/academy.ts:831` | "Saklanan **SHA-256**… yeniden üretildi ve tuttu. Bu bir **kriptografik imza değildir**; **sicil bütünlük kaydıdır.**" | Üç teknik terim tek cümlede. | "Bu kod, kaydın değiştirilmediğini gösterir." |
| J-08 | `lib/copy/sen-voice/assistant.ts:82` | "…'Mühür', 'mühürlenme', 'mühürlü', 'vize', 'dikey kapsam' gibi yapay ve bürokratik terimleri **asla kullanma**." | Kullanıcıya değil modele yazılmış talimat; ama aynı dosya kendi kuralını çiğniyor (bkz. §2.3). | Sistem promptu; kullanıcı metnine çıkmamalı (çıkmıyor — **korunmalı**, ama istisna sicile yazılmalı). |
| J-09 | `lib/copy/sen-voice/auth.ts:96` | "E-posta servisi şu an aktif değil, **lütfen destek ile iletişime geçin**" | Tek `siz` kaçağı + "lütfen" ile bürokratik ton; aynı dosyada diğer tüm mesajlar `sen`. | "E-posta servisi şu an kapalı. Destek ekibine yaz." |
| J-10 | `lib/copy/sen-voice/auth.ts:86` | "…Üretilen şifre 16 karakter ve **dört sınıftır**; panoya kopyalamayı **unutma**." | "Dört sınıf" güvenlik mühendisliği terimi; "unutma" azarlama. | "En az 8 karakter. Üretilen şifre 16 karakterdir; kopyalamayı unutma." |
| J-11 | `lib/tezgah/pro/saas-builder.ts:913, 988` | "Kurulum için **KURULUM_REHBERI.md dosyasını okuyun**." | Dosya adı + emir kipi; üstelik `siz`. | "Kurulum adımları paketin içindeki rehberde." |
| J-12 | `lib/tezgah/pro/saas-builder.ts:813` | "**Anahtar bu sayfaya yazılmaz.** Sır sunucuda kalır." | "Sır", "sunucu" — mühendislik dili. | "API anahtarın sitede görünmez; güvenli tarafta saklanır." |
| J-13 | `lib/copy/glossary.ts:227` | "SaaS iskelet aracı ekran ve akış taslağı üretir. **Anahtarı senin kasanda tutar; çıktıya gömmez.**" | "Kasanda" metaforu + "gömmez". | "Aracın API anahtarını çıktıya eklemez." |
| J-14 | `lib/copy/sen-voice/admin.ts:127` | "Birim **academy / course:01_office_ai_ileri**. **Tutar kodda durmaz.** … **Satır açılmadan fiyat basılmaz.**" | Birim kimliği + kod sızıntısı kullanıcıya. | "Birim seçilip fiyat satırı açılınca satın alma görünür." |
| J-15 | `lib/copy/sen-voice/admin.ts:284` | "**RET bağlantısı** her iletiye imzayla basılır." | "RET" iç kısaltma. | "Her iletinin altına abonelikten çıkma bağlantısı eklenir." |
| J-16 | `lib/copy/sen-voice/admin.ts:26` | "**Bakiyesi yeten alım, PayTR niyetine yazılmaz.**" | "niyet" iç modelleme terimi. | "Bakiyesi yeten satın alma, ödeme niyetine sayılmaz." |
| J-17 | `lib/copy/sen-voice/admin.ts:35, 37, 59, 89, 111` | "**Tekil işveren değildir; kişi dönüşümü diye okunmaz.**" / "**Damga tekiline göre** gösterim katı" / "S11-A **kod kilidi**, veri değil" / "**Canlı soket değildir**" / "**BPS satırı**" | Analitik iç dili; BPS hiç açıklanmıyor. | "Gösterim, kişi sayısı değildir." / "Son 30 dakikada aktif kullanıcı." / "Baz puan (BPS) satırı" (açıklamalı). |
| J-18 | `components/commerce/os-cockpit.tsx:1157` | "**Eşiğin üç katında kart yok.**" | Hangi eşik? Neden üç kat? Cümle anlaşılmıyor. | "Bu aralıkta kart yok." |
| J-19 | `lib/yetkinhibe/master-plan.ts:356` | "…**Katalog tavanı** bu satıra yazılmaz." | "Tavan" + "katalog". | "Program üst limiti bu satıra uygulanmaz." |
| J-20 | `lib/yetkinhibe/store-prefill.ts:122, 134` | "Ölçek ve sektör **uydurulmadı**." / "**ciro uydurulmadı**" | Ön-doldurma alanında savunma dili. | "Ölçek ve sektörü mağaza verisinden alamadık; elle girebilirsin." |
| J-21 | `lib/yetkinhibe/radar-profile.ts:113` | "Kayıtlı firma profili okunamadı. **Uydurma çağrı yazılmaz.**" | Savunma. | "Kayıtlı firma profili okunamadı. Profili tamamlayınca çağrılar eşleşir." |
| J-22 | `lib/yetkinhibe/templates/index.ts:33` | "**Başarı ölçütü: kurum şablonu seçilmeden iddia yazılmaz.**" | Form etiketi yerine iç kural. | "Başarı ölçütü (kurum şablonu seçilince doldurulur)" |
| J-23 | `components/hibe/grant-eligibility-widget.tsx:214` | "Boş bırakırsan ölçek varsayılanı kullanılır; **varsayılan senin yerine gerçek yazılmaz.**" | İkinci yarı savunma. | "Boş bırakırsan ölçek varsayılanı kullanılır." |
| J-24 | `lib/copy/sen-voice/cuzdan.ts:36` | "**Cüzdanınızdaki** {tutar} **kartınıza iade edilecektir**… **İşlemi onaylıyor musunuz?**" | Tamamen `siz` + pasif + gelecek zaman: kurumsal form dili. | "Cüzdanındaki {tutar} karta iade edilecek. 1–3 iş günü içinde yansır. Onaylıyor musun?" |
| J-25 | `lib/copy/sen-voice/cuzdan.ts:43-48` | "İade işleminiz PayTR/Bankanıza iletilmiştir… **tarafınıza bilgi verilecektir**… 'Hesabımı Kapat' adımı **aktifleşecektir**." | 4 satır, tamamı `siz` + `-ecektir`. | "İade talebin ödeme sağlayıcısına iletildi. Tutar 1–3 iş günü içinde kartına yansır." |
| J-26 | `components/tezgah/tetkik-report.tsx:452` | "Mevcut **sitenizi** düzeltmekle uğraşmak **istemiyorsanız**… **oluşturun**." | Rapora gömülü `siz` bloğu; aynı raporun üst kısmı `sen`. | "Siteyi düzeltmek istemiyorsan, eksikleri giderilmiş yeni tek sayfalık vitrini 1 dakikada kur." |
| J-27 | `components/tezgah/tetkik-report.tsx:471, 490` | "**Ziyaretçilerinizi** müşteriye dönüştürmek için **sitenize** gömebileceğiniz…" / "Site özeti ve **hedefiniz** reklam masasına aktarılır." | Aynı raporda 3. ve 4. `siz` bloğu. | "Ziyaretçini müşteriye çevirmek için sitene ekleyebileceğin hesaplayıcı." / "Site özeti ve hedefin reklam masasına aktarılır." |
| J-28 | `components/tezgah/public-tetkik-form.tsx:96` | "**Sitenizin** SEO uyumunu… **eksiklerinizi** hazır çözümlerle sunar." | `siz` + üçüncü tekil şahıs ("eder, sunar") karışımı. | "Sitenin SEO uyumunu, ikna gücünü ve satışa dönüşümünü ölçer; eksikleri çözümüyle gösterir." |
| J-29 | `app/(public)/tetkik/page.tsx:18` | Hero: "**Siteniz kaç puan?**" + `:19` "**Sitenizin**… **eksiklerinizi**…" + `:25` "Karnede ne **görürsünüz**" | Aynı ekranda üç `siz`; `sen` akslı sitede yalnız başına. | "Siten kaç puan alıyor?" / "Sitenin SEO uyumunu…" / "Karnede ne görürsün" |
| J-30 | `components/kurumsal/offer-form.tsx:173` | `<option>İl **seçin**</option>` | Formun geri kalanı `sen`; tek satır `siz`. | "İl seç" |
| J-31 | `components/kurumsal/screening-cockpit.tsx:160, 245` | "10 haneli geçerli VKN **giriniz**." | Hata mesajı `siz` + "giriniz". | "VKN 10 haneli olmalı." |
| J-32 | `lib/copy/sen-voice/career.ts:27-28` | "**hashLabel**: Belge doğrulama kodu" / "**hashNote**: Bu kod, puanın değiştirilmediğini kanıtlar." — ama aynı ürünün diğer kopyası "mühür"/"vize" diyor | Terim tutarsızlığı: `career.ts` "rozet" + "doğrulama kodu" derken `glossary.ts:34` "Vize", `pasaport.ts:9` "sicil" diyor. | Tek sözlük: "Doğrulanmış Rozet" + "Doğrulama kodu". |
| J-33 | `lib/copy/sen-voice/academy.ts` (11 satır) | "mühürlenir", "mühürlü ses", "mühürsüz ders", "mühür basmaz" | Ürün kendi asistanına "mühür kullanma" diyor (`assistant.ts:82`) ama kopyada 11 kez kullanıyor. | "Onaylanır", "onaylı ses kaydı", "onaysız ders" |
| J-34 | `lib/career/roadmap.ts` + `lib/career/action-plan.ts` + `lib/career/yetkincv*.ts` | "sicil", "damga", "liyakat sicili" (28 kullanıcı satırı) | "Sicil" hukuk/idari çağrışım; "liyakat" ağdalı. | "Kayıt" / "rozet kaydı" |
| J-35 | `lib/tezgah/prompts.ts:6, 9, 72, 74` | "Fiyat, tutar, hibe onayı, resmi skor ve cüzdan bakiyesi **uydurma**." | Model promptu; **kullanıcıya basılmıyor** — ama prompt ile kullanıcı metni aynı dosya ailesinde. | Korunmalı; ayrı dosyaya (`*.prompt.ts`) taşınırsa kopya denetimi netleşir. |

### 2.2 Bulgular — emir kipi / azarlama

| # | Dosya:Satır | Mevcut metin | Neden? | Karşılık |
|---|---|---|---|---|
| E-01 | `lib/copy/guides.ts:211` | "Özellikleri üretici etiketinden yaz, hafızadan **değil**." | Emir + savunma. | "Özellikleri üretici etiketinden al." |
| E-02 | `lib/copy/guides.ts:390` | "Müşteri adı ve telefonu talimata **yapışmaz**. Önce **maskele**." | İki emir. | "Müşteri adı ve telefonu talimata eklemeden önce maskele." |
| E-03 | `lib/copy/guides.ts:404` | "Hayır. Ad ve telefonu **maskele**." | FAQ cevabında emir. | "Ad ve telefonu maskeleyerek yapıştır." |
| E-04 | `lib/copy/guides.ts:391` | "Kim konuşuyor, hangi belgeye bakıyor, çıktı hangi biçimde, uydurması yasak olan ne." | Sıralı emir kipi olmayan ama bağlaçsız, telgraf üslubu. | "Dört parça: rol, bağlam, biçim ve yasak." |
| E-05 | `components/career/career-cv-editor.tsx:31` | "AI Koç taslağı özet alanına aktarıldı. **Kaydetmeyi unutma.**" | "Unutma" azarlaması; ayrıca otomatik kayıt yoksa kullanıcı zaten kaydetmek zorunda. | "AI Koç taslağı özete aktarıldı. Kaydettiğinde kalıcı olur." |
| E-06 | `lib/copy/sen-voice/auth.ts:86` | "…panoya **kopyalamayı unutma**." | Aynı kalıp. | "…şifreyi kopyalayıp güvenli bir yere kaydet." |
| E-07 | `lib/copy/sen-voice/auth.ts:98` | "Gelen kutunu ve spam klasörünü **kontrol et**." | Kabul edilebilir sınırda, ama iki kez tekrar ediyor (`register.resendSent` `:76`). | Tek yerde "Gelen kutunu ve spam klasörünü kontrol et." |
| E-08 | `components/kurumsal/screening-cockpit.tsx:445` | "…**Ön talep bırak.**" | Emir; üstelik `:438`'de aynı cümle "yazabilirsin" ile söyleniyor. | "Ön talep formundan yazabilirsin." (tek biçim) |
| E-09 | `lib/copy/sen-voice/dashboard.ts:155` | "**Pasif kilit: {tutar}**" | İç sistem terimi ("pasif kilit"). | "Ödeme modülü kapalı" |
| E-10 | `lib/tezgah/pro/saas-builder.ts:391` | "KDV ve komisyon oranları yüzde olarak **girilir**." | Edilgen emir; muhatap belirsiz. | "KDV ve komisyon oranlarını yüzde olarak gir." |

### 2.3 Marka sesinin kendi kuralını çiğnemesi

`lib/copy/sen-voice/assistant.ts:82` asistan promptuna şunu yazıyor:

> "'Mühür', 'mühürlenme', 'mühürlü', 'vize', 'dikey kapsam' gibi yapay ve bürokratik terimleri **asla kullanma**."

Ama aynı markanın canlı kopyası bu terimleri kullanıyor:

| Terim | Kopya + UI katmanı satırı | Örnek |
|---|---:|---|
| katalog | 30 | `components/hibe/os-cockpit.tsx:44` "…**katalogda** durur" |
| vize | 26 | `lib/copy/glossary.ts:34` "**Vize**: Doğrulanmış rozetin kamu adıdır" |
| mühür / mühürlü | 24 | `components/career/swot-roadmap-card.tsx:11` "Henüz **mühürlü** rozet eklenmedi" |
| sicil | 19 | `lib/copy/sen-voice/pasaport.ts:9` "**Sicil** şu an okunamadı" |
| SHA-256 | 14 | `lib/copy/sen-voice/academy.ts:831` |
| damga | 9 | `lib/copy/glossary.ts:49` "Vizenin üzerindeki tek **damga**" |
| dikey | 2 | `lib/copy/sen-voice/career.ts` |
| sunucudaki | 0 (kopyada) / 2 (career + llms.txt) | `lib/career/roadmap.ts:54` |
| **Toplam** | **124** | (`lib/copy` + `components/*`, `assistant.ts` ve `admin.ts` hariç) |

Asistan için yasak olan terim, insan kopyası için serbest. Bu bir **çift standart**; kullanıcı asistanla konuşunca "rozet", ekranda "mühür" görüyor.

---

## 3. Aynı ekranda hitap ve ton kopuklukları

### 3.1 Ölçüm — `siz` biçimleri (kök sözcük taraması, `yalnız/hâlâ` hariç)

| Dizin | `siz` biçimli satır | `verify:sen-axis` tarıyor mu? |
|---|---:|---|
| `components/tezgah` | 63 | ✅ (ama kalıplar ekli biçimi kaçırıyor) |
| `lib/copy/sen-voice` | 67 | ✅ (aynı sorun) |
| `lib/tezgah` | 52 | ✅ (aynı sorun) |
| `app/(public)` | 47 | ✅ (aynı sorun) |
| `lib/rehber` | **39** | ❌ **taranmıyor** |
| `components/kurumsal` | 8 | ✅ |
| `lib/yetkinhibe` | 8 | ✅ |
| `components/hibe` | 1 | ✅ |
| **Toplam** | **285** | 3 dizin kapsam dışı / kalıp eksik |

### 3.2 Bulgu A — `lib/rehber/workflows.ts`: aynı dosyada iki hitap

Dosya **39 satır `siz` biçimi** (41 metin satırı) ve **15 satır `sen` biçimi** taşıyor. Ekranda **yan yana** görünen iki örnek:

| Satır | Metin | Hitap |
|---|---|---|
| `:138` | "Üye olduğun**da** karşı**na** çıkacak ekran: lisans şeridinde «30 Gün Ücretsiz Başlat»…" | **sen** |
| `:151` | "Üye olduğunuz**da** karşınıza çıkacak ekran: Kanallar & Eşitleme sekmesinde kanal kartı…" | **siz** |
| `:164` | "Üye olduğunuzda karşınıza çıkacak ekran: Sipariş geldi…" | siz |
| `:176` | "Üye olduğunuzda karşınıza çıkacak ekran: Kâr & Büyüme sekmesinde…" | siz |
| `:202` | "Üye olduğunuzda karşınıza çıkacak ekran: faaliyet alanı, il ve işletme türü dolu…" | siz |
| `:214` | "Üye olduğunuzda karşınıza çıkacak ekran: açık çağrı sayısı başlığı…" | siz |
| `:226` | "Üye olduğunuzda karşınıza çıkacak ekran: bölüm bölüm başvuru taslağı…" | siz |
| `:238` | "Üye olduğunuzda karşınıza çıkacak ekran: Başvurularım sekmesinde faz şeridi…" | siz |
| `:262` | "Misafir ekranda görece**ğiniz**: «Bugünkü ücretsiz hakkın…»" | siz (ama "hakkın" sen) |
| `:274` | "Fiyat sayfasında görece**ğiniz**: Tezgâh Pro kartı…" | siz |
| `:286` | "Tezgâhta görece**ğiniz**: solda girdi formu…" | siz |
| `:312` | "Kariyer ekranında görece**ğiniz**: uzmanlık alanı seçimi…" | siz |
| `:324` | "Başarılı testten sonra görece**ğiniz**: «YetkinCV Onaylı» rozeti…" | siz |
| `:336` | "Üye olduğunuzda karşınıza çıkacak ekran: kopyalanabilir `/vize/…` adresi…" | siz |
| `:362, 374, 386, 398, 410` | "…**göreceğin**: paket fiyatı…" | **sen** |
| `:310` | "Aynı uzmanlıkta 30 günde 3 deneme **hakkın** vardır." | sen |

Aynı modül (E-Ticaret) içinde 1. adım `sen`, 2–4. adım `siz`. Kurumsal modülün 5 adımı `sen`, YetkinHibe'nin 4 adımı `siz`.

Ek olarak `:262` ve `:274` satırlarında `siz` hitabı ile `sen` iyelik eki **tek cümlede** karışıyor: "Misafir ekranda görece**ğiniz**: «Bugünkü ücretsiz **hakkın**…»".

### 3.2b Bulgu A2 — `/rehber` ekranının kendisi iki sesle konuşuyor

`app/(public)/rehber/page.tsx` tek ekranda iki farklı hitabı üst üste basıyor:

| Katman | Kaynak | Metin | Hitap |
|---|---|---|---|
| Hero | `rehber/page.tsx:70-71` | "Hangi modülü **kuruyorsun**? Adım adım **gör**." / "**Önce akışı gör, sonra hesabını aç.**" | **sen** |
| Akış haritası (5 kart) | `components/rehber/workflow-flow-map.tsx:35, 44, 53, 62, 71` | "Ürün kartı, teklif ve ticari metni… **üret**." / "**eşleştir**… **üret**." / "**al**… **paylaş**." / "**kur**, adayı **puanla**, görüşmeye **çağır**." | **sen** |
| Adım şeridi (aynı sayfanın altı) | `lib/rehber/workflows.ts:190, 196, 200` | "İşletmeniz**i**… **tanıtın**." / "…**seçin**." / "…**süzebilirsiniz**." | **siz** |

Yani kullanıcı aynı kaydırma boyunca önce "kur, gör, aç" (sen), hemen altında "tanıtın, seçin, süzebilirsiniz" (siz) okuyor. Akış haritası doğru aksı taşıyor; **şerit ondan kopmuş**.

### 3.3 Bulgu B — Tetkik raporu: "Siz" bloğu "sen" rapora gömülü

`components/tezgah/tetkik-report.tsx` içinde rapor gövdesi `sen` aksında (`:441` "Kopyalandı", `:399` "Raporu Eyleme Dönüştürün"), ama üç kart `siz`:

- `:452` "Mevcut **sitenizi** düzeltmekle uğraşmak **istemiyorsanız** … **oluşturun**."
- `:471` "**Ziyaretçilerinizi** müşteriye dönüştürmek için **sitenize** gömebileceğiniz… **hazırlayın**."
- `:490` "Site özeti ve **hedefiniz** reklam masasına aktarılır."

Aynı raporda `components/tezgah/public-tetkik-form.tsx:96` "**Sitenizin** … **eksiklerinizi**" ve `app/(public)/tetkik/page.tsx:25` "Karnede ne **görürsünüz**". Yani Tetkik yüzeyi (form + rapor + vitrin) **tamamen `siz`**.

### 3.4 Bulgu C — Cüzdan: tek dosyada üç kayıt

`lib/copy/sen-voice/cuzdan.ts`:

- `:7` `sen`: "Cüzdan bakiyen platform içi dijital üretim kredisidir."
- `:36` `siz`: "Cüzdanınız**daki** … kartınız**a** iade edilecektir … onaylıyor musunuz?"
- `:43-48` `siz` + `-ecektir`: "İade işleminiz… tarafınıza bilgi verilecektir … aktifleşecektir."

Kullanıcı aynı sayfada önce "bakiyen", sonra "cüzdanınızdaki" görüyor.

### 3.5 Bulgu D — `auth.ts` içinde tek `siz` satırı

`lib/copy/sen-voice/auth.ts`'in 40+ satırı `sen` (`:20` "Gelen kutudaki bağlantıyı aç", `:46` "Cüzdanın seninle kurulur"), `:96` tek satır `siz`: "**lütfen destek ile iletişime geçin**". Bu satır `:73`'teki "E-posta servisi şu an bağlı değil. Doğrulama postası çıkmadı." ile aynı olayı anlatıyor — biri sen, biri siz.

### 3.6 Bulgu E — Pazarlama sloganı ile bürokratik uyarının çarpışması

| Ekran | Slogan tonu | Aynı ekranda uyarı tonu |
|---|---|---|
| `/kurumsal` | "**Doğru Adayı Günler Değil, Dakikalar İçinde Seç**" (`page.tsx:97`) — pazarlama | "10 haneli geçerli VKN **giriniz**." (`screening-cockpit.tsx:160`) — bürokrasi |
| `/e-ticaret` | "Neden **Klasik Entegratörler Yerine** yetkin.ai?" (`public.ts:223`) — iddia | "**1,00 TL** doğrulama bedeli bakiyeye yazılmaz; **iade taahhüdü değildir.**" (`magazam.ts:188`) — hukuki savunma |
| `/` (ana sayfa) | "**Yedi iş aracı, bugün kullanıma hazır**" (`public.ts:67`) | Aynı sayfada hibe bölümü: "**Resmî onay değildir**" (`hibe/page.tsx:71` meta + ana sayfa widget) |
| `/fiyatlandirma` | "Ücretsiz başla. Yalnız kullandığın ürünü öde." (`page.tsx:316`) | "Sürpriz ek ücret yok" (`:30`) — ürün kendi fiyatına güvenmediğini ima ediyor |
| `/tezgah` | "Dakikalar içinde kullanıma hazır çıktı" (`page.tsx:40`) | "Sınırsız" / "1 üretim hakkı harcar" (`workbench.tsx:1640`) — muhasebe dili |

### 3.7 Bulgu F — Gereksiz uzun / ağdalı cümleler

| Dosya:Satır | Satır uzunluğu | Sorun |
|---|---:|---|
| `lib/copy/legal-launch.ts:130` | 845 karakter | Dört ürün tek paragrafta (yasal metin; **dokunulmaz**, bkz. §5.4). |
| `lib/copy/sen-voice/freelancer.ts:234` | 392 karakter | Tek cümle: "Her turda önce şikayetçi iddiasını, sonra karşı taraf cevabını yazar; ardından AI asistanı inceler…" — 5 yargı, 3 noktalı virgül. |
| `lib/copy/sen-voice/academy.ts:831` | 217 karakter | Üç teknik terim + iki olumsuzlama. |
| `lib/copy/sen-voice/admin.ts:26` | 186 karakter | Beş ayrı ölçüm kuralı tek paragrafta. |
| `lib/copy/sen-voice/cuzdan.ts:36` | 185 karakter | İade onay diyaloğu; pasif + `siz`. |
| `lib/copy/sen-voice/freelancer.ts:271` | 218 karakter | Üç olumsuzlama. |
| `lib/rehber/workflows.ts:138` | 198 karakter | Örnek ekran önizlemesi; `«` ve `/` işaretleri karışık. |

---

## 4. Modül bazlı dil karnesi

### 4.1 Puanlama ölçütü

Her modül 4 boyutta 0–5 puanlandı (5 = en iyi):

- **Yoğunluk**: metin/kod oranı ve ekran başına kelime. Düşük yoğunluk = yüksek puan.
- **Netlik**: cümle başına tek işlev; jargon yok.
- **Doğallık**: konuşma diline yakınlık; kalıp tekrarı yok.
- **Tutarlılık**: tek hitap (`sen`), tek sözlük, tek ton.

### 4.2 Karne

| Modül | Yoğunluk | Netlik | Doğallık | Tutarlılık | **Toplam /20** | Kısa hüküm |
|---|---:|---:|---:|---:|---:|---|
| **Tezgâh** | 3 | 2 | 3 | 3 | **11** | İşlev cümleleri iyi; araç açıklamaları savunma ve teknik sızıntı taşıyor. |
| **E-Ticaret** | 4 | 3 | 3 | 3 | **13** | En olgun modül; sorun rakip karşılaştırması ve "sabit değildir" kalıbı. |
| **YetkinHibe** | 2 | 2 | 2 | 2 | **8** | **En ağır.** "Resmî onay değildir" 5 dosyada 7 kez; "katalog" 30 kez. |
| **YetkinCV & Kariyer** | 3 | 2 | 2 | 2 | **9** | "Mühür", "sicil", "sunucudaki", "SHA-256" dörtlüsü kullanıcıyı yoruyor. |
| **Kurumsal** | 4 | 3 | 3 | 2 | **12** | Az metin, ama `giriniz`/`seçin` ile `sen` karışık; "Örnek aday yazılmaz" kalıbı. |
| **Rehber / Cüzdan / Komuta Merkezi** | 2 | 2 | 2 | **1** | **7** | **En tutarsız.** Rehber akış haritası `sen`, adım şeridi `siz`; Cüzdan yarı `siz`; Komuta Merkezi `sen`. |

### 4.3 En çok sadeleştirme gerektiren dosyalar (öncelik sırası)

| Sıra | Dosya | Neden bu sırada | Etki alanı |
|---:|---|---|---|
| 1 | `lib/rehber/workflows.ts` | 39 `siz` satırı + 9 savunmacı metin + 1 karışık cümle ("göreceğiniz… hakkın"); tek dosya `/rehber` adım şeridinin tamamı | Kamu, SEO, 5 modülün girişi |
| 2 | `lib/copy/sen-voice/cuzdan.ts` | Aynı dosyada `sen`/`siz`/`-ecektir`; para konusu | Ödeme sonrası güven |
| 3 | `components/tezgah/tetkik-report.tsx` | 3 `siz` bloğu + "siz"e geçen rapor; satış kartı dili | Kamu raporu, paylaşılabilir çıktı |
| 4 | `components/hibe/os-cockpit.tsx` | 3 kez "resmî onay değildir", "senin alacağın tutar değil", "Bu ekran başvuru yapmaz" | Hibe kokpiti (ana ürün) |
| 5 | `lib/copy/sen-voice/academy.ts` | 38 savunmacı satır, 11 "mühür", 6 SHA-256 itirazı | Sertifika doğrulama, güven |
| 6 | `components/kurumsal/job-apply-gate.tsx` + `screening-cockpit.tsx` | "sunucudaki vaka testi", "giriniz", "Örnek aday yazılmaz" | Aday + işveren iki taraflı |
| 7 | `lib/copy/guides.ts` | 18 savunmacı + emir kipi rehber sesi | SEO trafiği (15 rehber) |
| 8 | `lib/copy/glossary.ts` | 14 "…değildir" tanımı + "mühür"/"vize" | SEO, 30 terim |
| 9 | `lib/copy/sen-voice/admin.ts` | 25 savunmacı + iç kimlik ("course:01_office_ai_ileri") | Operatör (düşük kullanıcı etkisi) |
| 10 | `app/(public)/tetkik/page.tsx` + `public-tetkik-form.tsx` | Tamamen `siz` (hero + form + "görürsünüz") | Kamu aracı, ücretsiz giriş |

**Dokunulmayacaklar (bilinçli istisna):** `lib/copy/legal-launch.ts`, `lib/copy/junior-guardian-notice.ts` (mühürlü KVKK metni — `verify:sen-axis` bunu `FROZEN_LEGAL_SEN_EXCEPTIONS` ile sicile yazmış), `lib/tezgah/*/prompts.ts` ve `lib/copy/sen-voice/assistant.ts` sistem promptu.

---

## 5. Toplu metin sadeleştirme planı (uygulama rehberi)

### 5.1 Ton sözleşmesi (önce bu sabitlenir)

Tek sayfalık, kod içinde yaşayan bir sözleşme: `lib/copy/tone-contract.ts`. İçinde yalnız **kural** olur, metin olmaz.

| Kural | Yasal dayanak / gerekçe |
|---|---|
| **Tek hitap: `sen`.** İstisna yalnız mühürlü hukuki metin. | `scripts/verify-sen-axis.ts` zaten bu aksi savunuyor; kapsamı genişletilecek. |
| **Cümle başına tek işlev.** "X yapar." veya "Y yap." — ikisi birden değil. | Kalıp yoğunluğu ölçümü (§1.1) |
| **Sıfır savunma.** "…değildir / yazılmaz / basılmaz / uydurulmaz" kullanıcı metninde yasak. SSS cevabı "Hayır." ile başlamaz. | Tek istisna: yasal zorunluluk taşıyan tek cümle (deneme iade kuralı), o da tek yerde. |
| **Sıfır iç jargon.** Yasak sözlük: mühür, vize, sicil, damga, katalog, tavan, kotа hattı, sunucu, SHA-256, checksum, sütun, vaka bankası, omurga, şalter, brif, BPS. | `assistant.ts:82` zaten 5'ini yasaklıyor; liste genişletilir. |
| **Tek sözlük.** Her kavramın bir adı: "Doğrulanmış Rozet", "Doğrulama kodu", "Ön uyum", "Program üst limiti". | §2.3 çift standart |
| **İşlev önce, güvence sonra.** Kart açıklaması ne aldığını söyler; ne yapmadığını değil. | §1.2 S-07, S-08 |
| **Hata mesajı üç parça:** ne oldu · ne yapmalı · nerede devam. | §2.1 J-06, J-21 |
| **Emir kipi yalnız düğmede.** Gövde metni bildirir; "yaz / seç / kopyala" yalnız CTA'da. | §2.2 E-01…E-10 |

### 5.2 Dalgalar (tek seferlik çalışma)

| Dalga | Kapsam | Dosyalar | Çıktı | Kapı |
|---|---|---|---|---|
| **0 — Sözleşme** | Ton sözleşmesi + yasak sözlük | `lib/copy/tone-contract.ts` (yeni), `scripts/verify-copy-tone.ts` (yeni) | Kural dosyası | `npm run verify:copy-tone` yeşil |
| **1 — Kapı onarımı** | `verify:sen-axis` kapsamı | `scripts/verify-sen-axis.ts` | `lib/rehber` + `lib/career` + `lib/commerce` eklenir; **ekli biçim** regex'i (`(nız\|niz\|nuz\|nüz\|yınız\|yiniz\|unuz\|ınız\|iniz)\b`) eklenir; `SIZ_LEAKS` düz `includes` yerine kelime-sınırlı kalıba geçer | Mevcut 39 `lib/rehber` kaçağı **kırmızıya döner** — kabul edilen geçici `ALLOWLIST` ile dalga 2'ye kadar taşınır |
| **2 — `siz` temizliği** | Hitap birleştirme; önce `components/rehber/workflow-flow-map.tsx` diff'i bitirilir (akış haritası zaten `sen` aksında, `:127` "seçtiğin modülün adımları aşağıda açılır") | `lib/rehber/workflows.ts` (39), `lib/copy/sen-voice/cuzdan.ts` (9), `components/tezgah/tetkik-report.tsx` (3), `components/tezgah/public-tetkik-form.tsx`, `app/(public)/tetkik/page.tsx`, `components/kurumsal/offer-form.tsx:173`, `components/kurumsal/screening-cockpit.tsx:160,245`, `lib/tezgah/pro/saas-builder.ts:913,988`, `lib/copy/sen-voice/auth.ts:96` | Tümü `sen`; `/rehber` tek ses | `verify:sen-axis` (yeni kapsam) yeşil |
| **3 — Savunma temizliği** | §1.2 tablosunun tamamı (S-01…S-61) | `lib/copy/sen-voice/academy.ts`, `components/hibe/os-cockpit.tsx`, `grant-eligibility-widget.tsx`, `project-desk.tsx`, `lifecycle-desk.tsx`, `app/(public)/hibe/page.tsx`, `lib/copy/glossary.ts`, `lib/copy/guides.ts`, `lib/copy/sen-voice/career.ts`, `freelancer.ts`, `profil.ts`, `dashboard.ts`, `magazam.ts`, `lib/pricing/trial-copy.ts` | Kalıp başına **tek** cümle; geri kalanı silinir | `verify:copy-tone` |
| **4 — Jargon ve iç dil** | §2.1 tablosu (J-01…J-35) | `lib/career/*`, `components/career/yetkincv-summary-card.tsx`, `components/kurumsal/job-apply-gate.tsx`, `app/(public)/ilan/[slug]/page.tsx`, `lib/yetkinhibe/*`, `components/commerce/os-cockpit.tsx`, `lib/tezgah/catalog.ts` | Yasak sözlük sıfır | `verify:copy-tone` |
| **5 — Uzun cümle** | §3.7 (7 cümle) | `lib/copy/sen-voice/freelancer.ts:234`, `academy.ts:831`, `admin.ts:26`, `cuzdan.ts:36`, `lib/rehber/workflows.ts:138` | Cümle ≤ 25 kelime | Manuel gözden geçirme + `verify:copy-tone` uzunluk kuralı |

**Sıra gerekçesi:** Dalga 1 olmadan dalga 2 ölçülemez. Dalga 0 olmadan dalga 3 ve 4 tartışmalı kalır (herkesin "savunma" tanımı farklı). Dalga 5 en son, çünkü cümle bölme işi diğer dalgaların çıktısını da kısaltır.

### 5.3 Test hizalaması (vitest)

Metin değişince kırılacak testler — **dalga ile birlikte güncellenmeli**, ayrı PR'da değil:

| Test dosyası | Sabitlediği metin | Dalga | Aksiyon |
|---|---|---|---|
| `tests/ui/rehber-workflow-surface.test.ts:110` | `first.tip` içinde `"iade taahhüdü değildir"` | 3 | Yeni tek cümleye güncelle |
| `tests/ui/rehber-workflow-surface.test.ts:257-261` | `not.toContain("iade taahhüdü değildir")`, `not.toContain("Makale değil, süreç şeması")` | 3 | **Korunur** (bu test doğru yönde kilitliyor) |
| `tests/ui/rehber-workflow-surface.test.ts:298` | `not.toContain("birbirinin yerine geçmez")` | 3 | **Korunur** |
| `tests/ui/rehber-workflow-surface.test.ts:295-299` | `toContain("Her halka ayrı bir aşamayı yönetir")` — akış haritası savunmasız ton | 3 | **Korunur**; dalga 2'de şerit metni bu tona çekilirken referans olarak kullanılır |
| `tests/ui/treatment-surface.test.ts:68` | `TRIAL_COPY.honestyLine` içinde `"iade taahhüdü değildir"` | 3 | Yeni tek cümleye güncelle |
| `tests/ui/treatment-surface.test.ts:73` | `lib/rehber/workflows.ts` `trial-copy` okur | 2 | **Korunur** (SSOT bağı) |
| `tests/tezgah/surface.test.ts:299` | `"Bu dosya resmî başvuru veya uygunluk kararı değildir."` | 3 | Üretilen belge içinde kalır (belge, ekran değil) — **korunur**, gerekçe yorumu eklenir |
| `tests/yetkinhibe-core/faz2b-lifecycle.test.ts:196` | `scaleLabel` `/uydurulmadı/` | 3 | `not.toMatch(/uydurulmadı/)` + yeni cümleye `toMatch` |
| `tests/commerce/e-ticaret-vitrine-surface.test.ts:47` | `compareTitle === "Neden Klasik Entegratörler Yerine yetkin.ai?"` | 3 | Yeni başlığa güncelle |
| `tests/commerce/e-ticaret-vitrine-surface.test.ts:49` | `"Yalnız stok eşitleme, satışa hazır içerik üret"` | 3 | Yeni başlığa güncelle |
| `tests/copy/sen-axis-surface.test.ts:23` | `SIZ_LEAKS` listesi (16 kalıp) | 1 | Genişletilmiş listeyle eşitle |
| `tests/copy/sen-axis-surface.test.ts:56-74` | `verify-sen-axis.ts` betik içeriği (`script.toContain("hesabınız")` vb.) | 1 | Yeni `SCAN_DIRS` + regex'e güncelle |
| `tests/dashboard/command-center.test.ts:205` | `{ label: "İlan hakkı", value: "Paket aktif değil" }` | 4 | Yeni metne güncelle |
| `tests/kernel/constitution-surfaces.test.ts` / `tests/kernel/assistant-chat.test.ts:90,243,252` | `not.toMatch(/mühür\|vize\|dikey kapsam/i)` | 4 | **Korunur ve genişletilir** (yasak sözlüğü buradan okur) |
| `tests/career/action-plan.test.ts:261` | `not.toMatch(/mühür\|vize\|dikey kapsam/i)` | 4 | **Korunur** |

**Çalıştırma sırası (kural `.cursorrules` §4):**

```bash
npx tsc --noEmit
npx vitest run tests/ui/rehber-workflow-surface.test.ts tests/ui/treatment-surface.test.ts \
  tests/copy/sen-axis-surface.test.ts tests/commerce/e-ticaret-vitrine-surface.test.ts \
  tests/tezgah/surface.test.ts tests/dashboard/command-center.test.ts
npm run verify:sen-axis
npm run verify:copy-tone   # yeni
npx vitest run
```

### 5.4 Korunacaklar (yanlışlıkla "sadeleştirilmemeli")

| Dosya | Neden dokunulmaz |
|---|---|
| `lib/copy/legal-launch.ts` (33 KB) | Mesafeli satış, KVKK, iade. Cümle yapısı hukuk ekibinin onayına bağlı. Değişiklik yeni onay turu gerektirir. **Yalnız** `LEGAL_HONESTY_PRINCIPLES.lead` (`:66`) gibi vitrin katmanı sadeleşir; sözleşme gövdesi kalır. |
| `lib/copy/junior-guardian-notice.ts` | `verify:sen-axis:47` `FROZEN_LEGAL_SEN_EXCEPTIONS`. SHA-256 özeti `lib/junior/guardian-notice.ts` içinde; değişirse tüm velilerin yeniden onayı gerekir. |
| `lib/tezgah/*/prompts.ts`, `lib/copy/sen-voice/assistant.ts:64-101` | Model talimatı; kullanıcıya basılmıyor. Ton kurallarıyla çelişmesi **doğru** (model, insan kopyasından daha katı konuşur). Yalnız `assistant.ts`'in yasak listesi `tone-contract.ts`'ten okunmalı — iki liste ayrışmasın. |
| `tests/tezgah/surface.test.ts:299` ve `lib/yetkinhibe/grant-project-notes.ts:7` | Üretilen **belge** içine gömülen "resmî başvuru değildir" cümlesi yasal bir uyarıdır; ekran metni değildir. Kalır. |
| `archived/**` | Canlı değil. |

### 5.5 Yeni kapı: `verify:copy-tone`

`scripts/verify-copy-tone.ts` — `verify-sen-axis.ts` ile aynı iskelet (dosya yürüyüşü + regex + `issues[]` + `exit 1`), ama üç kural:

1. **Savunma kalıbı:** `değildir`, `değil`, `yazılmaz`, `yazmaz`, `basılmaz`, `uydurulmaz`, `uydurma`, `yerine geçmez`, **cevap başında `Hayır.`** → `lib/copy/tone-contract.ts` içindeki `ALLOW` kümesi dışında yasak. `ALLOW` = { yasal metin yolu, belge üreticisi yolu, sistem promptu yolu }.
2. **Yasak sözlük:** `mühür*`, `vize`, `sicil`, `damga`, `katalog`, `tavan`, `sunucu*`, `SHA-256`, `checksum`, `vaka bankası`, `omurga`, `şalter`, `brif`, `BPS` → kullanıcı metninde yasak. Mevcut `tests/kernel/assistant-chat.test.ts` ve `tests/career/action-plan.test.ts` kalıbını büyütür.
3. **Uzun cümle:** `[.!?]` ile bölünen cümlede 25'ten fazla kelime → uyarı (ilk turda `warning`, ikinci turda `error`).

`package.json`:

```json
"verify:copy-tone": "tsx scripts/verify-copy-tone.ts",
"verify:grep-seals": "npm run verify:api-auth && npm run verify:boundaries && npm run verify:atomic-seals && npm run verify:sen-axis && npm run verify:copy-tone"
```

`verify:prebuild`'e **eklenmez** (mevcut `verify:sen-axis` de orada değil — geçiş dönemi kapısı `verify:grep-seals` + `verify:nightly`).

### 5.6 Başarı ölçütü

| Metrik | Bugün | Hedef (dalga 5 sonu) |
|---|---:|---:|
| Kullanıcı metninde savunmacı kalıp (§1.1) | 212 | ≤ 25 (yalnız yasal zorunlu tek cümleler) |
| Kullanıcı metninde `siz` biçimi (§3.1) | 285 | 0 (mühürlü KVKK hariç) |
| Yasak sözlük isabeti (kopya + UI) | 124 (katalog 30 + vize 26 + mühür 24 + sicil 19 + SHA-256 14 + damga 9 + dikey 2) | 0 |
| `verify:sen-axis` tarama kapsamı | 763 dosya, 8 dizin | ~1.500 dosya, 11 dizin + ekli biçim regex'i |
| "…değildir" içeren tanım/kart/FAQ metni | 61 bulgu (§1.2) | ≤ 8 |
| Tek dosyada karışık hitap | 4 dosya (`workflows.ts`, `cuzdan.ts`, `tetkik-report.tsx`, `auth.ts`) | 0 |

---

## 6. Ek — tarama yöntemi ve tekrar üretilebilirlik

**Savunmacı kalıp sayımı** (kullanıcı metni ≠ yorum) — bu betik bu turda çalıştırıldı, §1.1 tablosunu üretir:

```js
// node .tmp/classify.mjs ile aynı mantık
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const dirs = ["lib/copy/sen-voice","lib/tezgah","lib/yetkinhibe","lib/commerce","lib/career",
              "lib/rehber","components/tezgah","components/hibe","components/commerce",
              "components/career","components/kurumsal","app/(public)","app/(kernel)"];
const KW = /değil|yazılmaz|basılmaz|uydur/;
let totU = 0, totC = 0;
for (const d of dirs) {
  let out = "";
  try {
    out = execSync(`rg -l -g "*.ts" -g "*.tsx" -g "!*.test.*" -g "!*.d.ts" "değil|yazılmaz|basılmaz|uydur" "${d}"`, { encoding: "utf8", maxBuffer: 1e8 });
  } catch (e) { out = e.stdout || ""; }
  let u = 0, c = 0;
  for (const f of out.split("\n").filter(Boolean)) {
    for (const line of readFileSync(f, "utf8").split("\n")) {
      if (!KW.test(line)) continue;
      if (/^(\/\/|\*|\/\*)/.test(line.trim())) { c++; continue; }
      const body = line.replace(/\s\/\/.*$/, "");             // satır sonu yorumunu at
      const q = body.match(/"([^"]*)"|`([^`]*)`|'([^']*)'/g); // tırnak içinde mi?
      if (q && q.some((s) => KW.test(s))) u++; else c++;
    }
  }
  totU += u; totC += c;
  console.log(d.padEnd(22), "dev=" + String(c).padEnd(5), "user=" + u);
}
console.log("TOTAL dev=" + totC, "user=" + totU);
// Beklenen: TOTAL dev=253 user=212
```

**`siz` biçim sayımı** (ekli biçimler dahil — mevcut kapının kaçırdığı). Bu turda çalıştırıldı, §3.1 tablosunu üretir:

```powershell
$w = '(sizin|size|sizi|sizden|nız\b|niz\b|nuz\b|nüz\b|yınız|yiniz|unuz|ünüz|ınız|iniz)'
$tot = 0
foreach ($d in @("lib/rehber","lib/copy/sen-voice","app/(public)","components/tezgah",
                 "lib/tezgah","lib/yetkinhibe","components/kurumsal","components/hibe")) {
  $out = rg -n --no-heading -g '*.ts' -g '*.tsx' -g '!*.test.*' $w $d
  $n = 0
  foreach ($r in $out) {
    $b = ($r -split ':',3)[2]
    if ($b -match '^\s*(//|\*|/\*)') { continue }   # yorumu at
    if ($b -match 'yalnız')          { continue }   # yanlış pozitif
    $n++
  }
  $tot += $n
  "{0,-24} {1}" -f $d,$n
}
"TOTAL $tot"   # Beklenen: 285
```

**`sen` biçim sayımı** (aynı dosyadaki karışımı göstermek için):

```powershell
$s = '(göreceğin|karşına|hakkın|senin|sen\b|yazdığın|çözdüğün|görürsün|alırsın|edersin|açarsın|başlarsın|kurarsın)'
rg -n --no-heading $s lib/rehber/workflows.ts
# Beklenen: 15 satır (bunların 10'u "göreceğin", 1'i "karşına")
```

**Kalıp geçerlilik testi** — mevcut `verify:sen-axis` kalıplarını gerçek kaçaklarla sınamak:

```js
const T = "A-Za-zÇĞİÖŞÜçğıöşü";
const words = ["sizin","yazınız","seçiniz","hesabınız","cüzdanınız","kopyalayın","açın","görün"];
const pats = words.map(w => [w, new RegExp(`(?<![${T}])${w}(?![${T}])`, "u")]);
for (const s of ["Sitenizin SEO uyumunu","eksiklerinizi hazır","Cüzdanınızdaki 10 TL",
                 "kartınıza iade","VKN giriniz.","İl seçin","Ziyaretçilerinizi müşteriye"]) {
  const hit = pats.filter(([, re]) => re.test(s)).map(([w]) => w);
  console.log((hit.length ? "CAUGHT" : "MISS  "), s, hit.join(","));
}
// Sonuç: 7 gerçek kaçaktan 7'si MISS. Kapı kalıbı ekli biçimi tanımıyor.
// Daha geniş sınamada (11 kaçak) 10'u kaçtı; yalnız "hesabınızı ücretsiz açın" (açın) yakalandı.
```

**Doğrulama (bu turda çalıştırıldı):** `npx tsx scripts/verify-sen-axis.ts` → `OK — 763 dosya, 46 siz kaçağı tarandı`, buna rağmen `lib/rehber/workflows.ts` içinde 42 `siz` satırı duruyor. Kapı yeşil, metin kirli.
