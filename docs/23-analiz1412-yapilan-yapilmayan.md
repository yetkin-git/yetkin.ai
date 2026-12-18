# Analiz1412 — Yapılan / Yapılmayan Tespit Raporu

**Tarih:** 18 Aralık 2026  
**Kaynak rapor:** `docs/Analiz1412.md`  
**Karşılaştırma kaynakları:** `docs/21-v2-halka6-paket-a-tedavi.md`, `docs/22-v2-halka6-paket-b-tedavi.md`, mevcut kod tabanı  
**Yöntem:** Salt okunur denetim. Kaynak koda dokunulmadı; test/build çalıştırılmadı.

> Not: Kullanıcı mesajında `docs/Analiz1412_2.md` anılıyor; depoda bu dosya yok. Tek Analiz1412 kaynağı `docs/Analiz1412.md` olduğu için karşılaştırma bu dosyaya göre yapıldı.

## Durum işaretleri

- `✅ YAPILDI` — kodda karşılığı var ve raporun istediği sonuç büyük ölçüde karşılanmış.
- `🟡 KISMEN YAPILDI` — önemli bir kısmı kodda var; canlı kanıt, operasyon veya son kilometre eksiği sürüyor.
- `❌ YAPILMADI` — kodda veya belgelenmiş operasyonel kanıtta karşılığı bulunamadı.

---

## 1. Karşılaştırma tablosu

### §3 — Hedef kitle ve ürün ayrışması

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Çok fazla hedef kitle tek ana sayfa mesajında satılmaya çalışılıyor. | 🟡 | `lib/copy/sen-voice/public.ts` içinde `PUBLIC_SEN.home.tracks` artık 3 kapı basıyor: Pazaryerleri/E-Ticaret, Tezgâh, YetkinHibe. `app/(public)/page.tsx` bu kartları `lg:grid-cols-3` ile basıyor. | Ana B2B hunisi netleşti; YetkinCV, Kurumsal, Akademi ve Junior hâlâ platformda var. Bunlar ana sayfa kapısı olmaktan çıkarıldı ama satış anlatısında “ikinci kademe ürünler” olarak daha net ayrılmalı. |
| Ana sayfanın görevi bütün ürünleri anlatmak değil, doğru ürüne yönlendirmek olmalı. | ✅ | Ana sayfa hızlı giriş kartları `/e-ticaret`, `/tezgah`, `/hibe#home-grant` yollarına gidiyor; Kurumsal kartı ana sayfadan kaldırıldı, üst menü/footer’da kaldı (`docs/21`, T-3). | — |
| Alt ürünler kendi hedef kitlelerine göre ayrı satış sayfalarına sahip olmalı. | 🟡 | Ayrı kamu yüzeyleri var: `/e-ticaret`, `/tezgah`, `/hibe`, `/career`, `/kurumsal`; Junior `junior.yetkin.ai` alt alanına taşındı (`docs/22`, T-2). | YetkinCV ve Kurumsal sayfaları var ama ana B2B satış hunisinin dışında bırakıldıkları için “doğru ürün” sinyali güçlendirilebilir. Akademi kapalı/retired yüzey olarak kalıyor. |

