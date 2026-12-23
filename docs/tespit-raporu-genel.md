# yetkin.ai — Kapsamlı Genel Tespit Raporu

**Kapsam:** `https://yetkin.ai` canlı sitesi + depo kod tabanı (Next.js 16.3, React 19, Prisma 7, Supabase Auth, PayTR/iyzico ödemeleri).
**Yöntem:** Salt okunur audit. Kod değiştirilmedi; yalnız `docs/tespit-raporu-genel.md` oluşturuldu.
**Kanıt türleri:** dosya yolu + satır, canlı URL HTTP durumu/içerik, `npm run build`, `npm run lint`, `npx vitest run`, `verify:*` betik çıktıları.
**Tarih:** 2026-12-23. Canlı doğrulamalar `https://yetkin.ai` üzerinde yapıldı.

---

## 1. Yönetici Özeti

Sitenin omurgası şaşırtıcı derecede sağlam: 225 API rotasının tamamı auth haritasında mühürlü (`verify:api-auth` OK), `npm run build` tüm prebuild kapılarından (no-secrets, amount-minor, rls-status, v1-contract, idor-seals, runtime-readiness, api-auth, public-size, academy-curriculum, junior-content, junior-audio-manifest, junior-sync) geçerek 24.8 sn'de derlendi, `npm run lint` temiz, `verify:sen-axis` (1056 dosya) ve `verify:boundaries` OK. Güvenlik başlıkları güçlü (nonce'lu CSP + `strict-dynamic`, HSTS preload, `X-Frame-Options: DENY`). SEO altyapısı olgun: canonical + OG + Twitter Card tek `pageMetadata` yardımcısından, 68 URL'lik sitemap, JSON-LD (Organization/WebSite/Breadcrumb/Product/FAQ), robots disallow listesi.

Buna karşılık **para alan üç akışta kod düzeyinde doğrulanmış kırılganlıklar** var: misafir PayTR dönüşü doğrulanmamış bir query parametresiyle "ödeme alındı" bandı basıyor ve iFrame dönüş sinyal yolu bu sayfayı kapsamıyor; üye ödeme iFrame'leri başarıda kapanmıyor (içinde `/cuzdan` veya vitrin sayfası gömülü kalıyor); `/cuzdan` dönüş sayfası `sonuc=fail`'i yok sayıp başarısız ödemeyi "işleniyor" diye gösteriyor. Bunlar doğrudan dönüşüm ve güven kaybı üretir.

| Boyut | Puan | Gerekçe (özet) |
|---|---|---|
| Teknik Sağlık | **7.5/10** | Build/lint/typecheck yeşil, mühür mimarisi disiplinli; ama 1 kalıcı test hatası + `verify:copy-tone` kırmızı + ödeme iFrame dönüş boşlukları |
| Hız / Performans | **6.5/10** | Sistem fontu, zayıf bağımlılık listesi, CDN'e devredilmiş Junior medya; ancak tüm HTML `no-store` dinamik (nonce CSP gereği), edge cache yok, `/fiyatlandirma` 254 KB HTML, sayfa başına çok sayıda client bileşeni |
| SEO | **8/10** | Canonical/OG/JSON-LD/sitemap/robots olgun ve tutarlı; `/pricing` ve `/vize/portal` 404, `lastmod` sabit tarih politikası bilinçli ama statik |
| UX / Dil | **7/10** | Tek `PublicTopBar`/`LegalSiteFooter`, sen/siz ekseni doğrulanmış; `verify:copy-tone` 9 jargon/savunma ihlali, register iskelet-önce SSR, ödeme iFrame kapanış sorunları |
| Ticari Hazırlık | **7/10** | Canlı katalog fiyatları, misafir+üye PayTR, kart-doğrulamalı 30 gün deneme, tek tık iptal, pilot/WhatsApp kanalları; ancak dönüş akışındaki P0'lar huniyi riske atıyor |

**Tek cümlelik hüküm:** Platform "güvenli ve dürüst" ilkesini kodda ciddiye alıyor; en acil iş, ödeme sonrası kullanıcıyı doğru ekrana, doğru mesajla ve kapalı iFrame'le teslim etmek.

---

## 2. P0 — Kritik Bulgular (hemen çözülmeli)

### P0-1. Misafir ödeme dönüşü doğrulanmamış ve iFrame'den çıkış yolu yok

**Kanıt zinciri:**

