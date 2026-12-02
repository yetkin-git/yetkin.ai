# Teşhis 1 — E-Ticaret Kokpiti ve `/rehber` Uyum Denetimi

- **Tarih:** 2 Aralık 2026
- **Tür:** Teşhis. Bu turda **hiçbir kaynak dosya değiştirilmedi**.
- **Kapsam:** `app/(kernel)/panel/e-ticaret/page.tsx`, `components/commerce/*` (`os-cockpit`, `fulfillment-desk`, `profit-engines-panel`, `repricer-panel`, `product-card-studio`, `shipping-label-sheet`, `product-editor`, `product-create-form`, `channel-desk`), `lib/commerce/*` (os-service, os-load, os-rules, os-growth, os-handlers, fulfillment-*, profit-*, channel-broadcast, plan-gates, trial-reservation), `lib/copy/sen-voice/*` (magazam, bridges, public, ux), `lib/rehber/*` ve `app/(public)/rehber/*`.
- **Soru:** Kullanıcı `/panel/e-ticaret` ekranını ilk kez açtığında "kullanımı son derece kolay, etkisi mükemmel, tüm modüller birbirine tam entegre bir MRP" hissini yaşıyor mu? `/rehber` bu ekranı doğru anlatıyor mu?

## 0. Yönetici özeti

| Boyut | Durum | Tek cümle |
|---|---|---|
| İlk bakış / sıfır jargon | **Kırmızı** | İlk ekranda 6 katman üst üste biniyor; "şimdi ne yapmalıyım" sorusunun 1-2-3 cevabı yok; 20+ mühendislik terimi var. |
| Kullanım kolaylığı (ilk ürün) | **Sarı** | Ürün üretme formu iyi, ama "Hedef satış fiyatı" alanı kaydedilmiyor → ürün fiyatsız doğuyor → kâr motoru kilitleniyor. |
| MRP entegrasyonu | **Kırmızı** | Tezgâh bağlantısı ekranda yok; kanal bağlantısı seçili mağazaya değil havuza yazılıyor; sipariş iki ayrı kaynaktan iki ayrı sekmede. |
| `/rehber` uyumu | **Kırmızı** | 4 adımın 4'ünde de canlı arayüzde karşılığı olmayan vaat var (marka dili, eşleştirme ekranı, "Mağaza ekle" düğmesi, "Otomasyonu ayarla"). |
| Operasyonel bütünlük | **Sarı/Kırmızı** | Ürün→kanal→sipariş→kargo→kâr zinciri kopuk: kargo bildirimi iddiası kodda yok, "Teslim edildi" durumuna geçiş yok, iade akışı yok. |

**Sonuç:** Bugünkü hâli "kolay bir entegratör" hissi veriyor, "tam entegre MRP" hissi vermiyor. En pahalı üç sorun: **(1)** ürün fiyatsız doğuyor, **(2)** rehber var olmayan özellikleri anlatıyor, **(3)** sipariş/kanal kimliği mağaza seçimiyle çelişiyor.

---

## 1. İlk Bakış & Kullanım Kolaylığı (Sıfır Jargon Denetimi)

### 1.1 İlk açılışta ekranın dikey sırası

`EcommerceOsCockpit` render sırası:

| # | Katman | Kaynak | İlk izlenim etkisi |
|---|---|---|---|
| 1 | Lisans/deneme bandı (tam genişlik, renkli) | `os-cockpit.tsx:84-182` | Satın alma baskısı ilk sırada. Ürün değeri görünmeden fiyat görülüyor. |
| 2 | 4 metrik kartı | `os-cockpit.tsx:185-232` | Hepsi pasif; tıklanabilir değil, hiçbiri bir yere götürmüyor. |
| 3 | Köprü şeridi (Hibe + Kurumsal) | `os-cockpit.tsx:347` | E-Ticaret ile ilgisiz iki modül, ilk ekranda üçüncü sırada. |
| 4 | Mağaza seçici + altında **tekrar** mağaza linkleri | `os-cockpit.tsx:348-399` | Aynı bilgi iki kez; "hangisi seçili" belirsiz. |
| 5 | 5 sekme | `os-cockpit.tsx:31-36, 372-390` | İki sekme de "Sipariş &" ile başlıyor; zihinsel ayrım yok. |
| 6 | Havuz sekmesinde tam bir AI formu (4 alan + 2 buton) | `product-card-studio.tsx:153-262` | İlk tema: "boş form doldur". Ürünü olan satıcı için bile bu form en üstte. |

**Bulgu 1.1 (P0):** İlk açılışta "boş mağaza" ile "50 ürünlü mağaza" aynı ekranı görüyor. Ürün sayısı 0 iken tam form, 50 iken de tam form en üstte duruyor. Boş durum ile dolu durum ayrışmıyor.

**Bulgu 1.2 (P0):** Ekranda hiçbir yerde "1 → 2 → 3" sırası yok. Metrik kartları sayı basıyor, yön göstermiyor. Kullanıcının "şimdi ne yapmalıyım?" sorusunun cevabı yalnız iki yerde ve dolaylı:
- Havuz boşsa: *"Henüz kayıtlı ürün kartı yok. Kartı yukarıda üretip havuza kaydet."* (`os-cockpit.tsx:516-520`) — "yukarıda" belirsiz, iki butonun sırası ("Kartı üret" → "Havuza kaydet") söylenmiyor.
- Gelen kutu boşsa: *"…Ürün kartını Ürün ve Stok Havuzu sekmesinde üretebilirsin."* (`os-cockpit.tsx:1004-1008`) — sekme adı canlı arayüzde **"Ürün & Stok Havuzu"**, metinde **"Ürün ve Stok Havuzu"**. Aynı ekranda iki farklı ad.

**Bulgu 1.3 (P1):** Kanal bağlama, ürün ekleme, kargo ve kâr birbirine bağlı bir akış olarak sunulmuyor; beş bağımsız sekme gibi duruyor. Sekme değiştirince önceki adımın çıktısı hatırlatılmıyor (`selectTab`, `os-cockpit.tsx:287-292`, yalnız `?sekme=` yazıyor).

### 1.2 Jargon envanteri (KOBİ/esnaf için yabancı)

