# yetkin.ai — Faz 5 Ana Sayfa, `/e-ticaret` ve `/fiyatlandirma` Dönüşüm & Copy Derin Tespit Raporu

**Tarih:** 2026-12-25  
**Kapsam:** `/`, `/e-ticaret`, `/fiyatlandirma`; ilgili `lib/copy/**`, `lib/pricing/**`, auth/yönlendirme ve hosted-site akışı  
**Mod:** READ-ONLY audit — ürün/kaynak kodunda hiçbir değişiklik yapılmadı; yalnız bu rapor dosyası yazıldı.  
**Yöntem:** Tarayıcı kullanılmadı. Statik kod incelemesi + tarayıcısız canlı HTTP/HTML örneklemi (`curl` / eşdeğer HTTP fetch) yapıldı.

---

## 1. Dönüşüm Özeti — En Büyük 5 Sürtünme Noktası

| # | Öncelik | Sürtünme | Ticari etki | Kısa kanıt |
|---|---------|----------|-------------|------------|
| 1 | **P1** | `/fiyatlandirma` commerce kartlarında **planın kendi yenileme tutarı ile taban fiyat cümlesi yan yana çelişkili görünüyor**. Büyüme kartında “₺3.990 / Ay” ve “30 gün sonra ₺3.990” yazarken hemen altında “sonrasında ₺1.990/aydan başlayan plan” basılıyor; Scale için aynı cümle “₺7.990” kartının altında da tekrarlanıyor. | Satın alma öncesi fiyat güveni kırılır; kullanıcı hangi tutarın çekileceğinden emin olamaz. Bu doğrudan ödeme terküdür. | `app/(public)/fiyatlandirma/page.tsx:333-335,370-375`; `lib/pricing/trial-copy.ts:123-130`; canlı HTML örneğinde growth/scale kartlarında aynı çelişki görüldü. |
| 2 | **P1** | Hosted yayın paketi CTA’ları hâlâ misafiri ham `/tezgah/sitelerim` → `/login` duvarına atıyor; üstelik paketin ön koşulu olan “önce Tezgâh’ta site taslağı üretmek” fiyat kartında anlatılmıyor. | Yüksek niyetli tıklama, paket yerine giriş formuna düşer; kullanıcı ne satın alacağını ve neden hesap istendiğini anlamaz. | `lib/pricing/public-vitrine.ts:205-216`; `app/tezgah/sitelerim/page.tsx:22-26`; canlı HTML: `NEXT_REDIRECT;replace;/login?next=%2Ftezgah%2Fsitelerim;307`. Ön koşul ancak panelde yazıyor: `components/tezgah/hosted-sites-panel.tsx:813-815`. |
| 3 | **P1** | Ana sayfadaki ilk eylem ve güven copy’si deneme şartlarıyla net hizalı değil: birincil CTA “Ücretsiz dene” ama bilgi/satış sayfasına gidiyor; aynı ilk ekran altında “Kredi kartı gerekmeden ücretsiz deneme” rozeti varken Commerce denemesi ₺1 kart doğrulama + TCKN/VKN istiyor. | İlk 5 saniyede vaat ile sonraki ekran arasında “bait-and-switch” algısı oluşabilir. Güven copy’si dürüstlük iddiasını zayıflatır. | `lib/copy/sen-voice/public.ts:66-74`; `lib/pricing/home-trust-badges.ts:23-27`; `lib/pricing/trial-copy.ts:40-45,78-79,101-110`; `app/(public)/e-ticaret/page.tsx:180-183`. |
| 4 | **P1** | `/fiyatlandirma` hâlâ karar felci üretiyor: canlıda 13 vitrin kalemi, 7 kolonlu ve 8 satırlı karşılaştırma matrisi var; “Hangi plan bana göre?” sorusunu cevaplayan segment/yönlendirme yok. | Kullanıcı ana ürün mü, üretim aracı mı, hibe mi, hosted eklenti mi, İK ürünü mü bakıyor ayrımını kendi başına çıkarmak zorunda kalır; satın alma ertelenir. | Canlı HTML’de 13 tekil `data-vitrine-item`: `commerce:starter/growth/scale`, `free-start`, `tezgah:pro`, `tezgah:credit-pack`, 3 hosted paket, `tezgah:grant-dossier`, `hibe:agency`, `career:yetkincv-exam`, `kurumsal`. Matris: `app/(public)/fiyatlandirma/page.tsx:117-198,871-935`. |
| 5 | **P1** | `/e-ticaret` güçlü özellik listesine sahip ama satışı kapatacak ROI, kurulum süresi, güvenlik ve itiraz kırma kanıtı ilk ekranda yeterince görünür değil; dört kanal vaadi ile Başlangıç planın “1 pazaryeri” sınırı da ilk bakışta ayrışmıyor. | Satıcı “tam olarak ne kazanacağım, kurulum ne kadar sürer, API anahtarım güvende mi, hangi plan dört kanalı açar?” sorularını cevaplayamadan plan seçmek zorunda kalır. | Hero ve rozetler: `app/(public)/e-ticaret/page.tsx:138-183`; deneme kartı daha aşağıda: `app/(public)/e-ticaret/page.tsx:235-253`; plan sınırları: `lib/commerce/plan-gates.ts:60-67,80-92`; mevcut ama kullanılmayan 15 dk kurulum anlatımı: `lib/rehber/workflows.ts:123-149`. |

---

## 2. Önceliklendirilmiş Bulgu Listesi

### P1 — Doğrudan Satış / Dönüşüm Etkisi

1. **Commerce fiyat kartlarında yenileme tutarı çelişkisi.**  
   Büyüme ve Scale kartlarında doğru plan tutarı gösterildikten sonra tüm kartların altına aynı taban cümlesi basılıyor.  
   Kanıt: `app/(public)/fiyatlandirma/page.tsx:333-335,370-375`; `lib/pricing/trial-copy.ts:123-130`.

