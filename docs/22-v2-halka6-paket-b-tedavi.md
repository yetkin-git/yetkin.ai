# V2 Halka 6 — Paket B (`junior.yetkin.ai` Subdomain Routing + Son Metin Temizliği): Uygulama Raporu

**Tarih:** 18 Aralık 2026
**Dayanak:** `docs/20-v2-halka6-urun-marka-tespit.md` (T-2) + CEO kararı (Seçenek 1 — çift oturum / host-only cookie)
**Önceki paket:** `docs/21-v2-halka6-paket-a-tedavi.md`

---

## 1. Subdomain Routing (`proxy.ts`)

Tek edge girişi `proxy.ts` kaldı; `middleware.ts` **oluşturulmadı**,
`lib/kernel/auth/cookie-options.ts`'e **dokunulmadı**. Host dalı bakım
kapısından sonra, doğrulanmış özel alan adı çözümünden önce çalışır.

Yeni saf yardımcı: `lib/kernel/http/junior-subdomain.ts`
(`isJuniorSubdomainHost`, `isMainSiteHost`, `isJuniorSubdomainAllowedPath`,
`isJuniorVitrinePath`, `JUNIOR_SUBDOMAIN_ORIGIN`, `MAIN_SITE_HTTPS_ORIGIN`).

### `junior.yetkin.ai` (yalnız tam eşleşme — `www.`/`localhost`/custom domain girmez)