| # | Canlı metin | Yer | Neden sorunlu | Öneri |
|---|---|---|---|---|
| J-01 | "Stok, kanal ve sipariş **kokpiti**" | `page.tsx:49` | "Kokpit" havacılık metaforu; esnaf "panel" der. | "Stok, kanal ve sipariş tek ekranda" |
| J-02 | "Bağlı Kanallara **Kuyruk Yaz**" | `os-cockpit.tsx:751` | Kullanıcı ne olacağını anlamıyor; "kuyruk" iç mimari. | "Kanalları şimdi güncelle" |
| J-03 | "İlan fiyatı ve stoğu pazaryeri **eşitleme kuyruğuna alındı**. **Mağaza masasının kanal sayfası durur; sipariş kimliği bu kayıttır.**" | `os-cockpit.tsx:757` | İki cümle tamamen iç mimari; satıcı için anlamı yok. | "Fiyat ve stok 15 dakika içinde pazaryerlerine gönderilir." |
| J-04 | "**Örnek Kanal Siparişi Simüle Et** (Trendyol -1 Adet)" | `os-cockpit.tsx:601` | "Simüle" test dili. Üretimde gizli (`SHOW_SIMULATION_CONTROLS`) ama test bu metni kilitliyor. | Üretimde hiç basılmamalı; kilit testi de kaldırılmalı. |
| J-05 | "**Örnek Müşteri Sorusu Simüle Et** (Trendyol)" | `os-cockpit.tsx:950` | Aynı sorun. | Aynı. |
| J-06 | "**Desi** (gram)", "**Barem üst** (gram)", "**Barem fiyatı**", "**Barem kırıcı paketler**" | `profit-engines-panel.tsx:500, 549, 560, 694` | Lojistik jargonu; "desi" yerine "kargo ağırlığı", "barem" yerine "kargo tarifesi". | "Kargo ağırlığı (gram)", "Kargo ücret basamağı" |
| J-07 | "**Sunucuda doğrula**" | `profit-engines-panel.tsx:619` | İç mimari ("sunucu") kullanıcıya sızıyor. | "Kesin hesabı al" |
| J-08 | "**Otonom** reklam", "**Otonom** Hibe & Destek" | `os-cockpit.tsx:1094, 1126` | "Otonom" iddialı ve belirsiz. | "Reklam paketi önerisi", "Hibe ve destek eşleşmesi" |
| J-09 | "**Uzman Tezgâhı Köprüsü**", "Paket senin **Kariyer çalışma odana** yazılır. **Kamu ilanı açılmaz.**" | `os-cockpit.tsx:1156-1160` | Üç kavram (Tezgâh, çalışma odası, kamu ilanı) tek paragrafta; satıcı bunu istemiyor. | "Tasarım/danışmanlık talebi oluştur" |
| J-10 | "**Takıldı**" (kanal durumu) | `os-cockpit.tsx:56` | Hata durumunu insanileştiriyor, nedenini söylemiyor. | "Bağlantı hatası" + `lastError` satırı |
| J-11 | "**Vitrini bağla**" (kendi sitesi kanalı) | `os-cockpit.tsx:892` | "Vitrin" ile "kanal" karışıyor. | "Kendi sitemi bağla" |
| J-12 | "**AI Hazır Taslak** — Onay bekleyen taslak" | `os-cockpit.tsx:211-215` | Sayılan şey stok taslağı + mesaj taslağı karışımı (bkz. 4.3). Etiket yanlış. | "Onay bekleyen işlem" |
| J-13 | "**eşik** 5" | `os-cockpit.tsx:533` | "Kritik stok eşiği" kısaltılmış. | "kritik seviye 5" |
| J-14 | "**SKU yok** · Fiyat yok" | `os-cockpit.tsx:531` | "SKU yok" bir hata gibi okunuyor; satıcı SKU'nun ne olduğunu bilmeyebilir. | "Ürün kodu tanımsız" |
| J-15 | "**Kâr motorları** için önce Ürün ve Stok Havuzu'nda mağaza aç." | `profit-engines-panel.tsx:432-436` | "Kâr motoru" + yanlış yönlendirme (mağaza açma yeri orası değil). | "Kâr hesabı için önce ürün ekle." |
| J-16 | "**SAFE / THIN / LOSS**", "**PROPOSED / ACCEPTED / DISMISSED**", "**REPRICE / BUNDLE / RESTOCK**" | `profit-engines-panel.tsx:686, 735, 762` | **Ham enum değerleri ekrana basılıyor.** Türkçe karşılıkları dosyada var ama bu üç yerde kullanılmıyor. | Mevcut `verdictLabel()` ve `DECISION_LABEL` desenini buraya da uygula |
| J-17 | "**Client ID / Client Secret / Refresh Token / Satıcı ID**" | `os-cockpit.tsx:668-856` | Trendyol/Hepsiburada'da "Satıcı ID + API Key + API Secret"; Amazon'da bambaşka üçlü. Alan adları kanal değişince değişiyor, açıklama yok. | Kanal kartında "bu bilgileri nereden alırım?" bağlantısı |
| J-18 | "**100×100 mm termal**", "**A4 çoklu**" | `fulfillment-desk.tsx:246-248` | Yazıcı bilgisi olmayan satıcı için anlamsız. | "Etiket yazıcısı (termal)" / "A4'e 2 etiket" |
| J-19 | "**Depo toplama listesi**", "**Logo ve gönderici**" | `fulfillment-desk.tsx:234, 236` | İkincisi "gönderici bilgileri" demek istiyor. | "Gönderici bilgileri" |
| J-20 | "**Fırsat radarı tara**", "**Kampanyaları getir**", "**Önerileri getir**", "**Bugünün özetini getir**" | `profit-engines-panel.tsx:623, 629, 702, 749` | Dört ayrı "getir" butonu; hiçbiri otomatik değil. | Tek "Bugünü yenile" + otomatik yükleme |
| J-21 | "**E-Ticaret İşletme OS**" | `lib/rehber/workflows.ts:116`, `workflow-flow-map.tsx:43` | "OS" (işletim sistemi) jargonu; panelin kendi başlığı "E-Ticaret". | Rehberde de "E-Ticaret" |
| J-22 | "**Katalog**" (rehber CTA "Kataloğu aç") | `workflows.ts:162` | Panelde "katalog" diye bir ekran yok. | "Ürün listesini aç" |