2. **Hosted yayın paketi login duvarı ve eksik ön koşul anlatımı.**  
   CTA `/tezgah/sitelerim`’e gidiyor; sayfa oturumsuzsa login'e düşürüyor. Satın alma aslında önce site taslağı/ kayıt / site oluşturma gerektiriyor.  
   Kanıt: `lib/pricing/public-vitrine.ts:213-216`; `app/tezgah/sitelerim/page.tsx:22-26`; `components/tezgah/hosted-sites-panel.tsx:765-770,813-815`.

3. **İlk CTA ile deneme gerçeği arasında copy/akış uyumsuzluğu.**  
   “Ücretsiz dene” satış sayfasına gidiyor; hesap açmak denemeyi başlatmıyor; kart doğrulama ve kimlik koşulu var. “Kredi kartı gerekmeden ücretsiz deneme” rozeti ise bu bağlamda yanlış anlaşılabilir.  
   Kanıt: `lib/copy/sen-voice/public.ts:66-74`; `app/(public)/e-ticaret/page.tsx:180-183`; `lib/pricing/trial-copy.ts:40-45,78-79`.

4. **Fiyat sayfasında segment bazlı karar rehberi yok.**  
   13 tekil vitrin kalemi + 7x8 matris kullanıcıya sınıf atlama yükü bindiriyor.  
   Kanıt: `app/(public)/fiyatlandirma/page.tsx:117-198,746-868,871-935`; canlı HTML ölçümü.

5. **E-ticaret satış sayfasında ROI / kurulum süresi / güvenlik / FAQ yeterince görünür değil.**  
   Sayfa özellikleri anlatıyor ama satın alma itirazlarını ilk iki ekranda sistematik kırmıyor.  
   Kanıt: `app/(public)/e-ticaret/page.tsx:138-183,197-260`; güven satırları `lib/copy/pilot-program.ts:9-13` tanımlı ama `/e-ticaret` sayfasında render edilmiyor; fiyat sayfasında render ediliyor: `app/(public)/fiyatlandirma/page.tsx:938-957`.

6. **“Dört pazaryeri tek panelde” vaadi ile Başlangıç planın “1 pazaryeri” sınırı ilk bakışta ayrışmıyor.**  
   Hero ve karşılaştırma dört kanalı genel vaat gibi tekrarlıyor; Başlangıç kartına inince sınır görülüyor.  
   Kanıt: `lib/copy/sen-voice/public.ts:258-265`; `lib/commerce/plan-gates.ts:60-67,80-92`.

### P2 — UX / Copy Netliği

7. **Ana sayfada pilot mesajı tekrar etmeye devam ediyor.**  
   `HomeSocialProofStrip` içinde `data-home-pilot`, ayrıca sayfa gövdesinde bağımsız `PilotBanner` var. Canlı HTML’de iki işaret birlikte görüldü.  
   Kanıt: `components/public/home-social-proof-strip.tsx:153-178`; `app/(public)/page.tsx:251-253,476-477`.

8. **Ana sayfa ilk içerik sırası kanıt/kalıplarla aşırı dolu; aksiyon ve problem anlatısı geç geliyor.**  
   Hero sonrası önce 4 güven kartı + kanal şeridi + fallback kanıt kartları + pilot geliyor; “Ne yapmak istiyorsun?” bölümü bunların arkasında kalıyor.  
   Kanıt: `app/(public)/page.tsx:198-253,254-317`; `components/public/home-social-proof-strip.tsx:32-178`; fallback rozetleri `lib/pricing/home-trust-badges.ts:17-39,85-106`.

9. **Aynı güven/kanal gerçekleri birbirine yakın bloklarda tekrarlanıyor.**  
   PayTR/e-Arşiv hem trust badge hem fallback line içinde; 4 pazaryeri hem kanal şeridinde hem fallback kartında tekrar ediyor.  
   Kanıt: `lib/pricing/home-trust-badges.ts:17-39,85-106`; `components/public/home-social-proof-strip.tsx:42-91,127-151`.

10. **E-ticarette kanal bazlı değer önerisi “tek panel” tekrarında kalıyor; pazaryeri özelinde somut fark yok.**  
    Trendyol/Hepsiburada/Amazon TR/N11 isimleri birçok yerde tekrarlanıyor ama hangi kanalda hangi operasyonel acı çözülüyor ayrışmıyor.  
    Kanıt: `lib/copy/sen-voice/public.ts:258-284`; `app/(public)/e-ticaret/page.tsx:41-75`.

11. **Fiyat hero’sundaki “Ana sayfa” bağlantısı değerli ilk ekran alanını dönüşüm dışı çıkışa ayırıyor.**  
    Üst gezinti zaten ana sayfaya dönüş sağlarken hero içinde ikinci çıkış veriliyor.  
    Kanıt: `app/(public)/fiyatlandirma/page.tsx:725-729`.

### P3 — Kozmetik / Tutarlılık

12. **Ana sayfa kaynaklar copy’si platform içeriklerinden söz ediyor ama render yalnız `kind === "tool"` kartlarını basıyor.**  
    Sözlük/Rehber/Yetenek Vitrini veri dizisinde var ancak bu bölümde filtrelenip gösterilmiyor; copy görünen içerikle tam uyuşmuyor.  
    Kanıt: `lib/copy/sen-voice/public.ts:187-199,201-251`; `app/(public)/page.tsx:494-503`.

