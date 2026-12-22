# 07 — Final İnceleme: Ana Sayfa Güven Şeridi (C1) & Edge Cache (P1) Tespit Raporu

**Kapsam:** `lib/pricing/home-social-proof.ts`, `lib/pricing/home-trust-badges.ts`, `app/(public)/page.tsx`, `app/layout.tsx`, `proxy.ts`, `lib/kernel/security/edge-guard.ts`, `next.config.ts`, `vercel.json`
**Tür:** Sadece tespit ve tasarım — kod değişikliği yapılmadı.
**Tarih:** 22.12.2026

---

## 1. Yönetici Özeti

1. **[Orta] C1 — Sosyal kanıt eşiği altında "boşluk" aslında kapalı; eksik olan ikinci katman.** `HomeSocialProofStrip` iki katman basar: her zaman görünen 4 güven rozeti (`HOME_TRUST_BADGES`, `lib/pricing/home-trust-badges.ts:14-36`) ve yalnız `HOME_PROOF_MIN_COUNT=10` (`lib/pricing/home-social-proof.ts:47`) üstünde basılan gerçek sayaçlar. Sayaçlar DB'den okunur, uydurma yok — ilke doğru. Ancak rozet katmanı **statik 4 maddeyle** sınırlı; "canlı mimari sayılar" ve "pilot akışı" gibi doğrulanabilir ek güven unsurları kullanılmıyor. Kazanç: bir kopya + tip genişletmesi, sıfır DB maliyeti.

2. **[Yüksek] P1 — `no-store`'un kökü tek satırda değil, üç ayrı istek-bağımlı API'de.** `app/layout.tsx` içinde `await cookies()` (`:91`) + `RequestBoundCsp` içindeki `await connection()` (`:79-82`) + `Ga4Bootstrap` içindeki `await headers()` (`components/kernel/ga4-bootstrap.tsx:32`) — üçünün herhangi biri tüm rotayı dinamik yapar. Yani **bugün sitedeki hiçbir HTML sayfası edge'de cache'lenemez**; her kamu sayfası istekte fra1 Node fonksiyonunda render edilir.

3. **[Yüksek] P1 — Nonce-CSP tasarım gereği dinamik render istiyor; "sadece layout'tan cookies()'i kaldırmak" yetmez.** Kenar her istekte yeni nonce üretir (`proxy.ts:117` `createEdgeNonce`) ve `x-nonce` istek başlığıyla Next'e taşır (`attachEdgeNonceRequestHeaders`, `edge-guard.ts:398-407`). Next, statik/ISR sayfada build anında nonce basamaz → nonce'lu CSP ile cache'lenebilir HTML **birlikte yaşayamaz**. Çözüm sayfa bazlı CSP profili gerektirir (bkz. §3).

4. **[Orta] P1 — Proxy her HTML isteğinde oturum/JWT + olası DB kapıları çalıştırır.** `resolveEdgeSessionState` (`proxy.ts:242`), `resolveVerifiedCustomDomainSlug` (`:185`), ilan/vize varlık kapıları (`:317-351`) kamu sayfalarında da koşar. Cache'lenebilir sayfalarda erken-çıkış fast-path'i TTFB'yi ikinci kez düşürür.

5. **[Düşük] Doğrulanmış olumlu:** `/` zaten `HomeSocialProofSlot`'u `Suspense` içinde akıtıyor (`page.tsx:258-260`) ve sayaçlar 600 sn içerik önbelleğinde (`HOME_PROOF_CACHE_TTL_SECONDS`, `home-social-proof.ts:118`). Statik varlıklar `IMMUTABLE_STATIC_CACHE` ile doğru mühürlü (`next.config.ts` headers bloğu). Altyapı doğru; sorun kapsamın tamamının dinamik olması.

---

## 2. C1 — Dürüst Sosyal Kanıt & Güven Şeridi

### 2.1 Mevcut durum (kanıt)