> Not: J-02, J-03, J-04, J-05 metinleri **testlerde kilitli** (`tests/commerce/os-cockpit.test.ts:62,66,68`, `tests/commerce/n1-n6-closure.test.ts:247`, `tests/commerce/channel-webhook.test.ts:642`). Metin düzeltmesi test güncellemesiyle birlikte yapılmalı; aksi hâlde tedavi turu kırmızıya düşer.

### 1.3 Boş durumlar (empty state) denetimi

| Sekme / blok | Metin | Yönlendirme var mı? | Sorun |
|---|---|---|---|
| Ürün havuzu | "Ürün havuzu boş / Henüz kayıtlı ürün kartı yok. Kartı yukarıda üretip havuza kaydet." (`os-cockpit.tsx:515-520`) | Kısmi | "Yukarıda" belirsiz; 2 butonluk sıra anlatılmıyor; fiyat alanının kaydedilmediği söylenmiyor. |
| Gelen kutu | "Gelen kutu boş / Sipariş veya müşteri sorusu geldiğinde burada listelenir…" (`os-cockpit.tsx:1004-1008`) | Zayıf | Sekme adını yanlış yazıyor; "sipariş geldiğinde" pasif bekleme — kullanıcı bir şey yapmıyor. |
| Kargo | "Bu süzgeçte sipariş yok." (`fulfillment-desk.tsx:258`) | Yok | Hangi süzgeçte sipariş olduğunu söylemiyor; "Tümü"ye dön çağrısı yok. |
| Paket önerileri | "Henüz öneri yok." (`profit-engines-panel.tsx:707`) | Yok | "Paket tara" butonuna yönlendirme yok. |
| Otonom reklam | "Eşiğin üç katında kart yok." (`os-cockpit.tsx:1098`) | Yok | Cümle anlaşılmıyor (hangi eşik? neden üç kat?). |
| Mağaza yok | "Önce bir mağaza seç." (`fulfillment-desk.tsx:210`) | Yok | Kargo sekmesi mağazasız açılırsa çıkmaz sokak; mağaza açma bağlantısı yok. |

### 1.4 "Şimdi ne yapmalıyım?" cevabı

**Bugün: yok.** Ekran pasif bilgi kartları + 5 sekme + 5 form sunuyor. İlk kez gelen kullanıcı için doğru sıra şu olmalıydı:

1. **Ürün ekle** (fiyat + stok ile) → 2. **Kanal bağla** → 3. **Sipariş gelince kargola** → 4. **Kârı gör**.

Bu sıra ne ekranda yazılı, ne de görsel olarak işaretli. Rehberde bu sıra **var** (`workflows.ts:126-177`) — yani bilgi üründe mevcut, ama panele taşınmamış.

---

## 2. Modüller Arası MRP Entegrasyonu ("Taş Yerinde Ağırdır" Kontrolü)

### 2.1 Tezgâh ↔ E-Ticaret

| Beklenen akış | Bugünkü durum | Kanıt |
|---|---|---|
| Havuzdan tek tıkla Tezgâh ile AI ürün açıklaması/SEO üret | **Var (gömülü).** Havuz sekmesinin en üstünde `ProductCardStudio` AI formu; `/api/tezgah/generate` çağırıyor. | `product-card-studio.tsx:70-103` |
| Üretilen kartı havuza yaz | **Var.** "Havuza kaydet" → `action: "pool"`. | `product-card-studio.tsx:107-146` |
| Tezgâh'tan gelen taslağı yayına alma | **YOK.** Havuz satırında yalnız "+ Stok Gir" ve "Onayla ve Kanallara Yay" var; ürün düzenleme/yayına alma bağlantısı yok. Kart `DRAFT` statüsünde doğuyor ve kokpitten çıkamıyor. | `os-cockpit.tsx:512-580`; `os-service.ts:180-197` (`status` yazılmıyor, `source: "TEZGAH_PAZARYERI"`) |
| Tezgâh modülüne köprü | **YOK.** E-Ticaret köprü şeridi yalnız Hibe + Kurumsal hedefliyor. | `contextual-bridge-presets.tsx:15-31` |

**Bulgu 2.1 (P0):** Tezgâh'tan gelen ürün kokpitte "kilitli" kalıyor. Düzenleme ekranı `/magazam/[storeId]/urunler/[productId]` adresinde ve kokpitten ona **hiç link yok**. Kullanıcı ürün adını düzeltmek için adres çubuğuna yol yazmak zorunda.

**Bulgu 2.2 (P0):** Ürün fiyatsız doğuyor. `importPoolProduct` fiyatı varyanttan okuyor (`basePriceMinor`), oysa stüdyo formundaki **"Hedef satış fiyatı (TL)" alanı kaydetme gövdesine hiç konmuyor**.

```107:146:components/commerce/product-card-studio.tsx
      const result = await commerceMutate<{ message?: string }>(
        "/api/commerce/os",
        "POST",
        {
          action: "pool",
          title: draft.body.title,
          category: draft.body.category,
          description: draft.body.description,
        },
```

Sonuç zinciri: `priceMinor = 0` → havuzda "Fiyat yok" → Kâr & Büyüme sekmesinde "Bu varyantın fiyatı yok. Önce ürün kartında fiyat yaz." (`profit-engines-panel.tsx:582-586`) → cümle nereye gidileceğini söylemiyor (link yok). Yani **ilk ürünü ekleyen kullanıcı, kâr motorunu hiç açamıyor**.

### 2.2 YetkinHibe ↔ E-Ticaret

