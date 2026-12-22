# E-Ticaret / Yetkin Commerce — Detay Tespit Raporu #2

**Kapsam:** `/e-ticaret`, `/magazam/*`, `/magaza/[slug]`, `/panel/e-ticaret`, `lib/commerce/*`, PayTR lisans & kart doğrulama akışı.
**Yöntem:** Yalnız okuma. Kod değişikliği yapılmadı. Tüm bulgular dosya + satır kanıtlıdır.

---

## 1. Yönetici Özeti

### Entegrasyon Gerçeklik Tablosu

| Entegrasyon | Gerçeklik | Kanıt |
|---|---|---|
| Trendyol | **Gerçek API** — sipariş çekme (v2, 14 gün pencere), stok/fiyat itme, webhook, Inngest job'ları | `lib/commerce/trendyol-client.ts:3` (`apigw.trendyol.com`), `app/api/commerce/webhooks/trendyol/route.ts`, `lib/kernel/jobs/inngest.ts:411-464` |
| Hepsiburada | **Gerçek API** — listing + OMS uçları, aynı desen | `lib/commerce/hepsiburada-client.ts:3-4`, `app/api/commerce/webhooks/hepsiburada/route.ts`, `inngest.ts:469-519` |
| Amazon TR | **Gerçek SP-API** — EU yüzeyi + LWA jetonu, TR marketplace sabit | `lib/commerce/amazon-client.ts:9-15` (`sellingpartnerapi-eu.amazon.com`, `A33AVAJ2PDY3EV`), `inngest.ts:585-627` |
| N11 | **Gerçek REST** — ürün/soru/fiyat-stok/sipariş uçları | `lib/commerce/n11-client.ts:3-19` (`api.n11.com`), `inngest.ts:527-578` |
| Kendi site (BYO-POS) | **Gerçek** — satıcının PayTR/iyzico anahtarıyla checkout; platform cüzdanına dokunmaz | `lib/commerce/storefront-pos/checkout.ts:14,199`, `storefront-pos/webhook.ts` |
| Kimlik kasası | **Gerçek şifreleme** — AES tabanlı `ccred1:` mührü, AAD = alan+mağaza+kanal | `lib/commerce/credential-seal.ts:6,28-38` |

Dört pazaryeri vaadi **iskelet/mock değil**: dördü de gerçek HTTP istemcisi, mühürlü kimlik, Inngest senkron işi ve UI bağlantı yüzeyi (`components/commerce/os-cockpit.tsx:820-963`, `setup-wizard.tsx:45-58`) ile canlı. Ancak olgunluk kanallar arasında eşit değil (bkz. bulgu O-2, O-3).

### Dönüşüm Sürtünmesi

Huni: `/e-ticaret` → kayıt → `/panel/e-ticaret?plan=` → `loadOsCockpit` → mağaza yoksa `/magazam/yeni` → mağaza aç → `/magazam/[id]/lisans?plan=` → plan seçimi → **fatura künyesi (VKN/TCKN)** → 3 onay → PayTR iframe'de **1,00 TL doğrulama** → webhook CLEARED → `TRIALING`. "Aha moment" ancak deneme sonrası ilk ürün/kanal bağlama adımında gelir; hunide **hiçbir ara değer anı** (ör. "ürününü ekle, taslak üret" gibi kayıtsız değer) yoktur.

### En Kritik 5 Bulgu