- Eşik: `HOME_PROOF_MIN_COUNT = 10` — `lib/pricing/home-social-proof.ts:47`. Altında `buildHomeProofLines` boş dizi döner (`:64-100`), `HomeSocialProofStrip` sayaç bölümünü hiç basmaz (`components/public/home-social-proof-strip.tsx:43-76`).
- Sayaçlar gerçek: `yetkinCvSeal` (≥ `YETKINCV_PASS_SCORE`), `publicCards`, `tezgahOutput`, `DISTINCT userId` uzman — `home-social-proof.ts:114-145`.
- Her zaman basılan katman: `HOME_TRUST_BADGES` — PayTR 3D Secure, ücretsiz deneme, e-Arşiv fatura, yerli altyapı (`home-trust-badges.ts:14-36`).
- Pilot kopyası zaten var ve **gerçek bir taahhüt**: `PILOT_HEADLINE = "İlk 5 pazaryeri satıcısı için ücretsiz kurulum ve kârlılık analizi"` (`lib/copy/pilot-program.ts:15-19`), `COMMERCE_TRUST_LINES` (`:10-13`).
- 4 pazaryeri entegrasyonu kodda sabit: `COMMERCE_CHANNELS = ["TRENDYOL","HEPSIBURADA","AMAZON","N11"]` (`lib/commerce/marketplace-types.ts:1`) — her biri kendi `*-client.ts`/`*-sync.ts` dosyasına sahip.

### 2.2 Tasarım önerisi — "eşik altı" güven katmanı (uydurma yok)

Eşik altında basılacak her unsur **kodda doğrulanabilir** olmalı. Önerilen üç kaynak, hepsi mevcut gerçeklerden türetilir:

| # | Öğe | Doğrulama kaynağı | Not |
|---|-----|-------------------|-----|
| C1-a | **4 pazaryeri entegrasyon rozeti** (Trendyol, Hepsiburada, N11, Amazon) | `COMMERCE_CHANNELS` (`marketplace-types.ts:1`) + `lib/commerce/{trendyol,hepsiburada,n11,amazon}-client.ts` | "Entegrasyonlar" değil "desteklenen kanallar" dili; `COMMERCE_TRUST_LINES`'taki onay sınırı hint olarak eklenir. |
| C1-b | **Pilot program şeridi** — "İlk 5 satıcıya ücretsiz kurulum + kârlılık analizi", e-posta/WhatsApp CTA | `PILOT_HEADLINE/BODY/EMAIL_CTA/WHATSAPP_CTA` (`pilot-program.ts:15-23`) | Zaten `/fiyatlandirma`'da kullanılıyor; ana sayfada aynı bileşen/CTA tekrarı. Kontenjan "5" kopyada sabit — sayaç değil, taahhüt metni; değişirse tek yerden güncellenir. |
| C1-c | **Ücretsiz araç/vitrin sayıları** — ör. "6 ücretsiz hesaplama aracı", "N sözlük terimi", "N açık kaynak rehber" | Sayfa envanteri statik sayılabilir (`app/(public)/{tetkik,kargo-desi-hesaplama,pazaryeri-kar-hesaplama,sanal-pos-komisyon-hesaplama,sozluk,rehber}`); sözlük terimi sayısı `sozluk/[terim]` `generateStaticParams`'tan, rehber modül sayısı `lib/rehber/*`'tan **build/istek anında değil, tek seferlik import** ile okunur | Sayaç DB'siz; `loadHomeSocialProof`'a değil ayrı saf fonksiyona (`buildHomeCapabilityLines`) ait. Eşik mantığı aynı `isPublishableProofCount`'u kullanır — 0 ise satır basılmaz. |