| Beklenen | Bugün | Kanıt |
|---|---|---|
| Mağaza cirosu/ihracat potansiyeline göre hibe taraması | **Kısmen.** Kâr & Büyüme'de "Otonom Hibe & Destek" bölümü katalog satırlarını ve ciroya benzer bir portföy cümlesini basıyor, "Proje dosyasını hazırla" ile Hibe'ye ön-doldurmalı gidiyor. | `os-cockpit.tsx:1125-1153`; `os-growth.ts:57-75` |
| Doğru odak seçimi | **Şüpheli.** `exportActive` parametresine `support.lines.length > 0` veriliyor — yani "ihracat yapan mağaza" değil "katalogda hibe satırı olan mağaza" ölçütü. Satır varsa odak `ihracat` oluyor. | `os-cockpit.tsx:1146-1147`; `os-growth.ts:44-56` |
| Akışın doğal parçası | **Hayır.** Ayrıca sayfanın en üstünde pasif şerit var; kullanıcı yine de Hibe'ye gitmek için ya şeride ya 4. sekmeye iniyor. | `os-cockpit.tsx:347` |

**Bulgu 2.3 (P1):** Aynı modüle **iki ayrı giriş** var (üst şerit + Kâr & Büyüme bölümü) ve ikisi farklı parametrelerle gidiyor (`?kaynak=e-ticaret` vs `?sekme=analiz&hesap=1&store=…`). Kullanıcı hangisinin "doğru" olduğunu bilemez.

### 2.3 Kurumsal & YetkinCV ↔ E-Ticaret

| Beklenen | Bugün | Kanıt |
|---|---|---|
| Operasyon büyüyünce ekip kurma / ilan açma | **Yalnız pasif şerit.** "E-ticaret operasyon ekibi için ilan aç" → `/kurumsal/ilanlar?pozisyon=…` | `bridges.ts:13-17` |
| Akışın parçası | **Hayır.** Ürün sayısı/stok/sipariş hacmiyle tetiklenmiyor; mağaza 3 ürünlü de olsa 3000 ürünlü de olsa aynı cümle. | Aynı |
| Kaynak etiketi | **Eksik.** Hibe köprüsü `?kaynak=e-ticaret` taşıyor, Kurumsal köprüsü hiç `kaynak` taşımıyor → döngü koruması ve atıf çalışmıyor. | `bridges.ts:16` vs `:11` |
| E-Ticaret → Kariyer | **Gizli ve çıkmaz.** "Uzman Tezgâhı" butonları Kariyer çalışma odasına görev yazıyor ama yanıtta dönen `href` kullanılmıyor; kullanıcı görevi göremez. | `os-cockpit.tsx:1179-1189`; `os-service.ts:1132-1141` |

### 2.4 Entegrasyonun görünürlüğü

**Bulgu 2.4 (P0):** Modül geçişleri **iş akışının parçası değil, üstteki pasif kutu**. Tek somut entegrasyon ürün stüdyosu (Tezgâh AI) ve Hibe ön-doldurma; ikisi de "sıradaki adım" olarak sunulmuyor. "Taş yerinde ağır" testi: bir ürün ekledikten sonra ekran kullanıcıyı kargo veya kâra **çağırmıyor**; hiçbir başarı mesajı bir sonraki adımı önermiyor (`run()` yalnız `message` basıyor, `os-cockpit.tsx:293-313`).

---

## 3. `/rehber` Sayfası ile Birebir Uyum Denetimi

Rehber verisi `lib/rehber/workflows.ts` içinde; E-Ticaret modülü `id: "ecommerce"`, 4 adım (`:113-177`). Aşağıda her adım canlı arayüzle karşılaştırıldı.