### §4.A — Tezgâh

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Önce ücretsiz deneme, sonra faydalı sonuç, sonra ücret modeli doğru. | ✅ | Misafir/girişli kota ayrımı `lib/tezgah/catalog.ts` ve `lib/tezgah/quota.ts` içinde: `TEZGAH_GUEST_DAILY_LIMIT=3`, `TEZGAH_FREE_MONTHLY_CREDITS=30`, `TEZGAH_PRO_MONTHLY_CREDITS=500`, credit/pro/guest lane’leri. | — |
| AI metin üretmekten fazlası; tamamlanan iş sunmalı. | ✅ | Tezgâh tek metinden ibaret değil: `lib/tezgah/engine.ts`, `tetkik/engine.ts`, `dukkan`, `mobil`, `pazaryeri/engine.ts`, `pro/studio-photo-engine.ts`, `grant/engine.ts`, hosted site akışları ve çıktı arşivi var. Pazaryeri CSV, site/vitrin, teklif, reklam, hibe dosyası gibi iş akışları tamamlanıyor. | Kullanıcıların hangi akışı gerçekten tamamladığına dair aktivasyon metrikleri izlenmeli. |
| Tezgâh ücretsiz kullanıcı kazanma motoru olmalı. | ✅ | Ana sayfa Tezgâh’ı bir kapı olarak öne çıkarıyor; kayıt gerektirmeyen araçlar ve ücretsiz kota metni `FREE_QUOTA_PUBLIC_LINE`, `PUBLIC_SEN.home` içinde yaşıyor. | Ücretsiz → kayıt → Pro/kredi dönüşüm hunisinin canlı ölçümü raporlanmalı. |

### §4.B — Yetkin Commerce

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| En güçlü ticari fırsat; stok, sipariş, fiyat, eşleştirme, kârlılık ve müşteri soruları gibi sürekli işler çözülmeli. | ✅ | `app/(public)/e-ticaret/page.tsx` canlı kabiliyetleri anlatıyor; kod tarafında channel sync, stock engine, inbox, profit engines, repricer ve listing queue katmanları var (`lib/commerce/*`). | Canlı satıcı pilotu ve gerçek kullanım kanıtı yok. |
| Trendyol, Hepsiburada, Amazon TR ve N11 entegrasyonları gerçekten çalışmalı. | 🟡 | Dört kanal için `trendyol-sync.ts`, `hepsiburada-sync.ts`, `amazon-sync.ts`, `n11-sync.ts`; webhook route’ları; `channel-stock-engine.ts`; `pending-listing-sync.ts`; Inngest `*-stock-push`, `*-order-pull`, `commerce-pending-listing-sync`, `commerce-repricer-sweep` işleri mevcut. | “Kod var” ile “üretimde credentials + approval + gerçek sipariş/stok akışı kanıtlandı” aynı şey değil. Canlı pilot ve marketplace onayları gerekli. |
| Üretim ortamında sorunsuz senkronizasyon şart. | 🟡 | Retry’lı Inngest işleri, `syncStatus`/`lastError`/`lastSyncedAt`, `STOCK_SHORT`, oversell/critical-stock alert’leri, webhook receipt ve `onFailure` işaretleme mevcut. | Gerçek credential ile 2–4 haftalık pilot, hata oranı ve manuel müdahale sayısı ölçülmeli. |
| Sipariş aktarım başarı oranı, stok doğruluğu, başarısız işlem, ortalama süre ve aktif mağaza sayısı takip edilmeli. | 🟡 | Listing bazında sync durumu ve hata kayıtları; order pull sonuçları (`stores`, `lines`, `stockShort`); webhook receipt’leri; stock ledger mevcut. | Tek bir operasyon dashboard’ında bu metriklerin birleştirilmiş görünümü doğrulanmadı. |

