# yetkin.ai — Canlı Smoke Test Raporu

**Tarih:** 27 Aralık 2026  
**Ölçüm aralığı:** 19:19–19:32 UTC (22:19–22:32 TSİ)  
**Hedef:** `https://yetkin.ai/`  
**Kapsam:** Faz 1 + Faz 2 + Faz 3 final doğrulaması  
**Sonuç:** **BAŞARISIZ — canlı doğrulama geçilemedi.** Sağlık kontrolleri yeşil; ancak Faz 1, Faz 2 ve Faz 3 tedavi davranışları canlı yüzeyde görünmüyor. Bulgu kümesi, tedavi paketinin canlı dağıtımda bulunmadığı veya eski bir dağıtım/önbelleğin servis edildiği yönünde. Kök dağıtım nedeni bu smoke kapsamında değiştirilmeden/araştırılmadan bırakıldı.

## 0. Yöntem ve yazma sınırı

- Yalnızca HTTP GET ve Playwright Chromium ile salt-okuma sayfa gezileri yapıldı.
- Hesap açılmadı, giriş yapılmadı, ödeme başlatılmadı, gerçek form gönderimi yapılmadı.
- JS kapalı form kontrolünde doğal `form.submit()` **çalıştırılmadı**; yalnız DOM durumu (`method`, submit pasifliği, uyarı) ölçüldü.
- `/tetkik` için istenen kontrollü senaryoda `/api/tezgah/tetkik/publish` isteği tarayıcı ağ katmanında durdurulup yerel 402 yanıtı döndürüldü; istek canlı sunucuya yazma olarak ulaşmadı.
- Tezgâh kota duvarı için `/api/tezgah/quota?tool=tetkik` yanıtı kontrollü `remaining: 0` olarak yerel döndürüldü.
- GA/GTM istekleri ve diğer tüm non-GET istekler engellendi. Gözlenen tek engellenen non-GET kaynağı Cloudflare RUM telemetrisi (`/cdn-cgi/rum`) idi; uygulama verisi yazılmadı.
- Kâr ve desi hesaplayıcılarında kullanılan yapay değerler istemci içi hesaplamadır; canlı API/veri yazımı yapılmadı.

## 1. Yönetici özeti

| Alan | Durum | Kısa kanıt |
|---|---|---|
| Sağlık ve kamu sayfaları | **Geçti** | `/api/health/live` 200, `ok=true`, `service=yetkin-rail`, `probe=liveness`; `/`, `/e-ticaret`, `/hibe`, `/career`, `/fiyatlandirma`, `/vize` hep 200. |
| Faz 1 — mobil çerez ve form güvenliği | **Kaldı** | Çerez diyaloğu 390×844 ve 320×568'de register/login kontrollerinin üstünde; ek kaydırma payı `0`. JS kapalı register/login formu `method=get`, submit aktif, JS uyarısı yok. |
| Faz 2 — ilk ekran ve planlar | **Kaldı** | “30 gün denemeyi incele” var; “Kartsız kâr hesapla” CTA'sı yok. Plan kartlarında “Seçili plan” rozeti yok. `next` planı koruyor fakat doğrudan çapa `scrollY=0`'da kalıyor. |
| Faz 2 — araç köprüleri | **Kaldı** | Hepsiburada `market` query'si Tezgâh'a taşınmıyor; Tezgâh seçimi `trendyol` kalıyor. Desi bağlantısında `cargo` yok. Kontrollü 402'de `/tezgah?tool=tetkik` bağlantısı yok. Misafir duvarında Pro teklifi görünüyor. |
| Faz 3 — terminoloji, OG ve dashboard | **Kaldı** | `/e-ticaret` H1 eski metin. Dört ürün sayfası genel kök OG görselini kullanıyor; ürün bazlı OG rotaları 404 veya login yönlendirmesi. `robots.txt` hâlâ `/dashboard` ve `/genel-bakis` disallow içeriyor; `/dashboard` noindex başlığı/meta basmıyor. |

