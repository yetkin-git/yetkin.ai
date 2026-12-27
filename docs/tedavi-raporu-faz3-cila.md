# yetkin.ai — Faz 3 Cilalama Tedavi Raporu

**Tarih:** 27 Aralık 2026  
**Kapsam:** Yalnız Faz 3 P2 maddeleri: ürün dili/terminoloji, ürün bazlı Open Graph/Twitter kartları, `/dashboard` indeks hijyeni ve eski `faz1-nav.spec.ts` beklentileri.  
**Yerel doğrulama:** `http://127.0.0.1:3000`  
**Korunan sınırlar:** URL yapısı ve kanonikler değiştirilmedi; fiyatlar, PayTR/ödeme altyapısı, API güvenliği, oturum ve yetki davranışı değiştirilmedi. Oturumsuz `/dashboard` isteğinin HTTP 200 dönüp kamu paneli basması bilinçli davranış olarak korundu.

## 1. Özet

| P2 maddesi | Durum | Uygulanan tedavi |
| --- | --- | --- |
| Marka ve terminoloji netleştirme | Tamamlandı | `/e-ticaret` SEO başlığı ve sayfa H1'i `E-Ticaret — sipariş, stok ve kâr yönetimi` oldu. H1 doğrudan `PAGE_SEO.eTicaret.title` kullandığı için `app/(public)/e-ticaret/page.tsx` dosyasına ayrıca dokunulmadı. `Mobil Vitrin (PWA) Oluşturucu` etiketi `Telefona Eklenebilen Vitrin` olarak sadeleşti; PWA/manifest teknik ayrıntısı alt açıklamaya ve yayınlama rehberine alındı. Misafir ürün kartı aktarım CTA'sı `Hesap aç, kartı aktar` oldu. YetkinCV → doğrulanmış rozet → Kariyer Kartı → `/vize` doğrulama bağı ana sayfa, kariyer, dashboard ve SEM/SSS metinlerinde tek çizgiye çekildi. |
| Ürün bazlı OG/Twitter görselleri | Tamamlandı | Kök `/opengraph-image` korundu. `/e-ticaret`, `/hibe`, `/career` ve `/fiyatlandirma` için ortak tasarım dilini paylaşan, ürün vurgu rengi ve iş çıktısı çipleri olan 1200×630 `ImageResponse` kartları eklendi. Her ürün için `opengraph-image.tsx` ve yeniden-export eden `twitter-image.tsx` rotası var. `og:image` ve `twitter:image` aynı ürün kartının doğru ürün URL'sini veriyor; `og:image:width=1200`, `og:image:height=630` basılıyor. |
| `/dashboard` indeksleme politikası | Tamamlandı | `robots.txt` içinden `/dashboard` ve `/genel-bakis` engelleri kaldırıldı; böylece bot noindex sinyalini okuyabilir. Sayfa metadata'sı `robots: { index: false, follow: false }` basıyor. Kenar güvenlik başlıkları `/dashboard` ve alt yollarına `X-Robots-Tag: noindex, nofollow` ekliyor. Oturum/yetki kararları değişmedi. |
| Eski E2E beklentileri | Tamamlandı | `tests/e2e/faz1-nav.spec.ts` güncel ürün diliyle eşleşti: eski `Fiyatlar` etiketi yok, `/career` başlığı ve Kariyer Kartı açıklaması güncel, login/register `next` hedefleri güncel, strict-mode locator çakışmaları netleştirildi. Dosya son durumda 3/3 yeşil. |

## 2. Değişen Dosyalar

### Terminoloji ve ürün dili

