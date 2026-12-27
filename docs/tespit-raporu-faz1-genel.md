# yetkin.ai — Faz 1 Teknik, UX ve Ticari Tespit Raporu

**Denetim:** 27 Aralık 2026, yaklaşık 13:37–13:46 UTC · **Canlı hedef:** `https://yetkin.ai/` · **Yerel kaynak:** `main` / `9df89c99` · **Değişiklik:** Yalnızca bu rapor; ürün kodu ve üretim verisi değişmedi. Yerel commit ile canlı dağıtımın aynı revizyon olduğu varsayılmadı.

## 1. Yönetici Özeti

**Genel sağlık: 7,7/10.** Ana ürünün değer önermesi net. Denenen kamu sayfalarında beklenmeyen HTTP 404/5xx veya yüklenemeyen görsel/font görülmedi. 61 sitemap sayfasının tamamı 200 dönüyor, kendisini kanonik gösteriyor ve tek bir görünür H1 sunuyor. En acil sorun mobil ilk ziyaret: çerez şeridi kayıt düğmesini fiziksel olarak kapatıyor; çerez tercihi yapılmadan kaydırma bunu çözmüyor.

| Boyut | Puan / 10 | Gerekçe |
| --- | ---: | --- |
| Teknik | 8,5 | Canlı rota bütünlüğü güçlü. Yerel build/lint/tip/test kapıları ayrı değerlendirildi; bkz. Ek A. |
| UX / Dil | 6,0 | Ana sayfanın mesajı okunaklı; mobil çerez örtüşmesi ve sabit başlık altında kalan ödeme bölümü başlığı somut kusurlar. |
| Ticari | 7,0 | Ürün, deneme, ücret ve temas yolu görünür; kayıt sürtünmesi ve yanlış varsayılan Tezgâh aracı ilk değeri geciktiriyor. |
| SEO | 9,0 | Sitemap kapsamındaki teknik meta alanları ve kanonikler tutarlı; tüm bu sayfalar aynı sosyal paylaşım görselini kullanıyor. |
| Güvenlik | 7,0 | Temel HTTP başlıkları, uç doğrulaması ve istek sınırları mevcut; JS olmadan kimlik ve destek formu varsayılanı GET. |
| Hız | 8,5 | Ölçülen ilk yüklemeler hızlı, CLS 0; JS ağırlığı ve ortak bloklayıcı CSS, özellikle daha yavaş cihazlar için optimizasyon adayı. |

Puanlar ölçülmüş bir benchmark veya dönüşüm tahmini değil; eşit ağırlıklı, bu denetimin kanıtlarına dayalı olgunluk değerlendirmesidir. Satış oranı, arama sıralaması ve saha Core Web Vitals ölçülmedi.

## 2. Kritik / Acil Bulgular (P0)

### P0-01 — İlk mobil ziyarette kayıt CTA'sı çerez şeridinin altında

- **Kanıt:** Ekran ve DOM hit testi, çerez tercihi olmayan oturumda `https://yetkin.ai/register?next=%2Fpanel%2Fe-ticaret` için şu sonucu verdi. `document.elementFromPoint()` iki kontrolün merkezinde düğmeyi değil `Çerez tercihi` katmanını buldu. Y ekseni CSS pikselidir.

| Mobil pencere | Çerez şeridi başlangıcı | “Hesap oluştur” | “Giriş” | Sayfanın ek kaydırma mesafesi |
| --- | ---: | --- | --- | ---: |
| 390×844 | 721 | 720–760, engelli | 789–829, engelli | 0 px |
| 320×568 | 445 | 447–487, engelli | 516–556, engelli | 0 px |

- **Tekrar kontrol:** 390×844'te Playwright, “Giriş” tıklamasında çerez katmanı için `intercepts pointer events` bildirdi. En alta kaydırma sonucu değiştirmedi. **Sadece Zorunlu** seçildikten sonra her iki kontrolde hit testi geçti; “Giriş” bağlantısı `next` değerini koruyarak giriş sayfasına ulaştı. Kayıt düğmesine gönderim yapılmadı. 320×568 `/login` ekranında da “Kayıt” bağlantısının merkezi şeridin altında kaldı (y=468–508, şerit y=445).
- **Kod:** `app/(auth)/register/page.tsx:26–48` (tam ekran yüksekliğine sıkıştırılan kayıt kabuğu); `components/legal/cookie-consent-banner.tsx:29–33` (sabit `bottom-0`, `z-50`).
- **Etkisi / öneri:** Ürünün ilk müşteri kazanım yolunda form görülebiliyor ama birincil eylem çerez tercihi yapılana kadar dokunulamıyor. Şeridin gerçek yüksekliği kadar alan ayır veya bu ekranlarda şeridi akışa al. Başarı ölçütü: iki mobil boyutta, tercih yapılmadan önce de tüm birincil kontroller kaydırılabilir ve hedefe dokunulabilir olsun.

## 3. Önemli İyileştirmeler (P1)

### P1-01 — JS devre dışıyken hassas formların doğal gönderim yöntemi GET

- **Kanıt:** JS kapalı Playwright bağlamında `/login`, `/register` ve `/iletisim` üzerindeki formlarda `getAttribute('method') === null`, `getAttribute('action') === null`, DOM `form.method === "get"` ve gönderme düğmesi etkin. Kimlik formlarında adlandırılmış `email` ve `password` kontrolleri; iletişim formunda `email` ve `message` var. Hiçbir forma veri girilmedi veya gönderilmedi; gerçek bir veri sızıntısı gözlenmedi.
- **Kod:** `components/auth/login-form.tsx:46,97,133`, `components/auth/register-form.tsx:100,191,219`, `components/public/support-contact-form.tsx:53–75,112–123`. JS işleyicileri varsayılan davranışı kesiyor; HTML tek başına güvenli bir gönderim davranışı tanımlamıyor. Şifre yenileme ve unuttum formlarında da HTML yöntemi yok (`components/auth/reset-password-form.tsx:125–135`, `components/auth/forgot-password-form.tsx:58–69`).
- **Etkisi / öneri:** JS işleyicisi çalışmadığında hassas alanlar URL sorgusuna düşebilir. Hassas formlar yalnız güvenli POST hedefiyle gönderilebilmeli veya JS hazır değilken gönderim açık olmamalı ve anlaşılır bir alternatif sunulmalı. URL'ye hassas alan yazılmadığını yerel/izole testte doğrula.