| # | Rehberde yazan | Canlı arayüzde olan | Durum |
|---|---|---|---|
| R-01 | Modül adı: **"E-Ticaret İşletme OS"** (`:116`) | Başlık "E-Ticaret", eyebrow "Yetkin Commerce" (`page.tsx:45-50`) | **İsim tutmuyor** |
| R-02 | Blurb: "**Trendyol ve Hepsiburada** siparişleriniz…" (`:117`) | 5 kanal: Trendyol, Hepsiburada, Amazon, N11, Kendi Web Sitesi (`os-rules.ts:29-35`) | **Eski kaldı** — rehber 2 kanalda donmuş |
| R-03 | Adım 1 örnek ekran: "…şeridi ve **«Mağaza ekle» düğmesi**" (`:135`) | Ekranda "Mağaza ekle" düğmesi **yok**; mağaza seçici `<select>` + lisans bandı CTA'sı var (`os-cockpit.tsx:348-372`) | **Uyumsuz (var olmayan buton)** |
| R-04 | Adım 1 çıktı: "Tüm pazaryeri panelin **30 gün tam yetkiyle** açılır" (`:132-133`) | Deneme VKN/TCKN şartına bağlı; engellenirse panel **hiçbir gerekçe basmıyor** (`trialBlockedReason` okunuyor ama kullanılmıyor, `os-types.ts:121-123` vs `os-cockpit.tsx:158-162`) | **Kısmi / sessiz başarısızlık** |
| R-05 | Adım 1 CTA: "Denemeyi başlat" (`:137`) | Buton: "30 Gün Ücretsiz Başlat →" / "Lisansı Aktifleştir →" (`os-cockpit.tsx:177`) | **Kısmi** (isim farkı) |
| R-06 | Adım 2 girdi: "…**Satıcı ID, API Key ve API Secret**" (`:143-146`) → tutarlı | Panelde 3 alan var (Trendyol/HB), Amazon'da 4 alan | **Uyumlu** |
| R-07 | Adım 2 ipucu: "…**API anahtarını** yapıştırın" (tek anahtar) (`:147`) | Üç ayrı alan; panelde "bu bilgiler nereden alınır" açıklaması yok | **Eksik yönlendirme** |
| R-08 | Adım 2 örnek ekran: "yeşil **«Bağlı»** rozeti ve son senkron saati" (`:148-149`) | `statusLabel` "Bağlı", `formatWhen` ile tarih | **Uyumlu** |
| R-09 | Adım 2 CTA: "Kanalları bağla" (`:150`) | Sekme adı "Kanallar & Eşitleme", buton "Bağla" | **Kısmi** |
| R-10 | Adım 2 hedef: `/panel/e-ticaret` (`:149`) — **sekme parametresi yok** | Varsayılan sekme `havuz` (`os-rules.ts:41-46`) | **Yanlış iniş**: "Kanalları bağla"ya basan kullanıcı ürün havuzunda açılıyor |
| R-11 | Adım 3 başlık: "Ürünleri **eşleştir**, stoğu senkronla" (`:153`) | Kokpitte **eşleştirme ekranı yok**; eşleme yalnız `/magazam/[storeId]/kanallar` içinde (`channel-desk.tsx:89-108`) ve oraya kokpitten link yok | **Vaat karşılıksız** |
| R-12 | Adım 3 örnek ekran: "«**12 ürün eşleşti · stok güncel**» özeti ve satırlarda **stok/fiyat sütunları**" (`:159-160`) | Böyle bir sayaç/sütun yok. Metrikler: Toplam Ürün / Bağlı Kanal / Bekleyen Sipariş / AI Hazır Taslak | **Uyumsuz** |
| R-13 | Adım 3 CTA: "**Kataloğu aç**" (`:162`) | Panelde "katalog" ekranı yok; buton havuza gidiyor | **İsim tutmuyor** |
| R-14 | Adım 4 girdi: "**Marka diliniz**, sık sorulan sorular ve «**bunu insana ver**» kurallarınız" (`:167-168`) | Panelde **marka dili / ton ayarı yok**, **devretme kuralı ayarı yok**. Tek yapılabilen: soru metni yaz + "AI Yanıt Öner" (`os-cockpit.tsx:1039-1042`) | **Vaat karşılıksız (P0)** |
| R-15 | Adım 4 çıktı: "**markanızın tonunda** yanıt taslağı" (`:169`) | Üretim yalnız ürün kartı satırlarından; ton parametresi yok (`reply-facts.ts:96-103`) | **Uyumsuz** |
| R-16 | Adım 4 CTA: "**Otomasyonu ayarla**" (`:174`) | Otomasyon ayar ekranı yok | **Vaat karşılıksız (P0)** |
| R-17 | Modül sonucu: "sipariş, stok ve **fiyat** tek ekranda" (`:119`) | Fiyat kokpitte **düzenlenemiyor**; yalnız `/magazam/.../urunler/[productId]` içinde | **Kısmi** |
| R-18 | Toplam süre: 3+5+10+5 = **"≈ 23 dk"** (`moduleTotalLabel`) vs davet: "Ortalama **20 dakikada** mağazanı bağlarsın" (`:122-123`) | İki sayı aynı sayfada çelişiyor | **Çelişki** |
| R-19 | İlerleme rozeti: mağaza varsa **Adım 1 ve 2** tamamlandı (`progress.ts:66-77`) | Mağaza açmak **kanal bağlamayı** kanıtlamıyor; deneme başlatmayı da kanıtlamıyor | **Yanlış "tamamlandı"** |
| R-20 | Akış haritası "Üret → Sat → …" (`workflow-flow-map.tsx:31-66`) | "Üret" adımının panele girişi yok; panelden Tezgâh'a köprü yok | **Zincir kopuk** |
| R-21 | `ecommerce` modülünün tüm adım href'leri aynı (`/panel/e-ticaret`) | 4 farklı hedef (havuz/kanallar/sipariş/büyüme) için tek adres | **Derin bağ yok** |

**Uyum skoru:** 21 satırın **3'ü tam uyumlu** (R-06, R-08, kısmen R-05), **6'sı kısmi**, **12'si tutarsız/karşılıksız**. Oran ≈ **%14 tam uyum**.

---

## 4. Operasyonel Eksikler ve Sürtünme Noktaları (MRP Gözüyle)

Gerçek günlük akış: ürün ekle → 4 pazaryerine gönder → sipariş düş → etiket/barkod → gerçek kâr. Adım adım:

### 4.1 Ürün ekleme

| # | Sürtünme | Kanıt | Etki |
|---|---|---|---|
| S-01 | Fiyat alanı kaydedilmiyor | `product-card-studio.tsx:107-125` | Ürün fiyatsız; aşağıdaki her şey durur |
| S-02 | Stok 0 doğuyor; stok girmek **iki ayrı buton** (draft → onay) ve "Stok Gir" adı yanıltıcı (stoğu artırmıyor, taslak açıyor) | `os-cockpit.tsx:546-574`; `os-service.ts:213-260` | Kullanıcı "girdim" sanıyor, stok değişmiyor |
| S-03 | Barkod, kategori, özellik, mağaza ataması kokpitte yok | `os-cockpit.tsx:512-580` | Havuzdan çıkmadan ürün "satışa hazır" hâle gelmiyor |
| S-04 | Ürün satırından düzenlemeye link yok | Aynı | Çıkmaz sokak |
| S-05 | Kritik eşik 5 olarak sabit yazılıyor, kullanıcıya sorulmuyor | `os-service.ts:189` | Her ürün için yanlış kritik seviye; yanlış "Kritik stok" uyarısı |

### 4.2 4 pazaryerine gönderme

| # | Sürtünme | Kanıt | Etki |
|---|---|---|---|
| S-06 | Kanal bağlama **seçili mağazaya değil, "E-Ticaret Havuzu" mağazasına** yazıyor | `os-service.ts:510-513` (`ensurePoolStore`) vs `os-cockpit.tsx:348-372` seçici | Kullanıcı Mağaza B'yi seçip "Bağla" diyor; bağlantı havuza gidiyor |
| S-07 | **Sipariş & Kargo** sekmesi ise **seçili mağazanın** siparişlerini okuyor | `fulfillment-desk.tsx:79-88` (`storeId`) | Kanal havuza bağlı, siparişler başka mağazada → **sipariş hiç görünmüyor** |
| S-08 | İlan eşleştirme (barkod↔uzak barkod) kokpitte yok | `channel-desk.tsx` yalnız `/magazam/[id]/kanallar` | Stok/fiyat gönderimi eşleme olmadan çalışmıyor; kullanıcı bunu bilmiyor |
| S-09 | "Bağlı Kanallara Kuyruk Yaz" sonucu belirsiz: "kuyruğa alındı; periyodik senkronizasyonda işlenecek" — süre, kanal başına durum yok | `os-cockpit.tsx:751, 757`; `os-service.ts:671-683` | Kullanıcı gönderildi mi bilmiyor, tekrar basıyor |
| S-10 | Kanal kartlarında "bu anahtarları nereden alırım" yok | `os-cockpit.tsx:664-696` | Kurulumda takılma; rehberde ipucu var ama panelde yok |
| S-11 | Plan limitleri (1 pazaryeri / 250 SKU) arayüzde görünmüyor; taşınca 403 metni geliyor | `plan-gates.ts:171-196` (kapı fonksiyonları **hiçbir yerden çağrılmıyor**) | Sürpriz duvar; ayrıca limitler fiilen uygulanmıyor |

