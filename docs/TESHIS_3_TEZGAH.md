# Teşhis 3 — `/tezgah` İlk Kullanım, MRP Entegrasyonu ve `/rehber` Uyum Denetimi

- **Tarih:** 2 Aralık 2026
- **Tür:** Teşhis. Bu turda **hiçbir kaynak dosya değiştirilmedi**; yalnız bu belge eklendi.
- **Kapsam:** `app/tezgah/*`, `components/tezgah/*`, `lib/tezgah/*` (catalog, quota, engine, paid-lane, record-output, guest-device, guest-claim, tüm araç motorları ve köprüleri), `lib/copy/sen-voice/*` (bridges, public, dashboard, auth), `lib/rehber/workflows.ts`, `lib/rehber/progress.ts`, `components/rehber/*`, `app/(public)/rehber/*`, `app/(public)/fiyatlandirma/page.tsx`, `app/api/tezgah/*`, `lib/commerce/{os-service,os-handlers,ecommerce-bridge}.ts`.
- **Soru:** Kullanıcı `/tezgah` ekranını ilk kez açtığında "kullanımı son derece kolay, etkisi mükemmel, tüm modüller birbirine tam entegre bir MRP" hissini yaşıyor mu? `/rehber` bu ekranı doğru anlatıyor mu?

## 0. Yönetici özeti

| Boyut | Durum | Tek cümle |
|---|---|---|
| İlk bakış / sıfır jargon | **Kırmızı** | 9 eşit ağırlıklı sekme + boş form; "hangi araç, hangi sırayla" cevabı yok; örnek doldur/şablon düğmesi hiçbir araçta yok. |
| Kullanım kolaylığı (ilk çıktı) | **Sarı** | Teklif aracı 3 alanla gerçekten 30 saniyede çıktı veriyor; ama "üret" düğmesi 10 ayrı etiket taşıyor, hata mesajları alan göstermiyor. |
| MRP entegrasyonu | **Sarı** | Köprüler **var** (reklam↔dükkan↔stüdyo, pazaryeri→stüdyo/reklam, teknik çizim→mini SaaS, teklif→hibe). Ama e-ticarete akan hat **fiyatsız/stoksuz** ürün yaratıyor, geçmiş üretimlerde köprüler kayboluyor, kurumsal halkası tek yönlü. |
| `/rehber` uyumu | **Kırmızı** | Tezgâh modülünün **3 adımının 3'ünde de** canlı ekranda olmayan öğe var: "şablon listesi", "10'lu kredi kartı yan yana", "«Yeniden yaz / kısalt» düğmeleri". |
| Kota / misafir→üye | **Kırmızı** | Kayıt olan misafirin **aracı, formu ve çıktısı kayboluyor**; rehber "çıktıyı kaybetmemek için hesap aç" diyor. Pro ürünü ise arayüzde "aylık abonelik" gibi konuşuyor. |
| Ticari dürüstlük | **Kırmızı** | Pro kartı "DOCX/ZIP teslim paketleri" satıyor; bu indirmeler misafire de açık. 30 günlük tek seferlik paket, takvim ayı kotasıyla çalışıyor. |

**Sonuç:** Bugünkü hâli "on araçlı, birbirine link veren bir araç kutusu". "Tam entegre üretim bandı" hissi için üç şey eksik: **(1)** tek bir başlangıç sırası, **(2)** çıktının bir sonraki modüle *eksiksiz* akması, **(3)** rehberin anlattığı ile ekranın aynı olması.

En pahalı üç kusur:

1. **Misafir yatırımı çöpe gidiyor.** 3 hakkı biten kullanıcı "Ücretsiz kayıt ol"a basınca `/tezgah`a (varsayılan teklif sekmesine) dönüyor; yazdığı form ve ürettiği 3 çıktı yok (`workbench.tsx:143`, `redirects.ts:199-206`, `record-output.ts:50-52`).
2. **Rehber var olmayan ekranı anlatıyor.** `workflows.ts:260, 272, 284`.
3. **Pro ürünü iki farklı ürün gibi konuşuyor.** Yasal metin "30 günlük tek seferlik, otomatik yenileme yok" derken arayüz "Aylık kredi", "{fiyat}/ay ile öde", "aylık 500 kredi" diyor.

---

## 1. İlk Bakış & Kullanım Kolaylığı (Sıfır Jargon & Hızlı Değer)

### 1.1 İlk ekranda ne var (yukarıdan aşağı)

`app/tezgah/page.tsx` + `components/tezgah/workbench.tsx` render sırası:

| # | Katman | Kaynak | İlk izlenim etkisi |
|---|---|---|---|
| 1 | Başlık: "Dakikalar içinde kullanıma hazır çıktı" | `page.tsx:40` | Vaadi doğru ama hangi araçla olduğunu söylemiyor. |
| 2 | Kota rozeti (yalnız aktif aracın) | `workbench.tsx:1223-1235` (portal → `#tezgah-header-quota`) | Sağ üstte, CTA'dan uzak; pasif metin. |
| 3 | **9 sekme** eşit ağırlıkta | `workbench.tsx:1266-1299` | Karar yükü burada: "Ürün Kartı, Teklif, Web Site Analizi, Dijital Dükkan, Reklam, Katalog, Stüdyo, Teknik Çizim, Mini SaaS". |
| 4 | "Son Üretimlerim" (kapalı `<details>`, yalnız oturumlu, boşsa hiç basılmaz) | `output-portfolio.tsx:682, 717` | İlk kez gelen için görünmez; dönen kullanıcı için formun üstünde. |
| 5 | Kotа duvarı kartı (varsa) | `workbench.tsx:1304-1326` | Yalnız hak bittiğinde. |
| 6 | Sol: girdi formu (araç adı + blurb + alanlar + Üret) | `workbench.tsx:1341-1439` | İlk tema: "boş form doldur". |
| 7 | Sağ: çıktı kartı (boşken açıklama kartı) | `workbench.tsx:1443-1712` | Boşken "Çıktı" kartı; tetkik/dükkan/reklam/katalog/stüdyo için ayrı "placeholder" kartlar. |

**Bulgu 1.1 (P1):** İlk açılışta kullanıcıya "hangi araç" sorusunun cevabı verilmiyor. Sekmeler alfabetik/teknik bir sırada değil ama **hiyerarşisiz**: 8 kayıtsız kullanılabilir araç + 1 oturum isteyen araç (Görsel Stüdyo) aynı görsel ağırlıkta. KOBİ'nin %80'inin ilk ihtiyacı (teklif veya ürün kartı) ile %5'inin ihtiyacı (mini SaaS kodu) aynı boyutta.

**Bulgu 1.2 (P1):** Varsayılan araç `proposal` (`catalog.ts:181`) — doğru seçim. Ama ekran bunu **işaretlemiyor**: "buradan başla" etiketi, 1-2-3 sırası, öneri kartı yok. Seçili sekme yalnız mavi gradyanla ayrışıyor (`workbench.tsx:1283`).

**Bulgu 1.3 (P0/P1):** Hiçbir araçta **"Örnek doldur" / "Şablon" düğmesi yok.** `components/tezgah` içinde "Doldur" yalnız iki cümlede geçiyor ("Alanları doldurup üret", `workbench.tsx:1610, 1708`). Kullanıcı ilk çıktıyı almak için kendi metnini uydurmak zorunda. Oysa ön-doldurma altyapısı **hazır**: `readTezgahPrefill` (`catalog.ts:759-788`) ve köprü tohumları (`contextual-bridge-seed.ts`) query ile formu doldurabiliyor — sadece bir "örnek" düğmesi bunları kullanmıyor.

### 1.2 Jargon envanteri (KOBİ/esnaf için yabancı)