**Uygulama şekli (tasarım):**
- `HomeProofLine.id` union'ına `"channels" | "tools" | "pilot"` eklenmez; pilot ayrı bir `aside`/CTA bloğu, kanallar ve araçlar mevcut `lines` mekanizmasına yeni `id`'lerle girer. Böylece `lines.length === 0` koşulu "sayaç da yok" durumunu bozmaz — rozet katmanı zaten her zaman basılıyor.
- `buildHomeProofLines` saf fonksiyon kalır; yeni sayaçlar `loadHomeSocialProof`'a **ek sorgu** olarak değil, `COMMERCE_CHANNELS.length` ve statik envanterden beslenir → 600 sn cache ve `Promise.all` yapısı (`home-social-proof.ts:128-138`) değişmez.
- Metin disiplini: "X doğrulanmış uzman" gibi sosyal-kanıt dili **sayısal iddialara** ayrılır; "4 pazaryeri kanalı desteklenir" gibi **yetenek iddiası** `hint`'te sınır cümlesi taşır (`COMMERCE_TRUST_LINES` birebir). Uydurma yorum, referans, "beğenen" sayısı yok.

**Dürüstlük risk notu:** C1-c'deki "araç sayısı" sayfalar eklenip çıkarıldıkça değişir → sayı hardcode edilmemeli, rota/sozluk envanterinden türetilmeli; aksi hâlde sayfa silindiğinde yalan rozet basılır. Bu, rapordaki tek "dinamik doğrulama" gerektiren öğedir.

---

## 3. P1 — Edge Cache & TTFB Analizi

### 3.1 `no-store`'un anatomisi (kanıt zinciri)

| Katman | Kanıt | Etki |
|--------|-------|------|
| `app/layout.tsx:91` | `(await cookies()).get(COOKIE_CONSENT_COOKIE)` — her sayfada | Tüm rotalar dinamik → `Cache-Control: private, no-store` |
| `app/layout.tsx:79-82, 95-97` | `RequestBoundCsp` → `await connection()` | Aynı; yorumu zaten kabul ediyor: "`no-store` / dinamik tutar — kenar cache yok (TTFB bedeli)" |
| `components/kernel/ga4-bootstrap.tsx:32-35` | `await headers()` → `x-nonce`, `x-rail-pathname` | Üçüncü bağımsız dinamik API; `Suspense` onu sarmaz çünkü `headers()` await'i component gövdesinde, boundary dışında çözülür |
| `proxy.ts:117, 463` + `edge-guard.ts:353-355, 398-407` | İstek başına `createEdgeNonce()` → `x-nonce` istek başlığı → Next script'lere nonce basar | **Nonce'lu CSP = build'de basılamaz HTML**; statik sayfa + per-request nonce birlikte olmaz |
| `proxy.ts:242-247` | `resolveEdgeSessionState` her istekte | JWT/cookie'siz istekte ucuz ama async; cache'lenebilir sayfada boşa iş |
| `proxy.ts:185, 317-351` | Custom domain slug, ilan slug, `/vize` id kapıları | Yalnız ilgili path'lerde DB; `/`, `/tetkik` gibi yollarda atlanır |
| `vercel.json` | `regions: ["fra1"]` | TTFB kökeni Node fonksiyonu; CDN önbelleği boşsa her istek fra1'e gider |

### 3.2 Sayfa bazlı cache matrisi

**A — Zaten `force-dynamic` / kendi dinamik API'si olanlar (değişiklik önerilmez, `no-store` kalır):**

| Rota | Neden dinamik | Kanıt |
|------|---------------|-------|
| `/kasa`, `/kasa/donus`, `/dashboard`, `/admin/*`, `/panel/*`, `/profil`, `/cuzdan`, `/pasaport`, `/magazam*` | Oturum + kişisel veri | `edge-guard.ts:59-73` `PROTECTED_KERNEL_PATHS`; `app/(public)/kasa/donus/page.tsx:31-35` searchParams |
| `/magaza/[slug]` | `headers()` + ödeme/ sipariş query | `app/(public)/magaza/[slug]/page.tsx:69-96` |
| `/ilan`, `/ilan/[slug]`, `/ilan/[slug]/aday/[token]`, `/kurumsal`, `/kurumsal/ilanlar` | `force-dynamic` + DB (ilan durumu, doğrulama rozeti) | `app/(public)/ilan/page.tsx:10`, `ilan/[slug]/page.tsx:14`, `kurumsal/page.tsx:13`, `kurumsal/ilanlar/page.tsx:30` |
| `/e-ticaret`, `/hibe`, `/tezgah`, `/tezgah/sitelerim`, `/junior`, `/junior/checkout`, `/career`, `/career/vitrin`, `/freelancer` | `force-dynamic` / `searchParams` / oturum | `e-ticaret/page.tsx:20,89-93`, `hibe/page.tsx:19`, `tezgah/page.tsx:19-23`, `junior/page.tsx:26,39-44`, `career/page.tsx:67-75`, `career/vitrin/page.tsx:39-64` |
| `/vize/[id]`, `/v/[slug]` | DB mühür/vitrin okuması | `(hosted)/v/[slug]/page.tsx:27`; vize sayfası `loadLatestYetkinCvCard` zinciri |
| `/rehber`, `/fiyatlandirma` | `searchParams` (modül/ödeme durumu) | `rehber/page.tsx:42-46`, `fiyatlandirma/page.tsx:538-545` — **refactor adayı**, aşağıda |