### §4.C — YetkinHibe

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Her desteğin resmî kaynak bağlantısı olmalı. | ✅ | `GrantCatalogRowInput.officialInfoUrl` zorunlu HTTPS alan; `mapGrantCallRow` geçersiz URL’yi reddediyor; UI “Resmî ilan” linki basıyor (`components/hibe/os-cockpit.tsx`, `grant-eligibility-widget.tsx`; `docs/21`, T-5). | Resmî linklerin dönemsel 200/işlevsel kontrolü operasyonel runbook’a bağlanmalı. |
| Son güncelleme tarihi görünmeli. | 🟡 | `sourceVerifiedAt` alanı, `catalogCheckedLabel` ve `deadlineLabel` sonuç kartında gösteriliyor. | `runGrantCatalogVerify` haftalık cron’da `sourceVerifiedAt` damgasını tazeliyor; yorum açıkça bunun resmî kurum kontrolü değil “son katalog kontrolü” olduğunu söylüyor (`lib/yetkinhibe/grant-catalog-verify.ts`). Gerçek kaynak doğrulaması için insan/otomasyon kontrol listesi gerekli. |
| Başvuru dönemi ve son gün görünmeli. | ✅ | `applicationOpensAt`, `applicationDeadline`, `remainingDays`, `computeGrantCallStatus`, `formatApplicationDeadlineLabel`; `ACTIVE`, `CLOSING_SOON`, `UPCOMING`, `CLOSED` durumları var. | — |
| Uygunluk nedenleri ve uygun olmama gerekçesi açıklanmalı. | ✅ | `rankGrantProgramFits`, `grantBriefCriteria`, `missingLabels`, `reasons`, `scopeLabel`, `eligible` ve `fitPct` ile “şart eksik: …” tarzı açıklamalar üretiliyor (`lib/yetkinhibe/program-fit.ts`). | Eşleşme kurallarının resmî şartnamelere göre uzman kontrolü sürmeli. |
| Bilgi güncelliği ve eşleştirme doğruluğu kritik. | 🟡 | Haftalık `grant-catalog-verify`, lifecycle reminder, reservation sweep, invalid row quarantine ve `sourceVerifiedAt` tazelik penceresi var. | Katalog içeriğinin resmî kaynakla gerçekten karşılaştırıldığı bir doğrulama adımı kanıtlanmadı; cron çoğunlukla damga tazeliyor. |

### §4.D — YetkinCV ve Kurumsal İK

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Beceri tabanlı değerlendirme ve doğrulanabilir yetkinlik mantıklı. | ✅ | `/career`, `/career/vitrin`, YetkinCV sınav/puan/SWOT/30-60-90 akışı ve doğrulama yüzeyleri mevcut; fiyatlandırmada “sınav ücretsiz, yayın tek seferlik” ayrımı var. | — |
| İki taraflı ağ etkisi gerekiyor; acele edilmemeli. | 🟡 | Kurumsal tarafında `/kurumsal`, ilanlar, screening cockpit, shortlist/export/davet akışları var; aday tarafında career/vitrin var. | İş arayan ve işveren taraflarının aynı gerçek pilotta buluştuğuna dair kanıt yok. |
| Önce bir meslek/sektör seçilip işverenlerle pilot yapılmalı. | ❌ | Kodda pilot altyapısı veya kampanya kanıtı görülmedi; public yüzeyde gerçek işveren/aday hikâyesi yok. | İlk 30 günde tek sektör/meslek seçilip 3–5 işverenle pilot planlanmalı; sonuçlar ürün sayfasına kanıt olarak eklenmeli. |

### §5.1 — Ana sayfa tek soruya indirgenmeli

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| İlk ziyaretçi “ne satıyorsunuz?” sorusuyla kalmamalı. | ✅ | `PUBLIC_SEN.home.tracksTitle = "Ne yapmak istiyorsun?"`; üç net kapı: pazaryerlerini yönet, ürünü satışa hazırla, hibe uygunluğunu kontrol et. | — |
| Önerilen “önce ne yapmak istiyorsun?” yapısı kurulmalı. | ✅ | Commerce/Tezgâh/YetkinHibe kartları bu yapının karşılığı; her kartta not, açıklama, CTA ve gerekiyorsa quick try var. | — |