| # | Canlı metin | Yer | Neden sorunlu | Öneri |
|---|---|---|---|---|
| J-01 | "Pazaryeri **Katalog Fabrikası**" | `catalog.ts:527` | "Fabrika" metaforu ne ürettiğini söylemiyor. | "Pazaryeri Ürün Listesi (CSV)" |
| J-02 | "**Otonom** Reklam Paketi" | `catalog.ts:478` | "Otonom" iddialı; kullanıcı neyin otomatik olduğunu bilmiyor. | "Reklam Metni Paketi" |
| J-03 | "**Mini SaaS** & Kod Üretici", "**Bileşen**", "Gömülebilir JS (**widget.js**)", "React (**App.jsx**)", "**index.html**" | `catalog.ts:641, 661`; `pro-studio-preview.tsx:410-436` | Saf geliştirici dili; esnafın işi değil. | "Sitenize Eklenecek Küçük Araç" + "Hazır kod" sekmesi tek başlık. |
| J-04 | "**Altyapı**" (Genel HTML / WordPress / React-Next.js) | `catalog.ts:648`; `pro/options.ts:84-88` | "Altyapı" bir kurulum terimi; "siteniz neyle kurulu?" daha anlaşılır. | "Siteniz hangi sistemde?" |
| J-05 | "**Teknik Çizim & Ölçü Şeması**", blurb: "**ortografik SVG, DXF, teknik föy PDF**", "**Genel tolerans**", "Montaj / işlem adımları" | `catalog.ts:586-587, 624, 631` | Üç mühendislik terimi tek nefeste. | "Ölçülü Ürün Şeması (imalatçıya verilir)"; "SVG/DXF" yalnız indirme düğmesinde. |
| J-06 | "**Teslimat Modu**" + "Hizmet & Proje Teklifi (Standart)", "Sözleşme Eki & **Teknik Şartname** (**B2B**)", "Hızlı Fiyat / Kapsam Özeti" | `catalog.ts:275-281` | "Mod" ve "B2B" seçim yapmadan önce açıklama istiyor; hangisinin ne zaman seçileceği yazmıyor. | "Bu teklif kime gidiyor?" + tek cümlelik örnek. |
| J-07 | "**Kategori** (Ana kategori veya ürün türü)" / "Kategoriyi yaz (veya boş bırak)..." | `catalog.ts:241-242` | Ne yazılacağı belirsiz; örnek yok; aslında boş bırakmak en iyi sonucu veriyor. | "Kategori (bilmiyorsan boş bırak — biz buluruz)" |
| J-08 | "**Ürün blokları**" + placeholder `Pamuklu battaniye \| SoftHome \| 1499 \| 25` / `Kategori: Anne ve bebek` | `catalog.ts:541-544` | Kullanıcıya **pipe DSL** öğretiliyor; hata yaparsa tek geri bildirim "Alanları kısa ve net doldur." | 3 satırlık görsel örnek + "Örnekle doldur" düğmesi. |
| J-09 | "Vitrin paketleri" `Sabah Paketi \| Poğaça + çay \| 120 TL`; "Kısa SSS" `Teslimat var mı? \| Aynı gün…` | `catalog.ts:447-448, 461-462` | Aynı pipe DSL, iki farklı alanda. | Satır satır ekleme (dinamik input). |
| J-10 | "**Hedef Pazaryeri Standardı**" / "**Sahne seç**" / "Trendyol **2:3** Beyaz Fon" | `catalog.ts:569-570`; `pro/options.ts:6-40` | "Sahne" stüdyo jargonu; "2:3" oran bilgisi esnafa bir şey söylemiyor. | "Görsel nerede yayınlanacak? (Trendyol / Amazon / Instagram)" |
| J-11 | "SEO ve soru yanıtı", "SEO anahtar kelimeleri" | `catalog.ts:230`; `prompts.ts:88-93` | Pazaryeri satıcısı için kabul edilebilir; yine de "arama kelimeleri" daha sade. | "Arama kelimeleri" |
| J-12 | "**Kalan kredi: 27 / 30**", "tekil üretim **kredisi**", "Kredin yükleniyor" | `catalog.ts:798`; `workbench.tsx:1232` | **Esnaf için "kredi" = banka kredisi.** Aynı ekranda "üretim hakkı" da kullanılıyor (`workbench.tsx:1308`). İki dil çakışıyor. | Tek dil: "üretim hakkı"; "kredi" yalnız satın alma ekranında ve "üretim kredisi" tamlamasıyla. |
| J-13 | "**Bu Idempotency-Key başka bir üretimde.**" | `quota.ts:722` → `workbench.tsx:1169` | İç mimari terimi kullanıcıya basılıyor (400 çakışmasında). | "Bu form değişti; yeniden gönderiliyor. Tekrar dene." |
| J-14 | "**NACE grubu**", "**Ar-Ge olgunluğu**", "**Kalem tutarı, tam lira**", "Ay aralığı: `hazirlik 1-2`" | `catalog.ts:321, 347, 381, 374` | Hibe aracı masadan kaldırıldı ama `TEZGAH_TOOLS` içinde **ölü veri** olarak duruyor; bir gün sekme geri gelirse aynı jargon geri gelir. | Alanları hibe odasına taşı; tezgâh kataloğundan sil. |
| J-15 | "Kurs satın almak aylık kredi havuzunu yükseltmez." | `workbench.tsx:1330` | Tezgâh'ta kurs yok; üstelik "aylık" diyerek Pro'nun tek seferlik olduğu bilgisiyle çelişiyor. | Cümleyi kaldır; yerine "Pro 30 günlük tek erişim paketidir." |
| J-16 | "Ücretsiz kullanım (Kota düşmez)" | `catalog.ts:117` | "Kota" iç mimari. | "Sınırsız — hak düşmez" |
| J-17 | "**YetkinCV ile Doğrula →**" (her aracın çıktısında) | `catalog.ts:876-894`; `output-portfolio.tsx:171-174` | Çıktıyı doğrulamıyor; kariyer sınavına götürüyor. Kullanıcı "belgem doğrulanacak" sanıyor. | "Bu çıktıyı portföyüne kanıt olarak ekle" veya bağlantıyı kaldır. |

### 1.3 Hata mesajları (alan göstermeyen, suçlayıcı veya teknik)

| # | Metin | Yer | Sorun |
|---|---|---|---|
| H-01 | "Alanları kısa ve net doldur." | `engine.ts:87`, `pazaryeri/engine.ts:172,184`, `dukkan/engine.ts:86,98`, `studio-photo-engine.ts:81,94` | **Tek evrensel hata.** Hangi alan olduğunu söylemiyor; pazaryeri fiyatı `1499,50` yazınca da aynı cümle çıkıyor. |
| H-02 | "Çıktı üretilemedi." | `workbench.tsx:898,999,1040,1092,1127,1169` | Sebep yok; "hakkın duruyor mu" bilgisi yok (motor aslında iade ediyor). |
| H-03 | "Görsel stüdyo için oturum aç." | `workbench.tsx:874` | **Çıkmaz sokak:** mesaj var, giriş/kayıt bağlantısı yok. |
| H-04 | "Bağlantı kurulamadı. Yeniden dene." | `workbench.tsx:1204` | Ağ hatası ile sunucu hatası ayrışmıyor. |
| H-05 | "Milimetre ölçüleri 1 ile 10000 arasında tam sayı olmalı." | `pro/build.ts:76` | Teknik ama en azından alanı söylüyor — diğerlerine örnek olmalı. |
| H-06 | "Bitiş tarihini YYYY-AA-GG olarak yaz." | `pro/build.ts:121` | Tarih formatı jargonu; tarih seçici yok. |
| H-07 | "Betik adresi https ile başlamalı." | `pro/build.ts:125` | "Betik" = script; esnaf anlamaz. |
| H-08 | `error` düz `<p>` — `role="alert"` yok | `workbench.tsx:1406` | Ekran okuyucu hatayı duyurmuyor. |