**B — Statik adayı (kendi dinamik API'si YOK; tek engel kök layout + nonce-CSP):**

| Rota | Dinamik API taraması | Önerilen profil |
|------|----------------------|------------------|
| `/` (ana sayfa) | Yok (sayfa kendisi saf; `HomeSocialProofSlot` Suspense'li DB okur — 600 sn cache'li) | ISR `revalidate≈600` + sayfa-içi dinamik delik (aşağıda) |
| `/tetkik`, `/kargo-desi-hesaplama`, `/pazaryeri-kar-hesaplama`, `/sanal-pos-komisyon-hesaplama` | Yok — istemci hesaplayıcıları | Tam statik / ISR uzun TTL |
| `/sozluk`, `/sozluk/[terim]` | `generateStaticParams` + `dynamicParams=false` (`sozluk/[terim]/page.tsx:14,18`) | Zaten SSG adayı; tek engel layout |
| `/legal/[slug]` | `generateStaticParams` + `dynamicParams=false` (`legal/[slug]/page.tsx:28,33`) | Aynı |
| `/hakkimizda`, `/iletisim` | Yok (form istemci tarafı varsayımı — doğrulanmalı) | Statik/ISR |
| `/robots.txt`, `/sitemap.xml`, `/manifest.ts`, `/llms.txt` | `sitemap.ts:79 force-dynamic`; `llms.txt/route.ts:25,116` zaten `s-maxage=3600, swr=86400` basıyor | `sitemap` dinamik kalabilir (DB'siz ama force-dynamic); `llms.txt` emsal: aynı header deseni HTML'e taşınabilir |

### 3.3 Hafifletme tasarımı — üç katman

**Katman 1 — Layout'taki üç dinamik API'yi kaldır (düşük risk, ilk adım):**
- `CookieConsentBanner` zaten `"use client"` (`cookie-consent-banner.tsx:1`) ve tercihi `persistCookieConsent` ile kendisi yazıyor (`:23-26`). Sunucunun `cookies()` okumasının tek işlevi banner'ı **hiç basmamak**. Alternatif: banner'ı her zaman SSR'a sokup client'ta `document.cookie` ile gizlemek → onaylı kullanıcıda kısa banner flash'i (FOUC) riski; kabul edilebilirse `cookies()` tamamen düşer. Daha temiz yol: `proxy.ts` zaten `request.cookies` okuyor (`:230, 398`) — `x-rail-consent` gibi bir istek başlığı eklenip client bileşenine **SSR prop yerine** ilk boyamada `document.cookie` fallback'iyle taşınması; ya da Next 16 PPR/`cacheComponents` altında `cookies()`'i `<Suspense>` içine alıp statik kabuk + akış dinamik delik kullanmak (**doğrulanmalı**: bu repoda Next 16.3, `connection()` yorumu PPR'dan bahsetmiyor — `next.config.ts`'te `cacheComponents`/`ppr` anahtarı görülmedi; etkinse büyük kazanç, değilse banner client'a taşınmalı).
- `Ga4Bootstrap`'in `headers()` ihtiyacı yalnız nonce + pathname. Nonce'suz CSP profili seçilen sayfalarda GA etiketi nonce'suz basılabilir (`ga4-bootstrap.tsx:18-21` yorumu bunu zaten öngörüyor: "nonce'suz: CSP strict-dynamic altında engellenir, ölçüm düşer — sayfa düşmez"). pathname için `x-rail-pathname` zaten kenarın yazdığı başlık; static sayfada `isGa4PrivatePath` false döneceği için GA basılabilir — consent client'a taşındığında `initialChoice` da client'tan gelir.
- `connection()` (`RequestBoundCsp`) tek işi sayfayı dinamik tutmak; nonce mimarisi değişmeden **kaldırılamaz** — aşağıdaki Katman 2'ye bağlı.

**Katman 2 — Sayfa bazlı CSP profili (asıl tasarım kararı):**
Nonce-CSP ile public cache **yapısal olarak bağdaşmaz**: cache'lenen HTML'deki nonce herkese açık olur ve nonce'un "istek başına sırrı" ortadan kalkar. Üç gerçekçi profil:

| Profil | Kapsam | CSP | Cache | Risk |
|--------|--------|-----|-------|------|
| **P-nonce (mevcut)** | Oturum, kasa, ödeme, formlar, `/magaza`, `/vize`, panel | `script-src 'self' 'nonce-X' 'strict-dynamic' …` (mevcut `buildEdgeCsp`, `edge-guard.ts:378-396`) | `private, no-store` | Yok — korunur |
| **P-static-hash** | B grubu saf içerik sayfaları | `script-src 'self'` + **build-anı hash'leri** (Next'in inline `__next_f` script'leri için `sha256-` listesi build'de üretilip `x-rail-csp-profile` ile proxy'e sabitlenir) + mevcut connect/img/media/frame direktifleri | `public, s-maxage=300-3600, stale-while-revalidate` | Orta — hash listesi Next sürümüne kırılgan; her deploy'da yeniden üretim şart. Doğrulama: `verify:*` benzeri bir CSP-hash mühür script'i gerekir |
| **P-static-nonce-sabit** | Aynı sayfalar, hash yerine | Build'e sabit tek nonce gömülür (env'den), CSP başlığı ve prerender aynı nonce'u taşır | Aynı | Orta-düşük — nonce artık herkese açık sabit; XSS koruması "keşfedilemezlik"ten "bilinmezlik"e düşer. Saklanan/JSON enjeksiyonunda saldırgan sayfa kaynağından nonce'u okuyabilir → **P-static-hash tercih edilmeli**, bu profil yedek |

