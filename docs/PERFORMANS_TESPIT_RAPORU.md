# yetkin.ai — Performans Tespit Raporu (Faz 1: LCP, JS Tabanı, Önbellek)

**Kapsam:** Canlı `https://yetkin.ai/`, `/e-ticaret`, `/fiyatlandirma` + yerel `.next` build çıktısı.
**Kural:** Bu aşamada kod değiştirilmedi. Her bulgu ölçüm, dosya yolu ve satır numarasıyla kanıtlıdır.
**Ölçüm yöntemi:** Playwright (`msedge` kanalı, `D:/yetkin.ai/node_modules/playwright`), her koşu temiz bağlam (önbellek kapalı, CDP `Network.setCacheDisabled`). Masaüstü: 1440×900, CPU 1×, ağ kısıtı yok. Mobil: 390×844 DPR 3, CPU 4× yavaşlatma, 150 ms gecikme, 1.6 Mbps indirme (simüle, Lighthouse değildir). Her sayfa/görünüm 3 kez; TTFB/FCP/DCL/Load medyan, LCP/CLS/TBT orta koşudan. Ham veri: `%TEMP%\perf\results.json` (repo dışında).

> **Uyarı 1 — yerel build canlıyla aynı değil.** Yerel `.next/BUILD_ID` = `-BnzB_NaXcqCXULOFPpKN`; canlı chunk adları (`20bgh6xanke0y.js`, `278dqruiu8j3f.js` vb.) yerel `.next/static/chunks` içinde yok. Bu yüzden `.next/diagnostics/route-bundle-stats.json` (ör. `/` = 704.904 B, 14 chunk) **canlı yükü temsil etmez**; aşağıdaki canlı rakamlar esas alınmıştır.
> **Uyarı 2 — "29 `<script src>`" doğrulanamadı.** Canlı ana sayfada ham HTML'de **15**, hydrate DOM'da **26** (masaüstü) `script[src]` bulundu. `/fiyatlandirma` 27.
> **Uyarı 3 — LCP tarayıcı sekmesinde boş döndü** (`PerformanceObserver` buffered kaydı görünmedi); LCP Playwright ile yakalandı.

---

## 1. Core Web Vitals (lab, medyan / orta koşu)

| Sayfa | Görünüm | TTFB | FCP | DCL | Load | LCP (element) | CLS | TBT | Uzun görev |
|---|---|---|---|---|---|---|---|---|---|
| `/` | Masaüstü | 368 ms | 536 ms | 611 ms | 613 ms | **936 ms** (H1) | 0.000 | 69 ms | 2 |
| `/e-ticaret` | Masaüstü | 209 ms | 388 ms | 445 ms | 493 ms | 752 ms (P) | 0.000 | 50 ms | 2 |
| `/fiyatlandirma` | Masaüstü | 189 ms | 372 ms | 451 ms | 452 ms | 788 ms (P) | 0.000 | 75 ms | 2 |
| `/` | Mobil | 235 ms | 1788 ms | 1882 ms | 3359 ms | **2972 ms** (P) | 0.000 | 504 ms | 4 |
| `/e-ticaret` | Mobil | 201 ms | 1652 ms | 1763 ms | 2459 ms | 3100 ms (P) | 0.000 | 558 ms | 3 |
| `/fiyatlandirma` | Mobil | 206 ms | 1836 ms | 1994 ms | 2697 ms | **3504 ms** (P) | 0.000 | 616 ms | 3 |

- **Yorum:** Masaüstü LCP sağlıklı (< 1 s). Mobil LCP ana sorun: 2.9–3.5 s, Google "iyi" eşiği 2.5 s'nin üzerinde. Mobilde LCP adayı H1'den P'ye kayıyor; FCP ~1.7–1.8 s, aradaki boşluk ana iş parçacığı (TBT 504–616 ms) ile uyumlu. CLS yok.
- **Sınır:** Mobil değerler simülasyon; TBT/LCP kesin nedeni için bir performans izi (trace) gerekir (bkz. Ö-3).

## 2. TTFB ve dinamik HTML (F-12)