### 1.4 Boş durumlar

| Araç | Boşken basılan | Sorun |
|---|---|---|
| Teklif / ürün kartı | "Formu doldurup çıktıyı üret. Hazırlanan çıktı burada kart olarak görünür…" (`workbench.tsx:1708`) | Yönlendirme yok; örnek yok; süre/çıktı vaadi yok. |
| Web Site Analizi | "**Yönetici karnesi**" başlıklı kart (`1508`) | "Yönetici karnesi" bir ürün değil; kullanıcı bu kartı içerik sanıyor. |
| Dijital Dükkan | "**Vitrin**" kartı (`1532`) | Aynı: başlık içerik gibi, gövde talimat. |
| Reklam | "**Kampanya matrisi**" (`1557`) | "Matris" jargon. |
| Pazaryeri | "**Katalog**" + "LLM uydurmaz" (`1578-1581`) | Doğrudan **"LLM"** yazıyor; bu bir iç mimari terimi. |
| Stüdyo | "Önizleme" + "Oturum ve kota gerekir" (`1593-1596`) | Misafire "gerekir" deniyor ama düğme yine de basılabiliyor (bkz. H-03). |
| Uzman tezgâh | "Önizleme" + "açık çalışma odası görevine teslim edilir" (`1608-1611`) | "Çalışma odası" kullanıcıda karşılığı olmayan bir kavram. |
| Son Üretimlerim | **Hiç basılmıyor** (`output-portfolio.tsx:682` `return null`) | Boş durum yok: kullanıcı bölümün varlığını bile bilmiyor. |

### 1.5 "5 saniyede anlıyor mu?" — cevap: **hayır**

İlk kez gelen kullanıcının 5 saniyede cevaplaması gereken üç soru:

1. *Burada ne yapabilirim?* → Kısmen: 10 sekme adı var ama hiçbiri "senin işin bu" demiyor.
2. *Nereden başlamalıyım?* → **Hayır.** Sıra yok, öneri yok, varsayılan sekme işaretlenmemiş.
3. *İlk çıktıyı nasıl alırım?* → **Kısmen.** Form görünüyor ama nasıl dolduracağına dair örnek yok; "Çıktıyı Üret" düğmesi alanlar dolana kadar pasif (`workbench.tsx:1411`) ve neden pasif olduğunu söylemiyor.

**Önerilen ilk ekran (P1 tedavi):** Sekmeleri üç gruba indir — **"Satış metni"** (Ürün Kartı, Teklif), **"Web & Görsel"** (Dijital Dükkan, Stüdyo, Web Site Analizi), **"Katalog & Kod"** (Pazaryeri, Reklam, Teknik Çizim, Mini SaaS). Üstte tek cümle: *"Ne yapmak istiyorsun? → Müşteriye teklif / Ürün açıklaması / Site kur"*. Her kartta "Örnekle dene" düğmesi.

---

## 2. Modüller Arası MRP Entegrasyonu ("Çıktı Nerede İşe Yarıyor?")

### 2.1 Köprü envanteri (tek tek)

| Araç | Çıktı sonrası aksiyonlar | Hedef | Kanıt |
|---|---|---|---|
| E-Ticaret Ürün Kartı | Kopyala / .md / .txt / **E-Ticaret Havuzuma Aktar** | `/panel/e-ticaret?sekme=havuz` | `workbench.tsx:1622-1630`, `ecommerce-draft-transfer.tsx:43-53` |
| Müşteri Teklif | Kopyala / .md / .txt / **Word / PDF** / **YetkinCV Portföyüne Ekle** / **Bu Proje Kapsamıyla Hibe Ara** | `/career#yetkincv`, `/panel/hibe?sekme=analiz&fikir=…` | `workbench.tsx:1645-1697`, `proposal/bridges.ts:9-22` |
| Web Site Analizi | PDF / Yazdır / Kopyala / **Hazır Düzeltme Paketi** / **Yeni Vitrin Kur** (dükkan) / **Özel Araç Oluştur** (mini SaaS) / **Reklam Paketi** | aynı masa, `selectTool` | `tetkik-report.tsx:398-505`; `workbench.tsx:1448-1502` |
| Dijital Dükkan | .html / .zip / **Reklam Paketi Oluştur** / **E-Ticaret Mağazası Aç** | `/tezgah?tool=reklam…`, `/panel/e-ticaret` | `dukkan-preview.tsx:99-106`, `dukkan/bridges.ts:25` |
| Otonom Reklam | Kopyala / .md / .txt / **Google Ads CSV** / **Meta Ads CSV** / Word / PDF / **Dijital Dükkan Kur** / **Reklam Görseli Hazırla** | `?tool=dukkan…`, `?tool=studio-photo…` | `reklam-preview.tsx:80-150` |
| Pazaryeri Katalog | CSV / Word / PDF / **Görsel Hazırla** / **Reklam Paketi** / **Master SKU Havuzuna Aktar** (yalnız oturumlu) | `?tool=studio-photo`, `?tool=reklam`, `/api/commerce/stores/[id]/imports/pazaryeri` | `pazaryeri-preview.tsx:105-147`, `master-sku-transfer.tsx:160-244` |
| Görsel & Ürün Stüdyosu | .png / .zip / .md / Kopyala / **Teslimat Olarak Ekle** / **Pazaryeri Kataloğuna Ekle** / **Reklam Paketi Oluştur** | `?tool=pazaryeri…`, `?tool=reklam…`, `/api/career/desk` | `pro-studio-preview.tsx:196-256` |
| Teknik Çizim | .svg / .dxf / .pdf / .zip / **Kargo & Desi Hesaplayıcı** / **Pazaryeri Kataloğuna Ekle** | `?tool=saas-builder&widget=cargo`, `?tool=pazaryeri` | `pro-studio-preview.tsx:485-551`, `technical-drawing-bridges.ts` |
| Mini SaaS | .html / .js / .jsx / .zip / **Dijital Dükkan Vitrinine Geç** / **E-Ticaret Mağaza Kokpiti** | `?tool=dukkan…`, `/panel/e-ticaret` | `pro-studio-preview.tsx:552-565`, `saas-builder-bridges.ts` |
| Her çıktı | **YetkinCV ile Doğrula** + (oturumlu) **Kamu Portföyüme Ekle** | `/career#yetkincv`, `/api/career/portfolio` | `output-portfolio.tsx:160-175` |

**Sonuç:** "Kopyala/indir ile biten çıkmaz sokak" iddiası **bugün için doğru değil**. Her aracın en az bir modül köprüsü var; çoğu ön-dolgulu. Sorun köprünün *yokluğu* değil, **niteliği**.

### 2.2 E-Ticaret Ürün Kartı → `/panel/e-ticaret`

| Beklenen | Bugün | Kanıt |
|---|---|---|
| Başlık, açıklama, kategori aktarılır | **Var.** Markdown sunucuda `## Başlık` / `Kategori:` / bölümlere ayrılıyor. | `ecommerce-bridge.ts:37-70` |
| Fiyat aktarılır | **YOK.** Transfer gövdesi `{action:"pool", markdown, title, category}` — `amountMinor` gönderilmiyor. | `ecommerce-draft-transfer.tsx:40-49` |
| Stok aktarılır | **YOK.** `onHandQty: 0`, `approvedStockQty: 0`. | `ecommerce-bridge.ts:127-134`; `os-service.ts:190-197` |
| Ürün fiyatsız doğmaz | **İhlal.** `basePriceMinor` varyant yoksa **0**. | `os-service.ts:193-196` |
| Kategori dolu gelir | Kısmen: model kategori yazmazsa `Genel`. | `ecommerce-bridge.ts:4,52` |
| Satıcı yayına alabilir | **Yok.** Kart `DRAFT` + `source: "TEZGAH_PAZARYERI"`; kokpitte düzenleme linki yok (TESHIS_1 §2.1). | `os-service.ts:190-197` |