- `lib/copy/seo.ts` — `/e-ticaret` başlığı somut işlev diline çekildi; ürün OG görsel yolları `PAGE_SEO` içine yazıldı; `/dashboard` robots politikası düzenlendi.
- `lib/copy/sen-voice/public.ts` — YetkinCV ürün kartı metni test → rozet → paylaşılabilir Kariyer Kartı ilişkisini açıkça kurdu. Faz 1/Faz 2'de gelen hero ve araç bağlantıları korundu.
- `lib/copy/sen-voice/career.ts` — Kariyer oda açıklaması, kamu panel lead'i, adım metinleri, doğrulama CTA'ları ve `/vize` açıklamaları YetkinCV/Kariyer Kartı hattında birleştirildi.
- `lib/copy/sen-voice/dashboard.ts` — Kamu dashboard panelindeki üçüncü kart `Kariyer Kartı doğrulaması` oldu ve `/vize` yoluna bağlandı.
- `lib/copy/sem-keywords.ts` — YetkinCV/vize SSS yanıtlarında Kariyer Kartı ve `/vize` ilişkisi netleştirildi.
- `lib/dronlar/kayit.ts` — Kariyer oda blurb'ü aynı terminolojiyle güncellendi.
- `lib/tezgah/mobil/copy.ts` — 8. istasyon etiketi `Telefona Eklenebilen Vitrin`; PWA/manifest notu açıklamaya taşındı.
- `lib/tezgah/catalog.ts` — Mobil vitrin katalog açıklaması iş sonucu önce olacak şekilde yazıldı; teknik PWA paketi indirme adımı olarak anlatılıyor.
- `lib/tezgah/mobil/render.ts` — Yayınlama rehberi başlığı ve açıklaması yeni terminolojiyle uyumlu.
- `lib/kernel/http/web-only-write-routes.ts` — Web-only rota tanımı aynı kullanıcı diliyle güncellendi.
- `app/api/tezgah/mobil/generate/route.ts` — İstasyon açıklama yorumu yeni terminolojiyle uyumlu.
- `components/tezgah/ecommerce-draft-transfer.tsx` — Misafir CTA'sı `Hesap aç, kartı aktar`; oturumlu kullanıcıdaki gerçek havuz aktarım etiketi ayrıldı.

### Open Graph / Twitter kartları

- `lib/ui/product-opengraph-image.tsx` — Ortak ürün kartı üretici; koyu zemin, marka işareti, ürün vurgu rengi, uzun Türkçe başlıklar için güvenli `maxWidth`/font ölçüsü ve iş çıktısı çipleri.
- `app/e-ticaret/opengraph-image.tsx`, `app/e-ticaret/twitter-image.tsx` — E-Ticaret/YetkinCommerce kartı.
- `app/hibe/opengraph-image.tsx`, `app/hibe/twitter-image.tsx` — YetkinHibe kartı.
- `app/career/opengraph-image.tsx`, `app/career/twitter-image.tsx` — YetkinCV/Kariyer Kartı kartı.
- `app/fiyatlandirma/opengraph-image.tsx`, `app/fiyatlandirma/twitter-image.tsx` — Planlar ve ücretler kartı.
- `lib/copy/seo.ts` — İlgili `PAGE_SEO` kayıtları ürün OG yollarına bağlandı; mevcut `pageMetadata()` 1200×630 ölçülerini üretilmiş OG rotalarına basıyor.

### `/dashboard` indeks hijyeni

- `app/dashboard/page.tsx` — Sayfa metadata'sına `title`, `description` ve `robots: { index: false, follow: false }` eklendi.
- `lib/kernel/security/edge-security-headers.ts` — `/dashboard` ve `/dashboard/*` için `X-Robots-Tag: noindex, nofollow` üretildi.
- `lib/kernel/security/edge-guard.ts` — Güvenlik başlığı yardımcıları dışa aktarıldı; `/career/opengraph-image` ve `/career/twitter-image` kamu metadata rotaları olarak tanındı.
- `lib/copy/seo.ts` — `/dashboard` `ROBOTS_DISALLOW_PATHS` dışına, `/genel-bakis` `ROBOTS_DISALLOW_AUTH_REDIRECTS` dışına alındı; gerekçe yorumu eklendi.

### Testler