### §5.2 — Fiyatlandırma karmaşıklığı

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Aylık, tek seferlik, 30 günlük ve otomatik yenilenen modeller tek sayfada karışmamalı. | 🟡 | `lib/pricing/public-vitrine.ts` ürünleri ayrı `PublicVitrineItem` olarak modelliyor; `TEZGAH_PRO_PERIOD_LABEL`, `periodLabel`, `monthly`, `trial`, `facts` alanlarıyla ayrım kodda var. `app/(public)/fiyatlandirma/page.tsx` hâlâ bütün ürünleri tek vitrin sayfasında listeliyor. | `/fiyatlandirma` ürün bazlı bölümlere ayrılmalı veya her ürün sayfası yalnız kendi teklifini göstermeli; karmaşık karşılaştırma tablosu ana karar yüzeyi olmamalı. |
| Her sayfa kullanıcıya yalnız ilgili ürünün fiyatını göstermeli. | 🟡 | `/e-ticaret` yalnız commerce planlarını ve trial koşullarını gösteriyor; Tezgâh/Hibe/YetkinCV kendi kamu sayfalarında ilgili vitrin verisini okuyor. | `/fiyatlandirma` hâlâ tüm ürünleri tek yerde topluyor; ürün sayfaları tam “yalnız kendi fiyatı” modeline taşınmalı. |
| 1 TL kart doğrulama ve 30 gün sonrası otomatik yenileme ödeme butonuna yakın net görünmeli. | ✅ | `TRIAL_HEADLINE`, `TRIAL_VERIFY_LINE`, `TRIAL_CANCEL_LINE`, `trialRenewalLine`, `TRIAL_CARD_MICRO`, `TRIAL_RENEWAL_FLOOR_LINE`; `/e-ticaret` ve `/fiyatlandirma` CTA altına/yanına basıyor (`docs/21`, T-4). | — |

### §5.3 — Güven ve kurumsal tutarlılık

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| İletişim sayfası güncel platformla uyumlu olmalı. | ✅ | `app/(public)/iletisim/page.tsx` artık künye, VKN/MERSİS/adres, veri sorumlusu, faaliyet konusu, tahsilat kanalı ve destek formu gösteriyor; eski “dijital eğitim/Akademi tahsilatı” dili yok. | — |
| Hakkımızda, footer ve iletişim içerikleri eşitlenmeli. | ✅ | `LEGAL_ENTITY`, `LEGAL_ENTITY_VKN`, `LEGAL_ACTIVITY_SCOPE_BODY`, `LegalHonestyCard`, `LegalEntityColophon` ortak yasal kopyadan besleniyor; `docs/21` T-1 eski metinleri ayıkladı. | Panel/asistan içi bazı eski Akademi ifadeleri `docs/21` notunda kaldı; kamu güvenini etkilemese de iç kopya temizliği yapılabilir. |
| Akademi ve Junior ürünleri sunuluyorsa ayrı ürün ailesi olarak anlatılmalı. | 🟡 | Akademi kapalı/retired yüzey; Junior `junior.yetkin.ai` canonical origin ve ayrı noindex politikasıyla ayrıldı (`docs/22`, T-2). `lib/copy/seo.ts` içinde `JUNIOR_CANONICAL_ORIGIN` var. | Junior checkout PayTR return’ü ana domaine döndüğü için iframe ödeme akışı bilinen sınır olarak duruyor (`docs/22` §4); satışa açılacaksa bu limit çözülmeli. |
| Eski URL’ler güncellenmeli/yönlendirilmeli; arama motorları karıştırmamalı. | ✅ | `proxy.ts` Junior host dalı: ana host `/junior*` → 308 alt alan; alt host kapsam dışı → 301 ana site; `robots.txt` ve `sitemap.xml` host’a göre davranıyor. `lib/copy/seo.ts` canonical origin desteği veriyor. | DNS/Vercel domain ve allowlist yapılandırması operasyonel olarak tamamlanmalı (`docs/22` notu). |