**Bulgu 2.2 (P0):** Aktarım "tam" değil: **fiyatsız, stoksuz, barkodsuz** ürün havuza düşüyor. Kullanıcı "Aktarıldı" mesajını görüyor (`os-service.ts:217-226`) ve fiyatı olmayan ürün kâr hesabına girmiyor. Üstelik `EcommerceDraftTransfer` misafirde `#ecommerce` hash'iyle kayıt yoluna gidiyor (`ecommerce-draft-transfer.tsx:64-69`) — hash korunur ama **markdown kaybolur** (bkz. §4).

### 2.3 Müşteri Teklif → Hibe / Kurumsal / Kariyer

| Akış | Durum | Kanıt |
|---|---|---|
| Teklif → Hibe analizi | **Var.** `?sekme=analiz&fikir=<jobPost>`; hibe `fikir`'i okuyup analiz sekmesinde not basıyor, proje masasına `initialProject` olarak geçiriyor. | `proposal/bridges.ts:12-22`; `hibe/page.tsx:76,115`; `hibe/os-cockpit.tsx:284-287, 529` |
| Teklif → Hibe **dosyası** | Dolaylı: kullanıcı "Proje Dosyası" sekmesine kendisi geçmeli; otomatik geçiş yok. | `os-cockpit.tsx:284-287` |
| Teklif → Kurumsal | **YOK.** Çıktı kartında kurumsal ilan/mülakat köprüsü yok; köprü yalnız *içeri* (kurumsal → tezgâh). | `workbench.tsx:1673-1697`; `sen-voice/bridges.ts:43-53` |
| Teklif → Kariyer portföyü | **Var** (oturumlu: gerçek kayıt; misafir: link). | `workbench.tsx:1677-1686` |

**Bulgu 2.3 (P1):** Akış haritası "Tezgâh → E-Ticaret → Hibe → **Kariyer**" dört halkalı bir zincir çiziyor (`workflow-flow-map.tsx:30-64`), ama tezgâhtan **kurumsal** halkasına giden yol yok. Kurumsal → tezgâh köprüsü var (`/tezgah?kaynak=kurumsal`), dönüş yok. Yani MRP zinciri tek yönlü.

### 2.4 Reklam / Web Analizi / Dükkan / Stüdyo / Teknik Çizim / Mini SaaS → E-Ticaret · Hibe · Kariyer

| Çıktı | E-Ticarete bağlanıyor mu? | Hibe'ye? | Kariyer portföyüne? |
|---|---|---|---|
| Reklam paketi | **Hayır** (dükkan/stüdyo köprüsü var; mağaza köprüsü yok) | Hayır | Evet (her çıktı için `PortfolioAddButton`) |
| Web Site Analizi | **Hayır** | Hayır | Evet |
| Dijital Dükkan | **Bağlantı var ama çıplak:** `/panel/e-ticaret` — misafir tıklarsa kenar `/login`e `next`'siz atıyor. | Hayır | Evet |
| Görsel Stüdyo | **Hayır** (pazaryeri kataloğu üzerinden dolaylı) | Hayır | Evet |
| Teknik Çizim | Pazaryeri kataloğu üzerinden dolaylı | Hayır | Evet |
| Mini SaaS | **Çıplak link** `/panel/e-ticaret` — aynı sorun | Hayır | Evet |

**Bulgu 2.4 (P1):** Dükkan ve Mini SaaS çıktısındaki "E-Ticaret Mağazası Aç" düğmesi **misafiri `next`'siz giriş duvarına** atıyor: `DUKKAN_ECOMMERCE_HREF = "/panel/e-ticaret"` (`dukkan/bridges.ts:25`), `SAAS_BUILDER_ECOMMERCE_HREF = "/panel/e-ticaret"` (`saas-builder-bridges.ts:30`). Diğer tüm korumalı hedefler `buildCitizenRegisterHref` ile sarılmışken (`catalog.ts:386-390`; `ecommerce-draft-transfer.tsx:11`), bu iki köprü unutulmuş. Kullanıcı hangi araçtan geldiğini kaybediyor.

**Bulgu 2.5 (P1):** Pazaryeri kataloğu, **misafirde** Master SKU aktarımını hiç göstermiyor (`pazaryeri-preview.tsx:146`: `signedIn ? <MasterSkuTransfer/> : null`). Yerine bir kayıt CTA'sı da yok. Bu, üründeki en güçlü MRP anının (katalog → mağaza) misafire hiç gösterilmemesi demek.

**Bulgu 2.6 (P2):** "E-Ticaret Mağazası Aç" düğmesi mağaza *bağlamı* taşımıyor: hangi mağaza, hangi kategori, hangi ürünler? Kullanıcı `/panel/e-ticaret`te sıfırdan mağaza seçiyor. MRP hissi için `?magaza=<id>&urun=<productId>` gibi bir bağlam gerekir.

### 2.5 "Son Üretimlerim" — geçmiş üretimler tekrar açıldığında

| Beklenen | Bugün | Kanıt |
|---|---|---|
| Bölüm görünür | Yalnız **oturumlu** ve **en az bir kayıt varsa**; boşsa hiç basılmıyor | `workbench.tsx:1302`; `output-portfolio.tsx:682` |
| Varsayılan açık | **Hayır** — kapalı `<details>` | `output-portfolio.tsx:717` |
| Çıktı okunur | Var (tetkik: metin+PDF, çizim: iframe, mini SaaS: iframe; diğerleri ham `<pre>`) | `output-portfolio.tsx:609-656` |
| Yeniden indir | Var (araç başına doğru formatlar) | `output-portfolio.tsx:428-604` |
| **Modül aktarım düğmeleri korunuyor mu?** | **YOK.** Yalnız "Aç / Kopyala / indir" + portföy. E-Ticaret aktarımı, hibe arama, dükkan→reklam, katalog→stüdyo köprüleri **hiçbiri** arşiv satırında yok. | `output-portfolio.tsx:420-606` |
| Aynı girdilerle yeniden üret | **YOK.** `inputSummary` kaydediliyor (`record-output.ts:66`, `api/tezgah/outputs/[id]/route.ts`) ama **hiçbir yerde gösterilmiyor/kullanılmıyor**. | `output-portfolio.tsx` (grep: yalnız tip tanımı `:71`) |
| Aracı aç | **YOK** — "bu aracı aç" düğmesi yok; kayıt satırı yalnız başlık + araç etiketi. | `output-portfolio.tsx:720-731` |

**Bulgu 2.5 (P0):** Geçmiş üretim "yeniden aç" için tasarlanmamış: bir arşiv görüntüleyicisi. MRP mantığında geçmiş bir çıktı, *devam eden bir iş emri* olmalı. Bugün kullanıcı arşivden çıktıyı alıp hiçbir modüle aktaramıyor; aynı işi yeniden üretmek için formu sıfırdan doldurmak zorunda.

### 2.6 MRP olgunluk tablosu

| Halka | Durum | Not |
|---|---|---|
| Üret (Tezgâh) | ✅ | 9 araç kayıtsız çalışıyor, gerçek çıktı veriyor. |
| Sat (E-Ticaret) | ⚠️ | Ürün fiyatsız/stoksuz düşüyor; yayına alma bağlantısı yok; geri dönüş köprüsü yok. |
| Finanse et (Hibe) | ⚠️ | Tekliften hibe analizine gidiş var; çıktı→dosya aktarımı yok; hibe→tezgâh dönüşü var. |
| Kanıtla (Kariyer) | ⚠️ | Her çıktı portföye eklenebiliyor (güçlü), ama "Doğrula" düğmesi yanıltıcı. |
| **Geri besleme (planlama)** | ❌ | Hiçbir modül bir sonrakinin ihtiyacını ön-doldurmuyor (stok, fiyat, maliyet, teslim tarihi). MRP'nin "aynı veriyi ikinci kez sormama" kuralı yok. |