13. **Fiyatlandırma SEO başlığı ticari önceliği tam yansıtmıyor.**  
    Sayfa içinde “Yetkin Commerce ana ürün” deniyor ama meta başlık “ücretsiz tezgâh ve uzmanlık paketleri” ağırlıklı.  
    Kanıt: `lib/copy/seo.ts:154-158`; `app/(public)/fiyatlandirma/page.tsx:708-713,751-758`.

14. **“Klasik entegratörler stok ve sipariş aktarır” cümlesi kanıtsız genel rakip iddiası gibi duruyor.**  
    Rakip adı verilmeden yapılan genelleme güven copy’sinden çok pazarlama sloganı hissi veriyor; kendi somut farkı öne çıkmalı.  
    Kanıt: `lib/copy/sen-voice/public.ts:262-278`.

---

## 3. Detaylı Bulgular

### 3.1 Ana Sayfa (`/`) — İlk Ekran, Akış ve Tekrar Eden Bloklar

#### 3.1.1 Güçlü taraf: H1 ve alt açıklama artık satıcıya net konuşuyor

Ana H1:

> “Pazaryeri siparişini ve kârını tek panelden yönet.”

Alt açıklama dört kanalı, stok/sipariş ve gerçek kâr vaadini açık veriyor:

- `lib/copy/sen-voice/public.ts:53-55`
- Render: `app/(public)/page.tsx:202-211`

Bu, ilk 5 saniye için doğru yönde güçlü bir vaat. Sorun vaadin kendisinde değil; **eylem ve kanıt katmanının bu vaadi aynı netlikle desteklememesinde**.

#### 3.1.2 İlk CTA “Ücretsiz dene” ama kullanıcı denemeyi başlatmıyor

Hero sağ kartta:

- `primaryHref: "/e-ticaret"`
- `primaryCta: "Ücretsiz dene"`
- ikincil CTA `/rehber`

Kanıt: `lib/copy/sen-voice/public.ts:66-74`; render `app/(public)/page.tsx:228-247`.

`/e-ticaret` ise açıkça:

> “Hesap açmak denemeyi başlatmaz. Denemeye uygunsan: İlk 30 gün ücretsiz (1,00 TL sembolik kart doğrulama).”

Kanıt: `app/(public)/e-ticaret/page.tsx:180-183`; deneme SSOT `lib/pricing/trial-copy.ts:40-45`.

Dolayısıyla ana sayfadaki “Ücretsiz dene” tıklaması kullanıcıyı bir deneme başlatma akışına değil, önce satış okuması gereken bir sayfaya indiriyor. Bu bilinçli iki aşamalı huni olabilir; ancak CTA dili “incele/başlat” ayrımını yapmıyor.

**Copy riskini büyüten ikinci çelişki:** Ana sayfa güven rozetinde:

> “Kredi kartı gerekmeden ücretsiz deneme”

Kanıt: `lib/pricing/home-trust-badges.ts:23-27`.

Bu rozetin açıklaması Tezgâh ve ücretsiz araçları kastediyor; fakat görsel olarak Commerce hero’sunun hemen altında durduğu için kullanıcının bunu Commerce denemesine atfetmesi doğaldır. Commerce denemesi ise:

- ₺1 kart doğrulama bedeli,
- TCKN/VKN,
- kimlik başına bir kez,
- dönem sonu iptali

koşullarını taşıyor: `lib/pricing/trial-copy.ts:78-79,101-110`.

**Sonuç:** Teknik olarak cümleler ayrı kapsamda doğru olabilir; dönüşüm açısından ise aynı ilk ekran bağlamında yanlış anlaşılma riski yüksektir.

#### 3.1.3 Pilot mesajı Faz 2’deki gibi iki kez görünüyor

Faz 2 bulgusu hâlâ geçerli:

1. `HomeSocialProofStrip` içinde pilot bölümü: `components/public/home-social-proof-strip.tsx:153-178`
2. Sayfa gövdesinde ayrı `PilotBanner`: `app/(public)/page.tsx:476-477`
3. `HomeSocialProofSlot` hero altında render ediliyor: `app/(public)/page.tsx:251-253`

Canlı HTML örneğinde `data-home-pilot` ve `data-pilot-banner` birlikte bulundu.

Pilot copy artık Faz 2’ye göre iyi yönde ilerlemiş: `/iletisim?konu=pilot` formu konu ve mesajı önceden dolduruyor; düz `mailto:` değil. Kanıt: `lib/copy/pilot-program.ts:15-31`; `app/(public)/iletisim/page.tsx:34-45`; form POST’u `components/public/support-contact-form.tsx:40-79`.

Ancak aynı teklifin iki kez basılması:

- kıtlık mesajını zayıflatır,
- sayfa boyunu uzatır,
- “hangi CTA ana aksiyon?” sorusunu bulanıklaştırır.

#### 3.1.4 Bölüm sırası: mantıklı iskelet var ama ilk akış “kanıt duvarı” ile yavaşlıyor

Mevcut ana akış:

1. Hero + CTA: `app/(public)/page.tsx:198-249`
2. Trust/channel/proof/pilot strip: `app/(public)/page.tsx:251-253`, `components/public/home-social-proof-strip.tsx:32-178`
3. “Ne yapmak istiyorsun?” kartları: `app/(public)/page.tsx:254-317`
4. “Ücretsiz dene → Sonucu gör → Paket seç” zinciri: `app/(public)/page.tsx:318-390`
5. 4 ürün vitrini: `app/(public)/page.tsx:391-475`
6. Tekrar pilot: `app/(public)/page.tsx:476-477`
7. Hibe widget: `app/(public)/page.tsx:478-482`
8. Açık araçlar: `app/(public)/page.tsx:483-535`
9. SSS: `app/(public)/page.tsx:536`

Bu sıra tamamen hatalı değil; ancak istenen “Sorun → Çözüm → Kanıt → Araçlar → Pilot/Fiyat” akışına göre iki sorun var:

