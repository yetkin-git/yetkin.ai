# Genel İnceleme — Tedavi Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** 1. Genel İnceleme — Tedavi Uygulaması  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/01-genel-tespit-raporu.md` (K1, K2, K3, O2, O3, O4, D1, D5)  
**İlke:** Dürüstlük ve güvenlik mimarisi bozulmadı (fiyat uydurulmaz; e-posta doğrulaması baypas edilmez).

---

## 0. Özet

| Madde | Tedavi | Durum |
|---|---|---|
| **K1** | Üst nav'a **Fiyatlandırma** | Uygulandı |
| **O2** | `/` → **Anasayfa**, `/dashboard` → **Çalışma Alanım** | Uygulandı |
| **K2** | Boş/planned katalogda ücretsiz CTA + öncelikli aktivasyon | Uygulandı |
| **K3** | Satın alma `next` için yumuşak doğrulama yolu | Uygulandı |
| **O3/O4/D1** | Web Yıldızları → Öne Çıkan Araçlar; ölü CTA; huni sadeleştirme | Uygulandı |
| **D5** | Sosyal kanıt yokken güven şeridi | Uygulandı |

---

## 1. K1 — Üst navigasyona Fiyatlandırma

**Dosya:** `components/public/public-top-bar.tsx`

- `PUBLIC_TOP_BAR_PATHS` içine `{ href: "/fiyatlandirma", label: "Fiyatlandırma" }` eklendi (Tezgâh ile Kariyer arasında).
- Mevcut `flex-wrap` + kompakt `px-2` menü korunarak dar ekranda taşma riski kontrol altında tutuldu.
- Testler: `tests/ui/public-home-cta-surface.test.ts`, `tests/ui/treatment-surface.test.ts`, `tests/e2e/faz1-nav.spec.ts`.

---

## 2. O2 — Navigasyon isim çatışması

| Sabit / yüzey | Eski | Yeni |
|---|---|---|
| `ON_PANEL_NAV_LABEL` (`/`) | Ön Panel | **Anasayfa** |
| `ANASAYFA_NAV_LABEL` (`/dashboard`) | Anasayfa | **Çalışma Alanım** |
| `ANASAYFA_ENTER_CTA` | Anasayfaya geç | **Çalışma alanına geç** |
| `DRON_KAYIT.dashboard.label` | Anasayfa | **Çalışma Alanım** |
| `BREADCRUMB_HOME_LABEL` | Anasayfa | `ANASAYFA_NAV_LABEL` (= Çalışma Alanım) |

**Dokunulan dosyalar:**  
`lib/copy/platform-discovery.ts`, `lib/dronlar/kayit.ts`, `lib/ui/breadcrumbs.ts`, `lib/copy/sen-voice/dashboard.ts`, `lib/copy/sen-voice/public.ts` (error.rooms.dashboard), `app/dashboard/error.tsx`, `components/public/public-top-bar.tsx`, `components/shell/header-bar.tsx`, `components/shell/surface-shell.tsx`, `lib/ui/surface-mode.ts` + ilgili testler.

---

## 3. K2 — Fiyatlandırma / self-serve / boş katalog

**Dosya:** `app/(public)/fiyatlandirma/page.tsx`

- Ücretsiz başlangıç kartı zaten `honesty: "live"` + Tezgâh href — korundu.
- `planned` kartlarda soğuk **“Talebi bırak”** kaldırıldı; yerine:
  - birincil: **“Ücretsiz hesabı aç, Tezgâh'ı hemen dene”** (`/register?next=%2Ftezgah`) veya ürün-uygun fallback (`/e-ticaret`, `/hibe#home-grant`, `/kurumsal`);
  - ikincil: **“Öncelikli aktivasyon için yaz”** → `/iletisim`.
- Katalog boşluğu varsa hero altında `data-pricing-catalog-gap` bandı + `CATALOG_ACTIVATION_NOTE`.

### Ops kontrol notu — `PriceCatalogEntry` nasıl aktif edilir

1. **Admin UI:** `/admin/catalog` → ilgili `moduleKey` / `unitKey` satırında `amountMinor` + `isActive = true`.
2. **Tezgâh hosted tohum:** `npx tsx scripts/ops-seed-tezgah-hosted-catalog.ts`
3. **Pazar senkronu:** `npm run ops:market-pricing-catalog-sync`
4. **Vitrin yayın:** `npx tsx scripts/ops-publish-vitrine-catalog.ts` (`is_published` + `is_active`)

Tutar uydurulmaz; satır yokken `honesty: "planned"` kalır (dürüstlük modeli bozulmaz).

---

## 4. K3 — Ücretli geçişte e-posta doğrulama sürtünmesi

**Güvenlik kararı:** Supabase `unconfirmed` / `pendingVerification` **baypas edilmedi**. Ödeme API’leri oturum ister; doğrulamasız kart çekimi açılmadı.

**Yumuşak huni:**

