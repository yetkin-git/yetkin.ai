# yetkin.ai — Faz 1 Tedavi Raporu

**Tarih:** 27 Aralık 2026 · **Kapsam:** Yalnızca P0-01, P1-01, P1-02 ve P1-03 · **Doğrulama ortamı:** yerel Next.js geliştirme sunucusu `http://127.0.0.1:3100`

## 1. Özet

| Bulgu | Durum | Uygulanan tedavi |
| --- | --- | --- |
| P0-01 — Mobil ilk ziyarette çerez şeridinin kayıt/giriş kontrollerini kapatması | **Çözüldü** | Çerez şeridi `fixed` katman olmaktan çıkarılıp belge akışında yer kaplayan `sticky bottom-0` şeride dönüştürüldü. Böylece şerit görünürken sayfa sonuna kendi yüksekliği kadar kaydırma payı ekleniyor. |
| P1-01 — JS kapalıyken hassas formların GET riski | **Çözüldü** | Beş forma `method="post"` eklendi. Gönderim düğmeleri ilk HTML'de pasif başlayıp yalnızca hidrasyon sonrası etkinleşiyor. JS kapalı kullanıcıya destek e-postası içeren görünür bir uyarı sunuluyor; streaming yüzünden formun gizli kaldığı sayfalarda yükleme kabuğunda `<noscript>` alternatifi görünüyor. |
| P1-02 — Ürün açıklaması CTA'larının genel Tezgâh'a gitmesi | **Çözüldü** | “Ürünümü Satışa Hazırla” kartı `/tezgah?tool=ecommerce` hedefine bağlandı. Fiyatlandırmadaki “Ürün açıklaması oluştur” bağlantısı zaten bu ortak kopya sabitini kullandığı için aynı hedefe doğrulandı. Genel üst menüdeki Tezgâh bağlantısı `/tezgah` olarak bırakıldı. |
| P1-03 — Fiyatlandırma misafir Pro çapasının sabit menü altında kalması ve belirsiz CTA | **Çözüldü** | `#guest-checkout-heading` başlığına `scroll-mt-24` eklendi. İlk CTA metni “Kayıt olmadan Pro ödeme adımına geç” olarak netleştirildi. |

Kapsam dışı P2 önerilerine, ödeme akışına, canlı veriye ve ilgisiz mimariye dokunulmadı.

## 2. Değişen Dosyalar

| Dosya | Müdahale |
| --- | --- |
| `components/legal/cookie-consent-banner.tsx` | Şerit konumlandırması `fixed inset-x-0 bottom-0` yerine `sticky bottom-0` yapıldı; bileşenin geri kalanı ve seçim davranışı korunarak şeridin belge akışında yükseklik payı oluşturması sağlandı. |
| `components/auth/login-form.tsx` | `method="post"`, hidrasyon öncesi pasif submit ve JS gereksinim uyarısı eklendi. |
| `components/auth/register-form.tsx` | Aynı güvenli form davranışı uygulandı; mevcut doğrulama, yeniden doğrulama e-postası ve `next` koruma mantığı değiştirilmedi. |
| `components/public/support-contact-form.tsx` | Aynı güvenli form davranışı uygulandı; mevcut alanlar, honeypot ve API gönderimi korunmuştur. |
| `components/auth/reset-password-form.tsx` | Form HTML'i `POST` ve hidrasyon kapısı taşıyacak şekilde güncellendi; JS yoksa mevcut davranış gereği şifre formu hiç basılmıyor. |
| `components/auth/forgot-password-form.tsx` | `POST`, hidrasyon öncesi pasif submit ve destek alternatifi eklendi. |
| `components/ui/use-js-ready.ts` | İstemci hidrasyonu tamamlandığını güvenli biçimde bildiren küçük ortak hook eklendi. |
| `components/ui/js-required-form-notice.tsx` | JS kapalı kullanıcıya bilgilerin URL'ye yazılmayacağını ve destek e-postası alternatifini açıklayan ortak uyarı bileşeni eklendi. |
| `app/(auth)/loading.tsx` | Auth sayfaları Next.js streaming nedeniyle JS kapalıyken gizli segmentte kalırsa görünür `<noscript>` form alternatifi eklendi. |
| `app/loading.tsx` | `/iletisim` gibi kök streaming kabuğuna düşen sayfalar için aynı `<noscript>` alternatifi eklendi. |
| `lib/copy/sen-voice/public.ts` | “Ürünümü Satışa Hazırla” kartı `PRODUCT_DESCRIPTION_HREF` (`/tezgah?tool=ecommerce`) değerine bağlandı. |
| `app/(public)/fiyatlandirma/page.tsx` | Misafir Pro başlığına `scroll-mt-24` eklendi; üst CTA metni “Kayıt olmadan Pro ödeme adımına geç” yapıldı. |
| `tests/e2e/faz1-tedavi.spec.ts` | P0 hit-testleri, JS-kapalı form güvenliği, normal hidrasyon akışı, ürün CTA hedefi ve çapa ölçümlerini kapsayan 11 tarayıcı testi eklendi. |
| `tests/ui/treatment-surface.test.ts` | Bu tedavilerin geri dönüşünü engelleyen statik yüzey mühürleri eklendi. |
| `tests/ui/public-home-cta-surface.test.ts`, `tests/ui/home-products-surface.test.ts`, `tests/tezgah/surface.test.ts` | Ürün hazırlama kartının yeni doğrudan araç hedefini bekleyecek şekilde güncellendi; genel `/tezgah` merkez bağlantısının korunduğu mühür de doğrulandı. |

`lib/pricing/public-vitrine.ts` dosyasında değişiklik gerekmedi; ilgili fiyatlandırma CTA'sı zaten ortak `productDescriptionHref` sabitinden besleniyordu.