- **Sorun bölümü yok.** H1 çözümü söylüyor ama satıcının mevcut acısı (kanallar arası stok hatası, komisyon/kargo sonrası zarar, sipariş kaçırma, manuel müşteri yanıtı) ayrı bir problem blokunda dramatize edilmiyor.
- **Kanıt ve güven blokları çözüm/aksiyon bölümünden önce çok yer kaplıyor.** Özellikle canlıda dinamik sosyal kanıt eşiği dolmadığı için fallback kartları basılıyor. Canlı örnekte `data-home-proof-fallback` vardı, `data-home-social-proof` yoktu.

Fallback doğru bir dürüstlük tercihi; fakat trust + channel + fallback kartları üst üste gelince kullanıcı henüz “ne yapacağını” görmeden uzun bir doğrulama duvarıyla karşılaşıyor.

#### 3.1.5 Track ve ürün kartları kısmen aynı hikâyeyi tekrarlıyor

`tracks` içinde:

- “Pazaryerlerimi yönet” → `/e-ticaret`
- “Ürünümü Satışa Hazırla” → Tezgâh
- “Hibe Uygunluğumu Kontrol Et” → `/hibe`

Kanıt: `lib/copy/sen-voice/public.ts:150-179`.

`products` içinde aynı üç alan tekrar kartlaşıyor:

- Yetkin Commerce
- AI Tezgâh
- YetkinHibe
- YetkinCV

Kanıt: `lib/copy/sen-voice/public.ts:91-120`.

Bu tekrar tamamen gereksiz değil: biri görev, diğeri ürün çerçevesi. Fakat Commerce kart metinleri neredeyse aynı vaadi tekrarlıyor (`public.ts:96-101` ve `153-164`). İlk ziyarette sayfa boyu ve karar yükü artıyor.

#### 3.1.6 Kapanış CTA’sı zayıf

Sayfa `LandingFaq` ile bitiyor; `LandingFaq` yalnız soru/cevap basıyor, CTA içermiyor: `components/seo/landing-faq.tsx:3-24`.

Uzun sayfayı sonuna kadar okuyan kullanıcı için son net aksiyon yok. “30 gün denemeyi incele”, “Kârını ücretsiz hesapla” veya “Paket seç” gibi tek bir kapanış bandı dönüşüm için düşük riskli kazanç olur.

---

### 3.2 `/e-ticaret` — Ürün Satış Sayfası Keskinliği

#### 3.2.1 Güçlü taraf: canlı yetenekler ve kâr motorları somut

Sayfa yalnız soyut “otomasyon” demiyor; canlı yetenekleri yazıyor:

- stok/fiyat panelden pazaryerine, sipariş pazaryerinden panele,
- müşteri sorusuna onaylı taslak,
- stok defteri,

Kanıt: `app/(public)/e-ticaret/page.tsx:41-55`.

Kâr motorları da ürün dilinde somut:

- kâr korumalı indirim,
- barem kırıcı paketler,
- günlük kâr özeti,
- “Ne satılır?” radarı,

Kanıt: `app/(public)/e-ticaret/page.tsx:57-75`; render `310-327`.

Bu bölümler satış sayfasının en güçlü tarafı.

#### 3.2.2 H1 ürün içi jargon taşıyor; ana sayfadaki vaat daha keskin

`/e-ticaret` H1 SEO başlığından geliyor:

> “E-Ticaret — stok, kanal ve kâr beyni”

Kanıt: `lib/copy/seo.ts:175-180`; render `app/(public)/e-ticaret/page.tsx:143-147`.

“Kâr beyni” dikkat çekici ama ilk 5 saniyede ana sayfadaki “Pazaryeri siparişini ve kârını tek panelden yönet” kadar doğrudan değil. Kullanıcı zaten `/e-ticaret` adresinde; sayfa yeniden kategori adı + jargon söylemek yerine sonuca daha yakın bir cümle kurabilir.

#### 3.2.3 30 gün / ₺1 deneme görünürlüğü zayıf ve parçalı

Hero rozetleri:

- kanal listesi,
- “Stok onayı sende”,
- “Kart doğrulamalı deneme”

Kanıt: `app/(public)/e-ticaret/page.tsx:38-40,148-158`.

Denemenin net cümlesi CTA altındaki küçük paragrafta: `app/(public)/e-ticaret/page.tsx:180-183`.

Büyük deneme kartı ise “fark” ve “bugün canlı” bölümlerinden sonra geliyor: `app/(public)/e-ticaret/page.tsx:197-260`.

Plan kartlarında fiyat ve özellikler var ama her kartın altında “30 gün sonra bu planın X/ay yenileneceği” açık bağlamı yok; sayfa yalnız `selectedPlan` için tek `renewalLabel` okuyor:

- `selectedOffer` hesaplaması: `app/(public)/e-ticaret/page.tsx:96-106`
- deneme kartında kullanım: `app/(public)/e-ticaret/page.tsx:235-249`
- plan kartları: `app/(public)/e-ticaret/page.tsx:275-306`

Kullanıcı plansız geldiğinde `selectedPlan` yoktur; yenileme cümlesi fallback’e düşer:

> “Planın aylık ücretini ödeme onayından önce panelde görürsün.”

Kanıt: `app/(public)/e-ticaret/page.tsx:35-36,105`.

Bu dürüst bir fallback; fakat fiyat zaten kartta görünüyorken yenileme bağlamını plan bazında yazmamak gereksiz belirsizlik üretir.

#### 3.2.4 Dört pazaryeri değer önerisi somut ama kanal bazında keskin değil

Hero ve compare copy’si dört kanalı tekrarlıyor:

- `heroDescription`: dört kanal + onay sınırı
- `channelBadge`: dört kanal
- `scope`: dört kanal
- `compareTitle`: dört kanal tek panelde
- step 3: dört kanaldan biri bağlanır

Kanıt: `lib/copy/sen-voice/public.ts:257-284`.

Bu, kanal kapsamını netleştirir; fakat **değer önerisi kanal bazında somutlaşmaz**. Örneğin kullanıcı şu sorulara cevap bulamaz:

- Trendyol tarafında varyant/eşleştirme akışı nasıl?
- Hepsiburada sipariş/kargo sürecinde hangi alanlar gelir?
- Amazon TR veya N11 bağlantısı için hangi API bilgileri gerekir?
- Her kanalda aynı yetenekler mi canlı, farklı sınırlar var mı?

Rehber verisi en azından API bilgisi gereksinimini ve kanal bağlama adımını somut anlatıyor: `lib/rehber/workflows.ts:143-153`. Bu bilgi satış sayfasına taşınabilir.

#### 3.2.5 Başlangıç planın tek pazaryeri sınırı hero vaadiyle karışabilir

Plan gerçekleri:

- Başlangıç: 1 mağaza, **1 pazaryeri**, 250 SKU
- Büyüme: 3 mağaza, **Trendyol + Hepsiburada + Amazon TR + N11**, 2.500 SKU
- Scale: sınırsız mağaza/SKU

Kanıt: `lib/commerce/plan-gates.ts:49-67,70-92,105-123`.

Hero ise dört kanalı genel vaat olarak tekrarlıyor: `lib/copy/sen-voice/public.ts:258-265`.

Kullanıcı “dört kanalımı bağlarım” beklentisiyle en ucuz planı seçerse ilk onboarding’de hayal kırıklığı yaşar. Bu hem conversion hem churn/refund riskidir. Plan seçiminde “4 kanal = Büyüme ve üzeri” cümlesi görünür olmalı.

#### 3.2.6 ROI ve zaman kazancı kanıtı yok; var olan kurulum süresi kullanılmıyor

Kâr motorları “tasarruf” ve “net kâr artışı önerir” diyor ama ölçülebilir bir örnek veya zaman kazancı yok: `app/(public)/e-ticaret/page.tsx:57-75`.

Oysa repo içinde zaten kullanılan kurulum anlatımı var:

- “Ortalama 15 dakikada mağazanı bağlarsın”
- 30 gün deneme ≈ 3 dk
- kanal bağlama ≈ 4 dk
- sipariş/kargo ≈ 4 dk
- kâr görme ≈ 4 dk

Kanıt: `lib/rehber/workflows.ts:123-179`.

Bu bilgi `/e-ticaret` üzerinde görünmüyor. Satış sayfası “kurulum ne kadar sürer?” itirazını yanıtsız bırakıyor.

Not: 15 dakika iddiası zaten kodda mevcut; bu rapor yeni bir pazarlama sayısı uydurmuyor. Ancak ürün ekibi bunu destekleyemiyorsa copy’nin kendisi de gözden geçirilmelidir.

#### 3.2.7 İtiraz kırma / güvenlik / FAQ eksik

`/e-ticaret` içinde SSS bileşeni yok. Sayfa bölümleri hero → pilot → karşılaştırma → canlı yetenekler → deneme/adımlar → planlar → kâr motorları → köprüler → kapanış CTA şeklinde ilerliyor: `app/(public)/e-ticaret/page.tsx:138-353`.

Güvenlik için en kritik iki satır zaten merkezi copy’de var:

- “API anahtarların şifreli saklanır”
- “Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez”

Kanıt: `lib/copy/pilot-program.ts:9-13`.

Fakat bu satırlar `/e-ticaret` içinde render edilmiyor; `/fiyatlandirma` güven bölümünde basılıyor: `app/(public)/fiyatlandirma/page.tsx:938-957`.

En az dört itiraz satış sayfasında açıkça cevaplanmalı:

1. API anahtarım nasıl saklanıyor?
2. Ben onaylamadan stok/fiyat değişir mi?
3. Kurulum ne kadar sürer?
4. İptal ve yenileme tam olarak nasıl çalışır?

#### 3.2.8 Pilot banner faydalı ama konumu self-serve denemeyle yarışabilir

`PilotBanner` hero’nun hemen altında basılıyor: `app/(public)/e-ticaret/page.tsx:194-195`.

Pilot artık hazır konu/mesajla iletişim formuna gidiyor; bu iyi bir iyileştirme. Ancak “ücretsiz kurulum ve kârlılık analizi” teklifi, kullanıcı planları ve ürün kanıtını görmeden ana satış akışının önüne geçiyor. Manuel pilot mu yoksa self-serve 30 gün deneme mi ana yol, sayfa net seçtirmiyor.

---

### 3.3 `/fiyatlandirma` — Karar Felci ve Hosted Login Duvarı

#### 3.3.1 Olumlu taraf: ürün grupları ve misafir Pro checkout iyi yönde

Sayfa artık vitrini grupluyor:

1. Yetkin Commerce — ana ürün: `app/(public)/fiyatlandirma/page.tsx:751-782`
2. AI Tezgâh — üretim araçları: `app/(public)/fiyatlandirma/page.tsx:784-821`
3. Ek Hizmetler — site yayınlama: `app/(public)/fiyatlandirma/page.tsx:823-838`
4. Tek seferlik paketler: `app/(public)/fiyatlandirma/page.tsx:840-868`

Tezgâh Pro için kayıt olmadan misafir ödeme formu da var: `app/(public)/fiyatlandirma/page.tsx:797-813`.

Bunlar Faz 2’ye göre dönüşüm açısından iyileşmeler.