**Önerilen hibrit:** proxy'te `PUBLIC_CACHEABLE_PATHS` allowlist'i (B grubu) → bu yollarda `decideEdgeAction`'dan önce erken-çıkış: JWT çözümü, custom-domain DB bakısı, ilan/vize kapıları atlanır; `applyEdgeSecurityHeaders` yerine statik profil başlıkları + `Cache-Control: public, s-maxage=…, stale-while-revalidate=…`. Allowlist dışı her yol bugünkü `seal()` hattından geçer — **fail-closed kalır**.

**Katman 3 — `/` için özel durum:** Ana sayfa B grubunda görünüyor ama `HomeSocialProofSlot` DB okur. Seçenekler: (a) `revalidate = 600` ISR + proof bölümü Suspense dinamik deliği (PPR varsa); (b) proof sayacı zaten 600 sn cache'li olduğundan sayfanın tamamı `revalidate=600` ISR yapılır — 10 dk'lık bayat sayaç kabul edilebilirse en basit yol; bayat sayaç "az önce doğrulandı" güvenini zedelemez çünkü metin "en çok on dakikada bir yenilenir" diyor (`home-social-proof-strip.tsx:71-74`) — **mevcut kopya ISR'ı zaten vaat ediyor**.

### 3.4 Risk analizi