### 4.3 Sipariş düşmesi

| # | Sürtünme | Kanıt | Etki |
|---|---|---|---|
| S-12 | **İki sipariş kaynağı, iki sekme.** "Sipariş & Gelen Kutusu" `commerceInboxEntry` + webhook makbuzlarını, "Sipariş & Kargo" `commerceFulfillmentOrder` tablosunu okuyor | `os-load.ts:231-271`; `fulfillment-service.ts:137-167` | Aynı sipariş bir sekmede görünüp diğerinde görünmüyor; hangisi "gerçek" belirsiz |
| S-13 | İki sekme de "Sipariş &" ile başlıyor | `os-cockpit.tsx:34-35` | Bilgi mimarisi hatası: kullanıcı hangi siparişin nerede olduğunu öğrenemiyor |
| S-14 | Gelen kutusunda **satıcıya** "Müşteri sorusu" yazdırılıyor ("Soruyu kutuya yaz") | `os-cockpit.tsx:985-1001` | Anlamsız iş: müşteri sorusunu satıcı mı yazacak? Test/veri girişi aracı üretimde açık |
| S-15 | Bağlantısız kanala soru yazılabiliyor; gönderim "Kimlik yok" ile düşüyor | `os-cockpit.tsx:1029-1046`; `os-service.ts:833-868` | Sessiz başarısızlık |
| S-16 | Sipariş satırında müşteri telefonu/adresi/tutar yok; yalnız başlık ve gövde | `os-cockpit.tsx:1011-1050` | Kargoya hazırlık için gereken veri öbür sekmede |

### 4.4 Kargo etiketi / barkod

| # | Sürtünme | Kanıt | Etki |
|---|---|---|---|
| S-17 | "Kargoya ver" sonrası mesaj: "**… kargo bildirimi bu kodla tetiklendi**" — oysa yalnız yerel kayıt yazılıyor, dış çağrı yok | `fulfillment-rules.ts:253-271`; `fulfillment-service.ts:221-226` | **Dürüstlük ihlali**: pazaryerine bildirim gitmiyor, satıcı gönderdi sanıyor |
| S-18 | Takip kodu **elle** giriliyor; kargo firması siparişte sabit, seçim yok | `fulfillment-desk.tsx:136-156, 294-307` | Her siparişte elle kod; entegrasyon hissi yok |
| S-19 | "Teslim edildi" durumuna geçiş butonu yok; sipariş sonsuza kadar "Kargoya verildi" | `fulfillment-desk.tsx:41-46, 283-308` | Panel gerçeği yansıtmıyor |
| S-20 | İptal/iade butonu yok | Aynı | İade operasyonu panelde yapılamıyor |
| S-21 | "Seçilenlere toplu etiket bas" Kurumsal plana ait ama kilit/rozet yok; basınca 403 | `fulfillment-service.ts:236-238`; `fulfillment-desk.tsx:230-232` | Buton var, işlev yok |
| S-22 | Etiket barkodu **takip kodu/sipariş no** üzerinden; ürün barkodu değil | `shipping-label-sheet.tsx:29-31` | "Barkodlu etiket" adı yanıltıcı |

### 4.5 Gerçek kârı görme

| # | Sürtünme | Kanıt | Etki |
|---|---|---|---|
| S-23 | Kâr için varyant başına 7 alan elle giriliyor (maliyet, desi, KDV, komisyon, kargo, barem üst, barem fiyat) + "Maliyeti kaydet" | `profit-engines-panel.tsx:455-572` | 250 SKU'lu Başlangıç planında ~2000 alan. Fiilen yapılmaz |
| S-24 | Toplu maliyet yükleme **var** ama RepricerPanel içinde "Toplu yükle" adıyla gizli ve GROWTH planına kilitli | `repricer-panel.tsx:282-298`; `economics-transfer.ts:96` | En çok gereken özellik en görünmez yerde |
| S-25 | Toplam ciro / dönem kârı yok; yalnız birim net kâr ve metin özeti | `profit-engines-panel.tsx:746-756`; `daily-brief.ts` | "Gerçek kârım ne?" sorusu cevapsız |
| S-26 | Kâr panelinde 4 ayrı "getir" butonu; hiçbiri otomatik yüklenmiyor | `profit-engines-panel.tsx:623-633, 700-706, 748-752` | 4 tık + bekleme |
| S-27 | Ham enum sızıntısı (SAFE/THIN/LOSS, PROPOSED, REPRICE) | `profit-engines-panel.tsx:686, 735, 762` | Güven kaybı; "bu yarım kalmış" hissi |
| S-28 | Radar önerisi "Havuza taslak olarak yaz" → ürün yine fiyatsız doğuyor (önsözdeki `hedefFiyat` forma yazılıyor ama kaydedilmiyor) | `os-rules.ts:78-89`; `product-card-studio.tsx:36-38, 107-125` | Öneri döngüsü kendi kendini kırıyor |

### 4.6 Ekran düzeyi kusurlar

| # | Kusur | Kanıt |
|---|---|---|
| S-29 | Mağaza bilgisi iki kez basılıyor (select + altındaki link listesi) | `os-cockpit.tsx:348-399` |
| S-30 | Sekmeler `role="tab"` ama `aria-controls`/`tabpanel` ve klavye ok tuşu yok | `os-cockpit.tsx:372-390` |
| S-31 | Sekme değişimi `history.replaceState` ile; geri tuşu sekmeyi geri almıyor | `os-cockpit.tsx:287-292` |
| S-32 | Lisans bandı "(**Trendyol ve Hepsiburada** dahil)" diyor; kanal sekmesi 5 kanal vaat ediyor | `os-cockpit.tsx:149` vs `os-cockpit.tsx:754` |
| S-33 | Mağaza yokken CTA "Lisansı Aktifleştir →" mağaza açma ekranına gidiyor | `os-cockpit.tsx:177-178`; `os-rules.ts:136-146` |
| S-34 | "AI Hazır Taslak" metriği stok taslağını da sayıyor (AI ile ilgisiz) | `os-cockpit.tsx:185-188, 211-215` |
| S-35 | Kargo filtresi çift filtre uyguluyor (aynı koşul iki kez) | `fulfillment-desk.tsx:266-268` |