#### 3.3.2 Karar felci devam ediyor: 13 vitrin kalemi + 7x8 matris

Canlı HTML’de 13 tekil `data-vitrine-item` bulundu:

- `commerce:starter`
- `commerce:growth`
- `commerce:scale`
- `free-start`
- `tezgah:pro`
- `tezgah:credit-pack`
- `tezgah:hosted-basit`
- `tezgah:hosted-standart`
- `tezgah:hosted-kurumsal`
- `tezgah:grant-dossier`
- `hibe:agency`
- `career:yetkincv-exam`
- `kurumsal`

Karşılaştırma matrisi 7 kolon ve 8 satır:

- kolonlar: `app/(public)/fiyatlandirma/page.tsx:117-125`
- satırlar: `app/(public)/fiyatlandirma/page.tsx:133-198`
- render: `app/(public)/fiyatlandirma/page.tsx:871-935`

Matris sorunu yalnız boyut değil; **aynı tabloda birbirine benzemeyen satın alma birimleri** var:

- aylık Commerce aboneliği,
- 30 günlük Tezgâh Pro,
- tek seferlik kredi,
- hibe dosyası,
- YetkinCV yayını,
- kurumsal aday eleme.

Kullanıcı bunları “yan yana karşılaştırılacak alternatifler” gibi algılayabilir; oysa çoğu farklı işler için tamamlayıcı ürün. Bu da “hangisi bana göre?” sorusunu zorlaştırır.

#### 3.3.3 P1 copy/fiyat çelişkisi: taban yenileme cümlesi her commerce kartının altında

`PlanCard` içinde planın kendi yenileme cümlesi doğru basılıyor:

- `item.trial?.renewalLabel ?? item.statusLabel`: `app/(public)/fiyatlandirma/page.tsx:333-335`

Ancak CTA altında tüm kartlara aynı taban cümle ekleniyor:

- `TRIAL_RENEWAL_FLOOR_LINE`: `app/(public)/fiyatlandirma/page.tsx:370-375`

Bu cümle `COMMERCE_PLANS` içindeki en düşük tutardan hesaplanıyor:

- `lib/pricing/trial-copy.ts:123-130`

Canlı HTML örneği:

- Büyüme kartı: “₺3.990 / Ay”, “30 gün sonra ₺3.990 / Ay otomatik yenilenir”, ardından “sonrasında ₺1.990/aydan başlayan plan”
- Scale kartı: “₺7.990 / Ay”, “30 gün sonra ₺7.990 / Ay otomatik yenilenir”, ardından yine “sonrasında ₺1.990/aydan başlayan plan”

Cümle teknik olarak “başlayan plan” diyerek genel tabanı anlatıyor olabilir; fakat kartın içinde bulunduğu için kullanıcı onu o kartın yenileme tutarı sanabilir. Bu, düzeltmesi en düşük riskli ve etkisi en yüksek copy hatalarından biridir.

#### 3.3.4 Hosted yayın paketi login duvarı hâlâ devam ediyor

Hosted kartların hedefi veri katmanında sabit:

- `href: "/tezgah/sitelerim"`: `lib/pricing/public-vitrine.ts:205-216`

Fiyat sayfasında `vitrineHref` korumalı yolları kayıt href’ine çevirmeye çalışıyor:

- `app/(public)/fiyatlandirma/page.tsx:226-235`

Ama `/tezgah/sitelerim`, `isProtectedCitizenPath` zincirine dahil değil:

- korumalı kernel yolları: `lib/kernel/security/edge-guard.ts:59-73`
- kontrol fonksiyonu: `lib/kernel/security/edge-guard.ts:277-287`

Buna rağmen sayfanın kendisi oturum istiyor ve login'e yönlendiriyor:

- `app/tezgah/sitelerim/page.tsx:22-26`

Canlı doğrulama:

```text
GET https://yetkin.ai/tezgah/sitelerim
HTML içinde:
<meta id="__next-page-redirect" http-equiv="refresh" content="1;url=/login?next=%2Ftezgah%2Fsitelerim"/>
NEXT_REDIRECT;replace;/login?next=%2Ftezgah%2Fsitelerim;307
```

Ayrıca canlı `/fiyatlandirma` HTML’inde hosted CTA açıkça şöyle görünüyor:

```html
data-pricing-cta="tezgah:hosted-basit" ... href="/tezgah/sitelerim">Yayın paketini incele</a>
```

Yani Faz 2’deki hosted login duvarı yapısal olarak hâlâ duruyor.

#### 3.3.5 Hosted paketin gerçek huni ön koşulu fiyat sayfasında anlatılmıyor

Hosted satın alma bağımsız bir “paketi al” işlemi değil; kullanıcının önce Tezgâh’la üretilmiş bir sitesi/taslağı olmalı.

Paneldeki akış bunu açıkça söylüyor:

> “1) Taslağı ekle → 2) Sitelerim listesinde görünür → 3) Yayın paketini başlat…”

Kanıt: `components/tezgah/hosted-sites-panel.tsx:805-816`.

Arşiv kaydı yoksa kullanıcıya Tezgâh’ta yeni Web Site/Mobil Vitrin üretmesi söyleniyor: `components/tezgah/hosted-sites-panel.tsx:765-770`.

Fiyat sayfasındaki hosted kart copy’si ise yalnız:

- canlı yayın 30 gün,
- Pro/kredi bu paketi açmaz,
- tek seferlik 30 gün,

diyor: `lib/pricing/public-vitrine.ts:213-225`.

“Önce site taslağı üretmelisin” bilgisi olmadan kullanıcı login duvarına düşünce hem hesap hem ürün mantığı anlaşılmaz hale geliyor.

#### 3.3.6 “Hangi plan bana göre?” rehberi gerekli mi? Evet