- `lib/tezgah/guest-checkout.ts:191-203` — `merchantOkUrl` ve `merchantFailUrl` **aynı adrese** gidiyor: `/fiyatlandirma?odeme=misafir-ok`. `merchant_oid` parametresi eklenmiyor; başarı/başarısızlık ayrımı URL'de yok.
- `app/(public)/fiyatlandirma/page.tsx:547-549, 622-631` — `guestPaymentOk = odeme === "misafir-ok"` ise "**Ödemen alındı!** 30 günlük Tezgâh Pro aktivasyon bağlantısı e-posta adresine gönderildi." bandı basılıyor. Bu kontrol sunucu doğrulaması içermiyor: `/fiyatlandirma?odeme=misafir-ok` yazan herkes bandı görür; PayTR `sonuc=fail` ile dönse bile (aynı URL) aynı bandı görür.
- `lib/kernel/payments/paytr/iframe-embed.ts:18` — `PAYTR_RETURN_PATHS = ["/cuzdan", "/kasa/donus"]`. `/fiyatlandirma` listede yok; `isPaytrMerchantReturnPathname` (satır 27-32) ve `isPaytrReturnMessage` (54-63) bu pathname'i reddeder. `emitPaytrIframeReturnIfEmbedded` (69-88) yalnız bu iki yolu tanır.
- `components/tezgah/guest-checkout-card.tsx:181-191` — `onReturn` yalnız `event.ok && event.merchantOid` durumunda `router.refresh()` çağırıyor; `iframeUrl` **temizlenmiyor**. Üstelik yukarıdaki yüzden `onReturn` hiç tetiklenmeyebilir.

**Etki:** "Kayıt Olmadan Hemen Pro'ya Geç" — fiyat sayfasının en güçlü CRO kartı — ödeme sonrası kullanıcıyı küçük bir iFrame içinde `/fiyatlandirma?odeme=misafir-ok` sayfasına hapsediyor olabilir; üst sayfa habersiz kalıyor. Başarısız ödemede de aynı URL'e düşüldüğü için kullanıcıya yanlış "ödeme alındı" mesajı gösterilebilir. E-posta claim linki webhook'a bağlı çalışıyor (`lib/tezgah/guest-claim-delivery.ts`) ama ekran deneyimi sözleşmeyi bozuk bırakıyor.

**Önerilen yön:**
1. `merchantOkUrl`/`merchantFailUrl`'i ayır; ikisine de `merchant_oid` ekle (`buildPaytrMerchantBrowserReturnUrl` kalıbı) ve dönüş sayfasında `loadVerifiedPurchase` benzeri sunucu doğrulaması yap (misafir için `payment_orders.guest_email` + status CLEARED).
2. `/fiyatlandirma`'yı `PAYTR_RETURN_PATHS`'e ekleyip sayfaya gömülü bir `emitPaytrIframeReturnIfEmbedded` çağrısı koy; ya da dönüşü `/kasa/donus`'a yönlendir.
3. `odeme=misafir-ok` bandını yalnız doğrulanmış emirle bas; `sonuc=fail`'i ayrı işle.

### P0-2. PayTR iFrame başarı dönüşünde iFrame kapatılmıyor — kullanıcı gömülü sayfa içinde kalıyor

**Kanıt:** `components/kernel/wallet-top-up-form.tsx:244-251` tek doğru örnek: `onReturn`'de `setIframeUrl(null)` + `router.refresh()`. Diğer tüm alıcılar başarıda yalnız `router.refresh()` yapıyor ve `iframeUrl` state'i korunuyor:

- `components/commerce/license-checkout.tsx:473-487` — e-ticaret lisansı (aylık abonelik).
- `components/tezgah/upgrade-card.tsx:246-256` — Tezgâh Pro / kredi paketi.
- `components/tezgah/guest-checkout-card.tsx:181-191` — misafir ödeme.
- `components/commerce/storefront-buy-button.tsx:185-199` — satıcı BYO-PayTR vitrini.
- `components/tezgah/hosted-sites-panel.tsx:1203-1209` — site yayın aboneliği.
- `components/hibe/grant-dossier-buy.tsx:91-93` ve `components/hibe/agency-desk.tsx:116-122` — ham `<iframe>`; `PaytrCheckoutIframe` bile kullanılmıyor: URL doğrulaması (`isPaytrIframeUrl`), resizer ve dönüş mesajı hiç yok.

Dönüş URL'i `/cuzdan?merchant_oid=…` olduğu için iFrame içinde tüm cüzdan sayfası (bakiye kartı, defter, yeni yükleme formu) lisans/tezgâh ekranının içinde render ediliyor.

**Etki:** Ödeme başarılı olduktan sonra bile kullanıcı ödeme penceresinin içinde kalır; satın alma sonrası "panele geç" adımı belirsizleşir. Bu, abonelik ve tek seferlik satışların tamamında tekrar eden bir sürtünme.