### §5.4 — Gerçek ürün kanıtı

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Kullanıcı gerçek uygulama ekranını görmeli. | 🟡 | Ana sayfada `/home-showcase.svg` ve Tezgâh bench kartları var; ürün sayfaları canlı kabiliyetleri anlatıyor; Tezgâh’ın kendisi kayıt olmadan denenebiliyor. | Public sayfalarda gerçek panel ekran görüntüleri/screenshot seti doğrulanmadı; çoğu kanıt metin + ücretsiz araç. |
| 60–90 saniyelik ürün demosu olmalı. | ❌ | Public sayfalarda video/demo embed veya demo script kanıtı bulunamadı. | Commerce, Tezgâh ve YetkinHibe için 60–90 sn’lik gerçek akış videoları hazırlanmalı. |
| Gerçek müşteri hikâyesi olmalı; yoksa pilot program başlatılmalı. | ❌ | Public yüzeyde ölçülebilir müşteri sonucu/case study bulunamadı. | İlk pilot müşterilerden izinli 1–3 vaka yazılmalı: önceki durum, kullanılan özellik, ölçülebilir sonuç. |
| Ürünü satın almadan önce değer gösterilmeli. | 🟡 | Kayıt gerektirmeyen araçlar var: `/tetkik`, `/pazaryeri-kar-hesaplama`, `/sanal-pos-komisyon-hesaplama`, `/kargo-desi-hesaplama`, Tezgâh misafir araçları. | Bunlar güçlü “try before buy” kanıtı ama ürün içi ekran demosu ve vaka hikâyesinin yerini tutmaz. |

### §6 — Teknik mimari ve operasyonel güvence

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Next.js App Router uygun; public/SEO ve oturumlu alanlar ayrılmalı. | ✅ | App Router kullanılıyor; public sayfalar `app/(public)`, kernel/API `app/(kernel)`, auth `app/(auth)`, hosted site `app/(hosted)` altında ayrılmış. | — |
| Supabase Auth ile cookie tabanlı oturum doğru ele alınmalı. | ✅ | `@supabase/ssr` + `@supabase/supabase-js` bağımlılıkları; `lib/kernel/auth/supabase-server.ts`, `require-session.ts`, `refresh-edge-cookies.ts`, `stale-refresh-token.ts` ve auth cookie testleri var. | — |
| Prisma + PostgreSQL veri erişimi; çok işletmeli yetki doğru olmalı. | ✅ | Prisma 7 + `@prisma/adapter-pg`; RLS ownership registry `lib/kernel/security/rls-policy-registry.ts`, `verify:rls-status` ve RLS force table listesi var. | RLS politikalarının tenant/organization senaryolarıyla periyodik kanıtı sürmeli. |
| Background Jobs ve Queue sistemi olmalı. | ✅ | Inngest job’ları `lib/kernel/jobs/inngest.ts` içinde; commerce stock/order pull, pending listing sync, renewal, repricer, grant catalog verify, lifecycle reminder, reservation sweep, Tezgâh rollover gibi cron/function’lar var. | — |
| Webhook altyapısı ödeme ve pazaryeri olayları için olmalı. | ✅ | PayTR webhook HMAC + IP allowlist + timingSafeEqual (`lib/kernel/payments/paytr/webhook*.ts`); commerce channel webhook’ları imza + sealed secret + timingSafeEqual (`lib/commerce/channel-webhook*.ts`). | Pazaryeri webhook’larının canlı payload örnekleriyle uçtan uca provası yapılmalı. |
| Idempotency aynı işlemin iki defa yapılmasını önlemeli. | ✅ | Ledger `idempotencyKey` dedup; `http_idempotency_records`; `PaidCommandStore` RESERVED/PROVIDER_DONE/SETTLED/FAILED + requestHash; Tezgâh `commandKey` dedup; webhook receipt ve `appliedMerchantOids` desenleri var. | — |
| Audit Log kullanıcı/işletme işlemlerini izlemeli. | 🟡 | `super_admin_audit_logs` append-only Süper Admin eylem günlüğü; grant revisions, payment anomalies, hosted publish/domain/revise audit çağrıları var. | Genel kullanıcı/işletme işlemleri için birleşik audit trail kanıtı yok; admin audit güçlü ama kapsamı sınırlı. |
| Usage Ledger kredi tüketimini doğru kaydetmeli. | ✅ | Append-only ledger engine, `lockWallet`, negatif bakiye yasağı, CREDIT purpose whitelist, product DEBIT/CREDIT satırları; Tezgâh credit lane ledger DEBIT yazar (`settleTezgahSlot`/`commitTezgahCredit`); AI token usage `recordUsage` ile bağlanıyor. | — |
| Monitoring hataları ve kesintileri takip etmeli. | 🟡 | `/api/health` ve `/api/health/live`, `probeReadiness`, runtime pool ping, Prisma engine ensure; `instrumentation.ts` env fail-closed logları; Inngest `onFailure`; payment anomaly kayıtları; structured `logEvent`. | Dış uptime/alerting ve metrik dashboard kanıtı repo içinde yok; sağlık uçları var ama “kim ne zaman alarm aldı” operasyonel kanıtı ayrı doğrulanmalı. |
| Kredi harcaması/iade/ödeme atomik ve tekrar güvenli olmalı. | ✅ | `consumeTezgahQuota` → `refundTezgahQuota` → `settleTezgahSlot` akışı; başarısız üretimde iade; credit lane’de ledger debit; `clearSuccessfulPaymentOrder` atomik clearing; guest claim akışı var. | — |
| Pazaryeri senkronizasyonu arka plan işi + retry + hata kaydıyla yönetilmeli. | 🟡 | Inngest retry’ları, FAILED/PENDING/SYNCED durumları, `lastError`, stock alert’leri ve webhook receipt’leri var. | Canlı marketplace credential pilotu ve gerçek hata oranı ölçümü yok. |