Evet. Mevcut gruplama iyi bir temel ama yeterli değil. En düşük riskli çözüm yeni fiyat mantığı veya checkout değişikliği değil, **statik segment yönlendirmesi** olur:

- “Pazaryeri satıcısıyım” → Commerce grubu
- “Ürün metni/site çıktısı üretmek istiyorum” → Tezgâh grubu
- “Hibe dosyası arıyorum” → Hibe paketleri
- “Aday/ekip değerlendiriyorum” → YetkinCV/Kurumsal

Commerce içinde de karar satırı mevcut veriden üretilebilir:

- 1 mağaza + 1 pazaryeri + 250 SKU → Başlangıç
- 3 mağaza + 4 pazaryeri + 2.500 SKU → Büyüme
- sınırsız mağaza/SKU → E-Ticaret Kurumsal

Veri zaten kodda: `lib/commerce/plan-gates.ts:49-139`.

---

## 4. Faz 5 Tedavi Önerileri — Somut ve Düşük Riskli Değişiklik Listesi

Aşağıdaki sıra uygulama önceliğidir. Hiçbiri ödeme mimarisi, veritabanı şeması veya fiyatlandırma kataloğu değişikliği gerektirmez.

### 1. Önce fiyat çelişkisini kaldır — P1 / çok düşük risk

**Değişiklik:**

- `TRIAL_RENEWAL_FLOOR_LINE` cümlesini her `PlanCard` altından kaldır.
- Ya commerce grubu altında tek kez bas ya da yalnız Başlangıç kartı bağlamında kullan.
- Büyüme/Scale kartında zaten doğru `item.trial.renewalLabel` olduğu için en güvenli çözüm: kart içindeki tekrar eden taban satırını tamamen kaldırıp doğru plan yenilemesini bırakmak.

**Kanıtlanacak sonuç:** Canlı HTML’de `commerce:growth` ve `commerce:scale` kartlarında “₺1.990/aydan başlayan plan” cümlesi görünmemeli.

### 2. Hosted CTA’yı login duvarı yerine doğru huniye bağla — P1 / düşük risk

**En düşük riskli ürün akışı:**

- Oturumlu kullanıcı: `/tezgah/sitelerim`
- Misafir kullanıcı: önce `/tezgah?tool=dukkan` veya eşdeğer Web Site Oluşturucu yüzeyi
- Kart copy’sine tek satır ön koşul ekle: “Önce Tezgâh’ta site taslağını üretirsin; yayın paketi bu taslağa bağlanır.”

Neden doğrudan `/register?next=/tezgah/sitelerim` değil?

- Daha az sürtünme vardır ama hâlâ yanlış zihinsel model kurar: kullanıcı site taslağı olmadan Sitelerim’e iner.
- Asıl eksik bilgi login’den önce “site taslağı” ön koşuludur.

Uygulama notu: `/tezgah` auth allowlist’te zaten prefix olarak var ve `tool` sorgusu allowlist’ten geçiyor: `lib/kernel/auth/redirects.ts:85-106,237-244`. İstenirse hesap gereken noktada `buildCitizenRegisterHref("/tezgah?tool=dukkan")` kullanılabilir.

**Kanıtlanacak sonuç:** Misafir `/fiyatlandirma` hosted CTA’sı artık ham `/tezgah/sitelerim` href’i taşımamalı.

### 3. Ana sayfa CTA ve güven rozetini Commerce gerçeğine hizala — P1 / düşük risk

**Değişiklik önerileri:**

- `primaryCta` için “Ücretsiz dene” yerine daha doğru bir eylem:
  - “30 gün denemeyi incele” veya
  - “Deneme ve planları gör”
- Mümkünse `primaryHref` `/e-ticaret#eticaret-planlar` olsun.
- CTA altına mevcut SSOT’tan kısa şeffaflık satırı ekle: `TRIAL_PLAN_NOTE` (`lib/pricing/trial-copy.ts:109-110`).
- “Kredi kartı gerekmeden ücretsiz deneme” rozetini Commerce bağlamından ayır:
  - “Tezgâh ve açık araçlar kartsız denenir” gibi kapsamı net yaz, veya
  - Commerce hero’suna yakın alanda bu rozeti basma.

**Amaç:** “ücretsiz” kelimesinin yanında ₺1 doğrulama ve TCKN/VKN koşulu sürpriz olmasın.

### 4. `/fiyatlandirma` üstüne statik karar rehberi ekle — P1 / düşük risk

Yeni sekme sistemi bile gerekmeyebilir; ilk sürüm statik 4 kart/anchor olabilir:

1. “Pazaryerlerimi yönetmek istiyorum” → commerce
2. “İçerik veya site üretmek istiyorum” → tezgah
3. “Hibe/destek dosyası lazım” → hibe
4. “Aday veya ekip değerlendiriyorum” → kurumsal/YetkinCV

Commerce altına tek satırlık plan rehberi:

- “Tek mağaza + tek pazaryeri → Başlangıç”
- “Dört pazaryeri + büyüme motorları → Büyüme”
- “Sınırsız mağaza/SKU → E-Ticaret Kurumsal”

**Matris için:** 7x8 tabloyu silmek gerekmez; ancak karar rehberinden sonra “detaylı karşılaştırma” olarak konumlandırılmalı veya ürün ailesine göre ayrılmalıdır.

### 5. `/e-ticaret` ilk iki ekranına ROI/kurulum/güven itiraz bloklarını taşı — P1 / düşük risk

Mevcut kodda bulunan gerçekleri kullan; yeni iddia uydurma:

- Kurulum süresi ve adımları: `lib/rehber/workflows.ts:123-179`
- API/güven sınırı: `lib/copy/pilot-program.ts:9-13`
- İptal/deneme koşulları: `lib/pricing/trial-copy.ts:101-110`