### P1-02 — “Ürünümü Satışa Hazırla” başlangıçta ilgisiz bir araç açıyor

- **Kanıt:** Ana sayfadaki bu kart ile fiyatlandırmadaki “Ürün açıklaması oluştur” CTA'sı `/tezgah` adresine gidiyor. Oturumsuz `/tezgah` açılışında `Web Site Analizi`, `Site adresi` ve `Analizi Başlat` geliyor. Buna karşılık canlı `/tezgah?tool=ecommerce` doğrudan `E-Ticaret Ürün Kartı` ve `Çıktı` başlıklarını açıyor.
- **Kod:** `lib/copy/sen-voice/public.ts:38,188–195`, `lib/pricing/public-vitrine.ts:300–312`, `app/(public)/fiyatlandirma/page.tsx:855–860`, `app/tezgah/page.tsx:20–36`.
- **Etkisi / öneri:** Ürün metni niyetiyle gelen kişi araç seçimini tekrarlamak zorunda. Ürün açıklaması vadeden bağlantıları mevcut niyet parametresine bağla; genel “Tezgâh” menü bağlantısı genel kalabilir.

### P1-03 — Ücretli Pro akışında bölüm başlığı sabit menünün arkasına kayıyor

- **Kanıt:** 390×844'te `/fiyatlandirma` → “Misafir Pro ödeme formunu gör” → `#guest-checkout-heading` çalıştı, fakat hedef başlık y=0, üst menünün alt sınırı y=64. Açıklama ve ikinci “Kayıt Olmadan Hemen Pro'ya Geç” düğmesi DOM'da mevcut; bölüm kayıp değil. Aynı testte Commerce ve Hibe hedefleri menünün altında y=96'da açıldı.
- **Kod:** `app/(public)/fiyatlandirma/page.tsx:855–878` (hedef H3'te scroll payı yok); karşılaştırma `app/(public)/e-ticaret/page.tsx:299–305`; sabit menü `components/public/public-top-bar.tsx:49–54`.
- **Etkisi / öneri:** Ödeme niyetiyle gelen kullanıcı bölümün bağlamına değil ara içeriğe düşüyor; CTA “formu gör” diyor, bir sonraki ekranda formu açmak için ikinci CTA var. Sabit başlık payını ekle ve ilk CTA'yı gerçek sonraki adımla eşleştir. Ödeme veya ödeme başlatma çağrısı yapılmadı.



### Modül uyumu ve ilk müşteri yolu

| Yüzey | Canlı gözlem / sonuç | Kaynak |
| --- | --- | --- |
| Hero ve ürün teklifi | Satıcıya tek panelde sipariş, stok ve komisyon/kargo/indirim sonrası kâr gösterimi vaat ediyor. Ana CTA “30 gün denemeyi incele”; sonraki aylık ücret, ₺1 kart doğrulaması ve VKN/TCKN şartı CTA'nın yanında. Gerçek kanal entegrasyonu ve tahsilat doğrulanmadı. | `app/(public)/page.tsx:237–300`, `lib/copy/sen-voice/public.ts:47–95` |
| Üst menü ve footer | Ortak üst menü: E-Ticaret, YetkinHibe, Tezgâh, Fiyatlandırma, Kariyer, Kurumsal, Rehber. Mobil menü açıldı ve aynı 7 ürünü gösterdi. Footer, Rehber/Fiyatlandırma/Kurumsal'ı tekrarlar, ayrıca yasal metinleri, destek ve açık araçları sunar; denenen linklerde rota kopukluğu yok. | `app/(public)/layout.tsx:17–25`, `components/public/public-top-bar.tsx:36–73`, `components/legal/legal-site-footer.tsx:23–66` |
| Keşif, özellik, ücretsiz ilk değer | “Ne yapmak istiyorsun?” niyet kartları, 3 adımlı değer zinciri, 4 ürün kartı, Hibe ön taraması, açık hesaplayıcılar ve SSS. Ürün açıklaması yolundaki somut istisna P1-02. “Taramayı aç” `/hibe#home-grant` hedefini doğru açtı. | `app/(public)/page.tsx:304–367,368–441,442–526,528–561` |
| Fiyat ve kayıt | Hero → `/e-ticaret#eticaret-planlar` → “Hesap aç ve devam et” → `/register?next=%2Fpanel%2Fe-ticaret%3Fplan%3Dstarter`. Fiyatlandırmada üç Commerce kartının `?plan=starter/growth/scale` değerleri farklı; Büyüme kartı seçimi korudu. Kayıt ve giriş arasındaki bağlantı da seçimi korudu. Hesap açılması denemeyi kendiliğinden başlatmıyor; satın alım, e-posta doğrulaması ve iptal işlemi denenmedi. | `app/(public)/e-ticaret/page.tsx:105–111,299–354`, `lib/pricing/public-vitrine.ts:262–271`, `app/(auth)/register/page.tsx:22–24,45–48` |
| Güven, referans, pilot | Ödeme/PayTR, kartın saklanmadığı, e-Arşiv ve kayıt gerektirmeyen kimi araçlara dair açıklamalar görünüyor. Ana sayfa pilot CTA'sı `/iletisim?konu=pilot` adresine ulaştı; konu, mesaj taslağı ve mağaza alanları geldi. WhatsApp kısaltması 302 ile WhatsApp'a yöneldi; mesaj gönderilmedi. Görülen güven kanıtı ağırlıkla ürün koşulları ve destek taahhüdü; bağımsız müşteri referansı veya sonuç iddiası doğrulanmadı. | `app/(public)/page.tsx:301–303,528–531`, `components/pricing/pilot-banner.tsx:20–70`, `lib/copy/pilot-program.ts:15–42`, `app/(public)/iletisim/page.tsx:34–70` |
| Kurumsal ve kariyer | `/kurumsal` satış sayfası; kokpit bağlantısı `/login?next=%2Fkurumsal%2Filanlar` ile giriş istiyor, kamu talep formu ayrı kalıyor. `/career/vitrin` ve `/ilan` örneklemde açıkça boş durum gösterdi; 404 değil ve sitemap dışı. | `app/(public)/kurumsal/page.tsx:91–108,173–190`, `app/(public)/career/vitrin/page.tsx:49–55`, `app/(public)/ilan/page.tsx:14–26`, `app/sitemap.ts:62–79` |

**İlk 5 saniye (uzman incelemesi, kullanıcı çalışması değil).** İlk yükleme görüntüsünde 390×844'te H1 y=104, deneme düğmesi y=429; 1440×900'de y=104 ve y=141. “Ne satıyor?” ve “Kime?” sorularını H1 ve yanındaki dört pazaryeri örneği; “Ne kazandırır?” sorusunu gerçek kâr ve tek panel; “Şimdi ne yapmalıyım?” sorusunu tek baskın deneme CTA'sı yanıtlıyor. Satış odaklı hiyerarşi doğru. Mobil ilk ekranda kâr hesaplayıcı gibi kartsız bir çıkış yolu görünür değil; aşağıdaki görev/araç kartlarında. İlk ziyaretçi için deneme koşullarının VKN/TCKN kısaltmasıyla ve sıkıştırılmış fiyat satırıyla aktarılması okumayı ağırlaştırıyor.

## 4. Cilalama ve Dünya Standardı Önerileri (P2)

- **Terim ve marka dili:** `/e-ticaret` H1'ındaki “stok, kanal ve kâr beyni”, `/tezgah` içindeki “Mobil Vitrin (PWA)” ve ana sayfadaki “VKN/TCKN” iş odaklı kısa Türkçe açıklamalarla desteklenebilir. “Kariyer”, “YetkinCV” ve “Kariyer Kartı” aynı yolculukta farklı ekran adları; menü, ürün kartı ve vize sayfasında ilişkiyi açıklamak keşfi kolaylaştırır. İngilizce marka adları tek başına dil kusuru değil. Kanıt: canlı `/`, `/e-ticaret`, `/tezgah`, `/career`, `/vize`; `lib/copy/sen-voice/public.ts:74–95`, `lib/copy/seo.ts:161–173`.
- **Tekrar ve güven:** 1440×900 ilk ekranda hero koşullarının hemen altında güven, pazaryeri ve pilot özetleri; “İlk 30 gün ücretsiz” ve “Tek tıkla iptal” tekrar görünüyor. Dönüşüm kanıtı yok; önce şartları tek görünür kaynağa indirip geri kazanılan alanda izinli, doğrulanabilir bir panel örneği veya kartsız aracı dene. Konum kanıtı: 1440×900 ilk ekran, hero kartı y≈101, güven metinleri y≈445, pilot kart metinleri y≈775; `app/(public)/page.tsx:253–303`.
- **Sosyal kartlar:** 61 sitemap URL'sinin tamamında aynı `/opengraph-image` var. Mevcut kart 200 ve kırık değil. Commerce, Hibe ve YetkinCV için farklı paylaşım görselleri içerik beklentisini daha iyi karşılar. 200 dönen, robots ile kapalı fakat `noindex` etiketi olmayan kamu `/dashboard` için indeksleme niyetini ayrıca belirginleştir; arama sonucunda göründüğü iddia edilmiyor. Kanıt: `app/opengraph-image.tsx:1–16`, `lib/copy/seo.ts:537–590`, `lib/copy/seo.ts:393–404`, `app/dashboard/page.tsx:21–26`.
- **Bütçe:** İlk ekrandaki CSS ve hidrasyon JS'ini modül bazında profille. Ana sayfada en büyük iki JS parçası sırasıyla 74,6 ve 45,0 kB sıkıştırılmış; fiyatlandırma sayfası 16 JS parçası yüklüyor. Hibe widget'ı kodda `dynamic` olsa da ana sayfanın ilk navigasyonunda kaynak bütçesi ölçülmeli; salt chunk adından bir bağımlılığın gereksiz olduğu sonucu çıkarılamaz. CSS/JS ölçümleri Ek C'de. Kanıt: `app/(public)/page.tsx:31–46,528–532`.
- **Beklenen konsol gürültüsü:** Doğrudan ve oturumsuz `/sifre-yenile` bir `GET /api/auth/session` → 401 üretti; parola kurtarma bağlantısı ile giriş denenmedi. Bu anonim kontrol uygulama çökmesi değil. İzlemede beklenen 401'i JS hatalarından ayır. Kanıt: `components/auth/reset-password-form.tsx:33–51`.

## 5. Kanıt Ekleri

### Ek A — Yerel kod ve kalite kapıları

Windows, Node `v26.10.0`, npm `11.19.1`; `package.json:119–120` asgari Node `20.19.0`. Yerel süreçler canlı dağıtımın yerine geçmez. Yasaklı klasörler/kimlik dosyaları manuel denetim kapsamına alınmadı.

| Kontrol | Ortam / çıkış | Kanıt |
| --- | --- | --- |
| `next build` (Next 16.4.5 / Turbopack) | İzole kaynak kopyası / 0 | `Compiled successfully in 9.8s`; TypeScript 16,4 sn; `Generating static pages (227/227)`; rota tablosu ve proxy çıktı. 7 adet `ops.rate_limit.store_not_shared` bilgilendirmesi (`lib/kernel/security/rate-limit-runtime.ts:111`); bu izole ortamda paylaşımlı store yok, canlı store'un durumunu kanıtlamaz. |
| `eslint . --format json` (`npm run lint` ile aynı ESLint girişi) | İzole kaynak kopyası / 0 | 2.722 dosya; 0 hata, 0 uyarı, 0 mesaj. Kopya, izinli kaynak ve küçük statik dosyalarla sınırlı. |
| `tsc --noEmit --incremental false -p tsconfig.json` | Çalışma ağacı / 0 | 0 tanı; diske incremental tip çıktısı yazdırılmadı. Native istemci alt komutu ayrıca çalıştırılmadı. |
| `node --max-old-space-size=4096 ./node_modules/vitest/vitest.mjs run` | Çalışma ağacı / 0 | 504 dosya, 3.298 test geçti, 410 sn. Stderr: 20 adet `ECONNREFUSED 127.0.0.1:3000`; yerel dev sunucu çalışmıyordu, suite'i başarısız kılmadı. PG, tarayıcı E2E ve donmuş suite bu sayıların dışında (`vitest.config.ts:33–70`). |
| `tsx scripts/verify-api-auth.ts --check` | Çalışma ağacı / 0 | `OK — 227 route`: 140 session, 37 public, 11 closed, 2 cron, 25 admin, 12 webhook. Haritayı yazmayan kontrol (`scripts/verify-api-auth.ts:109–129`). |

İzole build'in ilk denemesinde Turbopack, dışa bakan Windows junction üzerinden `Could not find the Next.js package` dedi. Bağımlılıklar izole kopyaya alınarak bu ortam sorunu giderildi. Ardından Prisma istemcisi yalnız kopyada üretildi; env'siz sayfa verisi aşaması `DATABASE_URL tanımlı değil` ile durunca (`lib/kernel/db.ts:553`), uzak veya canlı veri tabanı yerine bağlanılamaz loopback adresiyle derleme tamamlandı. Bunlar üretimde teyit edilmiş hatalar değil. Vitest'in kendi setup'ında `ACADEMY_MEDIA_READ` için mevcutsa yerel dosyadan bayrak okuyan otomatik yardımcı var (`tests/setup/academy-json-disk.ts:6–27`); denetim bu dosyadan değer çıkarmadı veya raporlamadı. Son çalışma ağacı kontrolü rapor yazılmadan önce temizdi.

Tam `npm run build`, ürün dosyası yazan üreticiler (`scripts/generate-rail-v1-dron-types.ts:169–172`, `scripts/write-production-seal-manifest.ts:20,68`), yerel ortam dosyasını okuyan readiness adımı ve toplu medya kapsamı içeriyor (`package.json:11,115`, `scripts/ops-runtime-readiness.ts:26–27`, `scripts/verify-public-size.ts:30–45`). Yazmama/okumama kuralı nedeniyle bu sarmalayıcı ve üreticili `npm run typecheck` çalışma ağacında çalıştırılmadı; bağımsız Next ve TypeScript kontrollerinin kapsamı tabloda belirtilmiştir.

### Ek B — Canlı tarama, kapsama sınırları ve güvenlik

- **Rotalar ve yöntem:** Edge/Chromium **159.0.4402.78** + Playwright, taze oturumsuz bağlamlar. Kaynakta 69 `app/**/page.tsx` deseni (49 statik, 20 parametreli). Sitemap'teki 61 URL, 49 statik desen, seçili redirect/410 alias'ları ve DOM'dan keşfedilen linkler tekilleştirilerek 1440×900'de **131 giriş URL'si** gezildi. 19 ana URL ayrıca 390×844 ve 768×1024'te kontrol edildi: **169 tarama ziyareti**. Akış tıklamaları, 320/1024 kenar kontrolleri ve performans oturumları bu sayıya dahil değil.
- **HTTP/varlıklar:** İlk taramada 118 nihai 200, 11 beklenen nihai 410, 2 ardışık gezinmede DOM okuması kesildi. Son ikisinin tekrarında `/tezgah/sitelerim` apex girişine, `/junior/checkout` Junior girişine ulaştı (ikisi de nihai 200). İncelenen dahili bağlantılarda 404/5xx, 410'a götüren canlı link veya bulunamayan fragment kimliği saptanmadı. Gözlenen görselde `alt` vardı; ziyaret sırasında başarısız resim/font isteği veya yakalanmamış JS istisnası yoktu. Ana sayfada 320/390/768/1024/1440 genişlikleri ve örneklem rotalarında belge yatay taşması yok; sabit katman kusurları P0-01/P1-03.
- **Ağ/konsol ayrımı:** 166 tarama ziyaretinde `POST /cdn-cgi/rum` denetimin GET/HEAD/OPTIONS kuralıyla kasıtlı engellendi (`ERR_BLOCKED_BY_CLIENT.Inspector`); ürün hatası değil. İlk taramada 11 adet 410 belge konsol hatası ve `/sifre-yenile` 401 görüldü; iki gezinme iptali yukarıdaki tekrar ile ayrıştırıldı. İstek bloklamasız 13 performans oturumunda konsol uyarısı/hatası veya ağ başarısızlığı kaydedilmedi.
- **Kapsam dışı:** 227 `app/api/**/route.ts` işleyicisinin hepsi canlıda çağrılmadı. Kaynak auth haritası ve örnek kamu formu işleyicileri incelendi. Oturum arkası içerik, ödeme dönüşü, OAuth/e-posta teslimi, harici kayıtlar, pazaryeri entegrasyonu ve geçerli kimlik/veri gerektiren dinamik sayfalar uçtan uca doğrulanmadı. Keşfedilmeyen/cohort'a özel URL'ler hakkında “hatasız” sonucu çıkarılamaz. Junior alt alan adında yalnız yönlendirme ve görünen altı bağlantının HTTP durumu kontrol edildi; ayrı site denetimi değil.
- **Harici bağlantılar:** Canlı taramada 7 farklı harici HTTP hedefi: WhatsApp 302; Junior yasal/kayıt/şifre sayfaları 200, alt alan ana sayfası 1 yönlendirmeyle 200. Gözlenen `_blank` bağlantılarda `noopener noreferrer` mevcut. Kod örneği `components/legal/secure-payment-marks.tsx:46–47`. E-posta ve WhatsApp teslimi doğrulanmadı.

| Başlık / kontrol | Canlı gözlem ve kaynak |
| --- | --- |
| HTTPS / HSTS | `http://yetkin.ai/` → 308 HTTPS; `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`. Bu başlık, preload listesi üyeliğinin kanıtı değildir. `lib/kernel/security/edge-security-headers.ts:12`, `lib/kernel/security/edge-guard.ts:431`. |
| CSP | `/` GET/HEAD: `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, nonce + `strict-dynamic`, `upgrade-insecure-requests`. CSS için `unsafe-inline` var; bunu JS istisnası diye okumamak gerekir. `proxy.ts:121,494`, `app/layout.tsx:71–79`. |
| Çerçeve / MIME / referrer | `/`: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. `/fiyatlandirma` ve `/kasa/donus`: bilinçli `SAMEORIGIN` istisnası (`next.config.ts:302–310`, `lib/kernel/security/edge-security-headers.ts:90–105`). |
| Formlar ve API | Destek, kurumsal lead ve kamu lead kaynaklarında IP limiti, alan doğrulama, honeypot; kamu lead'de ayrıca pazarlama onayı/sürüm kontrolü. Kariyer iletişiminde IP limiti ve istemci verisi doğrulaması. `app/api/support/contact/route.ts:33–105`, `app/api/lead/route.ts:29–106`, `app/api/public-lead/route.ts:40–111`, `app/api/career/contact/route.ts:23–72`, `proxy.ts:417–433`. Konfigürasyon: destek/kariyer 8, kurumsal/kamu lead 5 istek/10 dk (`lib/kernel/security/http-rate-limit.ts:42,94–96,122`). Canlı sayaç tetiklenmedi; bu rakamlar kaynak ayarı, ölçülmüş üretim davranışı değil. |
| Anahtar ve debug | 2.908 izinli, takip edilen kaynak/config dosyası ve 216 doğrudan `"use client"` dosyasında yüksek kesinlikli özel anahtar, sunucu belirteci ve `service_role` imza desenleri tarandı; eşleşme yok. Ayrıca `/`, `/e-ticaret`, `/fiyatlandirma`, `/login`, `/register` için 5 HTML + 24 farklı same-origin JS cevabı incelendi; eşleşme yok. `NEXT_PUBLIC_SUPABASE_ANON_KEY` gibi istemciye açık isimler tek başına gizli anahtar değildir (`lib/kernel/auth/supabase-browser.ts:30–46`). Auth Google debug çağrıları üretim dışında (`components/auth/google-continue-button.tsx:18–30`). Taranmayan parçalar, dağıtım sırları, yerel `.env` veya geçmiş hakkında sonuç yok; hiçbir değer rapora alınmadı. |

### Ek C — Performans ölçümleri ve önbellek

Taze Edge bağlamı, gerçek ağ, CPU/ağ yapay kısıtlaması yok, DPR 1. Navigation/Resource Timing ve PerformanceObserver kullanıldı; gezinme başlatıldıktan yaklaşık 5 saniye sonra ölçüldü. Ana sayfada mobil ve masaüstü **3** örneğin medyanı, tablet ve diğer sayfalarda **1** örnek. TTFB = `navigation.responseStart` (istemci perspektifi). Transfer `transferSize` dahil ilk pencere; JS/CSS `encodedBodySize` (sıkıştırılmış gövde). kB = 1.000 bayt. Tarayıcının zamanlama erişimi olmayan üçüncü taraflar transfere olduğundan az yansıyabilir.

| Rota | Pencere | n | TTFB ms | LCP ms | CLS | Transfer kB | JS kB / dosya | CSS kB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 390×844 | 3 | 194 | 860 | 0 | 293,8 | 224,5 / 14 | 34,8 |
| `/` | 768×1024 | 1 | 200 | 840 | 0 | 295,2 | 224,5 / 14 | 34,8 |
| `/` | 1440×900 | 3 | 191 | 904 | 0 | 299,1 | 224,5 / 14 | 34,8 |
| `/e-ticaret` | 390×844 | 1 | 231 | 972 | 0 | 281,0 | 209,4 / 13 | 34,8 |
| `/e-ticaret` | 1440×900 | 1 | 231 | 844 | 0 | 281,0 | 209,4 / 13 | 34,8 |
| `/fiyatlandirma` | 390×844 | 1 | 206 | 880 | 0 | 311,4 | 238,8 / 16 | 34,8 |
| `/fiyatlandirma` | 1440×900 | 1 | 213 | 932 | 0 | 313,8 | 238,8 / 16 | 34,8 |
| `/login` | 1440×900 | 1 | 179 | 616 | 0 | 421,3 | 357,4 / 19 | 34,8 |
| `/register` | 1440×900 | 1 | 171 | 532 | 0 | 356,1 | 297,2 / 17 | 34,8 |

- Ana sayfa LCP mobil `1.412 / 860 / 840 ms`; masaüstü `840 / 904 / 984 ms`. LCP öğesi mobilde değer önerisi paragrafı, tablet/masaüstünde H1; büyük görsel LCP'yi sürüklemiyor. İlk kaynak listesinde web fontu indirilmedi (`app/globals.css:15–29`, `next.config.ts:64–73`). DOM/yükleme örneklemi dışındaki medya hakkında sonuç çıkarılmadı.
- **INP/FID:** Saha INP ve eski FID ölçülmedi. Tek mobil oturumda menüyü açıp kapatan iki etkileşimde Event Timing `click` süresi **104 ms / 24 ms**; bu değerler saha INP, p75 veya yük altı garantisi değil.
- **CSS / cache:** Ortak `43tebaxos122u.css` render-blocking, **34,8 kB** sıkıştırılmış / **259,8 kB** açılmış. Ana sayfa 14 JS parçası **224,5 kB** sıkıştırılmış / **707,8 kB** açılmış. Örnek JS ve CSS CDN cevabı `200`, Brotli, `public, max-age=31536000, immutable`, `CF-Cache-Status: HIT`. HTML `private, no-cache, no-store`; nonce/çerez nedeniyle bilinçli tasarım (`app/layout.tsx:71–99`). Bu örneklerde JS/CSS önbellek eksiği yok; HTML için nonce davranışı korunmadan cache açılmamalı.
- `/opengraph-image` 200 PNG (`max-age=0, must-revalidate`), `/sitemap.xml` 200 XML (aynı cache yönergesi), `/robots.txt` 200 text (`max-age=14400, must-revalidate`). Lighthouse/CrUX saha puanı ve npm paketlerine chunk atfı yapılmadı.

### Ek D — SEO envanteri ve canlı rota haritası

`/robots.txt` canlıda Cloudflare'ın AI tarayıcı yönergeleri ve uygulamanın genel `Allow`/özel `Disallow` kurallarını birlikte dönüyor; `Sitemap: https://yetkin.ai/sitemap.xml` bildiriliyor. `app/robots.ts:27–39`, `lib/copy/seo.ts:345–366,393–430`, `app/sitemap.ts:82–117` bu politikanın kaynak karşılığı. Sitemap'teki 61 sayfanın tümünde `lang=tr`, dolu sayfa başlığı ve tek description, self-canonical, OG ve Twitter temel alanları, tek H1 ve görünür başlık sıralamasında seviye atlaması olmaması doğrulandı. Sitemap title/description tekrarları yok (uzunluklar sırasıyla 21–62 ve 59–155 karakter). JSON-LD parse edildi: ortak `Organization`/`WebSite`, 45 rehber/sözlük detayında `Article`/`BreadcrumbList`, ürün sayfalarında `Product` düğümleri. Parse kontrolü zengin sonuç uygunluğu veya indeks garantisi değildir. Kamu yasal ve auth sonuçlarındaki `noindex` durumları kırık meta olarak sayılmadı.

**Sayfa bazında 200 ve doğrudan açılan URL'ler.** D: description karakter sayısı. OG: title/description/url/image/locale; TW: card/title/description/image; sayı mevcut tekil alan sayısı. `H1/atlama` görünür başlık düzeni. `img/eksik` DOM'daki `<img>` ve `alt` özniteliği olmayanlar. `—` işaretli robots değeri meta etiketinin bulunmadığını belirtir; robots.txt kuralları ayrıdır. Kanonikler apex üzerindeki path olarak gösterilir.

| URL | Sitemap | Title | D | Kanonik | OG/TW | Robots | H1/atlama | img/eksik |
| --- | --- | --- | ---: | --- | ---: | --- | ---: | ---: |
| `/` | Evet | Pazaryeri siparişini ve kârını tek panelden yönet. · yetkin.ai | 131 | `/` | 5/4 | index, follow | 1/0 | 1/0 |
| `/career` | Evet | YetkinCV — kariyer, doğrulanmış rozet, ilanlar · yetkin.ai | 108 | `/career` | 5/4 | — | 1/0 | 0/0 |
| `/career/vitrin` | — | YetkinCV Onaylı Yetenek Vitrini · yetkin.ai | 100 | `/career/vitrin` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/dashboard` | — | yetkin.ai | 85 | — | 4/4 | — | 1/0 | 0/0 |
| `/e-ticaret` | Evet | E-Ticaret — stok, kanal ve kâr beyni · yetkin.ai | 122 | `/e-ticaret` | 5/4 | — | 1/0 | 0/0 |
| `/fiyatlandirma` | Evet | Fiyatlar — ücretsiz tezgâh ve uzmanlık paketleri · yetkin.ai | 139 | `/fiyatlandirma` | 5/4 | — | 1/0 | 0/0 |
| `/hakkimizda` | Evet | Hakkımızda — iş yükünü azaltan AI araçları · yetkin.ai | 142 | `/hakkimizda` | 5/4 | — | 1/0 | 0/0 |
| `/hibe` | Evet | YetkinHibe — KOBİ hibe uygunluğu, proje dosyası · yetkin.ai | 144 | `/hibe` | 5/4 | index, follow | 1/0 | 0/0 |
| `/ilan` | — | Açık iş ilanları — YetkinCV ile eleme · yetkin.ai | 97 | `/ilan` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/iletisim` | Evet | İletişim — destek, kurumsal başvuru ve KVKK · yetkin.ai | 132 | `/iletisim` | 5/4 | — | 1/0 | 0/0 |
| `/kargo-desi-hesaplama` | Evet | Kargo desi hesaplama, kayıt gerekmez · yetkin.ai | 104 | `/kargo-desi-hesaplama` | 5/4 | index, follow | 1/0 | 0/0 |
| `/kasa` | — | Güvenli ödeme · yetkin.ai | 126 | `/kasa` | 4/3 | noindex, nofollow | 1/0 | 0/0 |
| `/kasa/donus` | — | Güvenli ödeme · yetkin.ai | 69 | `/kasa/donus` | 4/3 | noindex, nofollow | 1/0 | 0/0 |
| `/kurumsal` | Evet | Kurumsal İK Eleme — ilan ve YetkinCV testi · yetkin.ai | 123 | `/kurumsal` | 5/4 | — | 1/0 | 0/0 |
| `/legal` | — | Yasal metinler — KVKK, mesafeli satış, kullanım · yetkin.ai | 114 | `/legal` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/legal/cerez` | — | Çerez Politikası · yetkin.ai | 248 | `/legal/cerez` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/legal/gizlilik` | — | Gizlilik Politikası ve KVKK Aydınlatma Metni · yetkin.ai | 267 | `/legal/gizlilik` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/legal/iade` | — | İptal ve İade Koşulları · yetkin.ai | 901 | `/legal/iade` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/legal/junior-veli` | — | Yetkin Junior Veli Aydınlatma Metni · yetkin.ai | 153 | `/legal/junior-veli` | 5/4 | noindex, nofollow | 1/0 | 0/0 |
| `/legal/kullanim` | — | Platform Kullanım Şartları & Sorumluluk Sınırları · yetkin.ai | 540 | `/legal/kullanim` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/legal/mesafeli-satis` | — | Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi · yetkin.ai | 896 | `/legal/mesafeli-satis` | 5/4 | noindex, follow | 1/0 | 0/0 |
| `/login` | — | Giriş · yetkin.ai | 43 | `/login` | 4/3 | noindex, follow | 1/0 | 0/0 |
| `/pazaryeri-kar-hesaplama` | Evet | Pazaryeri kâr hesaplama, kayıt gerekmez · yetkin.ai | 155 | `/pazaryeri-kar-hesaplama` | 5/4 | index, follow | 1/0 | 0/0 |
| `/register` | — | Kayıt · yetkin.ai | 62 | `/register` | 4/3 | noindex, follow | 1/0 | 0/0 |
| `/rehber` | Evet | İş Akışı ve Kurulum Merkezi — adım adım şema · yetkin.ai | 155 | `/rehber` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/dijital-dukkan` | Evet | Dijital dükkân sayfası rehberi · yetkin.ai | 94 | `/rehber/dijital-dukkan` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/e-ticaret-seo` | Evet | E-ticaret SEO rehberi · yetkin.ai | 108 | `/rehber/e-ticaret-seo` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/excel-yapay-zeka` | Evet | Excel'de yapay zekâ rehberi · yetkin.ai | 96 | `/rehber/excel-yapay-zeka` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/freelancer-teklif` | Evet | Freelancer teklif hazırlama rehberi · yetkin.ai | 112 | `/rehber/freelancer-teklif` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/google-reklam-metni` | Evet | Google reklam metni rehberi · yetkin.ai | 100 | `/rehber/google-reklam-metni` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/hepsiburada-urun-karti` | Evet | Hepsiburada ürün kartı rehberi · yetkin.ai | 107 | `/rehber/hepsiburada-urun-karti` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/hibe-proje-dosyasi` | Evet | Hibe proje dosyası rehberi · yetkin.ai | 96 | `/rehber/hibe-proje-dosyasi` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/instagram-reklam-metni` | Evet | Instagram reklam metni rehberi · yetkin.ai | 105 | `/rehber/instagram-reklam-metni` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/kobi-whatsapp-chatbot` | Evet | KOBİ’ler için WhatsApp chatbot kurulumu · yetkin.ai | 107 | `/rehber/kobi-whatsapp-chatbot` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/kosgeb-is-plani` | Evet | KOSGEB iş planı hazırlama rehberi · yetkin.ai | 104 | `/rehber/kosgeb-is-plani` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/musteri-hizmetleri-botu` | Evet | Müşteri hizmetleri botu rehberi · yetkin.ai | 88 | `/rehber/musteri-hizmetleri-botu` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/prompt-yazma` | Evet | Prompt yazma rehberi · yetkin.ai | 76 | `/rehber/prompt-yazma` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/sosyal-medya-icerik-plani` | Evet | Sosyal medya içerik planı rehberi · yetkin.ai | 111 | `/rehber/sosyal-medya-icerik-plani` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/trendyol-urun-aciklamasi` | Evet | Trendyol ürün açıklaması optimizasyonu · yetkin.ai | 111 | `/rehber/trendyol-urun-aciklamasi` | 5/4 | index, follow | 1/0 | 0/0 |
| `/rehber/web-sitesi-tetkik` | Evet | Web Site Analizi rehberi · yetkin.ai | 107 | `/rehber/web-sitesi-tetkik` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sanal-pos-komisyon-hesaplama` | Evet | Sanal POS komisyon hesaplama, kayıt gerekmez · yetkin.ai | 124 | `/sanal-pos-komisyon-hesaplama` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sifre-yenile` | — | Şifre Yenile · yetkin.ai | 69 | `/sifre-yenile` | 4/3 | noindex, follow | 1/0 | 0/0 |
| `/sifremi-unuttum` | — | Şifremi Unuttum · yetkin.ai | 71 | `/sifremi-unuttum` | 4/3 | noindex, follow | 1/0 | 0/0 |
| `/sozluk` | Evet | Akıllı iş araçları ve dijital ticaret sözlüğü · yetkin.ai | 103 | `/sozluk` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/adam-ay` | Evet | Adam-ay nedir? · yetkin.ai | 121 | `/sozluk/adam-ay` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/api-anahtarlari` | Evet | API Anahtarları nedir? · yetkin.ai | 138 | `/sozluk/api-anahtarlari` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/baraj` | Evet | Baraj nedir? · yetkin.ai | 64 | `/sozluk/baraj` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/cirak-karnesi` | Evet | Çırak Karnesi nedir? · yetkin.ai | 81 | `/sozluk/cirak-karnesi` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/deneme-tezgahi` | Evet | Deneme Tezgâhı nedir? · yetkin.ai | 99 | `/sozluk/deneme-tezgahi` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/dijital-pasaport` | Evet | Dijital Pasaport nedir? · yetkin.ai | 105 | `/sozluk/dijital-pasaport` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/durak` | Evet | Durak nedir? · yetkin.ai | 92 | `/sozluk/durak` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/guvenlik-siginagi` | Evet | Güvenlik Sığınağı nedir? · yetkin.ai | 79 | `/sozluk/guvenlik-siginagi` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/iki-adimli-dogrulama` | Evet | İki Adımlı Doğrulama nedir? · yetkin.ai | 95 | `/sozluk/iki-adimli-dogrulama` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/kanit-yolu` | Evet | Kanıt yolu nedir? · yetkin.ai | 90 | `/sozluk/kanit-yolu` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/kimlik-dogrulama` | Evet | Kimlik Doğrulama nedir? · yetkin.ai | 71 | `/sozluk/kimlik-dogrulama` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/kobigel` | Evet | KOBİGEL nedir? · yetkin.ai | 80 | `/sozluk/kobigel` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/kosgeb` | Evet | KOSGEB nedir? · yetkin.ai | 123 | `/sozluk/kosgeb` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/liyakat` | Evet | Liyakat nedir? · yetkin.ai | 80 | `/sozluk/liyakat` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/liyakat-karnesi` | Evet | Liyakat Karnesi nedir? · yetkin.ai | 59 | `/sozluk/liyakat-karnesi` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/liyakat-pasaportu` | Evet | Liyakat Pasaportu nedir? · yetkin.ai | 61 | `/sozluk/liyakat-pasaportu` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/muhur` | Evet | Belge nedir? · yetkin.ai | 150 | `/sozluk/muhur` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/one-cikarma` | Evet | Öne çıkarma nedir? · yetkin.ai | 110 | `/sozluk/one-cikarma` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/profil` | Evet | Profil nedir? · yetkin.ai | 83 | `/sozluk/profil` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/telif` | Evet | Telif nedir? · yetkin.ai | 135 | `/sozluk/telif` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/teydeb` | Evet | TEYDEB nedir? · yetkin.ai | 106 | `/sozluk/teydeb` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/tezgah` | Evet | Tezgâh nedir? · yetkin.ai | 100 | `/sozluk/tezgah` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/tubitak` | Evet | TÜBİTAK nedir? · yetkin.ai | 96 | `/sozluk/tubitak` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/turquality` | Evet | Turquality nedir? · yetkin.ai | 133 | `/sozluk/turquality` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/vitrin` | Evet | Vitrin nedir? · yetkin.ai | 106 | `/sozluk/vitrin` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/vize` | Evet | Doğrulanmış Rozet nedir? · yetkin.ai | 86 | `/sozluk/vize` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/vize-muhru` | Evet | Doğrulanmış Rozet Belgesi nedir? · yetkin.ai | 103 | `/sozluk/vize-muhru` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/xp` | Evet | XP nedir? · yetkin.ai | 90 | `/sozluk/xp` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/yayinlama-hakki` | Evet | Yayınlama ve Kullanım Hakkı nedir? · yetkin.ai | 110 | `/sozluk/yayinlama-hakki` | 5/4 | index, follow | 1/0 | 0/0 |
| `/sozluk/yetenek-radari` | Evet | Yetenek Radarı nedir? · yetkin.ai | 110 | `/sozluk/yetenek-radari` | 5/4 | index, follow | 1/0 | 0/0 |
| `/tetkik` | Evet | Web Site Analizi — SEO ve satış performansı · yetkin.ai | 106 | `/tetkik` | 5/4 | index, follow | 1/0 | 0/0 |
| `/tezgah` | Evet | Tezgâh — ürün kartı, teklif ve proje dosyası · yetkin.ai | 104 | `/tezgah` | 5/4 | index, follow | 1/0 | 0/0 |
| `/vize` | Evet | Kariyer Kartı — YetkinCV Onaylı Yetenek Rozeti · yetkin.ai | 137 | `/vize` | 5/4 | — | 1/0 | 0/0 |

**Yönlendirme / kapalı rota haritası.** İlk sütun taranan URL, ikinci sütun belge statüleri, üçüncü sütun nihai hedef (query olan satırlarda `next` hedefi URL-kodlu).

| Giriş | Belge HTTP zinciri | Nihai hedef / açıklama |
| --- | --- | --- |
| `/admin/b2b` | 307 → 200 | `/login` |
| `/admin/catalog` | 307 → 200 | `/login?next=%2Fadmin%2Fcatalog` |
| `/admin/curriculum-revisions` | 307 → 200 | `/login` |
| `/admin/leads` | 307 → 200 | `/login` |
| `/admin/ops` | 307 → 200 | `/login` |
| `/admin/outreach` | 307 → 200 | `/login` |
| `/admin` | 307 → 200 | `/login?next=%2Fadmin%2Fcatalog` |
| `/admin/social` | 307 → 200 | `/login` |
| `/admin/support` | 307 → 200 | `/login` |
| `/cuzdan` | 307 → 200 | `/login?next=%2Fcuzdan` |
| `/kurumsal/ilanlar` | 307 → 200 | `/login?next=%2Fkurumsal%2Filanlar` |
| `/magazam` | 307 → 200 | `/login?next=%2Fpanel%2Fe-ticaret` |
| `/magazam/yeni` | 307 → 200 | `/login?next=%2Fmagazam%2Fyeni` |
| `/panel/e-ticaret` | 307 → 200 | `/login?next=%2Fpanel%2Fe-ticaret` |
| `/panel/hibe` | 307 → 200 | `/login?next=%2Fpanel%2Fhibe` |
| `/pasaport` | 307 → 200 | `/login?next=%2Fpasaport` |
| `/profil` | 307 → 200 | `/login?next=%2Fprofil` |
| `/freelancer/new` | 410 | `/freelancer/new` (kapalı yüzey) |
| `/freelancer` | 410 | `/freelancer` (kapalı yüzey) |
| `/junior/checkout` | 308 → 200 → 200 | `https://junior.yetkin.ai/login?next=%2Fjunior` (son hedef ayrı gezinmede doğrulandı) |
| `/junior` | 308 → 200 → 200 | `https://junior.yetkin.ai/login?next=%2Fjunior` |
| `/tezgah/sitelerim` | 200 → 200 | `/login?next=%2Ftezgah%2Fsitelerim` (son hedef ayrı gezinmede doğrulandı) |
| `/giris` | 308 → 200 | `/login` |
| `/kayit` | 308 → 200 | `/register` |
| `/uzmanlar` | 308 → 200 | `/career/vitrin` |
| `/pricing` | 308 → 200 | `/fiyatlandirma` |
| `/vize/portal` | 308 → 200 | `/vize` |
| `/legal/gizlilik-politikasi` | 308 → 200 | `/legal/gizlilik` |
| `/legal/kvkk` | 308 → 200 | `/legal/gizlilik` |
| `/legal/cerez-politikasi` | 308 → 200 | `/legal/cerez` |
| `/legal/iade-sartlari` | 308 → 200 | `/legal/iade` |
| `/legal/kullanim-kosullari` | 308 → 200 | `/legal/kullanim` |
| `/legal/kullanim-sartlari` | 308 → 200 | `/legal/kullanim` |
| `/legal/kullanici-sozlesmesi` | 308 → 200 | `/legal/kullanim` |
| `/legal/mesafeli-satis-sozlesmesi` | 308 → 200 | `/legal/mesafeli-satis` |
| `/en/legal/mesafeli-satis-sozlesmesi` | 301 → 200 | `/legal/mesafeli-satis` |
| `/en/legal/cerez-politikasi` | 301 → 200 | `/legal/cerez` |
| `/en/legal/gizlilik-politikasi` | 301 → 200 | `/legal/gizlilik` |
| `/en/fiyatlandirma` | 301 → 200 | `/fiyatlandirma` |
| `/verify` | 301 → 200 | `/vize` |
| `/p` | 301 → 200 | `/vize` |
| `/ogren` | 410 | `/ogren` (kapalı yüzey) |
| `/studio` | 410 | `/studio` (kapalı yüzey) |
| `/devlabs` | 410 | `/devlabs` (kapalı yüzey) |
| `/yetkinilan` | 410 | `/yetkinilan` (kapalı yüzey) |
| `/yetkinx` | 410 | `/yetkinx` (kapalı yüzey) |
| `/corporate` | 410 | `/corporate` (kapalı yüzey) |
| `/market` | 410 | `/market` (kapalı yüzey) |
| `/social` | 410 | `/social` (kapalı yüzey) |
| `/academy` | 410 | `/academy` (kapalı yüzey) |
| `/profile` | 307 → 200 | `/login?next=%2Fprofil` |
| `/passport` | 307 → 200 | `/login?next=%2Fpasaport` |
| `/genel-bakis` | 307 → 200 | `/dashboard` |
| `/kariyer` | 308 → 200 | `/career` |

**Kaynakta parametreli 20 sayfa deseni.** Sitemap üzerinden bulunan sözlük/rehber/yasal örnekleri üst tabloda; özel token, kimlik, mağaza, ders, iş ve oturum gerektiren örnekler tahmin edilerek denenmedi. Desenin kaynakta yer alması canlıya açık olduğu anlamına gelmez.

- `app/(hosted)/v/[slug]/page.tsx`
- `app/(kernel)/magazam/[storeId]/kanallar/page.tsx`
- `app/(kernel)/magazam/[storeId]/kurulum/page.tsx`
- `app/(kernel)/magazam/[storeId]/lisans/page.tsx`
- `app/(kernel)/magazam/[storeId]/page.tsx`
- `app/(kernel)/magazam/[storeId]/stok/page.tsx`
- `app/(kernel)/magazam/[storeId]/urunler/[productId]/page.tsx`
- `app/(kernel)/magazam/[storeId]/urunler/page.tsx`
- `app/(public)/claim/[token]/page.tsx`
- `app/(public)/ilan/[slug]/aday/[token]/page.tsx`
- `app/(public)/ilan/[slug]/page.tsx`
- `app/(public)/legal/[slug]/page.tsx`
- `app/(public)/magaza/[slug]/page.tsx`
- `app/(public)/rehber/[slug]/page.tsx`
- `app/(public)/sozluk/[terim]/page.tsx`
- `app/(public)/tetkik/[hash]/page.tsx`
- `app/(public)/vize/[id]/page.tsx`
- `app/freelancer/contracts/[id]/page.tsx`
- `app/freelancer/jobs/[id]/page.tsx`
- `app/junior/ders/[lessonKey]/page.tsx`