---

## 3. `/rehber` Sayfası ile Birebir Uyum Denetimi

### 3.1 Rehberdeki Tezgâh bloğu (satır satır)

`lib/rehber/workflows.ts:242-289`:

| Adım | Başlık | Süre | Girdi | Çıktı | href | cta |
|---|---|---|---|---|---|---|
| 1 | "Ücretsiz günlük hakla dene" (`:255`) | ≈ 2 dk | İş tanımı / **hazır şablon seçimi** (`:257`) | Günde 3 üretim hakkı (`:258`) | `/tezgah` (`:261`) | "Tezgâhı aç" |
| 2 | "İhtiyaca göre paket seç" (`:266`) | ≈ 2 dk | Aylık üretim hacmi | "30 günlük Tezgâh Pro **aboneliği** veya 10'lu üretim kredisi" (`:269`) | `/fiyatlandirma` (`:273`) | "Paketleri karşılaştır" |
| 3 | "Çıktıyı üret ve revize et" (`:278`) | ≈ 3 dk/çıktı | Marka sesi, ürün bilgisi, hedef kitle | Metin/analiz taslağı; **revizyonla** son hâl (`:281`) | `/tezgah` (`:286`) | "Üretime geç" |

### 3.2 Tutarsızlık tablosu

| # | Rehber ne diyor | Canlı ekranda ne var | Kanıt | Ağırlık |
|---|---|---|---|---|
| R-01 | "«Bugün 3 hakkınız var» sayacı" | "Bugünkü ücretsiz hakkın: **3 / 3**" — farklı cümle, farklı yer (başlık sağ üstü, portal) | `workflows.ts:260` ↔ `catalog.ts:810-812`, `workbench.tsx:1235` | P1 |
| R-02 | "**şablon listesi**" | **Şablon yok.** Hiçbir araçta hazır şablon/örnek doldur düğmesi yok. | `workflows.ts:260` ↔ `components/tezgah/*` (grep: 0 sonuç) | **P0** |
| R-03 | "«**Üret**» düğmesi" | Düğme etiketi araca göre: "Çıktıyı Üret", "Analizi Başlat", "Dükkanı Üret", "Reklamı Üret", "Kataloğu Üret", "Stüdyoyu Üret", "Şemayı Üret", "Bileşeni Üret" | `workflows.ts:260` ↔ `workbench.tsx:1417-1436` | P2 |
| R-04 | "30 günlük Tezgâh Pro **aboneliği**" | Ürün sözleşmesi: **tek seferlik 30 günlük erişim, otomatik yenileme yok** | `workflows.ts:269` ↔ `legal-launch.ts:135-136`, `public-vitrine.ts:203` | **P0** |
| R-05 | "**10'lu üretim kredisi**" ve "fiyat sayfasında 10'lu kredi kartı **yan yana**" | `/fiyatlandirma` sayfasında kredi paketi kartı **yok** (yalnız Pro, ticari planlar, hibe dosyası, YetkinCV, kurumsal). Kredi paketi yalnız kota bitince Tezgâh içinde çıkıyor. | `workflows.ts:269, 272` ↔ `fiyatlandirma/page.tsx:344-361`, `public-vitrine.ts` (kredi paketi yok) | **P0** |
| R-06 | "sağda üretilmiş metin önizlemesi ve «**Yeniden yaz / kısalt**» düğmeleri" | **Revizyon düğmesi yok.** Çıktı kartında yalnız Kopyala / .md / .txt / Word / PDF / köprü düğmeleri. | `workflows.ts:284` ↔ `workbench.tsx:1617-1705` | **P0** |
| R-07 | Adım 1 "Şablon seçimi" girdisi | Girdi alanı yok; form serbest metin | `workflows.ts:257` ↔ `catalog.ts:262-273` | **P0** |
| R-08 | "Kota her gün İstanbul saatinde yenilenir. **Çıktıyı kaybetmemek isterseniz ücretsiz hesaba geçin**; hakkınız düşmez." | Üyelik geçişinde **çıktı kaydedilmiyor** (misafir çıktısı arşive yazılmıyor) ve form kayboluyor | `workflows.ts:259` ↔ `record-output.ts:50-52`, `workbench.tsx:143` | **P0** |
| R-09 | "Ücretsiz Dene (Kayıt Gerekmez)" (açık araç bağı) | Tezgâh masasının 9 aracından **biri (Görsel Stüdyo) oturum istiyor**; rehber modül düzeyinde "kayıt gerekmez" diyor | `workflows.ts:102-106` ↔ `studio-photo/route.ts:16` (`auth = "session"`) | P1 |
| R-10 | Adım 2/3 href: `/fiyatlandirma`, `/tezgah` | Tezgâh adımları **hiç derin bağlantı kullanmıyor**; E-Ticaret/Hibe modülleri `?sekme=…` kullanıyor, Tezgâh `?tool=` kullanmıyor. Kullanıcı hangi adımdan gelirse gelsin varsayılan teklif sekmesine düşüyor | `workflows.ts:261, 273, 286` ↔ `workflows.ts:139, 149, 213, 224` | P1 |
| R-11 | İlerleme rozeti: "Adım 1/3", tamamlanan adım ✓ | **Adım 1 ve 3 hiçbir zaman ✓ olmuyor.** `progress.ts` yalnız `proActive` okuyor; `tezgahOutput` sayılmıyor. 50 çıktı üretmiş kullanıcı 0/3 görüyor | `progress.ts:105-108` ↔ `tezgah/prisma` tablosu (`tezgah_outputs`) | **P0** |
| R-12 | Modül sonucu: "Ürün kartı, teklif, rapor ve ticari metin çıktısı" | Doğru (hibe dosyası masadan kalktı). | `workflows.ts:247` | ✅ |
| R-13 | "≈ 3 dk / çıktı" | Ölçüm yok; makul ama doğrulanmamış. Rehber "süre uydurmaz" ilkesiyle çelişmiyor (kurulum temposu olarak işaretli). | `workflows.ts:27-29, 279` | P2 |

### 3.3 İlerleme kuralı ayrışması (detay)

`lib/rehber/progress.ts:105-109`:

```105:109:lib/rehber/progress.ts
    tezgah: proActive
      ? progressFrom({ completed: [1, 2], note: "Tezgâh Pro aktif." })
      : GUEST,
```- Adım 1 "Ücretsiz günlük hakla dene" → misafir oturumu olmadığı için **hiçbir kullanıcıda** işaretlenemez.
- Adım 2 "Paket seç" → yalnız **Pro** alındıysa işaretlenir. 10'lu kredi paketi alan kullanıcı (gerçek ödeme yaptı) işaretsiz kalır.
- Adım 3 "Çıktıyı üret" → **hiç** işaretlenmez. Kullanıcının 50 çıktısı olsa da durum `GUEST`.

**Etki:** Rehber, ürünün en sadık kullanıcısına "hiçbir şey yapmamışsın" diyor. Bu, güven kaybının en ucuz üretilen biçimi.

### 3.4 Rehber dışı ama rehberle çelişen kamu yüzeyleri