- `tests/commerce/e-ticaret-vitrine-surface.test.ts` — Yeni E-Ticaret başlığı mühürlendi.
- `tests/commerce/ecommerce-bridge.test.ts` — Misafir `Hesap aç, kartı aktar` CTA'sı mühürlendi.
- `tests/tezgah/mobil-station.test.ts`, `tests/tezgah/surface.test.ts` — Yeni mobil vitrin adı ve teknik PWA notu mühürlendi.
- `tests/career/yetkincv-studio-tedavi.test.ts`, `tests/career/proof-portfolio-surface.test.ts`, `tests/career/action-plan.test.ts` — Kariyer Kartı doğrulama dili mühürlendi.
- `tests/copy/sen-axis-surface.test.ts`, `tests/kernel/constitution-surfaces.test.ts`, `tests/dashboard/citizen-surface.test.ts` — Oda blurb'leri ve dashboard kamu paneli güncellendi.
- `tests/copy/seo-surface.test.ts` — Ürün OG/Twitter dosya varlığı, metadata genişlik/yükseklik alanları ve `/dashboard` robots/noindex politikası mühürlendi.
- `tests/kernel/edge-guard.test.ts` — Career metadata rotalarının kamu kararı ve dashboard `X-Robots-Tag` başlığı mühürlendi.
- `tests/kernel/legal-launch-surface.test.ts` — `/dashboard` robots disallow listesinde olmama beklentisi mühürlendi.
- `tests/e2e/faz1-nav.spec.ts` — Güncel navigasyon, kariyer başlığı, auth `next` bağlantıları ve strict locator beklentileri güncellendi.

## 3. Doğrulama Kanıtları

### Ürün OG/Twitter HTTP tablosu

Yerel sunucuda doğrudan istenen metadata görsel rotaları:

| Rota | HTTP | Content-Type | Bayt |
| --- | ---: | --- | ---: |
| `/e-ticaret/opengraph-image` | 200 | `image/png` | 90.248 |
| `/e-ticaret/twitter-image` | 200 | `image/png` | 90.248 |
| `/hibe/opengraph-image` | 200 | `image/png` | 92.000 |
| `/hibe/twitter-image` | 200 | `image/png` | 92.000 |
| `/career/opengraph-image` | 200 | `image/png` | 94.659 |
| `/career/twitter-image` | 200 | `image/png` | 94.659 |
| `/fiyatlandirma/opengraph-image` | 200 | `image/png` | 93.990 |
| `/fiyatlandirma/twitter-image` | 200 | `image/png` | 93.990 |

Render edilen sayfa metadata'sı:

| Sayfa | Canonical | `og:image` / `twitter:image` | Ölçü |
| --- | --- | --- | --- |
| `/e-ticaret` | `https://yetkin.ai/e-ticaret` | `https://yetkin.ai/e-ticaret/opengraph-image` | 1200×630 |
| `/hibe` | `https://yetkin.ai/hibe` | `https://yetkin.ai/hibe/opengraph-image` | 1200×630 |
| `/career` | `https://yetkin.ai/career` | `https://yetkin.ai/career/opengraph-image` | 1200×630 |
| `/fiyatlandirma` | `https://yetkin.ai/fiyatlandirma` | `https://yetkin.ai/fiyatlandirma/opengraph-image` | 1200×630 |

Ayrıca dört kartın PNG çıktısı görsel olarak açılıp uzun Türkçe başlıkların kartta kesilmediği kontrol edildi. Kök `/opengraph-image` dosyası değiştirilmedi.

### `/dashboard` robots/meta çıktısı

```text
HTTP/1.1 200 OK
x-robots-tag: noindex, nofollow

<meta name="robots" content="noindex, nofollow"/>

robots.txt disallow kontrolü:
Disallow yok: /dashboard ve /genel-bakis
```

Bu politika bilinçli olarak `Disallow` + gizli `noindex` çelişkisini kaldırır: bot sayfayı tarayabilir, fakat hem HTML meta hem HTTP başlığı indekslemeyi ve takibi kapatır.

### Kontrol kapıları