**Önerilen yön:** `PaytrCheckoutIframe`'e ortak bir `onReturn` sözleşmesi tanımla: `ok` durumunda `iframeUrl`'i her alıcıda temizle + ilgili masaya `router.push` (cüzdan dönüşünün `RETURN_HREF` haritası zaten var: `components/kernel/cuzdan-return-signal.tsx:33-42`). Hibe kartlarındaki ham `<iframe>`'leri `PaytrCheckoutIframe`'e taşı.

### P0-3. `/cuzdan` dönüş sayfası başarısız ödemeyi "işleniyor" diye gösteriyor

**Kanıt:** `app/(kernel)/cuzdan/page.tsx:65-83` — `merchant_oid` varsa `loadVerifiedPurchase` deneniyor; doğrulanamazsa `pendingMerchantOid` set edilip `CuzdanReturnSignal`'a "işleniyor" bandı + 15 sn'lik poll gidiyor (`components/kernel/cuzdan-return-signal.tsx:136-155, 189-224`). Sayfa `sonuc=fail` parametresini **hiç okumuyor**; oysa `/kasa/donus` okuyor (`app/(public)/kasa/donus/page.tsx:36-42`) ve `decidePaytrIframeReturn` da `sonuc=fail`'i tanıyor (`lib/kernel/payments/paytr/iframe-embed.ts:45-47`).

**Etki:** PayTR `merchant_fail_url`'e `sonuc=fail` eklediğinde (aynı `/cuzdan` adresi) kullanıcı 15 saniye "Ödemen onaylanıyor" spinner'ı görür, sonra timeout metni okur. Başarısızlık hiç dürüstçe söylenmez.

**Önerilen yön:** `/cuzdan`'a `sonuc === "fail"` dalı ekle; `KasaReturnPanel`'deki `failed` durumunu veya eşdeğer metni bas. `merchant_oid` + `sonuc=fail` kombinasyonunda poll başlatma.

---

## 3. P1 — Önemli Bulgular (yüksek öncelik)

### P1-1. `verify:copy-tone` kırmızı — 9 jargon/savunma ihlali + 2 uzun cümle uyarısı

**Kanıt (canlı koşu, exit 1):**

```
verify:copy-tone BAŞARISIZ:
  ✗ components/commerce/os-cockpit.tsx:1029 jargon — `mühürlenip`
  ✗ lib/copy/sen-voice/admin.ts:287 jargon — `tavan`, `Şalter`
  ✗ lib/copy/sen-voice/magazam.ts:299 savunma — `değil`
  ✗ lib/copy/sen-voice/public.ts:53 savunma — `değil`
  ✗ lib/yetkinhibe/program-fit.ts:89,92 jargon — `Katalog` (3 isabet)
  ✗ lib/commerce/setup-service.ts:404 savunma — `değil` (2 isabet)
```

Uyarılar: `lib/copy/sen-voice/admin.ts:287` ve `lib/copy/sen-voice/public.ts:55` 26 kelimelik cümleler.

**Etki:** `verify:grep-seals` zincirinin parçası; ton sözleşmesi ihlal edilen kopya kullanıcıya çıkıyor (ör. `os-cockpit.tsx:1029` "mühürlenip", `admin.ts:287` "tavan/Şalter"). `verify:sen-axis` (siz/sen sızıntısı) temizken bu kapı kırmızı — iki denetim farklı şey ölçüyor.

**Yön:** İhlal edilen 6 dosyadaki ifadeleri sen-dili kurallarına göre yeniden yaz; uzun cümleleri böl.

### P1-2. `tests/yetkinhibe-core/faz1-profile-archive.test.ts` kalıcı olarak kırmızı

**Kanıt (canlı koşu):** `npx vitest run tests/yetkinhibe-core/faz1-profile-archive.test.ts` → 1 failed / 2 passed. `faz1-profile-archive.test.ts:111` — `data.analysis?.some(row => row.grantId === "perakende-2027" && row.eligible)` `false` dönüyor.