| Yer | Metin | Çelişki |
|---|---|---|
| `lib/copy/guides.ts:108, 489` | İki rehberin `toolHref`'i `/tezgah?tool=grant` + "Tezgâh'ta devam et" | `?tool=grant` sunucuda `/panel/hibe?sekme=proje`'ye **redirect** ediyor (`catalog.ts:740-747`), o da korumalı → kayıt duvarı. Kullanıcı "Tezgâh'ta devam et" diyerek giriş duvarına düşüyor. |
| `fiyatlandirma/page.tsx:60-63` | "Aylık Tezgâh Kredisi" satırı | Ürün "30 günlük tek seferlik" (`public-vitrine.ts:203`). Tablo "aylık" diliyle basılıyor. |
| `public-vitrine.ts:196-205` | Pro satırı: "DOCX/ZIP müşteri teslim paketleri" | Tezgâh'ta **docx/pdf/zip indirmeleri misafire de açık** (teklif docx+pdf `workbench.tsx:1645-1671`, pazaryeri docx+pdf `pazaryeri-preview.tsx:110-131`, reklam docx+pdf `reklam-preview.tsx:118-140`, teknik çizim zip `pro-studio-preview.tsx:497-530`). |
| `public.ts:47` | "academyCta: Hibe Masası" | Ölü anahtar (kapalı Akademi yüzeyi) — tezgâhla ilgisi yok ama aynı dosyada kafa karıştırıyor. |

---

## 4. Kota, Misafir → Üye Dönüşümü ve Güvenilirlik

### 4.1 Misafir kotası: çalışıyor

- Günlük 3 hak, cihaz çerezi + IP karması (`guest-device.ts:70-112`, `quota.ts:349-353`). Aynı CGNAT'taki farklı tarayıcılar hakkı paylaşmıyor. ✅
- Kota **üretimden önce** düşüyor, model boş dönerse **iade** ediliyor (`engine.ts:143-157`). ✅
- Idempotency anahtarı DB'de; çift tıklama ikinci kez sayılmıyor (`quota.ts:221-291`). ✅
- Mesaj: "Bugünkü 3 ücretsiz hakkın doldu. Yarın (İstanbul gece yarısı) yenilenir." (`catalog.ts:84-85`) — doğru ve anlaşılır. ✅ (P2: "3" sabit yazılı, `TEZGAH_GUEST_DAILY_LIMIT` kullanılmıyor — sabit değişirse mesaj yalan söyler.)

### 4.2 Kırılma noktası: kayıt/giriş dönüş akışı

**Bulgu 4.1 (P0) — Araç kimliği kayboluyor.** `REGISTER_HREF` modül düzeyinde **sabit** `/tezgah` hedefiyle kuruluyor:

```143:143:components/tezgah/workbench.tsx
const REGISTER_HREF = buildCitizenRegisterHref("/tezgah") as Route;
```

Kullanıcı "Pazaryeri Katalog Fabrikası" sekmesindeyken "Ücretsiz kayıt ol"a basarsa `next=/tezgah` gider; dönüşte `resolveTezgahDeskTool(null)` → **`proposal`**. Yani seçtiği araç sıfırlanıyor. (Google düğmesi `#tetkik` çapası kullandığı için o yolda araç korunuyor — `workbench.tsx:1312`, `tezgahToolAnchorPath`.)

**Bulgu 4.2 (P0) — `?tool=` sorgusu auth'tan geçemiyor.** `next` sanitizer'ı yalnız `kaynak/pozisyon/konu` + UTM + `plan` taşıyor:

```199:206:lib/kernel/auth/redirects.ts
  const hash = hashRaw && SAFE_NEXT_HASH.test(hashRaw) ? `#${hashRaw}` : "";
  // Köprü anahtarları sanitizer'dan geçer; kampanya ve paket seçimi ayrıca korunur.
  const query = rawQuery
    ? mergeSearch(sanitizeBridgeSearch(rawQuery), sanitizeCampaignSearch(rawQuery))
    : "";
```

Sonuç: `/tezgah?tool=pazaryeri` gibi **her derin bağlantı** auth'tan sonra `/tezgah`a düşüyor. Çapa (`#pazaryeri`) çalışıyor, sorgu çalışmıyor. Bu, rehberin/ana sayfanın `/tezgah?tool=…` linkleri için de geçerli.

**Bulgu 4.3 (P0) — Form taslağı korunmuyor.** `components/tezgah` içinde `sessionStorage`/`localStorage` kullanımı **yok** (grep: 0 sonuç). Form yalnız React state'inde (`workbench.tsx:580-611`). Kayıt sayfasına gidiş = tam sayfa navigasyon = **tüm alanlar kaybolur**. Kota duvarındaki metin "Sayaç üye olunca aylık havuza geçer" diyor (`:1308-1310`) ama form ve çıktı için hiçbir söz vermiyor; kullanıcı yine de kaybeder.

**Bulgu 4.4 (P0) — Misafir çıktısı arşivlenmiyor.** `recordSignedTezgahOutputWithMeta` misafirde erken dönüyor:

```50:52:lib/tezgah/record-output.ts
  if (input.guest || !isSupabaseUserId(input.userId)) {
    return { id: null, firstForUser: false };
  }
```

Yani 3 çıktı üretip kayıt olan kullanıcının "Son Üretimlerim" listesi **boş**. "Portföyüme ekle" de yalnız oturumlu + `outputId` varsa çalışıyor (`output-portfolio.tsx:171`). Misafirin en değerli anı (ürettiği 3 belge) üyelikte yok oluyor.

**Bulgu 4.5 (P0) — Rehber bu kaybı tersine vaat ediyor:** "Çıktıyı kaybetmemek isterseniz ücretsiz hesaba geçin" (`workflows.ts:259`). Kod ise tam tersini yapıyor.

**Bulgu 4.6 (P1) — Kayıt sonrası "ilk değer" akışı da aracı düşürüyor.** `markSignupFirstValueLanding` e-posta doğrulaması dönüşünde `/tezgah?tool=proposal&ilk=1` üretiyor (`redirects.ts:44-55`) — varsayılan araç sabit `proposal`. Kullanıcı hangi araçla başladıysa bilgisi taşınmıyor.

### 4.3 Kredi maliyeti kullanıcıya önceden gösteriliyor mu?

| Soru | Cevap | Kanıt |
|---|---|---|
| Araç başına farklı kredi maliyeti var mı? | **Yok.** Tüm `lite` araçlar 1 kredi. | `TEZGAH_TOOL_POOL` (`catalog.ts:135-146`) |
| Maliyet CTA'nın yanında mı? | **Hayır.** Rozet başlıkta, sağ üstte; düğmede maliyet yazmıyor. | `workbench.tsx:1223-1235, 1407-1437` |
| "1 üretim = kaç TL" görünüyor mu? | **Hiçbir yerde.** Kredi paketi 10'lu, birim fiyat `perCreditMinor` ile hesaplanıyor ama ekrana basılmıyor. | `paid-lane.ts:119-160` |
| Ücretsiz/ücretli ayrımı görünüyor mu? | Kısmen: stüdyo/teknik çizim/mini SaaS "Kota düşmez" diyor; stüdyo ayrıca oturum istiyor ama bunu rozet söylemiyor. | `catalog.ts:815-831` |
| Web Site Analizi ömür boyu 1 hakkı görünüyor mu? | **Evet**, iyi: "Kalan ücretsiz analiz hakkın: 1 / 1", bitince "0 / 1 — Pro veya Kredi gerekli". | `catalog.ts:826-831` |

**Bulgu 4.7 (P1):** Görsel Stüdyo misafirde "Bugünkü ücretsiz hakkın: 3 / 3" rozetini görüyor → hakkı olduğunu sanıyor → "Stüdyoyu Üret" → "Görsel stüdyo için oturum aç." **Kota rozeti yalan söylüyor**, çünkü havuz `lite` ama uç `session`.

**Bulgu 4.8 (P1):** Stüdyo, kredi harcayan tek görsel üretim aracı olmasına rağmen (gerçek `generateImage` çağrısı, `studio-photo-engine.ts:150-170`) maliyeti diğer metin araçlarıyla aynı (1 kredi) ve **hiçbir yerde "bu araç 1 üretim hakkı harcar" denmiyor**.

### 4.4 Pro ürünü: sözleşme ↔ arayüz ↔ kota aritmetiği