| Kontrol | Sonuç |
| --- | --- |
| Değişen dosyalarda `npx eslint` | Geçti, çıktı yok. Son `faz1-nav.spec.ts` düzeltmesi sonrası dosya bazlı lint de geçti. |
| `npx tsc --noEmit` | Geçti, çıktı yok |
| `npx vitest run` | 505 dosya / 3310 test geçti; süre 308.11s |
| Odaklı terminoloji testleri | İlk odak turda 10 dosya / 63 test geçti; tam suite de yeşil |
| `npx playwright test tests/e2e/faz1-nav.spec.ts` | 3/3 geçti |
| `npx playwright test tests/e2e/faz1-nav.spec.ts tests/e2e/faz1-tedavi.spec.ts tests/e2e/faz2-ticari.spec.ts` | 25/25 geçti |
| `npm run verify:api-auth -- --check` | OK — 227 route: `session:140`, `public:37`, `closed:11`, `cron:2`, `admin:25`, `webhook:12`, `hybrid:0`, `internal:0` |
| `npm run verify:boundaries` | OK — kernel/dikey sınırı, UI yazma sınırı, oda duvarları ve web-only yazma sayımı geçti |

## 4. Canlıya Alma (Deploy) Öncesi Final Kontrol Listesi

Faz 1 + Faz 2 + Faz 3 tek seferde canlıya çıktığında şu kısa smoke sırası yeterli olmalı:

1. **Sağlık ve erişim:** `/api/health/live` 200; `/api/health` beklenen readiness durumunda. Ana sayfa, `/e-ticaret`, `/hibe`, `/career`, `/fiyatlandirma` ve `/vize` oturumsuz açılmalı.
2. **Faz 1 mobil kimlik akışı:** 320×568 ve 390×844 boyutlarında çerez şeridi register/login CTA'larını kapatmamalı. JS kapalıyken hassas formlar GET'e düşmemeli; JS açıkken hidrasyon sonrası login/register kullanılabilir kalmalı.
3. **Faz 2 ilk ekran:** Ana sayfada “30 gün denemeyi incele” ve “Kartsız kâr hesapla” iki viewport'ta tıklanabilir olmalı; koşul satırı canlıda doğru okunmalı.
4. **Faz 2 plan sürekliliği:** `/e-ticaret?plan=starter|growth|scale` doğru kartı vurgulamalı; register/login `next` parametresi planı korumalı. Doğrudan `#eticaret-planlar` bağlantısı üst menü altında kalmadan inmeli.
5. **Faz 2 araç köprüleri:** Kâr → Tezgâh geçişinde pazaryeri korunmalı; Desi → Kâr geçişinde kargo tutarı düzenlenebilir taşınmalı; tetkik kota duvarında misafir Pro teklifi görünmemeli.
6. **Faz 3 terminoloji:** `/e-ticaret` H1'i `E-Ticaret — sipariş, stok ve kâr yönetimi`; Tezgâh 8. istasyonu `Telefona Eklenebilen Vitrin`; misafir aktarım CTA'sı `Hesap aç, kartı aktar`; kariyer doğrulama CTA'ları `Kariyer Kartı doğrulamasını aç` olmalı.
7. **Kariyer Kartı doğrulaması:** `/career` içindeki doğrulama bağlantısı `/vize` yüzeyine gitmeli; paylaşılan canlı bir kart bağlantısı oturumsuz açılmalı, geçersiz bağlantı dürüst “kayıt yok” durumu basmalı.
8. **Sosyal kartlar:** Canlı alanda dört ürün için `og:image` ve `twitter:image` HTML meta değerlerini kontrol et; kart URL'leri HTTP 200 PNG dönmeli, 1200×630 ölçü meta'sı görünmeli. Mümkünse LinkedIn/X/WhatsApp paylaşım önizlemesinde Türkçe başlık kesilmemeli. Kök `/` kartı eski tasarımıyla kalmalı.
9. **Dashboard indeks hijyeni:** Canlı `robots.txt` içinde `/dashboard` ve `/genel-bakis` disallow olmamalı; `/dashboard` yanıtında `<meta name="robots" content="noindex, nofollow">` ve `X-Robots-Tag: noindex, nofollow` görünmeli. Oturumsuz `/dashboard` davranışı değişmeden kamu paneli basmalı.
10. **Ödeme ve güvenlik sınırı:** Bu fazda fiyat, PayTR, API auth ve oturum davranışı değişmedi. Canlı smoke sırasında gerçek ödeme başlatma; yalnızca form sunumu, plan/next bağlantıları ve salt-okuma operasyon çıktılarını doğrula.