## 2. Sağlık ve erişim

| Yol | HTTP | Ek ölçüm |
|---|---:|---|
| `/api/health/live` | 200 | `ok=true`, `service=yetkin-rail`, `probe=liveness` |
| `/` | 200 | HTML |
| `/e-ticaret` | 200 | HTML |
| `/hibe` | 200 | HTML |
| `/career` | 200 | HTML |
| `/fiyatlandirma` | 200 | HTML |
| `/vize` | 200 | HTML |

**Değerlendirme:** Bu madde geçti.

## 3. Faz 1 — mobil çerez ve form güvenliği

### 3.1 Çerezsiz oturumda `elementFromPoint()` hit testi

Ölçüm, çerez tercihi olmayan taze bağlamda `/register?next=%2Fpanel%2Fe-ticaret` ve `/login?next=%2Fpanel%2Fe-ticaret` üzerinde yapıldı.

| Viewport | Ek kaydırma payı | “Hesap oluştur” hit | “Giriş” hit | `/login` içinde “Kayıt” hit | `next` durumu |
|---|---:|---|---|---|---|
| 390×844 | `0px` | **Çerez diyaloğu** (`P`, `aria-label=Çerez tercihi`) | **Çerez diyaloğu** (`DIV`, `aria-label=Çerez tercihi`) | Kontrol hit'i açık, fakat href `/register` | Register → login `next` korunuyor; login → register `next` **yok** |
| 320×568 | `0px` | **Çerez diyaloğu** (`SPAN`, `aria-label=Çerez tercihi`) | **Çerez diyaloğu** (`DIV`, `aria-label=Çerez tercihi`) | **Çerez diyaloğu** (`P`, `aria-label=Çerez tercihi`) | Register → login `next` korunuyor; login → register `next` **yok** |

Tedavide beklenen davranış, çerez şeridinin belge akışında yaklaşık `123px` ek kaydırma payı üretmesi ve hit testlerin gerçek kontrolleri döndürmesiydi. Canlıda `document.documentElement.scrollHeight - window.innerHeight` iki boyutta da `0` ölçüldü; bu eski sabit/üstte binen davranışla uyumludur.

### 3.2 JS kapalı form durumu

| Sayfa | Form sayısı | `form.method` | Submit pasif mi? | JS uyarısı var mı? | Sonuç |
|---|---:|---|---|---|---|
| `/register?next=%2Fpanel%2Fe-ticaret` | 1 | `get` | Hayır (`disabled=false`) | Yok | **Kaldı** |
| `/login` | 1 | `get` | Hayır (`disabled=false`) | Yok | **Kaldı** |

Not: Canlı yazma sınırı nedeniyle form gönderimi zorlanmadı. DOM'da `method=get` ve submit'in aktif olması, Faz 1'de beklenen pasif POST davranışının canlıda bulunmadığını kanıtlamak için yeterlidir.

**Değerlendirme:** Faz 1 canlıda doğrulanamadı.

## 4. Faz 2 — ilk ekran, plan sürekliliği ve çapa

### 4.1 Ana sayfa ilk ekran CTA'ları

| Viewport | “30 gün denemeyi incele” | “Kartsız kâr hesapla” |
|---|---|---|
| 390×844 | Görünür; `/e-ticaret#eticaret-planlar`; hit testi gerçek bağlantıyı buluyor | **Bulunamadı** |
| 1440×900 | Görünür; `/e-ticaret#eticaret-planlar`; hit testi gerçek bağlantıyı buluyor | **Bulunamadı** |

Canlı HTML'de `Kartsız kâr hesapla` metni yok. `/pazaryeri-kar-hesaplama` bağlantısı sayfada eski/küçük “Kayıt olmadan hemen dene: Ücretsiz Pazaryeri Kâr Hesaplama” ve kart bağlantılarıyla bulunuyor; Faz 2'nin istediği büyük ikincil hero CTA'sı değil.

### 4.2 Plan seçimi ve `next` korunumu