| Katman | Ne diyor | Kanıt |
|---|---|---|
| Yasal metin | "AI Tezgâh Pro, **30 günlük erişim paketidir. Aylık otomatik yenileme yoktur.**" | `legal-launch.ts:135-136` |
| Vitrin | "Tek seferlik ödeme · 30 gün · aylık otomatik yenileme yok" | `public-vitrine.ts:203` |
| Fiyat tablosu | "**Aylık** Tezgâh Kredisi" | `fiyatlandirma/page.tsx:60` |
| Misafir ödeme kartı | "Tezgâh Pro — **{fiyat}/ay**", düğme "{fiyat}**/ay** ile öde" | `guest-checkout-card.tsx:139, 171` |
| Üye yükseltme kartı | eyebrow "**Aylık kredi**"; mesaj "Tezgâh Pro **aboneliğiyle**…" | `upgrade-card.tsx:101`; `catalog.ts:90-91` |
| Kota rozeti | "Pro — **aylık** 500 kredi · kalan 487" | `catalog.ts:805-806` |
| Kota mesajı | "Yeni kredi **ayın 1'inde** tanımlanır" | `catalog.ts:100-101` |
| Rehber | "30 günlük Tezgâh Pro **aboneliği**" | `workflows.ts:269` |
| Tetkik mesajı | "Giriş yapıp Pro **abonelik** veya kredi ile yeni analiz al." | `catalog.ts:105-106` |

**Bulgu 4.9 (P0):** Aynı ürün yedi yüzeyde iki farklı ürün gibi anlatılıyor. Yasal metin ve vitrin "tek seferlik 30 gün" derken, kullanıcının gördüğü **her işlem yüzeyi** "aylık abonelik / ay" diyor.

**Bulgu 4.10 (P0) — Daha ciddisi: aritmetik de "aylık".** Pro kotası takvim ayı anahtarında ve **ücretsiz havuzla aynı satırda** tutuluyor:

- `tezgahQuotaPeriodKey("lite", now, guest=false)` → `YYYY-MM` (`quota.ts:380-388`)
- Pro hattı `effectiveLimitFor` ile 500 taban + önceki ay devri alıyor (`quota.ts:536-555`)
- Kullanım `activeStore().read(periodKey, actorId, "lite")` ile okunuyor (`quota.ts:570-581, 740-750`) — yani **ücretsiz ay içi kullanım Pro'ya devrediliyor**.

Sonuç: 20 Aralık'ta Pro alan kullanıcı 500 değil, `500 − Aralık'ta ücretsizken harcadığı` krediyi görür; 1 Ocak'ta hak yeniden 500 olur; 19 Ocak'ta paket biter ama ekranda "kalan 3xx" yazar. **"30 gün boyunca 500 kredi" hiçbir takvimde doğru olmuyor.** 30 günlük ürünün kotası 30 günlük pencereyle (satın alma anından itibaren) hesaplanmalı.

---

## 5. Somut Tedavi Önerileri (Önceliklendirilmiş)

### P0 — Kritik UX / Veri / Uyum

| # | Tedavi | Dosya | Kabul ölçütü |
|---|---|---|---|
| P0-1 | **Rehberi canlı ekrana eşitle.** Adım 1'deki "şablon listesi" ve "«Bugün 3 hakkınız var»" ifadesini gerçek sayaç metnine çevir; adım 2'de "10'lu kredi kartı yan yana" vaadini kaldır (ya fiyat sayfasına kredi kartı ekle, ya rehberi düzelt); adım 3'teki "«Yeniden yaz / kısalt»" cümlesini **kaldır** veya revizyon düğmelerini **gerçekten yap**. | `lib/rehber/workflows.ts:249-289` | Rehberdeki her öğe canlı ekranda `data-*` ile bulunabilir; `tests/ui/rehber-workflow-surface.test.ts` bu üç dizeyi yasaklar. |
| P0-2 | **Misafir yatırımını koru.** Formu `sessionStorage`'a yaz (`tezgah:draft:<tool>`), kayıt dönüşünde geri yükle; misafir çıktısını oturum açınca arşive taşı (claim endpoint'i veya `outputId` yerine içerik gönderimi). | `workbench.tsx` (form state), `record-output.ts`, yeni `/api/tezgah/claim-guest` | Misafir 3 çıktı üretip kayıt olunca "Son Üretimlerim" 3 satır gösterir; form alanları dolu gelir. |
| P0-3 | **`returnTo` aracı taşısın.** `REGISTER_HREF`'i sabitten çıkar, `buildCitizenRegisterHref(tezgahToolAnchorPath(active.id))` ile üret (Google yoluyla aynı). `?tool=`'u auth sanitizer'ından geçir (allowlist: yalnız `TEZGAH_TOOL_IDS`). | `workbench.tsx:143, 1313`; `lib/kernel/auth/redirects.ts:199-206` | `/tezgah?tool=pazaryeri` → kayıt → dönüş `/tezgah?tool=pazaryeri` (veya `#pazaryeri`). |
| P0-4 | **E-Ticaret aktarımını tamamla.** Transfer gövdesine `amountMinor` (hedef fiyat) ve `onHandQty` ekle; fiyat yoksa aktarımı **engelle** ve alanı formda zorunlu yap. | `ecommerce-draft-transfer.tsx:40-49`; `lib/commerce/os-handlers.ts:61-71`; `os-service.ts:170-205` | Havuza düşen kartta `basePriceMinor > 0`; fiyatsız aktarım 422 döner ve alan hatası gösterilir. |
| P0-5 | **Pro'yu tek dilde anlat.** "Aylık kredi", "{fiyat}/ay ile öde", "Pro aboneliği", "aylık 500 kredi" ifadelerini "30 günlük erişim paketi · 500 kredi" diline çevir. | `guest-checkout-card.tsx:139,171`; `upgrade-card.tsx:101`; `catalog.ts:90-91, 100-101, 805-806`; `workflows.ts:269`; `fiyatlandirma/page.tsx:60` | Repoda "Tezgâh Pro aboneliği" ve "/ay" dizesi kalmaz; `LEGAL_TEZGAH_PRO_ACCESS_BODY` ile birebir. |
| P0-6 | **Pro kotasını 30 günlük pencereye bağla.** Pro hattı için periyot anahtarı `pro:<userId>:<paketBaşlangıcı-YYYY-MM-DD>` olsun; ücretsiz ay havuzuyla aynı satırı paylaşmasın. | `quota.ts:380-388, 536-581, 740-790` | 20 Aralık'ta alan kullanıcı 19 Ocak'a kadar tam 500 kredi görür; 1 Ocak'ta sıfırlanmaz. |
| P0-7 | **Pro vaadindeki "DOCX/ZIP" ayrımını gerçek yap veya kaldır.** Bugün docx/pdf/zip misafire açık. | `public-vitrine.ts:196-205` | Ya indirmeler oturum/Pro kapısına bağlanır, ya vaat satırdan çıkar. |
| P0-8 | **Stüdyo çıkmaz sokağını kapat.** Misafirde "Stüdyoyu Üret" → kota rozeti yerine "Bu araç için ücretsiz hesap gerekir" + Google/kayıt düğmesi; `#studio-photo` dönüşü korunur. | `workbench.tsx:870-876, 1223-1235` | Misafir tıklayınca kayıt akışı açılır, hata satırı değil CTA görür. |
| P0-9 | **Rehber ilerlemesini gerçek veriye bağla.** `progress.ts` tezgâh için `tezgahOutput.count` okusun: >0 → adım 1 ve 3 ✓; Pro → adım 2 ✓; kredi paketi satın alımı → adım 2 ✓. | `lib/rehber/progress.ts:93-112` | 1 çıktı üretmiş üye rehberde 1/3 görür (bugün 0/3). |

### P1 — MRP Akışı ve Modül Entegrasyonu