| Risk | Önem | Azaltma |
|------|------|---------|
| Statik sayfada nonce'suz CSP → inline script kırılması | Yüksek (sayfa 500/bozuk) | P-static-hash build-doğrulamalı; deploy öncesi headless smoke (Playwright) CSP ihlal assertion'ı |
| Sabit nonce'un zayıflatması | Orta | Hash profili tercih; nonce-sabit yalnız hash üretilemezse |
| Consent banner FOUC / GA kaybı | Düşük-orta | Client-side okuma + `ga4-bootstrap` yorumundaki kabul edilmiş fallback (`:18-21`) |
| Erken-çıkış allowlist'inin frozen-room/junior-subdomain kararlarını atlaması | Yüksek (güvenlik) | Allowlist yalnız ana host + salt-okur GET/HEAD; `isFrozenShellPagePath`, `isJuniorSubdomainHost`, maintenance kontrolü erken-çıkıştan **önce** kalır (`proxy.ts:120-179` sırası korunur) |
| ISR bayatlığı (fiyat, ilan, pilot kontenjanı değişince 10 dk eski HTML) | Düşük | Yalnız gerçekten statik sayfalara; `/fiyatlandirma` ve `/ilan` gibi dinamik-veri sayfaları B grubuna **alınmaz** |
| `s-maxage`'in PayTR/GA CSP'yi CDN'de dondurması | Düşük | CSP profil başına tek değer; GA ID değişimi env rebuild gerektirir (nadir) |

---

## 4. Uygulama Önceliği (Efor × Etki)

| Sıra | İş | Efor | Etki | Bağımlılık |
|------|-----|------|------|------------|
| 1 | **C1-b + C1-a:** Pilot CTA bloğu + `COMMERCE_CHANNELS` rozetleri `HomeSocialProofStrip`'e ekle (kopya + ~40 satır bileşen) | Düşük | Orta — eşik altındaki güven açığını tamamen kapatır, sıfır DB | Yok; `pilot-program.ts` ve `marketplace-types.ts` hazır |
| 2 | **P1-Katman 1:** Consent'i client'a taşı, `cookies()`/`connection()`/`headers()`'ı layout'tan kaldır; her sayfanın kendi dinamik ihtiyacına göre statik/ISR olup olmadığını ölç | Orta | Yüksek — ama **tek başına yetmez**: nonce-CSP hâlâ dinamik render ister, kazanç sınırlı kalır | Next 16 PPR/`cacheComponents` durumunun `next.config.ts`'te doğrulanması |
| 3 | **P1-Katman 3:** `/` için `revalidate≈600` ISR denemesi (en yüksek trafikli sayfa) | Orta | Yüksek — ana sayfa TTFB'si doğrudan düşer | #2 + CSP profil kararı |
| 4 | **P1-Katman 2:** `PUBLIC_CACHEABLE_PATHS` allowlist + statik CSP profili (hash üretim script'i + smoke testi) | Yüksek | Yüksek — hesaplayıcı/sözlük/legal sayfalarının tamamı CDN'e açılır | #2; hash doğrulama altyapısı yeni iş |
| 5 | **P1-Katman 2 devamı:** Erken-çıkış fast-path (JWT/custom-domain/varlık kapılarını atla) yalnız allowlist yollarında | Orta | Orta — TTFB ikinci kazanç | #4 ile aynı PR'da |
| 6 | `/rehber`, `/fiyatlandirma` searchParams refactor'u (query'yi client state'e taşı) → B grubuna alma | Orta | Düşük-orta | #4 sonrası değerlendir |

**Net tavsiye:** C1 tamamen bağımsız ve hemen yapılabilir. P1'de sıra önemli: önce Katman 1 ile "neyin gerçekten dinamik olması gerektiğini" ölç, sonra `/` için ISR pilotu, en son statik-CSP profili. Nonce-CSP'yi bozmadan public cache'in tek güvenli yolu hash-tabanlı statik profil veya PPR dinamik-delik mimarisidir; ikisi de "layout'tan cookies() silmek"ten daha büyük iş kalemleridir ve rapor bu yüzden "sadece tespit" aşamasında bırakılmıştır.
