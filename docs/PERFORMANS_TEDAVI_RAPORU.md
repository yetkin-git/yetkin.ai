# yetkin.ai — Performans Tedavi Raporu (Faz 2: Mobil TBT/LCP ve JS Tabanı)

**Referans:** `docs/PERFORMANS_TESPIT_RAPORU.md`
**Kapsam:** `/`, `/e-ticaret`, `/fiyatlandirma` — yerel `next build` + `next start` (Next 16.4.5, Turbopack).
**Sınır:** F-12 (`connection()` + nonce CSP) ve F-23 (konsol uyarısı) kapsam dışı; dokunulmadı.
**Ölçüm:** Playwright (`msedge`), temiz bağlam, önbellek kapalı. Mobil: 390×844 DPR 3, CPU 4×, 150 ms gecikme, 1.6 Mbps. Her sayfa/görünüm 3 kez; değerler medyan (LCP: orta koşu). Simülasyondur, Lighthouse değildir. Ham veri repo dışında: `%TEMP%\perf\before-fix1.json`, `%TEMP%\perf\after-fix1.json`, `%TEMP%\perf\prefetch-test*.json`.

> **Uyarı — yerel build canlıyla aynı değil.** Canlı mutlak değerler tespit raporundakilerden farklıdır. Burada yalnızca **aynı yerel build üzerinde önce/sonra** karşılaştırması geçerlidir.

---

## 1. F-24b kök neden: 2. dalga JS, `<Link>` prefetch'iydi

Tespit raporu 2. dalganın (10 chunk, ~442 KB) kaynağını çözememişti. Hipotez: viewport'taki `<Link>`'lerin Next.js prefetch'i, hedef route'ların client component chunk'larını hydration sonrası yüklüyor.

**Deney:** Aynı build'de prefetch istekleri (`Next-Router-Prefetch` / `Purpose: prefetch`) Playwright ile engellendi ve engellenmeden karşılaştırıldı.

| Sayfa (mobil) | Prefetch açık | Prefetch engelli | Fark |
|---|---|---|---|
| `/` | 24 JS istek | 14 | **10 chunk** |
| `/e-ticaret` | 22 | 12 | **10 chunk** |
| `/fiyatlandirma` | 25 | 15 | **10 chunk** |

Engellenen istekler: `/hibe`, `/tezgah`, `/fiyatlandirma`, `/career`, `/kurumsal`, `/rehber`, `/login`, `/register`, `/legal/cerez`, `/e-ticaret` (sayfaya göre değişen küme). Bu 10 chunk, ana sayfadaki 2. dalga ile birebir aynı (`1wrgsq2xa-l0y.js`, `20czu16rnbmod.js`, `17cvc8xpy9upi.js` vb.) ve yükleme zamanı mobilde ~4.36–4.38 sn.

**Kaynak kod eşlemesi:** Prefetch edilen linkler, ortak kabuktan geliyor:
- `components/public/public-top-bar.tsx` — 7 nav linki (`PUBLIC_TOP_BAR_PATHS`), her kamu sayfasında.
- `components/public/home-account-nav.tsx` — `/login`, `/register` (misafir) ve `/dashboard` (oturumlu) `LinkButton`'ları; `PublicTopBar` içinde render edilir.