- Canlı yanıtlar (3 sayfa): `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `x-vercel-cache: MISS`, `Age: 0`.
- Soğuk `curl` TTFB: `/` 0.647 s, `/e-ticaret` 0.395 s, `/fiyatlandirma` 0.356 s.
- **Kök neden (kod):**
  - `app/layout.tsx:80` — `RequestBoundCsp` içinde `await connection()`; layout yorumu (satır 73–78) HTML'in `no-store`/dinamik olduğunu açıkça belirtiyor.
  - `proxy.ts:121` — her istekte `createEdgeNonce()`; `proxy.ts:142–241` — her yanıta `applyEdgeSecurityHeaders(..., { nonce })`; `lib/kernel/security/edge-guard.ts:390` — `script-src 'nonce-…' 'strict-dynamic'`.
- **Değerlendirme:** Nonce tabanlı CSP istek başına farklı olduğu için HTML kenar önbelleğine alınamaz; `connection()` bunu zorunlu kılar. Bu, pazarlama sayfaları için TTFB ve CDN hit oranını doğrudan etkiler.
- **Güvenli yol (kısıt):** Hash/statik CSP'ye geçiş, `layout.tsx` yorumu ve `ANAYASA` A katmanı (A1–A5, değiştirilemez) nedeniyle **sessizce yapılamaz**. Bu bulgu yalnızca A katmanıyla uyumlu bir karar olarak ele alınmalıdır; ben `.system_docs/ANAYASA.md` dosyasını bu oturumda okumadım, öneri bu nedenle koşullu.

## 3. Ana sayfa JS tabanı (F-24)

**Canlı ana sayfa (masaüstü, cold):**

| Dalga | Chunk sayısı | Decoded | Başlangıç | Yorum |
|---|---|---|---|---|
| 1 — parser (`<script>` / preload) | 14 | **856 KB** | ~0–50 ms | Statik, ilk boyamayı bloke etmez ama ana iş parçacığını yükler |
| 2 — `turbopack` `z` yükleyicisi (dinamik `import()`) | 10 | **442 KB** | ~1.4–1.5 s | Hydration sonrası; kaynağı §3.2'de |

- Toplam JS decoded: **1.30 MB** (24 istek, masaüstü `/`). `/e-ticaret` 1.25 MB, `/fiyatlandirma` 1.32 MB.
- Mobilde 2. dalga ~4.6–5.0 s'de başlıyor (CPU 4× yavaşlatma nedeniyle).
- Bu 10 chunk **üç sayfada da aynı** (10 chunk / 442 KB) → sayfaya özgü değil, ortak bir bileşen/bağımlılıktan geliyor.

### 3.1 Client bileşen sınırları
- `app/(public)/page.tsx` **server component** (`"use client"` yok) — doğru.
- `components/hibe/grant-eligibility-widget.tsx:1` — `"use client"`, 11 import (`LeadCaptureInline`, `SmartTextarea`, `emitSemConversion`, …). Ana sayfada `app/(public)/page.tsx:487` içinde **viewport'tan bağımsız** render edilir; `dynamic()` (satır 31–46) yalnız bundle'ı ayırır, mount'ta hemen yükler. Aday: **görünür olana kadar** (IntersectionObserver) geciktirilebilir; below-the-fold.
- `app/layout.tsx:84–88` — `CookieConsentBanner` `dynamic()` ile, `:101` rıza yokken basılır. Sağlamlık notu: "rıza yok" oturumunda banner görünür (`banner: true`), rıza çerezi `necessary` ile kaldırılınca (`banner: false`) bile JS istek sayısı aynı kaldı (`/e-ticaret`: 22 → 22). **Yani 2. dalganın kaynağı banner olduğu kanıtlanmadı; ayrıca dışlanmadı.**

### 3.2 2. dalganın kaynağı — ÇÖZÜLMEDİ
- CDP initiator izi: 10 chunk, `turbopack-…js` içindeki `z` fonksiyonundan (dinamik yükleyici) tetiklendi; çağıran modül adı yalnız yerel build eşleşmesiyle bulunabilirdi, ama yerel build canlıyla uyumsuz (Uyarı 1).
- Adım: canlı build'in kaynak haritası veya aynı commit'in yeniden build'i ile chunk → modül eşlemesi (`@next/bundle-analyzer` veya `.next` route stats) alınmalı.

### 3.3 Render-blocking ve CSS
- Tek CSS: `27dya0hhq8740.css` — 35 KB transfer, **253 KB decoded**, `renderBlockingStatus: blocking` (`layout`'tan gelen global stil). Oran (~7×) Tailwind tam paketinin göstergesi; kullanılmayan sınıf temizliği adayı.
- `preload`: yalnız `07ulw91t6yls7.js` (bootstrap). Gereksiz preload yok.

## 4. Görsel, font, önbellek hijyeni
- `/home-showcase.svg` (960×160): `loading="lazy"`, `unoptimized`, viewport dışı (`top ≈ 1446px`) → LCP'yi etkilemez; masaüstü `/` görselleri yalnızca bu tek SVG.
- Font dosyası isteği gözlenmedi (sistem font yığını); `@font` kaynak yükü yok.
- Mobil `img` (`naturalWidth 0`, `lazy`, `top 3180`) viewport dışında; sorun yok.

## 5. Üçüncü taraf ve konsol uyarıları (F-23)
- Playwright ile 3 sayfada konsol `warning/error` sıfır çıktı; "Deprecated API for given entry type" görülmedi.
- Kodda `entryTypes` / `supportedEntryTypes` kullanımı: `app`, `components`, `lib`, `proxy.ts` içinde **yok** (grep).
- Canlı HTML'de `cloudflareinsights` betiği yok.
- **Sonuç:** Kaynak bu oturumda **doğrulanamadı**. Olası: Next.js/React iç `PerformanceObserver` veya kenar (Cloudflare) enjeksiyonu. Kesin tespit için gerçek Chrome DevTools → Issues/Console ve Cloudflare Web Analytics ayarı kontrol edilmeli.
- GA4: `components/kernel/ga4-consent-scripts.tsx` yalnız `analytics` rızasıyla yükler; bu oturumda `googletagmanager` isteği yok (doğru).

---

## Rapor sonu — Bulgu tablosu

| ID | Konum (Dosya/URL) | Öncelik | Kategori | Ölçüm / Sorun | Önerilen Optimizasyon |
|---|---|---|---|---|---|
| F-LCP-M | `/`, `/fiyatlandirma`, `/e-ticaret` (mobil) | **Yüksek** | LCP | 2.97 / 3.10 / 3.50 s; LCP elementi P; TBT 504–616 ms | Performans izi (trace) al; ana iş parçacığı kaynaklarını (hydration, §3) azalt; LCP metninin ilk boyamada görünmesini sağla |
| F-12 | `app/layout.tsx:80`, `proxy.ts:121–241`, `lib/kernel/security/edge-guard.ts:390` | **Yüksek** | TTFB / Önbellek | `no-store` tüm kamu sayfalarında; TTFB soğuk 0.36–0.65 s | Nonce + `connection()` kamu sayfalarında kenar önbelleğini engeller. Değişiklik **ANAYASA A katmanı** ile önce doğrulanmalı; hash/statik CSP sessiz geçiş olamaz |
| F-24a | `app/(public)/page.tsx:31–46, 487`; `components/hibe/grant-eligibility-widget.tsx` | Orta | JS / Client sınırı | Below-the-fold `"use client"` widget mount'ta yüklenir | IntersectionObserver ile görünene kadar yükleme (ya da `dynamic` + görünürlük tetikleyici) |
| F-24b | 2. dalga (10 chunk, 442 KB) | **Yüksek** | JS | Hydration sonrası ~1.4–1.5 s'de yükleniyor; kaynağı çözülmedi | Aynı commit'ten build + chunk→modül eşlemesi; banner (`app/layout.tsx:84–88`) ve diğer ortak dinamik importları izole et |
| F-24c | Ana sayfa JS toplam | Orta | JS | 24 istek, 1.30 MB decoded; 1. dalga 856 KB | Bundle analizi (`@next/bundle-analyzer`) ile en büyük modülleri ayıkla; kullanılmayan kütüphaneleri çıkar |
| F-24d | `27dya0hhq8740.css` | Orta | Render-blocking | 253 KB decoded, blocking | Tailwind içerik taramasını ve kullanılmayan sınıfları daralt |
| F-23 | Konsol uyarısı | Düşük | Üçüncü taraf | Tekrar üretilemedi; `entryTypes` kullanımı kodda yok | Gerçek Chrome DevTools Issues + Cloudflare Web Analytics ayarı ile kaynağı doğrula |
| F-SC | `docs`/build | Bilgi | Build | Yerel `.next` canlıyla uyumsuz (BUILD_ID farklı) | Analizleri canlı commit'te yeniden üret |

---

## En kritik 3 bulgu (özet)
1. **Mobil LCP 2.97–3.50 s (F-LCP-M):** LCP elementi H1 değil paragraf; ana iş parçacığı 504–616 ms TBT ile gecikme yaratıyor.
2. **Hydration sonrası 442 KB ek JS (F-24b):** 10 chunk, üç sayfada aynı; kaynak henüz tespit edilmedi, yerel build canlıyla uyumsuz.
3. **Kamu HTML'i her istekte dinamik (F-12):** `connection()` + nonce CSP nedeniyle `no-store`, TTFB soğuk 0.36–0.65 s; çözüm A katmanı kararı gerektirir.

## Sonraki adımlar (kod değişikliği olmadan)
1. Mobil performans izi (DevTools trace, 4× CPU, Slow 4G) → LCP ve TBT ana iş parçacığı dökümü.
2. Aynı commit ile `next build` (yerel `.next` yenilenir) → chunk→modül eşlemesi; F-24b'nin kaynağı.
3. `.system_docs/ANAYASA.md` A1–A5 okunup F-12 için yasal yol belirlenmeli.
4. F-23 için gerçek Chrome'da konsol ve Cloudflare Web Analytics ayarı kontrolü.