**Kök neden (kod okumasıyla):** Test fixture'ı `mapGrantCallRow`'u sabit `NOW = 2026-11-23T12:00` ile kuruyor (`faz1-profile-archive.test.ts:9,64-67`); `sourceVerifiedAt = 2026-11-23T09:00`. `loadHibeCockpit` ise gerçek saati kullanıyor (`lib/yetkinhibe/os-load.ts:389`) ve bugünkü tarih `2026-12-23` — doğrulama yaşı ~30 gün 12 saat, yani `GRANT_VERIFICATION_MAX_AGE_MS` (30 gün, `lib/yetkinhibe/grant-catalog-core.ts:27`) aşılıyor → `isGrantVerificationFresh` `false` (`grant-catalog-core.ts:226-239`) → çağrı `unverified`'a düşüyor (`match-grant-programs-for-brief.ts:351-391`) → `eligible=false`. Ürün davranışı doğru (bayat katalog "uygun" sayılmaz); test fixture'ı zamana bağlı kırılgan.

**Yön:** Fixture'daki `sourceVerifiedAt`'ı `new Date()`'e göreli kur (ör. `Date.now() - 1 gün`) ya da testi `vi.setSystemTime` ile sabitle. "Kırmızı test bırakma" kuralı gereği bu, release hijyeni sorunu.

### P1-3. Junior ses CDN kapısı 11 uyarı basıyor — 2 kilitli ders kamu CDN'de açık

**Kanıt (canlı koşu `npm run verify:junior-audio-cdn`, exit 0 ama uyarılı):**

```
! CDN boyutu uyuşmuyor: jr_06_fen-1.mp3, jr_06_turkce-1.mp3, jr_06_sosyal-1.mp3, jr_06_ing_main-20.mp3 (4 dosya)
! ön izleme CDN yanıtı 404: jr_06_ing-1, jr_06_alm-1, jr_06_fra-1, jr_06_siyer-1, jr_06_kod-1, jr_06_arp-1.mp3 (6 dosya)
! kilitli ders kamu CDN'de açık (HTTP 200): 2 ders; örnek: jr_06_mat-5, jr_06_mat-14
```

**Etki:** (a) Boyut uyuşmazlıkları manifest↔CDN drift'i; (b) 6 önizleme dosyası 404 — ders kartında çalan ses kopabilir; (c) **2 kilitli dersin sesi kamu CDN'inde HTTP 200** — ödeme duvarının arkasındaki içerik URL bilen herkese açık. Bu bir içerik koruma açığı.

**Yön:** Kilitli ders seslerini CDN'den kaldır veya imzalı URL'ye taşı; 404 önizlemeleri manifestten düzelt; boyut farklarını yeniden yükle/doğrula. Uyarılar exit 0 verdiği için build'i düşürmüyor — `--cdn` tam modu veya ayrı bir fail kapısı düşün.

### P1-4. `TRUSTED_PROXY_HOPS=1` canlı reçeteye aykırı; hız tavanı deposu süreç-içi

**Kanıt:** `ops:runtime-readiness` build çıktısında uyarı: `trustedProxyHops=1` (CF+Vercel canlı reçete=2). Kaynak: `lib/kernel/security/trusted-proxy.ts:6-14` (`CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS = 2`, kod varsayılanı 1) ve `scripts/ops-runtime-readiness-lib.ts:587-591`. Ayrıca `RATE_LIMIT_REDIS_REST_*`/`KV_REST_API_*` boşken `resolveRateLimitPort` süreç-içi belleğe düşüyor (`lib/kernel/security/rate-limit-runtime.ts:118-138`); OPS-5 üretim kapısı (`ops-runtime-readiness-lib.ts:395-421`) `NODE_ENV=production`/`VERCEL_ENV=production` altında build'i düşürür — yerel build `NODE_ENV` üretim olmadığı için yalnız uyarı gördü.