### §9 — SEO ve içerik

| Bulgu | Durum | Kanıt | Kalan iş |
|---|---|---:|---|
| Her ürün sayfasında kendine özgü title, description, structured data ve canonical URL olmalı. | ✅ | `PAGE_SEO` + `pageMetadata`; `productsJsonLd`, `breadcrumbListJsonLd`, `jsonLdDocument`; `canonicalUrlOnOrigin` ve `JUNIOR_CANONICAL_ORIGIN`; sitemap/robots/llms.txt mevcut. | — |
| İçerik doğrudan ilgili ürüne yönlendirmeli. | ✅ | Ana sayfa “Kaynaklar” bölümü `/sozluk`, `/tetkik`, `/rehber`, `/career/vitrin` ve üç hesaplayıcı aracı gösteriyor; hesaplayıcılar Commerce/Tezgâh ile ilişkili. | Yeni içerik üretiminde “her sayfa bir ürün hunisine bağlanır” kuralının editoryal takibi sürmeli. |
| Az sayıda kaliteli sayfa, ince SEO sayfası yığınından iyi. | ✅ | Sözlük 30 terim, rehber workflow’ları ve üç hesaplama aracı gibi sınırlı, amaçlı yüzeyler var; sitemap route policy ile öncelikler yönetiliyor. | Organik performans verisiyle hangi sayfaların gerçekten trafik getirdiği ölçülmeli. |
| Junior/kapalı odalar SEO’da karışmamalı. | ✅ | Junior alt alanı noindex + sitemap dışı; ana host `/junior*` 308 ile alt alana taşınıyor; `llms.txt` kapalı oda isimlerini public botlara yazmıyor. | `junior.yetkin.ai` DNS/Vercel yapılandırması tamamlanmalı. |

---

## 2. Skor güncellemesi (tahmini)

| Alan | 15 Aralık | 18 Aralık tahmini | Gerekçe |
|---|---:|---:|---|
| Ürün | 7.5 | **8.0** | Tezgâh workflow genişliği, Commerce kanal/job/webhook altyapısı ve YetkinHibe güven alanları güçlendi. Ancak canlı marketplace pilotu, public ürün kanıtı ve YetkinCV/Kurumsal ağ etkisi hâlâ açık. |
| Konumlandırma | 5.0 | **6.0** | Ana sayfa 3 kapıya indi, Junior canonical olarak ayrıldı, güven/hukuki anlatım düzeltildi. Fiyatlandırma hâlâ tek karmaşık vitrin ve ikincil ürünlerin satış anlatısı netleşmedi. |
| Teknik | 8.0 | **8.5** | Auth/RLS, Prisma, Inngest, webhook, idempotency, ledger atomikliği, health/readiness ve env fail-closed güçlü. Audit log kapsamı ve dış monitoring kanıtı tam değil. |
| Satışa Hazırlık | 5.0 | **6.0** | Güven, yasal metin, SEO canonical ve trial açıklamaları iyileşti. Satışı doğrudan artıracak public demo/video/müşteri hikâyesi ve canlı Commerce pilotu hâlâ yok. |