---

## 5. Somut Tedavi Önerileri (Önceliklendirilmiş)

### P0 — Kritik (jargon, yanlış vaat, veri bütünlüğü)

| ID | Tedavi | Dosya | Kabul ölçütü |
|---|---|---|---|
| P0-01 | **Hedef fiyatı kaydet.** `ProductCardStudio.save()` gövdesine `amountMinor` ekle; havuz ürünü fiyatlı doğsun (kuruş dönüşümü mevcut `money.ts` ile). | `product-card-studio.tsx:107-125`, `os-service.ts:154-211` | Yeni ürün havuzda `priceMinor > 0`; kâr motoru "fiyat yok" demiyor |
| P0-02 | **Kanal bağlantısını seçili mağazaya yaz.** `connectChannel`'a `storeId` geçir; havuz zorlamasını kaldır veya "havuz" seçiliyken açıkça yaz. | `os-service.ts:496-513`, `os-cockpit.tsx:323-341` | Mağaza B seçiliyken bağlanan kanal B'de görünür; kargo sekmesinde sipariş gelir |
| P0-03 | **Sipariş tek kaynak.** Gelen kutusu ve kargo sekmesi aynı `commerceFulfillmentOrder` + `commerceInboxEntry` eşlemesinden beslensin; ya da iki sekme birleşsin ("Siparişler" + içinde "Kargo" filtresi). | `os-load.ts:231-271`, `fulfillment-service.ts:137-167` | Aynı sipariş iki yerde aynı durumla görünür; sekme adları "Siparişler" / "Kargo masası" |
| P0-04 | **Rehberdeki karşılıksız vaatleri sil.** Adım 4'ün "marka dili" ve "bunu insana ver kuralı" girdisi, "Otomasyonu ayarla" CTA'sı, adım 3'ün "eşleşti" özeti, adım 1'in "Mağaza ekle" düğmesi kaldırılsın; yerine bugün var olan ekran yazılsın. | `lib/rehber/workflows.ts:126-177` | Her rehber cümlesi canlı ekranda birebir bulunur |
| P0-05 | **Rehber adım CTA'larına derin bağ.** `href` alanına `?sekme=kanallar`, `?sekme=havuz`, `?sekme=buyume` ekle. | `workflows.ts:135-176`, `os-rules.ts:41-46` | "Kanalları bağla" kanal sekmesini açar |
| P0-06 | **"Stok Gir" adını ve akışını düzelt.** Buton "Stok bildir (onay bekler)" olsun; satırda "Taslak 12 adet" + "Onayla" tek satırda anlatılsın. Alternatif: tek tıkla doğrudan onaylı giriş. | `os-cockpit.tsx:546-574` | Kullanıcı stoğun ne zaman arttığını anlar |
| P0-07 | **Kargo bildirimi iddiasını düzelt.** Dış çağrı yoksa mesaj "Takip kodu kaydedildi. Pazaryerine bildirim henüz gönderilmedi." olsun; ya da gerçek bildirim işi bağlansın. | `fulfillment-rules.ts:253-271` | Mesaj kodun yaptığıyla birebir |
| P0-08 | **Jargon paketi 1.** J-01, J-02, J-03, J-10, J-12, J-13 metinleri değişsin; kilitli testler aynı turda güncellensin. | `os-cockpit.tsx:49, 533, 601, 751, 757, 950`; `tests/commerce/os-cockpit.test.ts:62,66,68` | Ekranda "kokpit/kuyruk/simüle/eşik" kalmaz |
| P0-09 | **Ham enum sızıntısını kapat.** `row.verdict` → `verdictLabel`, `row.status` ve `action.kind` için Türkçe tablo. | `profit-engines-panel.tsx:686, 735, 762` | Ekranda SAFE/PROPOSED/REPRICE görünmez |
| P0-10 | **Ürün düzenleme köprüsü.** Havuz satırına "Düzenle" ve "Fiyat/stok" linki (`/magazam/[storeId]/urunler/[productId]`); "Fiyat yok" uyarısı aynı linki taşısın. | `os-cockpit.tsx:512-580`; `profit-engines-panel.tsx:582-586` | Her "eksik" uyarısı tıklanabilir |

### P1 — MRP akışı ve entegrasyon