| Plan | Kart | “Seçili plan” rozeti | CTA metni | Register `next` | Login `next` |
|---|---|---:|---|---|---|
| `starter` | Görünür | 0 / toplam 0 | “Hesap aç ve devam et” | `/panel/e-ticaret?plan=starter` | `/panel/e-ticaret?plan=starter` |
| `growth` | Görünür | 0 / toplam 0 | “Hesap aç ve devam et” | `/panel/e-ticaret?plan=growth` | `/panel/e-ticaret?plan=growth` |
| `scale` | Görünür | 0 / toplam 0 | “Hesap aç ve devam et” | `/panel/e-ticaret?plan=scale` | `/panel/e-ticaret?plan=scale` |

Kısmi geçen nokta: `next` query değeri üç planda register ve login bağlantılarında korunuyor.  
Kalan nokta: seçili kart rozeti/vurgusu ve plan adlı CTA canlıda yok; bu nedenle madde bütün olarak geçmedi.

### 4.3 Doğrudan `/e-ticaret#eticaret-planlar` açılışı

| Viewport | `scrollY` | Başlık top | Başlık bottom | Hash | Sonuç |
|---|---:|---:|---:|---|---|
| 390×844 | `0` | `4547.5` | `4603.5` | `#eticaret-planlar` | **Başlık viewport dışında** |
| 1440×900 | `0` | `2307` | `2335` | `#eticaret-planlar` | **Başlık viewport dışında** |

Beklenen 64px üst menü payıyla görünür alana inme davranışı canlıda yok.

**Değerlendirme:** Faz 2 ilk ekran/plan maddesi canlıda doğrulanamadı.

## 5. Faz 2 — araç köprüleri ve tetkik kota yolu

### 5.1 Hepsiburada kâr → Tezgâh

Yapay istemci içi örnek: Hepsiburada, “Çelik termos”, satış 500, maliyet 250, kargo 45.

- Sonuç sonrası “Tezgâh’ta tam kartı üret” bağlantısı oluştu.
- Bağlantı `/tezgah?tool=ecommerce&productName=...` biçimindeydi; **`market=hepsiburada` içermiyordu**.
- Hedefte URL `market` parametresi: `null`.
- Tezgâh `select[name="market"]` değeri: `trendyol`.

**Sonuç:** Kaldı. Pazaryeri seçimi korunmuyor.

### 5.2 Desi → kâr hesaplayıcı

Yapay istemci içi örnek: 30×20×10 cm, 0 kg.

- “Pazaryeri kâr hesaplama” bağlantısı: `/pazaryeri-kar-hesaplama`.
- `cargo` query parametresi: `null`.
- Hedefte “Kargo / desi gideri” ilk değeri: boş.
- Alan sonradan `80` yazılarak düzenlenebildi; ancak taşınan tutar olmadığı için aktarım başarısız.

**Sonuç:** Kaldı. Kargo tutarı `cargo=...` ile taşınmıyor.

### 5.3 Kontrollü `/tetkik` 402 kota uyarısı

Kontrollü 402 yanıtı canlıya gönderilmeden tarayıcı ağ katmanında verildi.

- Hata metni göründü: “Bu alan adı için ücretsiz analiz hakkı doldu.”
- Canlı DOM'da hata düz `<p role="alert">` olarak basıldı.
- `[data-public-tetkik-error]` yapısı yoktu.
- “Tezgâh’ta krediyle devam et” bağlantısı yoktu; dolayısıyla `/tezgah?tool=tetkik` köprüsü doğrulanamadı.

**Sonuç:** Kaldı.

### 5.4 Kontrollü Tezgâh `remaining=0` misafir duvarı

Kontrollü kota yanıtı `remaining: 0`, `guest: true` ile verildi.

- “Ücretsiz kayıt ol” bağlantısı görünüyor.
- Aynı duvar içinde **görünür** düğme: “Kayıt Olmadan Hemen Pro'ya Geç”.
- Ölçülen düğme kutusu yaklaşık `234.6×40px`, `y=641.5`; gizli metin artefaktı değil, gerçek görünür kontrol.