Next.js dokümanı (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/link.md`, `prefetch`): `prefetch={false}` — viewport ve hover'da prefetch yapılmaz.

**Banner'ı elemedim:** `CookieConsentBanner` (`app/layout.tsx:84–101`) bu 10 chunk'ın kaynağı değildir; banner'ın `/legal/cerez` linki de prefetch listesinde olsa da küme ayrıca belirlenmiştir.

## 2. Uygulanan değişiklik (F-24b)

Dosya: `components/public/public-top-bar.tsx`, `components/public/home-account-nav.tsx` — toplam 4 satır, yalnızca `prefetch={false}` eklendi.

```diff
- <Link key={item.href} href={item.href} className={linkClassName}>
+ <Link key={item.href} href={item.href} prefetch={false} className={linkClassName}>

- <LinkButton href="/dashboard" size="sm">
+ <LinkButton href="/dashboard" size="sm" prefetch={false}>
- <LinkButton href={loginHref} variant="outline" size="sm">
+ <LinkButton href={loginHref} variant="outline" size="sm" prefetch={false}>
- <LinkButton href={registerHref} size="sm">
+ <LinkButton href={registerHref} size="sm" prefetch={false}>
```

**Ödün (bilinçli):** Üst menüdeki linklere tıklandığında hedef route tıklamada yüklenir; ilk tıklama bir miktar daha yavaş olabilir. Karşılığında her kamu sayfasında ~440 KB decoded JS ve 10 istek hydration sonrasından kalkar. Güvenlik, auth veya veri akışına dokunulmadı.

## 3. Ölçüm sonuçları (yerel build, medyan / 3 koşu)

**Önce** = düzeltme öncesi build, **Sonra** = düzeltme sonrası build.

| Sayfa | Görünüm | Metrik | Önce | Sonra | Yorum |
|---|---|---|---|---|---|
| `/` | Mobil | JS istek / decoded | 24 / 1.14 MB | **14 / 705 KB** | −10 chunk, −38% JS |
| `/` | Mobil | **TBT** | 484 ms | **375 ms** | 3 koşuda tutarlı (483/512/484 → 401/366/375) |
| `/` | Mobil | LCP | 2404 ms | 2464 ms | Değişmedi (gürültü içinde) |
| `/` | Mobil | FCP | 1352 ms | 1380 ms | Değişmedi |
| `/e-ticaret` | Mobil | JS istek / decoded | 22 / 1.09 MB | **12 / 654 KB** | −10 chunk, −40% JS |
| `/e-ticaret` | Mobil | TBT | 491 ms | 770 ms | **Sonuçsuz**: koşular önce 473–996, sonra 412–886 ms arasında dağıldı |
| `/e-ticaret` | Mobil | LCP | 2096 ms | 2588 ms | Gürültü; orta koşu değeri tek başına anlamlı değil |
| `/fiyatlandirma` | Mobil | JS istek / decoded | 25 / 1.17 MB | **15 / 729 KB** | −10 chunk, −38% JS |
| `/fiyatlandirma` | Mobil | **TBT** | 451 ms | **375 ms** | 451/482/418 → 391/364/375 |
| `/fiyatlandirma` | Mobil | LCP | 2404 ms | 2244 ms | Küçük iyileşme, gürültü sınırında |
| `/` | Masaüstü | TBT | 92 ms | 95 ms | Değişmedi |
| `/e-ticaret` | Masaüstü | TBT | 65 ms | 46 ms | Düşük sayı, gürültü sınırında |
| `/fiyatlandirma` | Masaüstü | TBT | 75 ms | 73 ms | Değişmedi |
| Tümü | — | CLS | 0.000 | 0.000 | Korundu |

**Dürüst özet:** Kanıtlanan kazanım **JS yükü** (her sayfada 10 istek ve ~440 KB decoded) ve mobil ana sayfa / fiyatlandırma **TBT**'sindeki ~80–110 ms düşüş. **Mobil LCP bu değişiklikle iyileşmedi** — beklenen de buydu, çünkü prefetch yükü ilk boyamadan sonra gelir; LCP'nin kendisi (H1 / paragraf) ayrı bir sorundur ve bu fazda ele alınmadı. `/e-ticaret` TBT'si bu koşularda kararsız; kesin hüküm için daha fazla koşu veya performans izi gerekir.

## 4. Diğer F maddeleri

| ID | Durum | Not |
|---|---|---|
| F-24b | **Uygulandı** | Kök neden ve düzeltme yukarıda. |
| F-24a | **Atlandı (kullanıcı kararı: SSR içerik korunsun)** | `GrantEligibilityWidget` `/` sayfasında mount'ta yükleniyor; widget chunk'ı (`2-pyuhj8zsuk0.js`, 36 KB decoded) ilk dalgada 241 ms'de geliyor. Ancak widget **SSR HTML'inde tamamen render ediliyor** (`data-home-grant`, başlık, form metinleri yerel HTML'de doğrulandı). IntersectionObserver ile gecikmeli mount bu içeriği ilk HTML'den çıkarır; below-the-fold metin SEO için kaybolur. Güvenli yol (statik kabuk SSR, yalnız etkileşim JS'i ertelenir) widget'ın bölünmesini gerektirir; bu fazın "güvenli" sınırının dışında kaldığı için yapılmadı. |
| F-24d | **Ölçüldü, değiştirilmedi** | CSS `39gga4d4goyut.css`: 259 KB decoded, render-blocking (önce ve sonra aynı). Tailwind içerik taramasını daraltmak geniş refactor riski taşıdığı için bu fazda yapılmadı. Canlı CSS adı (`27dya0…`) yerel build'de yok. |
| F-12 | **Dokunulmadı** | Kapsam dışı (güvenlik katmanı). |
| F-23 | **Dokunulmadı** | Kapsam dışı. |

## 5. Doğrulama

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | Başarılı (çıkış 0) |
| `npx vitest run tests/ui tests/copy tests/tezgah/hosted-sites-subscription.test.ts surface.test.ts` | 112 dosya, 571 test geçti. Log'daki `ECONNREFUSED 127.0.0.1:3000` bir testin ağ denemesinden gelen gürültüdür; suite'i etkilemedi. |
| `npm run verify:api-auth -- --check` | OK — 227 route |
| `npm run verify:boundaries` | OK |
| `npx next build` | Başarılı (önce ve sonra build'ler) |

Not: `verify:prebuild` ve `verify:junior-*` gibi içerik kapıları bu değişiklikte içerik/şablon dokunulmadığı için çalıştırılmadı.

## 6. Git durumu

Çalışma ağacındaki **bu oturumdan önce var olan** değişiklikler (silinmiş `docs/*` dosyaları, `package.json`, `package-lock.json`, `lib/kernel/http/openapi-v1.json`, `next-env.d.ts`) bu çalışmada değiştirilmedi ve geri alınmadı. Bu oturumda değişen dosyalar: `components/public/public-top-bar.tsx`, `components/public/home-account-nav.tsx`, ve bu rapor (`docs/PERFORMANS_TEDAVI_RAPORU.md`). Commit yapılmadı.

## 7. En net 3 kazanım

1. **2. dalga JS kök nedeni bulundu ve kesildi:** Üst menü ve hesap CTA prefetch'i, her kamu sayfasında 10 chunk / ~440 KB decoded JS'i hydration sonrasında yüklüyordu. Düzeltme 4 satır, güvenlik etkisi yok.
2. **Mobil TBT düştü:** `/` 484 → 375 ms, `/fiyatlandirma` 451 → 375 ms (3 koşuda tutarlı). JS toplam istek sayısı ~%40 azaldı.
3. **Sınırlar açıkça belgelendi:** Mobil LCP bu değişiklikle iyileşmedi (kök neden LCP öncesi değil sonrası yükü ilgilendiriyordu); F-24a SEO kaybı nedeniyle kullanıcı kararıyla atlandı.