## 3. Doğrulama Kanıtları

### P0-01 — mobil çerez hit-testleri

Ölçümler çerez tercihi olmayan taze bağlamda alındı. Her iki sayfada ek kaydırma mesafesi `123px` ölçüldü; kontroller en alta kaydırıldıktan sonra `document.elementFromPoint()` çerez diyaloğunu değil gerçek kontrolü döndürdü.

| Pencere | Kontrol | Hit sonucu | Merkez `(x,y)` | `scrollY` | Çerez diyaloğu mu? |
| --- | --- | --- | ---: | ---: | --- |
| 390×844 | “Hesap oluştur” | `BUTTON` / “Hesap oluştur” | `(195, 617.3)` | 123 | Hayır |
| 390×844 | “Giriş” | `A` / “Giriş” | `(195, 686.3)` | 123 | Hayır |
| 390×844 | `/login` içinde “Kayıt” | `A` / “Kayıt” | `(195, 550.3)` | 123 | Hayır |
| 320×568 | “Hesap oluştur” | `BUTTON` / “Hesap oluştur” | `(160, 344)` | 123 | Hayır |
| 320×568 | “Giriş” | `A` / “Giriş” | `(160, 413)` | 123 | Hayır |
| 320×568 | `/login` içinde “Kayıt” | `A` / “Kayıt” | `(160, 365)` | 123 | Hayır |

“Giriş” tıklaması iki boyutta da `http://127.0.0.1:3100/login?next=%2Fpanel%2Fe-ticaret` adresine ulaştı; `next=%2Fpanel%2Fe-ticaret` korundu.

### P1-01 — JS kapalı form güvenliği

JS kapalı Playwright bağlamında her formun DOM durumu ölçüldü. Gönderim düğmesi pasif olduğu ayrıca doğrulandıktan sonra, en kötü durum senaryosu olarak doğal `form.submit()` zorlandı ve URL sorgusu denetlendi.

| Sayfa | `form.method` | Submit pasif | Formda uyarı | Görünür uyarı/alternatif | URL'ye sızan alan | Son `search` |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | `post` | Evet | Evet | Evet | `[]` | `""` |
| `/register` | `post` | Evet | Evet | Evet | `[]` | `""` |
| `/iletisim` | `post` | Evet | Evet | Evet | `[]` | `""` |
| `/sifremi-unuttum` | `post` | Evet | Evet | Evet | `[]` | `""` |

Ek olarak `/sifre-yenile` JS kapalı bağlamda şifre formu basmadı (`form` sayısı 0). JS açık normal akışta login formu hidrasyon sonrası etkinleşti, uyarı kaldırıldı ve boş gönderimde yerel doğrulama mesajı korunarak sayfa `/login` üzerinde kaldı.

### P1-02 — ürün açıklaması CTA hedefi

- Ana sayfadaki “Ürünümü Satışa Hazırla” kartının bağlantısı `/tezgah?tool=ecommerce` ölçüldü.
- Bu bağlantıya tıklandığında tarayıcı `/tezgah?tool=ecommerce` adresine gitti ve kompakt araç etiketi **“E-Ticaret Ürün Kartı”** oldu.
- `/fiyatlandirma` içindeki “Ürün açıklaması oluştur” bağlantısı da aynı adrese gitti ve aynı araç etiketi doğrulandı.
- Statik yüzey testleri genel Tezgâh merkez bağlantısının `/tezgah` kaldığını mühürledi.

### P1-03 — misafir Pro çapa ölçümü

| Pencere | `#guest-checkout-heading` üst konumu | Alt konumu | 64px üst menü payı |
| --- | ---: | ---: | --- |
| 390×844 | 96px | 120px | Geçti (`96 >= 64`) |
| 1440×900 | 95.5px | 119.5px | Geçti (`95.5 >= 64`) |

### Otomatik kontrol çıktıları

| Kontrol | Sonuç |
| --- | --- |
| `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test tests/e2e/faz1-tedavi.spec.ts --project=kapi` | **11/11 geçti** (son koşu 27,7 sn) |
| `npx eslint` — değişen üretim ve test dosyaları | **0 hata / 0 uyarı**, çıkış kodu 0 |
| `npx tsc --noEmit` | **0 tanı**, çıkış kodu 0 |
| `npx vitest run` | **504 test dosyası ve 3302 test geçti**, 0 başarısız (353,63 sn) |
| `npm run verify:api-auth -- --check` | **OK — 227 route**: 140 session, 37 public, 11 closed, 2 cron, 25 admin, 12 webhook; sapma yok |

## 4. Kalan Risk / Notlar

- Tarayıcı kanıtları yerel geliştirme sunucusunda alındı. Canlı dağıtım sonrası aynı iki mobil boyutta çerez hit-testi, `/tezgah?tool=ecommerce` açılışı ve misafir Pro çapa ölçümü üretim alanında tekrarlanmalı.
- JS kapalı senaryoda Next.js streaming, kimi dinamik sayfalarda asıl formu gizli segmentte bırakabiliyor. Güvenlik tarafında form `POST` ve submit pasif; kullanıcı tarafında görünür `<noscript>` destek alternatifi var. Ancak bu, JS'siz tam etkileşimli form desteği anlamına gelmez; bilinçli sınır olarak bırakıldı.
- `action` yazılmadığı için doğal yedek gönderim aynı sayfaya `POST` olur; normal ürün akışı hâlâ hidrasyon sonrası mevcut API/fetch davranışıdır. Bu yedek yalnızca hassas alanların sorgu dizesine düşmesini engellemek içindir.
- `sticky bottom-0` modern tarayıcılarda doğrulandı; canlı öncesi özellikle iOS Safari gerçek cihazda alt şerit ve kaydırma davranışının gözle kontrol edilmesi önerilir.