İlk otomatik sayım “Kayıt Olmadan Hemen Pro” exact metnini apostrof ekli gerçek metinle eşleştirmediği için bu senaryoyu hatalı biçimde geçti olarak işaretledi; doğrudan görünürlük incelemesiyle düzeltildi. Nihai karar: **Kaldı.**

**Değerlendirme:** Faz 2 araç köprüleri ve kota yolu canlıda doğrulanamadı.

## 6. Faz 3 — terminoloji, OG/Twitter ve dashboard indeks hijyeni

### 6.1 `/e-ticaret` H1

| Beklenen | Canlı |
|---|---|
| `E-Ticaret — sipariş, stok ve kâr yönetimi` | `E-Ticaret — stok, kanal ve kâr beyni` |

**Sonuç:** Kaldı.

### 6.2 OG/Twitter meta ve görsel kontrolleri

Dört sayfada `og:image` ve `twitter:image` meta değeri aynı genel kök kartı: `https://yetkin.ai/opengraph-image`.

| Sayfa | Meta `og:image` / `twitter:image` | Meta ölçüsü | Referans edilen görsel | Ürün bazlı doğrudan rota |
|---|---|---|---|---|
| `/e-ticaret` | `/opengraph-image` | 1200×630 | 200, PNG, 1200×630, 59.358 bayt | `/e-ticaret/opengraph-image` ve `/twitter-image` → **404 HTML** |
| `/hibe` | `/opengraph-image` | 1200×630 | 200, PNG, 1200×630, 59.358 bayt | `/hibe/opengraph-image` ve `/twitter-image` → **404 HTML** |
| `/career` | `/opengraph-image` | 1200×630 | 200, PNG, 1200×630, 59.358 bayt | `/career/opengraph-image` ve `/twitter-image` → **307 → `/login?next=...`** |
| `/fiyatlandirma` | `/opengraph-image` | 1200×630 | 200, PNG, 1200×630, 59.358 bayt | `/fiyatlandirma/opengraph-image` ve `/twitter-image` → **404 HTML** |

Teknik not: Referans edilen genel kök görseli HTTP 200 PNG ve gerçekten 1200×630. Ancak Faz 3'ün ürün bazlı kart tedavisi canlı meta'larda yok ve ürün bazlı rotalar doğrudan da sağlıklı servis edilmiyor. `/career` metadata rotaları ayrıca oturum duvarına yönlendiriliyor.

**Sonuç:** Kaldı.

### 6.3 `robots.txt` ve `/dashboard`

Canlı `robots.txt` içinde:

```text
149: Disallow: /dashboard
164: Disallow: /genel-bakis
```

`/dashboard` yanıtı:

| Ölçüm | Canlı değer |
|---|---|
| HTTP | 200 |
| `X-Robots-Tag` | **yok** |
| `<meta name="robots">` | **yok** |

Beklenen `X-Robots-Tag: noindex, nofollow` ve `<meta name="robots" content="noindex, nofollow">` sinyalleri görülmedi. Ayrıca robots disallow çifti kaldırılmamış durumda; bu, Faz 3'te çözülmesi istenen “bot noindex'i okuyamaz” çelişkisini koruyor.

**Sonuç:** Kaldı.

## 7. Nihai karar

**Canlı smoke test geçmedi.** Yalnızca sağlık/erişim maddesi yeşil. Faz 1, Faz 2 ve Faz 3'ün ana kabul davranışları canlıda eski yüzeyle uyumlu görünüyor.

Önerilen sonraki adım kod değişikliği değil dağıtım doğrulamasıdır: tedavi commit'lerini içeren build'in production'a çıktığı, CDN/edge önbelleğinin yenilendiği ve doğru ortamın servis edildiği doğrulanmalı; ardından bu rapordaki salt-okuma smoke aynen tekrarlanmalıdır.