---

## 3. Kalan en yüksek etkili 3 iş

### 1. Commerce canlı pilot + senkronizasyon kanıtı

**Neden ilk sırada:** Raporun “en güçlü ticari fırsat” dediği ürün bu; teknik altyapı büyük ölçüde hazır ama satışın önündeki en büyük risk “gerçek pazaryerinde çalışıyor mu?” sorusu.

**Yapılacak:**
- 1–3 gerçek satıcıyla Trendyol/Hepsiburada/Amazon TR/N11’den en az birinde canlı credential pilotu.
- En az 2 hafta sipariş çekme, stok gönderme, webhook, iade/iptal ve listing retry akışını ölç.
- Sipariş aktarım başarı oranı, stok doğruluğu, başarısız işlem sayısı, ortalama sync süresi ve aktif mağaza sayısını tek dashboard veya rapor haline getir.
- İlk 5 gerçek hatayı düzelt; pilot satıcının izinli hikâyesini vaka çalışması yap.

### 2. Public ürün kanıt paketi: ekran + 60–90 sn demo + pilot hikâye

**Neden:** §5.4’te işaretlenen “gerçek ürün kanıtı” satışa hazırlığın en zayıf halkası.

**Yapılacak:**
- Commerce, Tezgâh ve YetkinHibe için 60–90 saniyelik gerçek akış videoları.
- Her ürün sayfasına gerçek panel ekran görüntüleri/ekran akışı.
- Pilot müşteriden 1–3 izinli vaka: önceki durum → kullanılan özellik → ölçülebilir sonuç.
- Sahte referans yerine “pilot programı” sayfası/başvurusu eklenebilir.

### 3. Fiyatlandırma ve konumlandırma sadeleştirme

**Neden:** Ürün tarafı güçlendi ama “ne satıyorsunuz?” sorusu tamamen kapanmadı; `/fiyatlandirma` hâlâ bütün ürünleri tek vitrin olarak topluyor.

**Yapılacak:**
- `/fiyatlandirma`’yı ana karar sayfası olmaktan çıkarıp ürün bazlı fiyat bloklarına bölmek veya her ürün sayfasının yalnız kendi teklifini göstermesini sağlamak.
- Tezgâh için Ücretsiz/Pro/Kredi, Commerce için üç plan, YetkinHibe için ücretsiz tarama/dosya/ajans ayrımını netleştirmek.
- YetkinCV, Kurumsal, Akademi ve Junior’ı ana B2B hunisinden daha belirgin ayırmak; satış önceliği Commerce → Tezgâh → YetkinHibe kalmalı.

---

## 4. Bir sonraki aday işler

İlk üç işten sonra sıradaki en değerli işler:

1. **YetkinHibe resmî kaynak doğrulama runbook’u:** Haftalık cron’un “katalog kontrolü” damgası ile resmî kaynak kontrolünü ayır; kurum linki, son güncelleme, şartname ve uygunluk gerekçesi için insan/otomasyon checklist.
2. **Birleşik audit/monitoring görünümü:** Admin audit’i güçlü; kullanıcı/işletme kritik işlemleri için tek audit trail ve dış alerting kanıtı eklenmeli.
3. **Junior ödeme dönüş akışı:** `junior.yetkin.ai` iframe checkout PayTR return’ünün ana domaine gitmesi nedeniyle bilinen sınır; Junior satışa açılmadan önce çözülmeli.