- `/` → **308** `https://junior.yetkin.ai/junior` (sorgu korunur).
- `/robots.txt` → `User-agent: * / Disallow: /` (özel kullanım; kenarda basılır,
  `app/robots.ts` host'tan bağımsız kalır).
- `/sitemap.xml` → **404** (alt alanda site haritası yok).
- Kapsam içi yollar normal hatta devam eder (oturum, rate limit, CSP, çerez):
  - Sayfa: `/junior`, `/junior/ders/*`, `/junior/checkout`
  - Kimlik: `/login`, `/register`, `/kayit`, `/sifremi-unuttum`, `/sifre-yenile`, `/auth/*`
  - Yasal: `/legal/*` tümden açık (checkout onay linkleri + `/legal/junior-veli`)
  - API: `/api/junior*`, `/api/junior-pilot*`, `/api/v1/junior*`, `/api/auth/*`,
    `/api/health*`, PayTR bildirim ağızları (`/api/paytr/callback`,
    `/api/payments/webhooks/paytr` — HMAC kapısı host'tan bağımsız)
- Kapsam dışı her yol → **301** `https://yetkin.ai{path+search}`
  (`/dashboard`, `/e-ticaret`, `/fiyatlandirma`, `/cuzdan`, panel API'leri…).

### `yetkin.ai` / `www.yetkin.ai`

- `/junior*` sayfa yolları → **308** `https://junior.yetkin.ai{path+search}`.
- `/api/junior*` API'leri **ana domainde kalır** (native istemci sözleşmesi).
- Önek sınırı korunur: `/juniorism` gibi yollar yakalanmaz.
- `localhost`, `*.vercel.app`, custom domain'ler ve diğer host'lar bu dala
  **hiç girmez** — yerel geliştirme tek host'ta bozulmadan sürer.

## 2. SEO & Origin Sabitleri

- `lib/copy/seo.ts`:
  - `JUNIOR_CANONICAL_ORIGIN = "https://junior.yetkin.ai"` eklendi.
  - `canonicalUrlOnOrigin(origin, path)` yardımcısı; `canonicalUrl()` artık onun
    üstüne kurulu.
  - `pageMetadata()` yeni `origin` parametresi aldı: verildiğinde canonical,
    `og:url` ve OG/Twitter image mutlak olarak o köke bağlanır.
- `lib/copy/json-ld.ts`: `juniorOnlineCourseJsonLd` `origin` parametresi aldı;
  `url`/`@id` ilgili köke bağlanır.
- Bağlanan çağrı noktaları:
  - `app/junior/page.tsx` — `origin: JUNIOR_CANONICAL_ORIGIN`
  - `app/junior/checkout/page.tsx` — aynı
  - `lib/junior/seo.ts` — `juniorLessonPageMetadata` + landing/lesson JSON-LD
  - `app/junior/layout.tsx` — OG/Twitter image URL'leri alt alan mutlaklığına çekildi
- `noindex` / sitemap dışı politikası **değişmedi**: tüm Junior sayfaları
  `robots: { index:false, follow:false }`, `SITEMAP_STATIC_PATHS`'te `/junior` yok,
  `app/sitemap.ts`'e Junior girdisi eklenmedi.
- `siteName` OG'de `YETKIN_BRAND` kalmaya devam ediyor (aynı marka; bilinçli).

## 3. Son Akademi Metin Temizliği (Paket A devri)

- `lib/copy/sen-voice/profil.ts:96` — "Akademi sertifikası Doğrulanmış Rozete
  dönüşünce…" → "Tarihsel doğrulanmış sertifika Doğrulanmış Rozete dönüştüğünde…"
- `lib/copy/sen-voice/assistant.ts`:
  - `ASSISTANT_EXAM_SCORE_REPLY` → "YetkinCV sınavında 70 puan ve üzeri doğrulanmış
    rozet" dili (baraj 70 sabit).
  - `ASSISTANT_SPOKEN_LESSONS_REPLY` → "Sesli ders dizisi olan bir kurs satılmaz.
    Doğrulanmış belge, YetkinCV sınavında 70 puan ve üzeriyle alınır."
    (eski "Ofiste Yapay Zekâ 8 sesli ders" iddiası kalktı)
  - `ASSISTANT_FACT_REPLIES.academy` bu sabitlerden derlendiği için otomatik
    nötrleşti; `careerSeal` ve system prompt'taki fact basımı zaten Paket A
    desenindeydi.

## 4. Ödeme Dönüş Kontrolü — DOKUNULMADI

`lib/junior/checkout-paytr.ts` değiştirilmedi. Gerekçe (teknik bulgu):

- PayTR iFrame köprüsü same-origin `postMessage` kontratına bağlı
  (`targetOrigin = window.location.origin`; üst pencere `event.origin` eşitliği arar).
- `/kasa/donus` ve `/cuzdan` `frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN`
  basar (`lib/kernel/security/edge-security-headers.ts`) — `junior.yetkin.ai`
  içindeki checkout iframe'i `yetkin.ai`'ye dönüş yaparsa CSP iframe'i bloklar.
- Mevcut dönüş adresi `{NEXT_PUBLIC_APP_URL}/cuzdan?masa=junior&merchant_oid=…`
  ile ana köke işaret ediyor; kapalı checkout/allowlist yapısı korunur.
- **Sonuç:** `junior.yetkin.ai/junior/checkout` üzerinden ödeme akışı, PayTR
  dönüşünün ana köke gitmesi nedeniyle iframe'de çalışmayabilir; bu bilinen
  sınır olarak kabul edildi (CEO kararı: dönüş URL'si değişmeyecek). Ödeme
  webhook'la yine de düşer.

## Doğrulama Kapıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | ✅ temiz |
| `npm run verify:boundaries` | ✅ OK |
| `npx vitest run` | ✅ 487 dosya / 3125 test geçti |

Test güncellemeleri:
- `tests/kernel/proxy-edge.test.ts` — +2 test: junior host dalı (kök 308,
  kapsam içi 200, dışarı 301, robots disallow-all, sitemap 404) ve ana host
  `/junior*` → 308 / `/api/junior*` yerinde / localhost dokunulmazlığı.
- `tests/copy/seo-surface.test.ts` — Junior ders metadata'sının canonical/OG
  URL'lerinin `https://junior.yetkin.ai` köküne bağlandığı sabitlendi.
- `tests/kernel/assistant-chat.test.ts` — `spokenLessons` beklentisi eski
  "8 sesli ders" sayısından YetkinCV sınav diline güncellendi;
  `curriculumLessonCountForSlug` import'u kalktı.

## Diff özeti (yalnız Paket B dosyaları)

```
proxy.ts                              | +64   (host dalı, robots/sitemap kesimi)
lib/kernel/http/junior-subdomain.ts   | +98   (yeni — saf host/yol çözümleyici)
lib/copy/seo.ts                       | +38   (JUNIOR_CANONICAL_ORIGIN, origin param)
lib/copy/json-ld.ts                   | +8    (origin param)
lib/junior/seo.ts                     | +5    (çağrı noktaları)
app/junior/page.tsx                   | +2    (origin)
app/junior/checkout/page.tsx          | +2    (origin)
app/junior/layout.tsx                 | +3    (OG image mutlaklığı)
lib/copy/sen-voice/profil.ts          | 1    (rozet metni)
lib/copy/sen-voice/assistant.ts       | 8    (sınav/sesli-ders cevapları)
tests/kernel/proxy-edge.test.ts       | +46  (host dalı testleri)
tests/copy/seo-surface.test.ts        | +7   (junior canonical sabiti)
tests/kernel/assistant-chat.test.ts   | -3/+2 (beklenti güncellemesi)
```

## Kalan / notlar

- `JUNIOR_GUARDIAN_NOTICE_HREF` (`/legal/junior-veli`) checkout-form ve
  profile-switcher linklerinde duruyor; sayfa her iki host'ta da 200.
- `junior.yetkin.ai` için DNS/Vercel domain tanımı ve
  `ustaders.proje@gmail.com` allowlist'i uygulama tarafında ayrıca
  yapılandırılmalı (bu tur kod tarafını kapattı).
- Çerezler host-only olduğundan `yetkin.ai` oturumu `junior.yetkin.ai`'de
  geçerli değildir (Seçenek 1'in bilinen sonucu); Junior kendi
  `/api/auth/*` + `/login` akışıyla çalışır.