| ID | Tedavi | Dosya |
|---|---|---|
| P1-01 | **İlk açılışta 3 adımlı kontrol listesi** (Ürün ekle → Kanal bağla → Sipariş/kargo). Metrik kartları tıklanabilir olsun, ilgili sekmeye gitsin. | `os-cockpit.tsx:185-232` |
| P1-02 | **Tezgâh köprüsü.** E-Ticaret köprü şeridine Tezgâh hedefi ekle ("Ürün metnini Tezgâh'ta üret"); Tezgâh'tan gelen kartı "Yayına hazırla" akışıyla kokpitten bitir. | `contextual-bridge-presets.tsx:15-31`, `os-cockpit.tsx` |
| P1-03 | **İlan eşleştirme kokpite taşınsın.** Kanal kartından "Ürünleri eşleştir" → eşleme ekranı (mevcut `channel-desk.tsx` yeniden kullanılabilir). | `os-cockpit.tsx:759-910` |
| P1-04 | **Kanal kurulum yardımı.** Her kanal kartında "Bu anahtarları nereden alırım?" adım adım açıklama (rehberdeki ipucu panelde de dursun). | `os-cockpit.tsx:664-696` |
| P1-05 | **Kuyruk sonucu görünür olsun.** "Şimdi güncelle" sonrası kanal başına "gönderildi / bekliyor / hata" satırı + sonraki deneme saati. | `os-service.ts:671-683`, `os-cockpit.tsx:745-760` |
| P1-06 | **Kargo durum makinesini tamamla.** "Teslim edildi" ve "İptal et" düğmeleri; iade akışı. | `fulfillment-desk.tsx:283-308` |
| P1-07 | **Toplu etiket kilidi görünür olsun.** Buton kilitliyse "Kurumsal plan" rozeti ve yükseltme bağlantısı; 403'e kadar tıklatma. | `fulfillment-desk.tsx:230-232` |
| P1-08 | **Toplu maliyet yükleme kâr sekmesine taşınsın** ve CSV şablonu indirilebilsin; plan kilidi açıkça yazılsın. | `profit-engines-panel.tsx`, `repricer-panel.tsx:282-298` |
| P1-09 | **Kâr paneli otomatik yüklensin.** 4 "getir" butonu tek "Yenile"ye insin; ilk açılışta özet + öneriler kendiliğinden gelsin. | `profit-engines-panel.tsx:396-433` |
| P1-10 | **Dönem kârı.** Ciro, iade, komisyon, kargo, net kâr toplamı tek kartta (mevcut `daily-brief.ts` verisinden). | `profit-engines-panel.tsx:746-756` |
| P1-11 | **Rehber ilerlemesini düzelt.** Adım 2 yalnız `CONNECTED` kanal varsa tamamlandı sayılsın; adım 1 yalnız açık lisans/deneme varsa. | `lib/rehber/progress.ts:66-77` |
| P1-12 | **Rehber kapsamını güncelle.** "Trendyol ve Hepsiburada" → 5 kanal; "İşletme OS" → "E-Ticaret"; toplam süre ile davet cümlesi (23 dk vs 20 dk) tek sayıya insin. | `workflows.ts:116-124` |
| P1-13 | **Kurumsal köprüsüne `?kaynak=e-ticaret` ekle** (döngü koruması + atıf). | `bridges.ts:16` |
| P1-14 | **Uzman görevi çıkmazını kapat.** Görev yazıldıktan sonra "Çalışma odasında aç" düğmesi (yanıttaki `href` kullanılsın). | `os-cockpit.tsx:1179-1189`, `os-service.ts:1132-1141` |
| P1-15 | **Hibe odağı düzeltilsin.** `exportActive` gerçekten ihracat verisinden gelsin, "hibe satırı var mı"dan değil. | `os-cockpit.tsx:1146-1147`, `os-growth.ts:44-56` |
| P1-16 | **Deneme engeli gerekçesi basılsın.** `trialBlockedReason` (VKN yok / hak tükendi / koltuk dolu) lisans bandında tek cümleyle yazılsın. | `os-types.ts:121-123`, `os-cockpit.tsx:158-170` |
| P1-17 | **Kritik eşik kullanıcıya sorulsun** (ürün başına, varsayılan 5). | `os-service.ts:189` |
| P1-18 | **Plan limitleri arayüzde.** "1 pazaryeri / 250 SKU" göstergesi ve kapı fonksiyonlarının gerçekten çağrılması. | `plan-gates.ts:171-196` |

### P2 — Cilalama

| ID | Tedavi | Dosya |
|---|---|---|
| P2-01 | Mağaza bilgisini tek yerde bas (select kalsın, alt link listesi kalksın). | `os-cockpit.tsx:391-399` |
| P2-02 | Sekme erişilebilirliği: `aria-controls`, `tabpanel`, ok tuşları; geri tuşu için `router.push`/`replace` tutarlılığı. | `os-cockpit.tsx:287-292, 372-390` |
| P2-03 | "AI Hazır Taslak" metriğini ayır: "Onay bekleyen stok" ve "Yanıt taslağı" iki ayrı sayı. | `os-cockpit.tsx:185-215` |
| P2-04 | Kargo boş durumunda "Tümü"ye dön çağrısı; süzgeç adedi rozetli. | `fulfillment-desk.tsx:255-258` |
| P2-05 | Çift filtreyi kaldır. | `fulfillment-desk.tsx:266-268` |
| P2-06 | Kanal kartları 5'li sütunda sıkışıyor; `xl:grid-cols-3` + daha okunur kart. | `os-cockpit.tsx:759` |
| P2-07 | Lisans bandı ile kanal kapsamı çelişkisi (S-32) tek kaynaktan beslensin. | `os-cockpit.tsx:149, 754` |
| P2-08 | Mağaza yokken CTA metni "Mağaza aç →" olsun (lisans değil). | `os-cockpit.tsx:177`, `os-rules.ts:136-146` |
| P2-09 | "Müşteri sorusu" yazma formu üretimde gizlensin veya "Kanal bağlanınca sorular buraya düşer" önizlemesine dönüşsün. | `os-cockpit.tsx:950-1001` |
| P2-10 | Boş durum metinlerindeki sekme adı tutarsızlığı ("Ürün ve Stok Havuzu" → "Ürün & Stok Havuzu"). | `os-cockpit.tsx:1007` |
| P2-11 | Jargon paketi 2: J-06…J-09, J-15, J-18, J-19, J-20, J-21. | `profit-engines-panel.tsx`, `os-cockpit.tsx`, `fulfillment-desk.tsx`, `workflows.ts` |
| P2-12 | Rehber "≈23 dk" ↔ davet "20 dakika" çelişkisi tek sayıya insin. | `workflows.ts:122` |

---

## 6. Doğrulama notu

- Bu turda **hiçbir kaynak dosya değiştirilmedi**; yalnız bu belge yazıldı.
- Tedavi turunda zorunlu kapılar: `npx tsc --noEmit`, `npx vitest run`, `npm run verify:api-auth -- --check`. Metin değişiklikleri `tests/commerce/os-cockpit.test.ts`, `tests/commerce/n1-n6-closure.test.ts`, `tests/commerce/channel-webhook.test.ts` içindeki kilitli dizeleri kıracağı için o testler aynı turda güncellenmelidir.
- Ölçüm yöntemi: her bulgu dosya + satır aralığıyla kanıtlandı; hiçbir sayı (tutar, süre, kota) belgeden kopyalanmadı, kodda okundu.