| Değişiklik | Dosya |
|---|---|
| `/fiyatlandirma` ve `/kasa` `next` allowlist’e alındı | `lib/kernel/auth/redirects.ts` |
| `isPurchaseIntentNext()` — fiyat/kasa/e-ticaret/junior checkout | aynı |
| Satın alma niyetinde kayıt + `pendingVerification` → yumuşak mesaj + 3 CTA (Tezgâh ücretsiz / misafir Pro / doğrulama sonrası ödeme) | `components/auth/register-form.tsx`, `lib/copy/sen-voice/auth.ts` |

Böylece kullanıcı “duvarda” kalmaz: doğrulama beklerken ücretsiz Tezgâh veya misafir Pro ödeme formuna gidebilir; doğrulama sonrası `login?next=…` ile paket/kasa adımına döner.

---

## 5. O3 / O4 / D1 / D5 — Ana sayfa odak ve jargon

### O4 — jargon / ölü anahtar

- `showcaseBadge`: **"Web Yıldızları"** → **"Öne Çıkan Araçlar"**; kicker: **"Kayıt olmadan dene"**.
- Ölü `freeLessonCta` kaldırıldı (`lib/copy/sen-voice/public.ts` + testler).

### O3 / D1 — huni sadeleştirme

- “Beş halka” → **3 adımlı dönüşüm:** Ücretsiz dene → Sonucu gör → Paket seç (`/fiyatlandirma`).
- Zincir ızgarası `lg:grid-cols-3`.
- Kaynaklar: yalnız **açık araçlar** basılır; platform rehberi (sözlük/rehber/vitrin) footer keşfinde kalır.
- Tekrarlayan güven kartı (ink) kaldırıldı; güven şeridine taşındı.

### D5 — güven şeridi

- Yeni: `lib/pricing/home-trust-badges.ts` (PayTR 3D Secure, kartsız ücretsiz deneme, anında fatura, yerli altyapı).
- `HomeSocialProofStrip` her zaman güven şeridini basar; sosyal kanıt yalnız eşik ≥ 10 iken eklenir.
- Şerit hero’nun hemen altına alındı (boşluk yok).

---

## 6. Dokunulan dosya listesi (özet)

| Alan | Dosyalar |
|---|---|
| Nav / etiket | `public-top-bar.tsx`, `platform-discovery.ts`, `kayit.ts`, `breadcrumbs.ts`, `header-bar.tsx`, `dashboard/error.tsx` |
| Fiyat | `fiyatlandirma/page.tsx` |
| Auth / next | `redirects.ts`, `register-form.tsx`, `sen-voice/auth.ts` |
| Ana sayfa / copy | `sen-voice/public.ts`, `page.tsx`, `home-social-proof-strip.tsx`, `home-trust-badges.ts`, `free-quota.ts` |
| Testler | `public-home-cta-surface`, `home-bench`, `home-resources`, `pricing-proof`, `breadcrumb`, `treatment-surface`, `shell-user-hub`, `citizen-surface`, `edge-guard`, `auth-callback-redirects`, `seo-surface`, `faz1-nav`, `register-login` |
| Rapor | `docs/01-genel-tedavi-raporu.md` |

---

## 7. Doğrulama sonuçları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | **exit 0** |
| Etkilenen vitest paketleri (home/cta/bench/resources/pricing-proof/breadcrumb/treatment/shell/dashboard/edge/auth-callback/seo) | **geçti** |
| `npm run verify:sen-axis` | Repo genelinde **önceden var olan** tezgâh/catalog kaçakları (bu tedavinin dokunmadığı dosyalar). Tedavi dosyalarında yeni siz kaçağı yok. |
| `npm run verify:copy-tone` | Repo genelinde **önceden var olan** commerce/BPS/jargon kaçakları. Tedavi dosyalarındaki `değildir` satırları temizlendi; tedavi yollarında yeni ton ihlali yok. |

---

## 8. Kalan env / veritabanı aksiyonları (kod dışı)

1. **Üretim DB:** ücretli paketlerin görünmesi için `PriceCatalogEntry` satırlarını `isActive=true` + geçerli `amountMinor` ile aç (yukarıdaki ops notu).
2. **Supabase Auth:** e-posta doğrulama açık kalsın (K3 bilerek baypas etmedi). SMTP/deliverability kontrolü kayıt hunisini hızlandırır.
3. **PayTR / guest checkout env:** misafir Pro formu için PayTR üçlüsü dolu olmalı; aksi halde misafir CTA dürüstçe başarısız olur (fail-closed).
4. **Sosyal kanıt:** gerçek sayaçlar ≥ 10 olunca hero altı güven şeridine ek olarak kanıt satırları otomatik çıkar; seed gerekmez.

---

## 9. Bilinçli olarak yapılmayanlar

- E-posta doğrulamasını global kapatmak veya ödeme API’sinde `unconfirmed` oturuma izin vermek — güvenlik/dürüstlük ihlali.
- Planned kartlara sahte TL basmak.
- Freelancer / Akademi 410 yüzeylerini bu aşamada açmak (tespit ayrı faz).
- `verify:sen-axis` / `verify:copy-tone` içindeki **önceden var olan** tezgâh/commerce ihlallerini bu turda temizlemek (kapsam dışı).