1. **[Kritik] Ödenmemiş `NEW` vitrin siparişleri süresiz birikir** — checkout ödeme öncesi `commerceFulfillmentOrder` `NEW` yazar; webhook gelmezse (müşteri iframe'i kapatır, POS hatası) kayıt sonsuza dek `NEW` kalır ve satıcıya "gerçek sipariş" gibi görünür. `checkout.ts:388-419`, `webhook.ts:81-83`.
2. **[Kritik] Terk edilen ödeme/deneme akışında kurtarma yok** — PayTR iframe'i kapatan veya lisans adımında bırakan kullanıcıya hiçbir hatırlatma/e-posta akışı yok; tek iz `logEvent`. Deneme kilidi 1 saatte sessizce düşer (`trial-reservation.ts:32`). Kayıp huninin en büyük kanalı.
3. **[Yüksek] `magazam/kanallar` sayfası 4 kanaldan 2'sini gösteriyor** — Amazon ve N11 yalnız OS kokpitinde; eski yüzeyde kart yok. `/e-ticaret` vaadiyle panel gerçeği çelişiyor. `app/(kernel)/magazam/[storeId]/kanallar/page.tsx:27-31`.
4. **[Yüksek] Pazaryeri istemcilerinde açık 429/rate-limit/backoff yok** — hata `*RemoteError` fırlatır, ilan `FAILED` işaretlenir; telafi yalnız Inngest fonksiyon retry'sine kalır. Yoğun itme gününde sessiz FAILED birikimi riski. `trendyol-sync.ts:281-297`.
5. **[Orta] iyzico checkout'ta alıcı kimliği/şehir sabit** — `identityNumber: "11111111111"`, `city: "Istanbul"` her müşteriye yazılıyor; TCKN doğrulaması ve bölge verisi yanlış. `storefront-pos/checkout.ts:512,524,535`.

---

## 2. Kategori Bazlı Bulgular

### 2.1 Satıcı Kazanım Hunisi ve "₺1 Kart Doğrulama + VKN/TCKN" Sürtünmesi

**[Öncelik: Yüksek] — Kurtarma/hatırlatma akışı yok**
- **Konum/Kanıt:** `lib/commerce/trial-reservation.ts:126-200` (kilit + release), `lib/kernel/jobs/inngest.ts` (commerce job listesinde hatırlatma job'u yok), `grep "hatirlat|reminder|abandon" lib/kernel/jobs` → 0 commerce sonucu.
- **Sorun:** PayTR iframe açıldıktan sonra vazgeçen, `FAILED` sipariş bırakan veya hiç lisans adımına geleyen kayıtlı kullanıcı için e-posta/panel bildirimi yok. `FAILED` sipariş `attemptClosed` ile kapanır (`subscription-checkout.ts:207-209`) ama kullanıcıya "kaldığın yerden devam et" çağrısı yapılmaz.
- **Ticari Etki:** Deneme başlatma niyeti en yüksek anda (kart ekranında) kayıp görünmez; ilk 5 satıcı için bu huni deliği doğrudan gelir kaybıdır.

**[Öncelik: Orta] — ₺1 "iade/mahsup" mekanizması yok; bu bilinçli ama beklenti riski var**
- **Konum/Kanıt:** `COMMERCE_TRIAL_VERIFY_MINOR = 100` (`subscription-lifecycle.ts:6`); lisans ekranı: "Kart doğrulama bedeli cüzdan bakiyesine eklenmez" (`license-checkout.ts:425-427`); yasal metin: "bu bedel bakiyeye yazılmaz… iadesi taahhüt edilmez" (`lib/copy/legal-launch.ts:140`).
- **Sorun:** Görevde sorulan iade/mahsup **kodda yok** — tasarım gereği doğrulama bedeli. Kullanıcıya net anlatılıyor (mikro metin + sözleşme), bu iyi. Risk: "ücretsiz dene" beklentisiyle gelen kullanıcının sürprizi sürtünme yaratır; `TRIAL_HONESTY_LINE` bunu karşılıyor (`trial-copy.ts:78-79`).
- **Ticari Etki:** Dürüstlük doğru kurulmuş; ek iyileştirme: kart adımında tek satırda "1 TL iade edilmez, doğrulama bedelidir" zaten var — korumalı.

**[Öncelik: Orta] — VKN/TCKN lisans adımında isteniyor; "no_key" yolu iyi ama çok adımlı**
- **Konum/Kanıt:** `subscription-checkout.ts:191-194` (billing yoksa 422), `trial-reservation.ts:248-251,265-266` (`no_key`), `license-checkout.ts:391-403` (fatura künyesi formu + "Profilde düzenle"), `sen-voice/magazam.ts:204`.
- **Sorun:** Deneme hakkı VKN/TCKN'ye bağlı (`commerce.prisma:466,908-911` — hash+hint, ham numara saklanmaz: iyi). Kullanıcı plan seçimi → künye → 3 onay → PayTR sırasını aynı ekranda geçiyor; kaydetme ayrı `PUT /api/(kernel)/profile/billing` çağrısı (`license-checkout.ts:162-176`). Bağlantı kopması veya validasyon hatasında huninin son adımında terk olası.
- **Ticari Etik:** VKN/TCKN zorunluluğu B2B için normal; sürtünme kabul edilebilir düzeyde, ancak künye formu lisans ekranında gömülü olduğundan "önce künye, sonra plan" gibi daha erken sinyal verilebilir.

**[Öncelik: Düşük] — "Aha moment" geç geliyor**
- **Konum/Kanıt:** Trial `TRIALING` olduktan sonra ilk değer = ürün ekleme + kanal bağlama; arada boş ekran yok ama kutlama/rehber anı da yok.
- **Ticari Etki:** 30 günlük denemede ilk 24 saatte kanal bağlamayan satıcı churn adayı; günlük brif (`daily-brief.ts`) var ama onboarding checklist/"ilk adım" yönlendirmesi görülmedi.

### 2.2 Pazaryeri Entegrasyonları

**[Öncelik: Orta] — 4 kanal gerçek API; ancak `magazam/kanallar` yalnız TY+HB**
- **Konum/Kanıt:** `kanallar/page.tsx:27-31` yalnız `TRENDYOL` ve `HEPSIBURADA` yükler; `os-cockpit.tsx:883` "Amazon ve N11 kimlikleri yalnız bu OS yüzeyinden yönetilir" itirafı; `os-rules.ts:29-35` dört kanal `comingSoon:false`.
- **Sorun:** İki paralel yüzey: eski `magazam/[storeId]/kanallar` (2 kanal) ve OS kokpit `kanallar` sekmesi (4 kanal + sipariş/kargo). Satıcı hangisinin "doğru" olduğunu bilemez; `/e-ticaret` sayfası 4 kanal vaat ederken mağazam kanallar sayfası 2'sini gösterir.
- **Ticari Etki:** Amazon/N11 vaadi OS'e yönlendirme gerektirir; eski yüzeyde "kanalım yok" izlenimi → destek yükü ve güven kaybı.

**[Öncelik: Yüksek] — Rate-limit/429/backoff yok; FAILED birikimi sessiz**
- **Konum/Kanıt:** `trendyol-client.ts`, `hepsiburada-client.ts`, `n11-client.ts`, `amazon-client.ts` içinde `429|retry|backoff` eşleşmesi yok; `trendyol-sync.ts:281-297` hatayı `syncStatus:"FAILED"` + `lastError` olarak yazar; Inngest retry'si fonksiyon düzeyinde (`inngest.ts:411+`).
- **Sorun:** Pazaryeri rate-limit'i veya geçici 5xx durumunda ilan `FAILED` kalır; otomatik yeniden deneme kuyruğu (`pending-listing-sync` job'u var — `inngest.ts:643-660`) sınırlı kapsamlı. Bağlantı kopması (token süresi, Amazon LWA refresh hatası) için ayrı sağlık/uyarı yüzeyi görülmedi.
- **Ticari Etki:** "Stok senkronu çalışmıyor" şikâyeti ancak satıcı `lastError`'a bakarsa görünür; pilot aşamada bu güven katili.

**[Öncelik: Düşük] — Webhook güvenliği iyi; Amazon/N11 webhook'u poll'a dayanıyor**
- **Konum/Kanıt:** `channel-webhook-handler.ts:53-97` — boyut sınırı, JSON parse, secret toplama, HMAC/imza kontrolü fail-closed; `channel-webhook.ts` secret çözümü. Amazon ve N11 için özel webhook route'u yok; siparişler cron pull ile gelir (`inngest.ts:563-578, 621-627`).
- **Sorun:** N11/Amazon siparişleri webhook yerine 15-30 dk'lık poll'a bağlı → sipariş→hazırlık SLA'sı pazaryeri kadar hızlı değil.
- **Ticari Etki:** Düşük-orta; fulfillment SLA'sı (`slaDeadline`, `checkout.ts:405`) içinde tolere edilebilir ama "anlık" vaadi veren pazaryerlerinde fark yaratır.

### 2.3 Mağaza Vitrini (`/magaza/[slug]` & `/magazam/*`)

**[Öncelik: Kritik] — Ödenmemiş `NEW` siparişler süresiz kalır**
- **Konum/Kanıt:** `storefront-pos/checkout.ts:388-419` (ödeme öncesi `NEW` fulfillment order create), `webhook.ts:81-83` (yalnız `NEW→PREPARED`; `NEW` dışında 409), `storefront-pos/webhook.ts:71-80` (idempotent replay iyi).
- **Sorun:** Müşteri PayTR/iyzico iframe'inde vazgeçerse veya webhook hiç gelmezse `NEW` kayıt ebediyen durur. `odeme=ok` dönüşü yalnız `PREPARED+` gösterir (`checkout.ts:590-606` — bu kısım doğru), ama satıcı panelinde ödenmemiş `NEW` siparişler gerçek siparişlerle aynı listede görünür.
- **Ticari Etki:** Sahte sipariş kirliliği → satıcı stoka güvenmez, "kimse almıyor" yanlış sinyali; kargo/etiket akışını kirletir.

**[Öncelik: Orta] — İki panel yüzeyi (OS kokpit + mağazam CRUD) kasıtlı ama sınır bulanık**
- **Konum/Kanıt:** `panel/e-ticaret/page.tsx:49` "Ürün CRUD mağazamda"; `os-cockpit.tsx:533` "CRUD mağazam · operasyon bu panel"; `store-subnav.tsx:14-19` alt nav.
- **Sorun:** Tasarım bilinçli (operasyon vs CRUD ayrımı) ve birbirine linkli; ancak ilk 5 satıcı için "ürün ekle / sipariş / lisans" üç ayrı bağlamda dağınık. Ölü kod tespit edilmedi — tüm `magazam` sayfaları nav'dan erişilebilir.
- **Ticari Etki:** Orta; "tek panel" vaadi iki panelle karşılanıyor — metin bunu açıklıyor ama deneyim bölünmüş.

**[Öncelik: Düşük] — Sitemap/vitrin hijyeni iyi**
- **Konum/Kanıt:** `storefront-sitemap.ts:11-18,45-55` — yalnız ACTIVE + satılabilir stoklu mağaza; fail-safe boş dizi. `magaza/[slug]/page.tsx:23-33,60-63` — yayınlanmamış vitrin 200 + `noindex` (kasıtlı, yorumla belgelenmiş). Aktif mağaza yoksa sitemap'te 0 kayıt — doğru davranış, ince içerik yok.
- **Değerlendirme:** Aktif mağaza yokken modül "gereksiz karmaşıklık" değil; kamu yüzeyi (`/magaza/[slug]`) SEO hijyenli ve BYO-POS ile gerçek değer taşıyor. Maliyet: `lib/commerce` ~90 dosya — çekirdek ürün için ağır ama işlevsel.

**[Öncelik: Orta] — Vitrin checkout public; rate-limit ve idempotency var; iyzico'da sahte kimlik**
- **Konum/Kanıt:** `checkout/route.ts:15,22-24,45-55` (public + IP rate-limit + `settleHttpIdempotency`); `checkout.ts:368` (min 1 TL), `:253-256` (lisans + POS CONNECTED zorunlu — iyi); `checkout.ts:512` `identityNumber:"11111111111"`, `:524,535` `city:"Istanbul"`.
- **Sorun:** iyzico'ya her müşteride aynı TCKN ve şehir gönderiliyor. iyzico bu alanları doğrulayabilir/3DS'te sorun çıkarabilir; KVKK ve fraud skorlaması açısından da zayıf.
- **Ticari Etki:** iyzico POS kullanan satıcının checkout'u reddedilebilir veya risk skoru şişebilir.

### 2.4 Teknik Sağlık, Güvenlik (PayTR & Finansal Akış) ve SEO

**[Öncelik: Düşük — olumlu] PayTR webhook sağlam**
- **Konum/Kanıt:** `payments/webhooks/paytr/route.ts:34,142-188` (IP allowlist + HMAC fail-closed), `:190-274` (anomaly store, Inngest defer, `deferred_unacked` 503), `paytr/callback/route.ts` alias tek ağız. İdempotency: `merchantOid` unique + `settlePaytrWebhookSuccess` disposition; lisans tarafında `appliedMerchantOids` + idempotency key (`paytr-license-bridge.ts:41-43,126`).
- **Değerlendirme:** İmza, yetki, idempotency, hata yönetimi ve retry semantiği (PayTR'a `OK`/500 ayrımı) doğru kurulmuş.

**[Öncelik: Düşük] BYO-POS webhook sağlam; tek açık: `NEW` birikimi**
- **Konum/Kanıt:** `storefront-pos/webhook.ts:211-213` (PayTR hash, satıcı secret'ıyla), `:283-292` (iyzico imza), `:84-90` (tutar eşleşmesi), `:104-131` (stok düşümü `externalOrderId` tekil anahtarıyla idempotent).
- **Sorun:** Tutar uyuşmazsa 422 — iyi; ama `NEW` iptal/bırakma senaryosu yok (bkz. kritik bulgu).

**[Öncelik: Düşük — olumlu] SEO temiz**
- **Konum/Kanıt:** `seo.ts:175-190` title "E-Ticaret — stok, kanal ve kâr beyni", description ~152 karakter ve 4 kanalı doğru sayıyor; `e-ticaret/page.tsx:19,138-141` `pageMetadata` + `PageHeader` (h1 `page-header.tsx:51-80`); fiyatlar katalogdan (`loadPublicPricingVitrine`), JSON-LD `monthly:true` dürüst; `TRIAL_CARD_MICRO` sen-voice uyumlu.
- **Not:** Hero'da "Kart doğrulamalı deneme" rozeti dürüst; "İlk 30 Gün Ücretsiz" vaadiyle ₺1+VKN sürtünmesi aynı ekranda dengelenmiş.

---

## 3. İlk 5 Pilot Satıcıyı Kazandıracak Somut Geliştirme Önerileri

Sıralama: **Efor × Etki** (etki yüksek → efor düşük).

| # | Öneri | Efor | Etki | Gerekçe/Kanıt |
|---|---|---|---|---|
| 1 | **`NEW` vitrin siparişlerine TTL + iptal**: `createdAt` 24-48 saati geçen `NEW` fulfillment order'ları `EXPIRED`'a çek veya listede "ödenmedi" rozetiyle ayır. | Düşük | Kritik | `checkout.ts:388` — sahte sipariş kirliliği pilot güvenini direkt öldürür. |
| 2 | **Terk edilen checkout hatırlatması**: `PaymentOrder FAILED/PENDING` + `trialPending` abonelikler için 24s sonra tek e-posta ("penceren kapandı, kaldığın yerden devam et" linki `?plan=` korumalı). | Orta | Yüksek | Huni en değerli anında (kart ekranı) kurtarma yok; altyapı `inngest` cron kalıbı hazır. |
| 3 | **`magazam/kanallar`'ı 4 kanala tamamla veya OS'e yönlendir**: Amazon/N11 kartlarını ekle ya da sayfayı "Operasyon OS'te" banner'ıyla OS `kanallar` sekmesine bağla. | Düşük | Yüksek | `kanallar/page.tsx:27-31` 2 kanal; vaat 4 kanal — güven açığı. |
| 4 | **Pazaryeri senkron hatalarını görünür kıl**: `FAILED` ilanlar için günlük özet (daily-brief'e ekle) + bağlantı sağlığı rozeti (son başarılı pull zamanı). | Orta | Yüksek | `*-sync.ts` `lastError` yazıyor ama kimse bakmıyor; pilotta "çalışmıyor" şikâyeti önlenir. |
| 5 | **İlk değer anını öne çek**: TRIALING olduktan sonra OS kokpite "İlk 3 adım" checklist'i (ürün ekle → kanal bağla → ilk sipariş) + 7. gün tek hatırlatma maili. | Orta | Orta-Yüksek | Deneme 30 gün ama aha moment kanal bağlamada; `daily-brief` altyapısı var. |

**Ek (teknik borç, pilot sonrası):** iyzico `identityNumber`/şehir alanlarını gerçek alıcı verisinden doldur (`checkout.ts:512-535`); pazaryeri istemcilerine 429-aware backoff ekle; Amazon/N11 sipariş pull sıklığını SLA ihtiyacına göre gözden geçir.

---

## Ek: İncelenen ama Sorun Çıkmayan Alanlar

- **İdempotency:** `merchantOid` unique + `appliedMerchantOids` + idempotency-key header'ları (`subscription-checkout.ts:187,200-206`; `storefront checkout` `settleHttpIdempotency`).
- **Yetki:** Tüm `app/api/commerce/**` session/webhook/cron auth etiketli; `findStoreForOwner` sahiplik kontrolü her serviste.
- **Sır saklama:** `credential-seal.ts` AES + AAD; POS secret'ları masked (`maskedPosCredential`); VKN/TCKN yalnız hash+hint (`commerce.prisma:908-911`).
- **Sitemap/SEO hijyeni:** Boş vitrin ince içerik üretmiyor; `noindex` kararı belgelenmiş.
