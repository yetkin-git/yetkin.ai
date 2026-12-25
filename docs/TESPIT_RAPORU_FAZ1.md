# yetkin.ai — Faz 1 Kapsamlı Tespit Raporu

**Tarih:** 2026-12-24 · **Kapsam:** Canlı site (`https://yetkin.ai`) + repository (`D:\yetkin.ai`) · **Mod:** READ-ONLY audit — hiçbir kod değiştirilmedi.

---

## 1. Yönetici Özeti

**Genel sağlık skoru: 78 / 100**

Site teknik olarak son derece olgun bir Next.js 16 + Vercel + Cloudflare altyapısına sahip: kanonik site haritası, robots, JSON-LD, yönlendirme hijyeni ve fiyatlandırma şeffaflığı örnek düzeyde. Ancak **iki SEO sorunu** (soft-404'ler ve 45 editoryal sayfada eksik `og:image`) ile **ticari sosyal kanıt boşluğu** dikkat çekiyor.

### En kritik 5 bulgu

| # | Öncelik | Bulgu | Kanıt |
|---|---------|-------|-------|
| 1 | **P1** | Geçersiz dinamik rota adresleri HTTP **200** dönüyor (soft-404): `/sozluk/olmayan-terim`, `/rehber/olmayan-rehber`, `/tetkik/invalidhash123` → 200 + "Sayfa bulunamadı" gövdesi | `curl -w %{http_code}` çıktıları; kök neden `proxy.ts:296-315` yorumunda belgelenmiş (`notFound()` kök `app/loading.tsx` sınırı altında 200 akar) |
| 2 | **P1** | `/sozluk/[terim]` (30 sayfa) ve `/rehber/[slug]` (15 sayfa) `og:image` basmıyor — sosyal paylaşım kartı görselsiz | Canlı HTML'de `property="og:image"` sayısı = 0; `app/(public)/sozluk/[terim]/page.tsx:35-40` ve `app/(public)/rehber/[slug]/page.tsx` `pageMetadata` çağrılarında `image` parametresi yok |
| 3 | **P1** | Ana sayfadaki sosyal kanıt şeridi (`data-home-social-proof`) **hiç render edilmiyor** — `lines.length === 0`; canlı sayaç, referans veya kullanıcı kanıtı yok | `components/public/home-social-proof-strip.tsx:88` koşulu; canlı `/` HTML'inde `data-home-social-proof` attribute'u yok |
| 4 | **P2** | Sözlük slug↔terim uyumsuzluğu: `/sozluk/muhur` sayfasının başlığı sadece **"Belge"**, `/sozluk/vize` → "Doğrulanmış Rozet" — arama niyetiyle zayıf eşleşme | `lib/copy/glossary.ts:22-23` (`slug:"muhur", term:"Belge"`); canlı `<title>Belge · yetkin.ai` |
| 5 | **P2** | Dönüşüm hunisi üst huni araçları (`/tetkik`, hesaplayıcılar) güçlü ama **e-posta/bülten yakalama veya lead mıknatısı formu** bulunamadı; tek lead kanalı `/iletisim` destek formu | `components/public/` içinde yalnız `support-contact-form.tsx` var; footer/header'da bülten formu yok |

---

## 2. Önceliklendirilmiş Sorun Listesi

### P0 — Kritik / Acil
Yok. Site ayakta, tüm sitemap URL'leri 200, ödeme ve güvenlik katmanları yerinde.

### P1 — Yüksek / Ticari Etki

1. **Soft-404'ler (SEO)** — Geçersiz `/sozluk/*`, `/rehber/*`, `/tetkik/*` istekleri 404 yerine 200 + "Sayfa bulunamadı" dönüyor. Google bunu soft-404 olarak işaretler; site haritasındaki 45 editoryal sayfanın sağlığı açısından risk. Kenar kapısı (`missingPublicSurfacePath`, `proxy.ts:299`) bu üç dinamik kalıbı kapsamıyor; `/ilan/[slug]` için varlık kapısı (`proxy.ts:317-329`) var ama sözlük/rehber/tetkik için yok.
2. **45 sayfada `og:image` eksik** — `/sozluk/[terim]` ve `/rehber/[slug]` `pageMetadata`'ya `image` geçirmiyor (`lib/copy/seo.ts:540-594` — `images` yalnız `image` verilirse basılır). LinkedIn/WhatsApp/X paylaşım önizlemesi görsel üretmez; editoryal sayfalar tam da sosyal trafik hedefleyen sayfalardır.
3. **Sosyal kanıt boş** — `loadHomeSocialProof()` boş dönüyor; güven şeridi yalnız statik 4 rozet basıyor. Referans, kullanıcı sayısı, vaka çalışması veya logo duvarı yok.

### P2 — Orta / İyileştirme

4. **Sözlük taksonomisi müze mirası** — slug'lar eski ürün dilinden (`muhur`, `vize`, `liyakat`, `durak`, `baraj`, `xp`) ama `term` alanları yeniden adlandırılmış (`Belge`, `Doğrulanmış Rozet`...). Hem slug hem term arama niyetiyle zayıf; 30 sayfanın title'ları jenerik ("Belge · yetkin.ai").
5. **Lead yakalama kanalı yok** — Bülten kaydı, demo talebi veya "fiyat teklifi iste" formu yok. `/kurumsal` ve `/iletisim` var ama "demo iste" CTA'sı görünürde değil.
6. **`/magaza` indeks sayfası yok** — `/magaza/[slug]` vitrinleri var ama `/magaza` 404. Var olmayan slug için 200 + `noindex,nofollow` dönüyor (kabul edilebilir ama tutarsız).
7. **Alias yönlendirmeleri 307 (geçici)** — `/kariyer`, `/genel-bakis`, `/profile`, `/passport` kenar `alias-307` ile iniyor (`lib/kernel/security/edge-guard.ts:165-166`). Kalıcı adres değişikliği için 308 daha doğru sinyal verir; bilinçli tercih olabilir (auth alias).

### P3 — Düşük / Kozmetik

8. **robots.txt'te mükerrer Allow satırları** — `/hakkimizda` ve `/iletisim` iki kez listeleniyor (Cloudflare managed bloğu + app `robots.ts` birleşimi). Zararsız ama temizlenebilir.
9. **Kök dizinde `nul` adlı çöp dosya** — Windows rezerv ismiyle oluşmuş 49 baytlık artık (`D:\yetkin.ai\nul`). Repoya girmemeli.
10. **Header'da çift "Ana sayfa" bağlantısı** — logo (`href="/"`) + ayrı "Anasayfa" butonu + `PublicTopBar`'da aynı yol iki kez (`components/public/public-top-bar.tsx:56-72`). Erişilebilirlik açısından gereksiz tekrar.
11. **`/kariyer` → `/career` 307** — İngilizce slug'a kalıcı yönlendirme için 308 tercih edilir (yukarıdaki #7 ile aynı bulgu).

---

## 3. Detaylı İnceleme Bulguları

### 3.1 Teknik Sağlık, Hatalar ve Konsol/Ağ Kontrolü

**Canlı tarama sonuçları (curl + tarayıcı):**

- **Durum kodları:** Tüm sitemap URL'leri 200: `/`, `/e-ticaret`, `/fiyatlandirma`, `/tezgah`, `/hibe`, `/kurumsal`, `/career`, `/rehber`, `/sozluk`, `/tetkik`, `/pazaryeri-kar-hesaplama`, `/sanal-pos-komisyon-hesaplama`, `/kargo-desi-hesaplama`, `/hakkimizda`, `/iletisim`, `/legal`, `/vize`, `/career/vitrin` — hepsi 200.
- **404 hijyeni:** `/nonexistent-page-xyz` → gerçek 404. `/vize/nonexistent`, `/ilan/olmayan-ilan`, `/claim/test123` → 404. Ancak `/sozluk/olmayan-terim`, `/rehber/olmayan-rehber`, `/tetkik/invalidhash123` → **200 + "Sayfa bulunamadı"** (soft-404, bkz. P1-1).
- **Yönlendirmeler:** `http://yetkin.ai` → 308 HTTPS; `www.yetkin.ai` → 308 apex (tek hop); `/pricing` → 308 `/fiyatlandirma`; `/giris`→`/login`, `/kayit`→`/register` 308; 12 yasal alias (`/legal/kvkk`, `/legal/mesafeli-satis-sozlesmesi` vb.) tek hop 308/301 — örnek düzeyde (`next.config.ts:112-243`).
- **Konsol/ağ:** Örneklenen sayfalarda (`/`, `/fiyatlandirma`, `/e-ticaret`, `/tetkik`, `/career`) başarısız resource isteği yok (`responseStatus>=400` = 0), hydration hatası gözlenmedi. JS chunk'ları toplam ~200 KB sıkıştırılmış — makul.
- **Formlar:**
  - `/iletisim` destek formu → `POST /api/support/contact`: geçersiz mesajla **400 + JSON hata** döndü (`{"ok":false,"error":"Mesaj en az 10 karakter olmalı."}`) — sunucu tarafı validasyon çalışıyor. Honeypot alanı mevcut (`support-contact-form.tsx:133-145`). `noValidate` kullanılıyor ama sunucu doğruluyor; JS'siz ortamda form `action` olmadığı için çalışmaz (P3 notu).
  - `/tetkik` formu → `POST /api/tezgah/tetkik/publish` uçtan uca test edildi: `example.com` için `{"ok":true,"path":"/tetkik/962ASoBIVMZh-WdWx9-iRQ","score":44}` → rapor sayfası 200, `<title>44/100 web site analizi` — **çalışıyor**.
  - Hesaplayıcılar (`/pazaryeri-kar-hesaplama`, `/sanal-pos-komisyon-hesaplama`, `/kargo-desi-hesaplama`) istemci tarafı, 200.
- **Hata sayfası:** 404 sayfası markalı (`Sayfa bulunamadı` H1), soft-404'ler aynı gövdeyi 200 ile basıyor.

### 3.2 Mimari Uyum, Modül Senkronizasyonu ve Derli Topluluk

- **Modül haritası:** Tek Next.js uygulaması, rota gruplarıyla ayrılmış: `(public)` kamu vitrinleri, `(auth)` giriş/kayıt, `(kernel)` panel/admin, `app/career`, `app/tezgah`, `app/junior` (ayrı alt alan `junior.yetkin.ai`'ye 308), `apps/rail-is` native istemci. `archived/`, `yetkin_muze/` build dışı.
- **Tasarım dili:** Tek `PublicTopBar` + `LegalSiteFooter` tüm kamu sayfalarında ortak (`app/(public)/layout.tsx:16-24`). Token tabanlı (`--safir`, `--surface`, `--muted`), Tailwind 4, `rounded-[var(--radius-card)]` tutarlı. Hero bileşeni `PublicHero` ortak.
- **Hiyerarşi:** Örneklenen sayfalarda tek H1, mantıklı H2 dağılımı (`/e-ticaret`: 1 H1 + 20 H2; `/rehber`: akış başlıkları H2). `aria-labelledby` section bağlantıları yerinde.
- **Mobil:** `PublicTopBar` `flex-wrap` ile 7 menü öğesi + hesap nav'ı sarıyor; hamburger menü yok — dar ekranda 2-3 satıra yayılabilir (P3, görsel doğrulama önerilir). `min-h-dvh`, `viewport-fit=cover`, safe-area payları mevcut.
- **Tutarsızlık:** `/career` sayfası `AppShell` içinde panel benzeri ağır bir kompozisyon (CV editörü, iş panosu, AI stüdyo); diğer kamu sayfaları `PublicHero` düzeninde. Kasıtlı ürün farkı olabilir ama "vitrin" vaadiyle uyumu tartışmalı — `/career` aynı zamanda `SITEMAP_STATIC_PATHS`'te indekslenen tek ürün odası.

### 3.3 Hız ve Performans

- **TTFB:** `/` ≈ 240 ms, `/fiyatlandirma` ≈ 247 ms (3 ölçüm, Vercel `fra1`). İyi.
- **HTML boyutu:** `/` = 173 KB, `/fiyatlandirma` = 257 KB — içerik ağırlıklı, kabul edilebilir; sıkıştırma brotli/gzip (`compress:true`, `next.config.ts:49`).
- **Kritik not:** `Cache-Control: private, no-cache, no-store` tüm HTML'de — kök layout `connection()` çağırdığı için (`app/layout.tsx:79-82,95-97`) her istek origin'e gidiyor; edge cache yok. Yorumda bilinçli karar olarak belgelenmiş (nonce CSP). Bedel: TTFB her zaman origin latency'si; şu an 240 ms ile tolere edilebilir.
- **Görseller:** `next/image` + `formats: ["image/avif","image/webp"]` (`next.config.ts:88-92`). Ana sayfa tek SVG (`/home-showcase.svg`, 4.5 KB, `unoptimized` — SVG için doğru). `alt` eksik img bulunamadı (taranan sayfalarda 0).
- **JS:** Ana sayfa script transferi ~200 KB; `dynamic()` ile `CookieConsentBanner` ve `GrantEligibilityWidget` ertelenmiş. GA4 consent arkasında. Sorun yok.
- **İyileştirme alanı:** `/fiyatlandirma` 257 KB HTML — fiyat tablosu + vitrin katalog sunucu render'ı; görece ağır ama tek sayfa. `/career` çok sayıda `load*` çağrısı yapıyor (DB yoğun); misafir için de çalışıyor ama TTFB riski izlenmeli.

### 3.4 Teknik SEO ve Keşfedilebilirlik

**Sağlam olanlar:**
- `robots.ts` + `sitemap.ts` koddan üretiliyor; `lastmod` içerik dosyası gününe sabit (`SITE_CONTENT_REVISED_AT`, `sitemap-lastmod.ts`) — Google "her saniye değişen lastmod" cezası yok.
- Sitemap: statik 18 yol + 30 sözlük + 15 rehber + dinamik `/magaza/[slug]` ve `/ilan/[slug]` (doğrulanmış işveren filtresi, `sitemap.ts:68-77`). `isRobotsDisallowedPath` filtresi çift katman.
- Canonical: her sayfa `pageMetadata` ile `alternates.canonical` basıyor; kök layout bilinçli olarak canonical basmıyor (`app/layout.tsx:19-23`).
- Title/description: tüm kamu sayfalarında benzersiz, ≤155 karakter disiplini (SEO-03 notları `seo.ts:147,193`). Title template `%s · yetkin.ai`.
- OG/Twitter: `tr_TR`, `summary_large_image`, üretilen OG görseli 1200×630 (`/opengraph-image` → 200, PNG 59 KB). **Ancak** bkz. P1-2: 45 sayfada `og:image` yok.
- JSON-LD: `Organization` + `WebSite` (site grafiği, `app/layout.tsx:98`) her sayfada; `FAQPage` ana sayfada; `Article`+`BreadcrumbList` sözlük/rehber detaylarında — canlı parse ile **VALID** doğrulandı. `guideArticleJsonLd`, `breadcrumbListJsonLd`, `pricingProductJsonLd`, `buildJobPostingJsonLd` mevcut.
- `llms.txt`, `manifest.webmanifest`, `icon.svg`, `apple-icon.png` mevcut.
- robots.txt: Cloudflare AI-bot blokları + app kuralları; `/api/`, `/dashboard`, `/admin`, `/academy` vb. kapalı; `/login`, `/register` noindex.

**Sorunlar:**
- **P1-1 soft-404'ler** (yukarıda).
- **P1-2 `og:image` eksikliği** `/sozluk/[terim]` ve `/rehber/[slug]`'da — `pageMetadata` `image` opsiyonel; bu sayfalar `DEFAULT_OG_IMAGE` geçirmiyor.
- **P2-4 sözlük slug/terim uyumsuzluğu** — `lib/copy/glossary.ts`'de `slug:"muhur" → term:"Belge"`, `slug:"vize" → term:"Doğrulanmış Rozet"` gibi çiftler; URL ile görünen terim farklı. Hem kullanıcı güveni hem SEO snippet tutarlılığı açısından zayıf.
- robots.txt'te mükerrer `Allow` satırları (kozmetik).
- `/kariyer`, `/genel-bakis` gibi alias'lar 307 (geçici) — kalıcı adres için 308 daha güçlü sinyal (bilinçli edge-alias kararı olabilir).

### 3.5 Kullanıcı Gözüyle Deneyim (UX) ve Dil/Ton

- **5 saniye testi:** Hero net: "Pazaryeri siparişini ve kârını tek panelden yönet." Alt başlık 4 kanalı (Trendyol, Hepsiburada, Amazon TR, N11) sayıyor. "Ne satıyor / kime / fayda" sorularının üçü de yanıtlanıyor. CTA "Ücretsiz dene" → `/e-ticaret`.
- **Dil:** Türkçe doğal, "sen" dili tutarlı (`SEN_VOICE`), teknik terimler açıklanıyor ("desi", "VKN/TCKN" bağlamlı). Çeviri kokan ifade görülmedi. İmla taraması örneklemde temiz ("Pazaryeri", "Tezgâh" şapkalı kullanımı tutarlı).
- **CTA'lar:** Hero'da birincil (`Ücretsiz dene`) + ikincil ghost (`Nasıl çalışır?`) huni yarışı önlenmiş (yorum satırı `page.tsx:239`). Fiyatlandırmada her kartta "Seçili planı incele" + güven satırları ("KDV dahil · Fatura tahsilatta · Tek tıkla iptal").
- **Kılavuzlar:** `/rehber` "adım adım kurulum" akışı + `/sozluk` 30 terim + 4 açık hesaplayıcı — içerik pazarlaması ciddi kurgulanmış.
- **Erişilebilirlik:** `aria-labelledby`, `role="alert"`, `data-nosnippet`, honeypot `aria-hidden`, `min-h-11` dokunma hedefleri — iyi seviye.
- **Boşluk:** Sosyal kanıt (P1-3) ve newsletter/demo formu (P2-5) yok; "İlk 5 satıcı pilot" banner'ı var ama sınırlı.

### 3.6 Ticari Mantık ve İlk Müşteri Kazanımı

**Güçlü yanlar:**
- Fiyatlandırma tam şeffaf: Starter ₺1.990/ay, Growth ₺3.990/ay, Scale ₺7.990/ay; Tezgâh Pro ₺590/30 gün; yayın paketleri ₺199-799/30 gün; tek seferlikler (hibe dosyası ₺1.490, CV yayını ₺290, kurumsal eleme ₺2.900). "—" hücreleri kapsam dışı olarak açıklanıyor (`/fiyatlandirma` canlı metni).
- Deneme hukuku açık: "İlk 30 gün ₺1,00 kart doğrulama (TCKN veya VKN gerekir) · tek tıkla iptal · mesafeli satış sözleşmesi" — KVKK/ETBIS tarafı `LEGAL_ENTITY` ile `/iletisim`'de VKN/MERSİS/adres yayınlanıyor.
- Güven unsurları: PayTR 3D Secure, e-Arşiv fatura, yerli altyapı, API anahtarları şifreli, "onayın olmadan pazaryerine gönderilmez".
- Huni: Açık araçlar (tetkik, 3 hesaplayıcı) → kayıt → ücretsiz kota → Pro/kredi → lisans. `/tetkik` araç olarak çalışıyor (canlı test edildi, skor 44/100 üretti).

**Zayıf yanlar / fırsatlar:**
- **Referans/kazanan hikâyesi yok** — pilot programı "ilk 5 satıcı" diyor ama tamamlanmış vaka, logo veya sonuç metriği yayınlanmıyor.
- **Lead mıknatısı formu yok** — bülten, demo talebi veya "fiyat teklifi" formu bulunamadı; `/iletisim` destek formu ticari lead için yanlış etiket.
- **İçerik→ürün köprüsü iyi ama e-posta yakalama yok** — 45 editoryal sayfa (sözlük+rehber) trafik çekiyor; "yeni rehberler e-postana" CTA'sı eklenebilir.
- `/career` panel-ağır sayfa ile `/career/vitrin` kamu vitrinini ayırıyor — vitrin sayfası (`YetkinCV Onaylı Yetenek Vitrini`) referans değeri taşıyabilir ama boş ise güveni zedeler (içerik doluluğu canlıda doğrulanmalı).

---

## 4. Ticari Mantık & İlk Müşteri Kazanımı Önerileri

### Hızlı kazanımlar (Quick Wins)

1. **`og:image` ekle** — `PAGE_SEO.sozluk`/`rehber` detaylarında `image: DEFAULT_OG_IMAGE` geçmek 45 sayfanın sosyal kartını düzeltir; `pageMetadata` zaten destekliyor, tek satırlık değişiklik (`sozluk/[terim]/page.tsx:35`, `rehber/[slug]/page.tsx`).
2. **Soft-404 kapısı** — `missingPublicSurfacePath`'e (`proxy.ts:299` yakını) `/sozluk/`, `/rehber/`, `/tetkik/` kalıp kontrolleri eklemek veya `notFound()`'un 200 akmasını kesen genel çözüm; `/ilan` için var olan varlık kapısı (`proxy.ts:317`) kalıbı örnek alınabilir.
3. **Bülten/lead formu** — `/iletisim`'e "yeniliklerden haberdar ol" opsiyonu veya footer'a tek alanlı e-posta yakalama; mevcut `/api/support/contact` altyapısı yeniden kullanılabilir.
4. **Sözlük title iyileştirmesi** — `term.term` yerine `"{term} nedir? Örnek ve uygulama"` kalıbı; slug↔terim uyumsuzluğunu (`muhur`→`Belge`) ya slug'ları güncelle ya da term'leri arama terimiyle eşle.
5. **Ana sayfaya statik güven satırları** — `loadHomeSocialProof` boşken bile "X üretim tamamlandı" yerine en azından "4 pazaryeri kanalı · 4 açık araç · KVKK uyumlu" gibi doğrulanabilir statikler; şu an yalnız 4 statik rozet var.

### Orta vadeli adımlar

6. **Vaka çalışması / referans sayfası** — Pilot programının ilk sonuçlarını `/hakkimizda` veya `/kurumsal`'a "sonuç hikâyesi" formatında ekle; B2B güvenin en hızlı kaldıracı.
7. **`/kariyer` alias'larını 308'e çek** — edge alias kararını gözden geçir; kalıcı taşıma için 308 sinyali daha güçlü.
8. **`/magaza` indeks sayfası** — kamuya açık vitrin varsa liste sayfası; yoksa slug-bazlı 200+noindex davranışını belgeleyip `/magaza`'yı robots'a ekle.
9. **Performans:** `connection()` no-store kararını CDN-edge ISR ile dengelemek — nonce CSP korunarak public sayfalarda `stale-while-revalidate` edge cache denenebilir; TTFB ~240 ms şu an iyi ama ölçeklenme marjı.
10. **İçerik taksonomisi temizliği** — 30 sözlük teriminin slug'larını modern arama terimlerine (`kanit`, `belge-dogrulama`, `e-ticaret-komisyon`) taşımak 301 ile; mevcut slug'lar müze dilinden kalma.

---

## Ek: Doğrulama Komutları ve Kanıt Yöntemi

- HTTP durum kodları: `curl -s -o /dev/null -w "%{http_code}" https://yetkin.ai<path>`
- Metadata: `curl -s <url> | grep -o '<title>…\|rel="canonical"…\|property="og:…"'`
- JSON-LD: `<script type="application/ld+json">` parse — Organization, WebSite, FAQPage, Article, BreadcrumbList **VALID**
- Tarayıcı: `browser_tab` eval ile `performance.getEntriesByType('resource')` — başarısız istek 0
- Form: `POST /api/support/contact` (400 validasyon), `POST /api/tezgah/tetkik/publish` (200 + rapor URL)
- Kod kanıtları: `app/(public)/page.tsx`, `app/layout.tsx`, `lib/copy/seo.ts`, `app/sitemap.ts`, `app/robots.ts`, `proxy.ts:285-330`, `next.config.ts`, `components/public/support-contact-form.tsx`, `components/tezgah/public-tetkik-form.tsx`, `components/public/home-social-proof-strip.tsx:88`