| # | Tedavi | Dosya |
|---|---|---|
| P1-1 | **İlk ekranı sırala.** Sekmeleri 3 gruba indir + varsayılan araca "Buradan başla" rozeti + tek cümlelik yönlendirme. | `workbench.tsx:1260-1301` |
| P1-2 | **"Örnekle doldur" düğmesi.** Her araç için 1 örnek set; `readTezgahPrefill` altyapısını kullan (query yerine doğrudan `setValues`). | `catalog.ts` (örnek alanı), `workbench.tsx` form üstü |
| P1-3 | **Pipe DSL'i görselleştir.** Pazaryeri/dükkan paket/SSS alanlarını satır satır ekleme bileşenine çevir; hata mesajı alanı göstersin ("3. satırda fiyat okunamadı"). | `workbench.tsx:1379-1407`; `pazaryeri/parse.ts`; `dukkan/schema.ts` |
| P1-4 | **Geçmişi iş emrine çevir.** Arşiv satırına: "Bu aracı aç" (ön-dolgulu), "Aynı girdilerle yeniden üret" (`inputSummary` → form), "E-Ticaret / Hibe / Reklam / Stüdyo'ya aktar" köprüleri. | `output-portfolio.tsx:420-606` |
| P1-5 | **Dükkan ve Mini SaaS köprülerini auth-güvenli yap.** `DUKKAN_ECOMMERCE_HREF` / `SAAS_BUILDER_ECOMMERCE_HREF` → `buildCitizenRegisterHref`. | `dukkan/bridges.ts:25`; `saas-builder-bridges.ts:30` |
| P1-6 | **Misafire de Master SKU aktarımı göster.** Kilitli düğme + "1 dakikada kayıt ol, katalog mağazana düşsün" CTA'sı. | `pazaryeri-preview.tsx:146` |
| P1-7 | **Tezgâh → Kurumsal halkası.** Teklif çıktısına "Bu kapsam için eleme soruları üret" (kurumsal köprüsü) ekle; zinciri çift yönlü yap. | `workbench.tsx:1673-1697`; `sen-voice/bridges.ts` |
| P1-8 | **Rehber adımlarına derin bağlantı.** `?tool=proposal`, `?tool=pazaryeri`, `#tetkik` gibi gerçek hedefler; `workflowStepHref` bunları zaten güvenle çeviriyor. | `workflows.ts:261, 286` |
| P1-9 | **Rehber "kayıt gerekmez" iddiasını modül düzeyinden çıkar** veya stüdyoyu istisna olarak yaz. | `workflows.ts:244-252` |
| P1-10 | **`/tezgah?tool=grant` rehberlerini düzelt.** `guides.ts` iki rehberi doğrudan `/panel/hibe`e (kayıt yoluna sarılmış) gönder; "Tezgâh'ta devam et" etiketini değiştir. | `lib/copy/guides.ts:108, 489` |
| P1-11 | **Jargon temizliği (J-01…J-10).** Araç adları ve blurbs KOBİ diline çevrilsin; "Fabrika/Otonom/SaaS/Altyapı/Bileşen" kalksın. | `catalog.ts:478, 527, 551, 586, 641` |
| P1-12 | **"Kredi" dilini tekilleştir.** Üretim hakkı = "hak/üretim"; "kredi" yalnız satın alma. | `catalog.ts:793-812`; `workbench.tsx:1232` |
| P1-13 | **Araç başına maliyeti CTA yanında göster.** Stüdyo gibi maliyetli araçta "1 üretim hakkı harcar" + Pro/kredi birim fiyatı. | `workbench.tsx:1407-1437` |
| P1-14 | **Hata mesajlarını alan bazlı yap.** Motor `{field, code}` döndürsün; istemci alanı kırmızıya boyasın. En azından pazaryeri/dükkan DSL hataları satır numarası versin. | `engine.ts`, `pazaryeri/engine.ts`, `dukkan/engine.ts`, `workbench.tsx:1406` |
| P1-15 | **Boş durumları gerçek boş duruma çevir.** "Yönetici karnesi / Vitrin / Kampanya matrisi / Katalog" başlıklı sahte kartlar yerine: ne olacağını + örnek çıktı + "Örnekle dene" gösteren tek kart. | `workbench.tsx:1505-1615` |
| P1-16 | **"Son Üretimlerim" misafire de görünsün** (yerel liste) + boş durum metni ("İlk çıktın burada birikecek"). | `workbench.tsx:1302`; `output-portfolio.tsx:682` |

### P2 — Cilalama

| # | Tedavi | Dosya |
|---|---|---|
| P2-1 | `TEZGAH_GUEST_QUOTA_MESSAGE` içindeki sabit "3"ü `TEZGAH_GUEST_DAILY_LIMIT`'ten üret. | `catalog.ts:84-85` |
| P2-2 | "Kredin yükleniyor" → "Hakkın okunuyor". | `workbench.tsx:1232` |
| P2-3 | `role="tab"` + `aria-controls` + `role="tabpanel"` + ok tuşu gezinmesi. | `workbench.tsx:1266-1299` |
| P2-4 | Hata satırına `role="alert"` / `aria-live="polite"`. | `workbench.tsx:1406` |
| P2-5 | "Kurs satın almak aylık kredi havuzunu yükseltmez." cümlesini kaldır. | `workbench.tsx:1330` |
| P2-6 | "YetkinCV ile Doğrula →" etiketini gerçek işleve çevir. | `catalog.ts:876-894` |
| P2-7 | Ölü `grant` aracını `TEZGAH_TOOLS`'tan çıkar (form 13 alan + 3 test kilidi). | `catalog.ts:288-391`; `tests/tezgah/surface.test.ts:222-301` |
| P2-8 | `CHAIN_NODES.href` kullanılmıyor; ya kullan ya sil. | `workflow-flow-map.tsx:26-64` |
| P2-9 | "Teslimat Modu" → cümle düzeni; alan etiketlerinde tutarlı büyük/küçük harf. | `catalog.ts:275` |
| P2-10 | Arşiv görüntüleyicide markdown'ı `<pre>` yerine `Deliverable` ile biçimlendir. | `output-portfolio.tsx:650-655` |
| P2-11 | `inputSummary` alanını arşivde göster (bugün kaydedilip hiç okunmuyor). | `output-portfolio.tsx`; `api/tezgah/outputs/[id]/route.ts` |
| P2-12 | Stüdyo sahne etiketlerine "nerede yayınlanacak" açıklaması ekle. | `pro/options.ts:6-40` |

---

## 6. Ek: doğrulanan güçlü yanlar (korunmalı)

- **Kota motoru sağlam:** önce düş, başarısızsa iade, DB'de idempotency, CGNAT'a dayanıklı misafir anahtarı (`quota.ts`, `guest-device.ts`).
- **Kamu sayfası hata fırlatmıyor:** `readWorkflowProgress` her okumayı yakalıyor, ziyaretçi görünümüne düşüyor (`progress.ts`).
- **Rehber oturumsuz ziyaretçiyi adım içinde kayıt duvarına atmıyor**; örnek ekran + tek davet kartı deseni doğru (`workflow-stepper.tsx`).
- **Köprü ön-dolguları gerçekten çalışıyor** ve kullanıcının yazdığını ezmiyor (`applyTezgahBridgeSeed`, `applyHibeBridgeDefaults`).
- **Yasal dürüstlük altyapısı var:** `LEGAL_TEZGAH_PRO_ACCESS_BODY`, fiyat katalogdan okunuyor, uydurma tutar yok. Sorun altyapıda değil, o metne uymayan arayüz cümlelerinde.
- **Stüdyo/çizim/mini SaaS arşivleri asıl zarfı saklıyor** (özet değil), XSS/boyut doğrulaması sunucuda (`archive-guard.ts`, `api/tezgah/outputs/route.ts`).