**Etki:** `hops=1` ile `resolveTrustedForwardedIp` XFF'in en sağındaki adresi alır — Cloudflare+Vercel zincirinde bu müşterinin değil kenar IP'sinin olabilir (`trusted-proxy.ts:110-128`). Sonuç: IP-bazlı hız tavanları yanlış kovada sayılır (bir CF egress IP'sini paylaşan kullanıcılar birbirini kısıtlar; gerçek istemci başına limit doğru çalışmaz). PayTR checkout kendi `max(hops,2)` tabanını uyguladığı için (`lib/kernel/payments/paytr/checkout.ts:364-367`) ödeme IP'si korunuyor; genel rate-limit etkileniyor. İkinci sorun: Vercel'de süreç-içi sayaç `limit × örnek` demek — LLM ve form tavanları sessizce delinir.

**Yön:** Production env'de `TRUSTED_PROXY_HOPS=2` ve `RATE_LIMIT_REDIS_REST_URL/_TOKEN` (veya `KV_REST_API_*`) doldur. OPS-5 zaten üretimde bunu zorunlu kılıyor; deploy öncesi `ops:runtime-readiness` çıktısını production env ile doğrula.

### P1-5. Tüm HTML dinamik + `no-store` — edge cache yok, TTFB her istekte Node'a bağlı

**Kanıt:** `app/layout.tsx:74-82` — `connection()` çağrısı HTML'i `no-store`/dinamik tutar (yorum satırında açıkça "kenar cache yok (TTFB bedeli)" yazıyor); nonce'lu CSP `strict-dynamic` ile statik HTML üretilemez. Build çıktısında tüm rotalar `ƒ` (dynamic). Canlı header'lar: `Cache-Control: private, no-cache, no-store`, `x-vercel-cache: MISS`. `/fiyatlandirma` HTML'i **254 KB**; ana sayfa ~169 KB.

**Etki:** Her sayfa görüntüleme `fra1` Node fonksiyonunu bekler; CDN edge'de HTML önbelleği yok. Trafik artınca TTFB ve Vercel invocation maliyeti doğrusal büyür. Bu bilinçli bir güvenlik tercihi (nonce CSP) ama performans bedeli raporlanmalı.

**Yön:** Oturumsuz anonim kamu sayfaları için iki seçenek: (a) nonce'suz ayrı bir statik-rendered ağaç (public sayfalar session okumuyorsa), veya (b) `s-maxage` + `stale-while-revalidate` ile edge'de kısa TTL. `getSession()` çağıran sayfalar (`fiyatlandirma`, `e-ticaret`) session'a bağlı olduğu için tam statikleşemez; en azından oturum yokken render edilen RSC payload'ı edge'de cache'lenebilir mi incelenmeli.

### P1-6. Çalışma ağacında 15 doküman silinmiş + `nul` artefaktı

**Kanıt (`git status`):** `D docs/01..07_*` (14 dosya) + `D docs/Analiz_22.12.2026.md` = 15 silinmiş markdown; `?? nul` (0 bayt, Windows `> nul` redirect artefaktı, `Dec 22 20:27`); `M next-env.d.ts` (Next dev/build'in otomatik dokunuşu — normal). `docs/` dizini şu an yalnız bu raporu barındırıyor.

**Etki:** Projenin kendi tespit/tedavi rapor arşivi kayıp; `nul` dosyası repo kökünde kirlilik. Silmeler commit'lenmemiş — yanlışlıkla `git add -A` ile commit'lenirse arşiv gider.

**Yön:** Silmelerin bilinçli olup olmadığını doğrula; `nul`'ü sil. Doküman arşivi için `docs/` altına bu rapor + varsa yeni dokümanlar dışında geri yükleme kararı ver.

### P1-7. `/cuzdan` pending poll'u yalnız 15 saniye — yavaş webhook'ta kullanıcı "timeout" görür

**Kanıt:** `components/kernel/cuzdan-return-signal.tsx:29-31` — `PENDING_POLL_MAX_MS = 15_000`; timeout'ta "Ödeme hâlâ işleniyor olabilir… sayfayı yenileyebilirsin" metni. PayTR webhook + Inngest clearing zinciri (`lib/kernel/jobs/inngest.ts`) yoğunlukta 15 sn'yi aşabilir.

**Etki:** Ödeme gerçekten alınmış ama henüz işlenmemiş kullanıcıya "belirsiz" mesajı — güven zedelenir; ama en azından başarı uydurulmuyor (doğru dürüstlük).

**Yön:** Poll süresini 60-90 sn'ye çıkar (wallet top-up formu zaten 90 sn kullanıyor: `wallet-top-up-form.tsx:32-33`) veya "durumu kontrol et" butonu + durum sorgu endpoint'i ekle.

---

## 4. P2 — İyileştirme Önerileri (mükemmelleştirme)

| # | Öneri | Kanıt |
|---|---|---|
| P2-1 | `/pricing` → `/fiyatlandirma`, `/vize/portal` → `/vize` 308 yönlendirmeleri ekle. İngilizce tahmin URL'leri 404 veriyor; dışarıdan gelen eski/grafik linkler kaybolmasın. Kodda bu yolları basan iç bağlantı yok (grep temiz) — dış SEO/backlink hijyeni. | Canlı: `/pricing` 404, `/vize/portal` 404; `app/(public)/fiyatlandirma`, `app/(public)/vize` mevcut |
| P2-2 | Cloudflare email-obfuscation linki `/cdn-cgi/l/email-protection#…` doğrudan fetch'te 404 — JS'siz ortamda `mailto:` fallback'i zayıf. `serializeJsonLd`'de `@`→`\u0040` kaçışı var (`lib/copy/json-ld.ts:63-67`); aynı koruma e-posta basan bileşenlerde de doğrulanmalı. | Canlı anchor taraması: 27/28 anchor 200, tek 404 bu CDN linki |
| P2-3 | Sayfa başına 13-22 harici script + çok sayıda inline script; public sayfalardaki client bileşen sayısını azaltmak için bundle analizi (`@next/bundle-analyzer`) çalıştır. Bağımlılıklar zaten zayıf (lucide-react, next/og, prisma, zod) — şişkinlik büyük olasılıkla Next runtime + çok sayıda `"use client"` ada. | `package.json:122-141`; canlı HTML script sayımı |
| P2-4 | `/register` SSR'da yalnız `AUTH_SEN.skeletonAria` iskeleti basıyor (`lib/copy/sen-voice/auth.ts:6`); form client-side (`components/auth/register-form.tsx`). Form içeriği HTML'de mevcut ama ilk boyamada iskelet→form sıçraması (CLS) ve JS'siz kayıt imkânsızlığı var. Kayıt, dönüşüm hunisinin kritik adımı — formu mümkün olduğunca SSR'a taşı. | Canlı `/register` HTML: "Kimlik yüzeyi yükleniyor" |
| P2-5 | `console.error` çağrıları bileşenlerde meşru (PayTR iframe hataları, error boundary) ama üretimde merkezi telemetriye (`logEvent`) taşınması hata görünürlüğünü artırır. `lib/kernel/db.ts` structured JSON warn'ları zaten doğru örnek. | `components/kernel/paytr-checkout-iframe.tsx:118-121,137-140`; ~8 console çağrısı envanteri |
| P2-6 | Sitemap `lastmod` için `SITE_CONTENT_REVISED_AT = 2026-10-27` sabit taban (`lib/copy/seo.ts:85`) — bilinçli ve doğru; ancak içerik dosyaları değiştikçe tabanı güncellemek manuel. İçerik değişiminde tarihi tazeleyen küçük bir prebuild adımı eklenebilir. | `lib/copy/seo.ts:74-85` |
| P2-7 | `/fiyatlandirma` 254 KB HTML — karşılaştırma tablosu + 13 vitrin kartı + JSON-LD tek sayfada. İlk ekrana kritik olmayan bölümleri (karşılaştırma tablosu, pilot şeridi) `next/dynamic` ile istemciye ertelemek TTFB/parse süresini düşürür; SEO metni SSR'da kalmalı (dynamic import SSR'ı bozmaz, sadece JS payload'ı böler). | `app/(public)/fiyatlandirma/page.tsx:800-926` |
| P2-8 | `docs/` altındaki 15 silinmiş raporun akıbeti netleştirilmeli; `.gitignore`'a `nul` deseni eklenebilir (Windows artefaktı tekrar etmesin). | `git status` çıktısı |

---

## 5. Doğrulanan Sağlıklı Alanlar (tekrar bozulmasın diye not)

- **API güvenliği:** `verify:api-auth --check` → 225 rota: session:140, public:36, closed:11, cron:2, admin:24, webhook:12 — hepsi haritada.
- **Build:** `npm run build` yeşil; 225 statik sayfa; tüm prebuild mühürleri geçti. `verify:sen-axis` 1056 dosya siz/sen sızıntısı yok; `verify:boundaries` OK.
- **SEO tabanı:** `pageMetadata` tek noktadan canonical+OG+Twitter; `serializeJsonLd` `</script>` ve `@` kaçışlı; sitemap 68 URL (public sayfalar + ~30 sözlük + ~15 rehber); robots disallow listesi oturum/API/admin/junior'u kapatıyor; trailing-slash 308, http→https, www→apex 308.
- **Güvenlik başlıkları:** nonce'lu CSP + `strict-dynamic`, HSTS preload, `X-Frame-Options: DENY`, PayTR iFrame src doğrulaması (`isPaytrIframeUrl`), IDOR/auth mühürleri.
- **Ticari dürüstlük:** Fiyatlar `PriceCatalogEntry`'den okunuyor, uydurma tutar yok (`lib/pricing/public-vitrine.ts`); "planned" kalemler soft-CTA'ya düşüyor; deneme teklifinde VKN/TCKN başına tek hak + tek tık iptal + kart doğrulama bedeli ayrımı kodda sabit (`lib/pricing/trial-copy.ts`); `LicenseCheckout` paket seçilmeden ödeme başlatmıyor (H1 regresyon kalkanı, `license-checkout.tsx:81,288-292`); cüzdan iade düğmesi yok ve kural metni görünür (`cuzdan/page.tsx:139-142`).
- **Ödeme sağlamlığı (sunucu tarafı):** Idempotency-Key zorunlu, merchantOid deterministik, PENDING/PAID/CLEARED durum makinesi, webhook reconciliation + Inngest clearing job, lisans gap heal admin kapısı, `loadVerifiedPurchase` ile sunucu-taraflı dönüş doğrulaması (`cuzdan/page.tsx:69-71`, `kasa/donus/page.tsx:39-42`).

---

## 6. Somut Kanıt Tablosu

| Kategori | Öncelik | Dosya / Sayfa / URL | Tespit | Önerilen Yön |
|---|---|---|---|---|
| Ödeme / CRO | P0 | `lib/tezgah/guest-checkout.ts:191-203` + `app/(public)/fiyatlandirma/page.tsx:547-549,622-631` + `components/tezgah/guest-checkout-card.tsx:181-191` | Misafir PayTR dönüşü ok/fail aynı URL (`/fiyatlandirma?odeme=misafir-ok`), `merchant_oid` yok; "Ödemen alındı" bandı doğrulanmamış query ile basılıyor ve spoof edilebilir | Ayrı ok/fail URL + `merchant_oid`; bandı yalnız CLEARED emirle bas; `/fiyatlandirma`'yı `PAYTR_RETURN_PATHS`'e ekle veya `/kasa/donus`'a taşı |
| Ödeme / UX | P0 | `components/commerce/license-checkout.tsx:473-487`, `components/tezgah/upgrade-card.tsx:246-256`, `components/commerce/storefront-buy-button.tsx:185-199`, `components/tezgah/hosted-sites-panel.tsx:1203-1209` | iFrame `onReturn` başarıda yalnız `router.refresh()`; `iframeUrl` temizlenmiyor → `/cuzdan`/vitrin sayfası iFrame içinde gömülü kalıyor | Ortak sözleşme: ok → `setIframeUrl(null)` + masa yönlendirmesi; tek doğru örnek `wallet-top-up-form.tsx:247-250` |
| Ödeme / UX | P0 | `components/hibe/grant-dossier-buy.tsx:91-93`, `components/hibe/agency-desk.tsx:116-122` | Ham `<iframe>` — `PaytrCheckoutIframe` yok: URL doğrulama, resizer, dönüş mesajı yok | `PaytrCheckoutIframe`'e taşı |
| Ödeme / UX | P0 | `app/(kernel)/cuzdan/page.tsx:65-83` + `components/kernel/cuzdan-return-signal.tsx:136-155,189-224` | `/cuzdan` `sonuc=fail`'i okumaz; başarısız ödeme 15 sn "işleniyor" spinner + timeout gösterir | `sonuc=fail` dalı ekle; fail'de poll başlatma |
| Kalite kapısı | P1 | `components/commerce/os-cockpit.tsx:1029`, `lib/copy/sen-voice/admin.ts:287`, `lib/copy/sen-voice/magazam.ts:299`, `lib/copy/sen-voice/public.ts:53`, `lib/yetkinhibe/program-fit.ts:89,92`, `lib/commerce/setup-service.ts:404` | `verify:copy-tone` exit 1: 9 jargon/savunma ihlali + 2 uzun cümle uyarısı | İfadeleri sen-dili kurallarına göre düzelt; `verify:copy-tone`'u yeşile al |
| Test hijyeni | P1 | `tests/yetkinhibe-core/faz1-profile-archive.test.ts:9,64-67,111` + `lib/yetkinhibe/grant-catalog-core.ts:27,226-239` | Fixture `sourceVerifiedAt` sabit (2026-11-23); gerçek saat 2026-12-23 → 30 günlük tazelik penceresi aşılmış → `eligible=false`, test kırmızı | Fixture'ı `Date.now()`'a göreli kur veya `vi.setSystemTime` kullan |
| İçerik koruma | P1 | `verify:junior-audio-cdn` çıktısı; `jr_06_mat-5`, `jr_06_mat-14` | 2 kilitli dersin sesi kamu CDN'inde HTTP 200; 4 boyut uyuşmazlığı; 6 önizleme 404 | Kilitli sesleri CDN'den kaldır/imzala; manifest drift'ini düzelt; uyarıları fail kapısına bağla |
| Altyapı / hız tavanı | P1 | `lib/kernel/security/trusted-proxy.ts:6-14,115-128` + `scripts/ops-runtime-readiness-lib.ts:587-591` + `lib/kernel/security/rate-limit-runtime.ts:118-138` | `TRUSTED_PROXY_HOPS=1` (reçete 2) → rate-limit yanlış IP kovası; Redis/KV yok → süreç-içi sayaç (limit × örnek), OPS-5 üretimde build düşürür | Production env: `TRUSTED_PROXY_HOPS=2` + `RATE_LIMIT_REDIS_REST_*` veya `KV_REST_API_*` |
| Performans | P1 | `app/layout.tsx:74-82` + canlı `Cache-Control: private, no-cache, no-store` + `x-vercel-cache: MISS` | Tüm HTML dinamik `no-store` (nonce CSP); edge cache yok; `/fiyatlandirma` 254 KB HTML | Anonim kamu sayfaları için edge-cache stratejisi veya nonce'suz statik ağaç |
| Repo hijyeni | P1 | `git status`: 15× `D docs/*.md`, `?? nul` | Doküman arşivi silinmiş (commit'siz); `nul` Windows artefaktı | Silmelerin bilinçli olduğunu doğrula; `nul`'ü sil; `.gitignore`'a `nul` ekle |
| Ödeme / UX | P1 | `components/kernel/cuzdan-return-signal.tsx:29-31` | Pending poll 15 sn; yavaş webhook'ta kullanıcı timeout metni görür (dürüst ama sürtünmeli) | 60-90 sn'ye çıkar veya durum sorgu endpoint'i + manuel kontrol butonu |
| SEO | P2 | Canlı `https://yetkin.ai/pricing` → 404; `/vize/portal` → 404 | İngilizce/tahmini URL'ler 404; iç bağlantı yok ama dış linkler kırılabilir | `/pricing`→`/fiyatlandirma`, `/vize/portal`→`/vize` 308 |
| UX / Erişilebilirlik | P2 | `lib/copy/sen-voice/auth.ts:6` + `components/auth/register-form.tsx` + canlı `/register` HTML | SSR yalnız iskelet basıyor; form client-side → CLS ve JS'siz kayıt yok | Formu mümkün olduğunca SSR'a taşı |
| SEO / dayanak | P2 | `lib/copy/seo.ts:74-85` | `SITE_CONTENT_REVISED_AT` sabit (2026-10-27); içerik değişince manuel güncelleme gerekir | Prebuild'de son içerik commit tarihini basan küçük adım |
| Performans | P2 | `app/(public)/fiyatlandirma/page.tsx:800-926`; canlı script sayımı 13-22/sayfa | 254 KB HTML + çok client bileşeni; bundle analizi yapılmadı | `@next/bundle-analyzer` ile ölç; kritik-olmayan bölümleri dynamic import'a böl |
| Hata görünürlüğü | P2 | `components/kernel/paytr-checkout-iframe.tsx:118-121,137-140` | `console.error` üretimde kalıyor; merkezi telemetri yok | Kritik istemci hatalarını `logEvent`'e köprüle |
| Canlı sağlık | OK | `https://yetkin.ai/`, `/e-ticaret`, `/fiyatlandirma`, `/vize`, `/rehber`, `/sozluk`, `/tetkik`, `/career`, `/iletisim`, `/hakkimizda`, `/legal/*`, hesaplayıcılar | Tümü 200; canonical/OG/JSON-LD/robots doğru; `/magazam`,`/pasaport` → `/login?next=…`; `/junior` → `junior.yetkin.ai` | — |
| Kalite kapıları | OK | `verify:api-auth` (225 rota), `verify:sen-axis` (1056 dosya), `verify:boundaries`, `npm run lint`, `npm run build` | Hepsi yeşil | — |

---

## 7. Öncelik Sırası (önerilen icra sırası)

1. **P0-1 + P0-2 + P0-3** — ödeme dönüş sözleşmesini tek seferde düzelt: ok/fail URL ayrımı, `merchant_oid` doğrulaması, iFrame'i başarıda kapat, `/cuzdan`'da `sonuc=fail` dalı. Bu üçü aynı `PaytrCheckoutIframe`/dönüş altyapısına dokunduğu için tek iş paketinde çözülmeli.
2. **P1-3** — kilitli Junior seslerinin CDN'de açık olması içerik koruma açığı; yayın öncesi kapatılmalı.
3. **P1-4** — production env doğrulaması (`TRUSTED_PROXY_HOPS=2`, paylaşılan rate-limit deposu); OPS-5 zaten üretimde zorunlu.
4. **P1-1 + P1-2** — `verify:copy-tone` ve zaman-bombalı test; ikisi de küçük, release kapısını yeşile döndürür.
5. **P1-5 + P2'ler** — performans ve cilalama.

*Rapor sonu. Tüm bulgular dosya/satır, canlı URL veya komut çıktısıyla desteklenmiştir; hiçbir kaynak dosya değiştirilmemiştir.*
