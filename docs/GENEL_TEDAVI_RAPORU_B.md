# GENEL TEDAVİ RAPORU B — Paket B (Ticari Mantık, CRO ve Dil Sadeleştirme)

- **Tarih:** 2026-12-26
- **Kaynak:** `docs/GENEL_TESPIT_RAPORU.md`
- **Kapsam:** F-06, F-09, F-15, F-16 ve bu bulgulara bağlı metin, arayüz ve testler. Paket A'nın (`docs/GENEL_TEDAVI_RAPORU_A.md`) çalışma ağacındaki değişiklikleri korunmuştur; bu paket onların üstüne yazar. `docs/` altındaki silinmiş eski raporlara (F-17) dokunulmadı.
- **Uygulanan kural:** Yeni müşteri sayısı, referans, yorum veya kapasite rakamı yazılmadı. Her iddia ya `lib/` altındaki bir sabitten (`TRIAL_*`) ya da kodda karşılığı gösterilen bir ifadeden gelir. Yorum satırlarına dokunulmadı (Paket A politikası); eskiyen yorumlar §8'de listelendi.
- **Ortam:** Windows, Next.js 16.4.5 üretim derlemesi, Vitest 3.2.7.

---

## 1. Yönetici özeti

| ID | Bulgu | Durum | Kanıt |
|---|---|---|---|
| F-06 | Ana sayfa yedek şeridi genel ürün iddialarını tekrarlıyordu; güven veren pilot mesajı yoktu | **Kapatıldı.** Başlık "Kurucu pilot programı · Doğrudan destek"; dört kart kodda kaynaklanan taahhütleri gösterir | `pricing-proof-surface` yeni testi; tam vitest 3248/3248 |
| F-09 | Pazaryeri adları, PayTR ve "Yerli altyapı" tekrarı; yapay Türkçe | **Kapatıldı** (bilinçli kalanlar §8'de) | Pazaryeri adı yeri 6 → 3; PayTR güven ifadesi 2 blok → 1; "Yerli altyapı" 2 → 0; dört jargon ifadesi yeniden yazıldı |
| F-15 | "Nasıl çalışır?" `/rehber` indeksine gidiyordu (adım gösterimi yok) | **Kapatıldı.** Aynı sayfadaki üç adımlı bölüme çapa (`#nasil-calisir`) | `tsc --noEmit` çıkış 0; `next build` TypeScript adımı çapayı kabul etti; üç test güncellendi |
| F-16 | "Pilot kontenjanı sınırlı." sayısız, doğrulanamayan kıtlık iddiası | **Kapatıldı.** Erken erişim ifadesi | `PILOT_BODY` testte kilitli |

**Sahip kararı bekleyen iki madde** (koddan doğrulanamayan): "İlk 5" kapasite iddiası ve "birebir kurulum" hizmet vaadi. Ayrıntı §8.

---

## 2. Ticari gerekçe

### F-06 — Pilot konumlandırması
- Eski yedek satırlar ürün özelliği listesiydi ("4 pazaryeri entegrasyonu", "4 ücretsiz açık araç"). Bunlar yukarıdaki güven rozetlerini ve kanal bölümünü tekrarlıyordu; erken benimseyen satıcıya karar verdirecek bir şey söylemiyordu.
- Yeni dört kart satın alma kararındaki riski azaltan somut taahhütleri taşır: 30 gün, doğrulama dışında aylık ücret yok, dönem sonu iptal, kurucu ekiple kurulum, doğrudan iletişim kanalı. Süre ve bedel `TRIAL_PERIOD_DAYS` ve `TRIAL_VERIFY_LINE` sabitlerinden; iptal cümlesi `TRIAL_CANCEL_LINE` sabitinden gelir.
- Şeride ikinci bir pilot CTA eklenmedi. `tests/ui/pricing-proof-surface.test.ts` (Faz 5 / P2) şeridin `PILOT_CONTACT_HREF` ve `data-home-pilot` içermemesini şart koşuyor. Başvuru çağrısı ana sayfada ürün bölümünden sonra çizilen `PilotBanner` ile kaldı.

### F-15 — Seçenek A: çapa
- Eski hedef `/rehber` bir indeks sayfasıydı (15 yazı, adım gösterimi yok). "Nasıl çalışır?" niyetine yanıt vermeden ziyaretçiyi huniden çıkarıyordu.
- Seçilen çapa aynı sayfadaki "Ücretsiz dene → Sonucu gör → Paket seç" bölümüne iner. Bölümde adım görseli var ve her adım zaten bir eyleme bağlı (`/tezgah?tool=tetkik`, `/tezgah?tool=ecommerce`, `/fiyatlandirma`). Ziyaretçi sayfadan ayrılmadan cevabı görür.
- Seçenek B (kayıtsız Kâr Hesaplama'ya gitmek) reddedildi: "Nasıl çalışır?" etiketi bir açıklama vaat ediyor, hedef bir hesaplayıcı. Bu niyet uyuşmazlığı yaratır. Hesaplayıcı zaten "Açık araçlar" ve "Hızlı giriş" bölümlerinde bağlı.
- Bölümün kaşı "Nasıl başlarım?" → "Nasıl çalışır?" yapıldı; ziyaretçi bağlantıyı tıkladığında etiketle aynı başlığı görür.

### F-16 — Kıtlık iddiası
- `PILOT_BODY` sabitindeki "Pilot kontenjanı sınırlı." ifadesinin arkasında bir sayaç yok: kalan kontenjanı okuyan bir sorgu ya da kota sabiti kodda bulunmadı. Doğrulanamayan kıtlık, güveni ilk ziyarette düşürür.
- Yerine dürüst bir erken erişim ifadesi kondu. Bu metin `PilotBanner` üzerinden ana sayfada, `/e-ticaret` ve `/fiyatlandirma` sayfalarında da görünür (ortak sabit).

---

## 3. Değişen metinler (öncesi → sonrası)

### 3.1 Pilot kopyası — `lib/copy/pilot-program.ts:19` (`PILOT_BODY`)

- **Öncesi:** "Pilot kontenjanı sınırlı. Başvuru formu konu ve mesajı hazır açar; mağaza bağlantını ve pazaryerini yazman yeterli. İkinci kanal olarak WhatsApp'tan da hazır mesajla yazabilirsin."
- **Sonrası:** "Erken erişim dönemi: kurulum ve ilk destek doğrudan ekipten. Başvuru formu konu ve mesajı hazır açar; mağaza bağlantını ve pazaryerini yazman yeterli. İkinci kanal olarak WhatsApp'tan da hazır mesajla yazabilirsin."

Kopya `components/pricing/pilot-banner.tsx` içinde değil, bu sabitte durur; banner yalnız çizer. (Tespit raporu F-16'yı banner dosyası olarak göstermişti.)

### 3.2 Yedek şerit başlığı — `components/public/home-social-proof-strip.tsx:125`

- **Öncesi:** "Doğrulanabilir ürün gerçekleri"
- **Sonrası:** "Kurucu pilot programı · Doğrudan destek"

### 3.3 Yedek satırlar — `lib/pricing/home-trust-badges.ts:71-98` (`HOME_PROOF_FALLBACK_LINES`)

Dört satırın tamamı değişti; kimlikler de yeniden adlandırıldı. Yedek şerit yalnız sayaçlar eşiğin altındayken görünür.

| Öncesi `id` | Öncesi etiket / ipucu | Sonrası `id` | Sonrası etiket / ipucu |
|---|---|---|---|
| `channels` | "4 pazaryeri entegrasyonu" / "Trendyol, Hepsiburada, Amazon TR, N11 tek panelde." | `trial` | "İlk 30 gün ücretsiz" / `TRIAL_VERIFY_LINE`: "Bugün yalnız 1,00 TL kart doğrulama bedeli tahsil edilir; 30 gün boyunca aylık ücret alınmaz." |
| `free-tools` | "4 ücretsiz açık araç" / "Kayıt veya kart istemeden çalışan analiz ve hesaplama sayfaları." | `founder` | "Kurucu ekiple birebir kurulum" / "Mağazanı ekiple birlikte bağlarsın; kurulum adımları birlikte ilerler." |
| `payments` | "PayTR 3D Secure ve e-Arşiv fatura" / "Kart platformda saklanmaz; ödeme PayTR üzerinden, fatura e-postana iletilir." | `cancel` | "Tek tıkla iptal" / `TRIAL_CANCEL_LINE`: "Dönem sonu iptali tek tıkla mağaza panelinden yapılır; erken iptal cezası yok." |
| `local` | "KVKK aydınlatma metni yayında" / "Yerli altyapı — TRY, KDV ve Türkiye pazaryeri diliyle çalışır." | `contact` | "Ekiple doğrudan iletişim" / "E-posta veya WhatsApp üzerinden ekibe yazarsın." |

Kaynaklar: `TRIAL_VERIFY_LINE` ve `TRIAL_CANCEL_LINE` `lib/pricing/trial-copy.ts` içinde; kart doğrulama cümlesi `components/commerce/os-cockpit.tsx:181` ile aynı biçimde. `TRIAL_PERIOD_DAYS = 30`.

### 3.4 Güven rozeti — `lib/pricing/home-trust-badges.ts:35-37` (`HOME_TRUST_BADGES`, `id: "local"`)

- **Öncesi:** etiket "Yerli altyapı" / ipucu "TRY, KDV ve Türkiye pazaryeri diliyle çalışan iş araçları."
- **Sonrası:** etiket "KDV dahil TL hesabı" / ipucu "Satış fiyatını KDV dahil gir; komisyon ve kargo net kârından düşülür."
- **Kanıt:** `lib/commerce/marketplace-profit-audit.ts:6` modül açıklaması ("Komisyon, KDV dahil satış fiyatı üzerinden düşer.") ve `:117` ("Satış fiyatını KDV dahil TL olarak yaz."). Kargonun net kârdan düşülmesi H1 açıklamasındaki "komisyon, kargo ve indirim sonrası gerçek kârını gör" vaadiyle aynı.

### 3.5 Ana sayfa metinleri — `lib/copy/sen-voice/public.ts`

| Satır | Alan | Öncesi | Sonrası | Bulgu |
|---|---|---|---|---|
| 68 | `buildHref` | `"/rehber"` | `"#nasil-calisir"` | F-15 |
| 74 | `primaryHint` | "Trendyol, Hepsiburada, Amazon TR, N11 tek panelde." | "Fiyatı ve koşulları planlar bölümünde görürsün." | F-09 |
| 126 | `chainKicker` | "Nasıl başlarım?" | "Nasıl çalışır?" | F-15 |
| 157 | `tracks[0].body` | "Trendyol, Hepsiburada, Amazon TR ve N11 tek panelde durur." | "Sipariş ve stok tek panelde durur; komisyon ve kargo sonrası kârını da görürsün." | F-09 |
| 212 | `resources[1].body` (Web Site Analizi) | "Sitenin SEO, ikna ve dönüşüm karnesini ölç; eksikleri hazır çözümlerle gör." | "Sitenin SEO ve satış performansını ölç; eksikleri hazır çözümlerle gör." | F-09 |
| 233 | `resources[4].body` (Pazaryeri Kâr Hesaplama) | "Satış fiyatı, maliyet, kargo ve komisyondan tahmini katkı kârını ve başabaş fiyatını kayıt olmadan görürsün." | "Satış fiyatını, maliyeti, kargoyu ve komisyonu gir; net kârını ve zarar etmeden satabileceğin en düşük fiyatı kayıt olmadan görürsün." | F-09 |

### 3.6 Hibe bileşeni — `components/hibe/grant-eligibility-widget.tsx:89`

Bileşen ana sayfada `GrantEligibilityWidget` olarak çizilir; tespit raporunun F-09 listesindeki ifade burada bulundu.
- **Öncesi:** "Sonuç açık çağrılarla kural tabanlı eşlemeden gelir."
- **Sonrası:** "Sonuç, açık çağrıların şartlarını işletme bilgilerinle karşılaştırarak çıkar."
- **Doğruluk kontrolü:** Bileşen yorumu eşlemenin deterministik olduğunu ve skorun LLM kullanmadığını söylüyor; yeni cümle bu mantığı anlatıyor.

### 3.7 Çapa ve bölüm — `app/(public)/page.tsx:325-326`

Değer zinciri bölümüne `id="nasil-calisir"` ve `scroll-mt-24` eklendi. `scroll-mt-24`, `components/public/public-top-bar.tsx:52` içindeki `sticky top-0 z-40` üst çubuğun çapa hedefini kapatmasını önler.

---

## 4. Bulgu bazlı tedavi

### F-06
- **Kök neden:** Sayaçlar `HOME_PROOF_MIN_COUNT` (10) altında kaldığında yedek şerit kendi ürün iddialarını tekrarlıyordu; ziyaretçiye kanıt yerine özellik listesi gösteriyordu.
- **Değişiklik:** §3.1–3.3. Veri akışı, eşik (`lines.length > 0`) ve dal yapısı değişmedi; yalnız yedek içerik ve başlık.
- **Sahte veri:** Yok. Sayılar koddan (`TRIAL_PERIOD_DAYS`) ya da sabit metinden gelir. Müşteri sayısı, referans ya da yorum eklenmedi.

### F-09
- **Pazaryeri adları (6 → 3):** H1 açıklaması (e2e testinde sabit), kanal rozetleri (tek kanonik liste) ve Commerce kartı (`tests/ui/home-products-surface.test.ts:110-113` dört adı pinliyor) korundu. Hero ipucu, hızlı giriş kartı ve yedek şeritteki kanal satırı kaldırıldı.
- **PayTR (2 blok → 1):** Yedek şeritteki "PayTR 3D Secure ve e-Arşiv fatura" satırı kalktı; güven ifadesi yalnız "Güven ve şeffaflık" bloğunda kaldı.
- **"Yerli altyapı" (2 → 0):** Rozet etiketi ve yedek satırın ipucu değişti; ifade artık ana sayfa kaynaklarında yok.
- **Güven rozetleri:** Dört rozet zaten tek bir bloktaydı ("Güven ve şeffaflık"); çoğaltan ikinci güven bloğu (yedek şerit) kalktı. `COMMERCE_TRUST_LINES` ("API anahtarların şifreli saklanır", "Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez") "Pazaryeri kanalları" bölümünde kaldı; bu iki satır kanal entegrasyonunun sınırını anlatır, tekrar değildir.
- **Jargon:** Dört ifade yeniden yazıldı (§3.4, §3.5, §3.6). "Türkiye pazaryeri diliyle" ifadesi ana sayfa kaynaklarında kalmadı.

### F-15
- **Kök neden:** İkincil CTA, cevabı olmayan bir indekse bağlıydı.
- **Değişiklik:** §3.5 (`buildHref`, `chainKicker`), §3.7 (çapa). Seçenek A (§2).
- **Doğrulama:** `tsc --noEmit` çıkış 0; `next build` içindeki TypeScript adımı da `#nasil-calisir` çapasını kabul etti. Birim testleri ve e2e'deki href beklentileri güncellendi (§5). E2E çalıştırılmadı (§8).

### F-16
- **Kök neden:** Statik kıtlık ifadesi; arkasında sayaç yok.
- **Değişiklik:** §3.1.
- **Doğrulama:** `tests/ui/pricing-proof-surface.test.ts`: `PILOT_BODY` "Erken erişim dönemi" içerir, "kontenjan" içermez.

---

## 5. Test güncellemeleri

| Dosya | Değişiklik | Neden |
|---|---|---|
| `tests/ui/public-home-cta-surface.test.ts` | `buildHref` beklentisi `"#nasil-calisir"`; sayfada `id="nasil-calisir"` doğrulaması eklendi | F-15 |
| `tests/tezgah/surface.test.ts` | `buildHref` beklentisi `"#nasil-calisir"` | F-15 |
| `tests/e2e/faz1-nav.spec.ts` | "Nasıl çalışır?" bağlantısının `href` beklentisi `"#nasil-calisir"` | F-15 (çalıştırılmadı) |
| `tests/ui/pricing-proof-surface.test.ts` | Yeni `it`: yedek satır kimlikleri sırası; etiket ve ipucunda Trendyol / Hepsiburada / PayTR / Yerli / kontenjan yok; başlık var; eski başlık ve "pazaryeri diliyle" yok | F-06, F-09 kilidi |
| `tests/ui/pricing-proof-surface.test.ts` | Pilot testine: `PILOT_BODY` "Erken erişim dönemi" içerir, "kontenjan" içermez | F-16 kilidi |

Yeni `it` testi mevcut `readSrc` yardımcısını kullanıyor; yeni test dosyası eklenmedi.

---

## 6. Doğrulama kapıları ve sonuçları

| Komut | Sonuç | Not |
|---|---|---|
| `npx tsc --noEmit` | Çıkış 0, çıktı yok | `typedRoutes` altında `#nasil-calisir` kabul edildi |
| `npx vitest run` (hedefli, 10 dosya) | 10/10 dosya, 94/94 test | `pricing-proof-surface`, `public-home-cta-surface`, `tezgah/surface`, `home-products-surface`, `copy/seo-surface`, `copy/sen-axis-surface`, `brand-mark-surface`, `home-resources-surface`, `kernel/treatment-2026-12-p0`, `commerce/e-ticaret-vitrine-surface` |
| `npx vitest run` (tam) | **500/500 dosya, 3248/3248 test, çıkış 0** (süre 291 sn) | Paket A tabanı 500 dosya / 3247 test; fark bu paketteki tek yeni `it` |
| `npm run verify:sen-axis` | OK — 1068 dosya | |
| `npm run verify:copy-tone` | OK — 600 dosya, 0 hata, 0 uzun cümle uyarısı | |
| `npm run verify:api-auth -- --check` | OK — 227 rota (session 140, public 37, closed 11, cron 2, admin 25, webhook 12, hybrid 0, internal 0) | |
| `npm run verify:boundaries` | OK | |
| `npx next build` | Çıkış 0; "Compiled successfully in 26.1s", TypeScript geçti, 227 sayfa üretildi | Next 16.4.5 |
| `npx eslint` (değişen 10 dosya) | Çıkış 0 | Tüm proje `npm run lint` çalıştırılmadı (Paket A'da da kapı değildi) |

Vitest çıktısında `ECONNREFUSED 127.0.0.1:3000` günlükleri var. Bunlar bazı testlerin yerel sunucu denemesinden geliyor; testler geçti. Paket A'nın belirttiği ön koşul dışı gürültüdür.

Çalıştırılmayanlar: `verify:junior-*` (Junior içeriği ve şablonu değişmedi), `verify:paytr-reconciliation-seals` (kasa ve ödeme koduna dokunulmadı).

---

## 7. Değişen dosyalar (Paket B)

| Dosya | Satır(lar) | Bulgu |
|---|---|---|
| `lib/copy/pilot-program.ts` | 19 | F-16 |
| `lib/pricing/home-trust-badges.ts` | 2 (import), 35–37 (rozet), 71–98 (yedek satırlar); `FREE_AUDIT_TOOL_PATHS` ve `PAGE_SEO` importu kaldırıldı | F-06, F-09 |
| `components/public/home-social-proof-strip.tsx` | 125 | F-06 |
| `lib/copy/sen-voice/public.ts` | 68, 74, 126, 157, 212, 233 | F-09, F-15 |
| `components/hibe/grant-eligibility-widget.tsx` | 89 | F-09 |
| `app/(public)/page.tsx` | 325–326 | F-15 |
| `tests/ui/pricing-proof-surface.test.ts` | import'lar, yeni `it`, pilot assertion'ları | F-06, F-16 |
| `tests/ui/public-home-cta-surface.test.ts` | 42, 46 | F-15 |
| `tests/tezgah/surface.test.ts` | 51 | F-15 |
| `tests/e2e/faz1-nav.spec.ts` | 18–21 | F-15 |
| `docs/GENEL_TEDAVI_RAPORU_B.md` | yeni | Rapor |

`next-env.d.ts` (2 satır fark) `next build` tarafından otomatik üretilir ve Paket A'da da değişmişti; bu pakette elle düzenlenmedi.

---

## 8. Açık karar maddeleri ve takip

1. **"İlk 5" kapasite iddiası (sahip kararı).** `PILOT_HEADLINE` ("İlk 5 pazaryeri satıcısı için ücretsiz kurulum ve kârlılık analizi") ve `PILOT_CONTACT_SUBJECT` ("PILOT | İlk 5 Satıcı Pilot Başvurusu") sayısal bir sınır taşıyor. Kodda bu sınırı izleyen bir sayaç ya da kota sabiti yok. F-16 kapsamı yalnızca "kontenjan sınırlı" ifadesiydi; başlık ve konu satırı testlerle sabitlendiği için değiştirilmedi. Sahip ya bu sınırı doğrulamalı ya da kaldırmalı.
2. **"Birebir kurulum" vaadi (sahip onayı).** "Kurucu ekiple birebir kurulum" ve "Mağazanı ekiple birlikte bağlarsın" kartları sahibin önerdiği ifadelerdir. Kodda yalnızca "ücretsiz kurulum" (PILOT_HEADLINE) var. Kurulumun fiilen ekip tarafından yapıldığı yayından önce teyit edilmeli.
3. **Tek tıkla iptal.** `TRIAL_CANCEL_LINE` koddan geliyor, ama canlı iptal akışı bu pakette test edilmedi (Genel Tespit Raporu'ndaki sınır notu geçerli).
4. **Eskiyen yorumlar (değiştirilmedi).** Yorum politikası gereği dokunulmadı; güncellenmeleri gerekenler:
   - `lib/copy/sen-voice/public.ts` 60–65: `buildHref` açıklaması hâlâ "Rehber'i açar" diyor.
   - `components/public/home-social-proof-strip.tsx` 17 ("yerli altyapı rozetleri") ve 115–116 ("doğrulanabilir ürün gerçekleri basılır").
   - `lib/pricing/home-trust-badges.ts` 65–67: "doğrulanabilir ürün gerçekleri … kamu araç rotaları".
   - `tests/tezgah/surface.test.ts` 48–49: "ikincil eylem Rehber'i (`/rehber`) açar".
5. **Kalan tekrarlar ve kapsam dışı ifadeler.**
   - Commerce kartındaki pazaryeri adları (`products[0].body`) testle pinli; bilinçli olarak korundu.
   - Hibe bileşeninde "Tarama ücretsizdir" aynı kartta iki kez geçiyor (`grant-eligibility-widget.tsx` 88 ve 175). Tespit raporunun F-09 tekrar listesinde; bu pakette kapsam dışı bırakıldı.
   - "ikna ve dönüşüm karnesi" ana sayfa dışında da geçiyor: `lib/copy/guides.ts:340`, `lib/copy/seo.ts:214`, `app/tezgah/page.tsx:71`, `components/tezgah/workbench.tsx:3155`.
   - "tahmini katkı kârını ve başabaş fiyatını" kâr hesaplama sayfasında da geçiyor: `lib/copy/seo.ts:223`, `app/(public)/pazaryeri-kar-hesaplama/page.tsx:32`.
   - `SEN_VOICE.public.home.trust`, `trustTitle` ve `trustEyebrow` ana sayfada basılmıyor, ama testlerde pinli.
6. **Doğrulanmayanlar.** Playwright e2e (`tests/e2e/faz1-nav.spec.ts`) güncellendi, çalıştırılmadı. Çapa kaydırma ofseti (`scroll-mt-24`) ve yedek kartların mobil yerleşimi tarayıcıda görsel olarak kontrol edilmedi.