Önerilen kompakt blok:

- “Ortalama kurulum: 15 dk” (ürün ekibi bu mevcut iddiayı onaylıyorsa)
- “API anahtarların şifreli saklanır”
- “Onayın olmadan fiyat/stok yayına gitmez”
- “İlk 30 gün ₺1 doğrulama · TCKN/VKN · tek tıkla iptal”
- “Dört pazaryeri Büyüme ve üzerinde”

### 6. Kanal/plan kapsamını hero ve plan kartlarında netleştir — P1 / düşük risk

Başlangıç kartının hemen üstüne veya commerce grup açıklamasına:

> “Başlangıç tek pazaryeri içindir. Trendyol, Hepsiburada, Amazon TR ve N11’in tamamı Büyüme ve üzerindedir.”

Bu cümle mevcut plan verisinden türetilmiştir; yeni ürün iddiası değildir.

### 7. Pilot tekrarını tekilleştir ve konumunu huniye göre ayarla — P2 / düşük risk

Öneri:

- Ana sayfada pilot bir kez kalsın. Daha güçlü konum: ürün vitrini sonrası bağımsız `PilotBanner`; `HomeSocialProofStrip` içindeki pilot bölümü kaldırılabilir.
- `/e-ticaret` içinde pilot banner hero altından alınıp plan kartları sonrasına ikincil teklif olarak taşınabilir veya “Kurulum desteği ister misin?” küçük secondary bandına indirilebilir.

**Kanıtlanacak sonuç:** Canlı `/` HTML’inde `data-home-pilot` ve `data-pilot-banner` aynı anda bulunmamalı.

### 8. Ana sayfa üst akışını sıkıştır — P2 / düşük/orta risk

Mevcut trust/channel/fallback bloklarını tek kompakt güven şeridine indir:

- PayTR/e-Arşiv tekrarını tekilleştir.
- 4 kanal bilgisini hero hint + tek kanal rozeti satırında tut; fallback kartında tekrar etme.
- “Ne yapmak istiyorsun?” veya “Sorun → Çözüm” bloklarını proof duvarından önce getir.

Önerilen akış:

1. Hero + şeffaf deneme CTA
2. Satıcı sorunu / sonuç vaadi
3. Ne yapmak istiyorsun?
4. Nasıl başlarsın?
5. Kompakt kanıt/güven
6. Ürünler
7. Araçlar
8. Pilot veya fiyat kapanışı
9. FAQ + final CTA

### 9. Sayfa sonlarına dönüşüm kapanışı ekle — P2 / düşük risk

- Ana sayfa FAQ sonrası tek bant: “Önce ücretsiz kâr hesapla veya 30 gün denemeyi incele”
- `/e-ticaret` final CTA’da plansız kullanıcıyı tekrar anchor’a değil, önerilen plan seçimine/hesap açmaya götüren daha net akış kur.

### 10. Copy hijyeni — P3 / çok düşük risk

- Kaynaklar bölümü copy’si ile render edilen kartları hizala: ya platform kartlarını göster ya da copy’den çıkar.
- Pricing meta başlığını Commerce ana ürün önceliğine çek.
- “Klasik entegratörler…” genellemesini kendi ölçülebilir farklarına çevir: “Stok/sipariş yanında ürün metni, hibe taraması ve kâr motoru aynı hesapta.”

---

## 5. Hızlı Regresyon Kontrol Listesi (Tedavi Sonrası)

Tedavi uygulandığında tarayıcısız şu kontroller yeterli olur:

1. `/fiyatlandirma` HTML:
   - `commerce:growth` kart segmentinde `₺3.990` varken `₺1.990/aydan başlayan plan` yok.
   - `commerce:scale` kart segmentinde `₺7.990` varken `₺1.990/aydan başlayan plan` yok.
2. `/fiyatlandirma` hosted CTA:
   - misafir HTML’de `href="/tezgah/sitelerim"` görünmemeli veya CTA bilinçli şekilde kayıt/üretim hunisine çevrilmiş olmalı.
3. `/` HTML:
   - `data-home-pilot` ve `data-pilot-banner` aynı anda bulunmamalı.
   - hero yakınında `₺1`, `TCKN/VKN`, `tek tıkla iptal` şartları okunabilmeli.
4. `/e-ticaret` HTML:
   - “API anahtarların şifreli saklanır” ve “onayın olmadan” güven cümleleri görünmeli.
   - “Başlangıç tek pazaryeri / dört kanal Büyüme+” ayrımı görünmeli.
5. `/fiyatlandirma` HTML:
   - “Pazaryeri satıcısıyım / İçerik üretmek istiyorum / Hibe arıyorum / Aday değerlendiriyorum” benzeri karar rehberi bulunmalı.

---

## 6. Sonuç

Faz 1–4 sonrası huni altyapısı güçlü görünüyor; özellikle pilot formunun ön-doldurulması, fiyat vitrinin gruplanması ve Tezgâh Pro misafir checkout’u doğru yönde ilerlemeler. Faz 5’te en yüksek kazanç yeni özelliklerden değil, **satın alma öncesi üç güven/sürtünme noktasını temizlemekten** gelecek:

1. Commerce yenileme tutarı çelişkisini kaldırmak,
2. Hosted CTA’yı login duvarı yerine gerçek üretim→yayın hunisine bağlamak,
3. “ücretsiz deneme” vaadini ₺1 doğrulama + kimlik koşuluyla ilk ekranda dürüst ve tek cümlede hizalamak.

Bunlar düşük riskli copy/yönlendirme değişiklikleriyle çözülebilir; ödeme veya katalog mimarisine dokunmadan dönüşümde anlamlı iyileşme sağlanabilir.
