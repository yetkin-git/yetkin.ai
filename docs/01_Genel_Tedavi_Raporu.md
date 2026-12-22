# yetkin.ai Faz 1 — Genel Tedavi Raporu

**Referans:** `docs/01_Genel_Tespit_Raporu.md`
**Tarih:** 2026-12-22
**Kapsam:** Yalnız seçili bulgular (T1, T2, T3, M1/S4, M2/S3, S1). P1, C1–C4, M3 bu fazda dokunulmadı.

---

## 1. Tedavi Özeti

### T1 — Başarısız `grant-match-route` testi `[Yüksek]` — ÇÖZÜLDÜ

- **Durum:** Test verisi sapması; rota regresyonu yok.
- **Değiştirilen dosya:** `tests/yetkinhibe-core/grant-match-route.test.ts:53`
- **Kök neden:** Test kataloğundaki `route-match-a` çağrısının `sourceVerifiedAt` değeri sabit `"2026-11-20"` idi. `isGrantVerificationFresh` (`lib/yetkinhibe/grant-catalog-core.ts:226`) doğrulama damgasını `GRANT_VERIFICATION_MAX_AGE_MS` = 30 gün ile sınırlar; çalışma tarihi 2026-12-22 olduğunda damga 32 günlük ve "doğrulanmamış" kovasına düşüyordu → `matches: []`. `POST` rotası ve `matchGrantProgramsForBrief` doğru davranıyordu (fail-closed tazelik kapısı B-02 mühürüdür).
- **Uygulanan çözüm:** Damgayı sabit tarihten `new Date(Date.now() - 24s)` göreli üretime çevrildi; test artık saatten bağımsız "taze doğrulanmış çağrı" kontratını korur. Rota koduna dokunulmadı.

### T2 — 5 ESLint hatası `[Orta]` — ÇÖZÜLDÜ

| Konum | Kök neden | Çözüm |
|---|---|---|
| `app/api/commerce/storefront/[slug]/checkout/route.ts:4` | `jsonOk` importu kullanılmıyor | Import listesinden çıkarıldı. |
| `components/tezgah/workbench.tsx:378` | `lines` değişkeni hesaplanıp hiç kullanılmıyor (`describeDukkanPackagesIssue(value)` ham değeri okuyor) | Ölü hesaplama bloğu silindi; doğrulama fonksiyonu aynı girdiyi almaya devam ediyor. |
| `lib/tezgah/guest-claim.ts:6-7` | `CLAIM_TOKEN_TTL_MS` ve `createClaimToken` import edilip modül içinde hiç kullanılmıyor; modülün tek işi onları Faz 2 için yeniden dışa açmak | Export'lar korundu: dosya sonundaki `export { CLAIM_TOKEN_TTL_MS, createClaimToken } from "@/lib/tezgah/guest-checkout"` satırı zaten doğrudan kaynaktan yeniden ihraç ediyor; kullanılmayan import adları kaldırıldı. Modül dışı kontrat (`guest-claim` üzerinden erişim) değişmedi. |
| `components/tezgah/hosted-sites-panel.tsx:186` | `SiteCard` render'ında doğrudan `Date.now()` (`react-hooks/purity`, React 19) | Sunucu bileşeni `app/tezgah/sitelerim/page.tsx` istek başına bir kez `nowMs` hesaplayıp prop olarak geçiriyor: `HostedSitesPanel → SiteCard`. `subscriptionFresh`, `hostedSubscriptionDaysRemaining` ve `hostedSubscriptionExpiryUrgent` çağrıları artık bu prop'u kullanıyor (yardımcıların `nowMs` parametreleri zaten vardı). İlk denemede JSX içinde `Date.now()` yazmak sunucu bileşeninde de purity kuralına takıldı; `const nowMs = new Date().getTime()` gövde düzeyinde hesaplanarak `/admin/ops` kalıbına uyarlandı. |

### T3 — Çift `/uzmanlar` redirect tanımı `[Düşük]` — ÇÖZÜLDÜ

- **Durum:** Tek doğruluk kaynağı `next.config.ts` 308 kuralına indirildi.
- **Değiştirilen dosyalar:** `app/(public)/uzmanlar/page.tsx` (silindi, dizin kaldırıldı), `tests/ui/home-resources-surface.test.ts:198`
- **Kök neden:** `next.config.ts` redirect'leri dosya sistemi rotalarından önce çalışır; sayfadaki `permanentRedirect` zaten erişilemez ölü koddu ama iki kaynak "hangisi geçerli?" sorusunu belirsizleştiriyordu.
- **Uygulanan çözüm:** Sayfa silindi. Test, dosya varlığı yerine `next.config.ts` içinde `/uzmanlar → https://yetkin.ai/career/vitrin` kuralının varlığını doğrulayacak şekilde güncellendi.

### M1 & S4 — `/ogren` yorum çelişkisi ve 404/410 kararı `[Orta/Düşük]` — ÇÖZÜLDÜ

- **Durum:** `/ogren` donmuş oda siciline eklendi; kenar artık 410 basıyor. Yorumlar canlı davranışla senkron.
- **Değiştirilen dosyalar:** `lib/kernel/compliance/circuit-breakers.ts:91-97`, `next.config.ts:119-122`, `lib/copy/seo.ts:373-374`, `tests/kernel/circuit-breakers-surface.test.ts:69-70`
- **Kök neden:** `/ogren` eski Akademi antresiydi; `DRON_KAYIT`'ta `academy` `kapali: true` olduğundan `/academy/*` kenarda `frozen-410` alıyor ama `/ogren` sicilde olmadığı için Next 404'e düşüyordu — iki ölü yüzey iki farklı sinyal veriyordu. `next.config.ts` yorumu ise "kenar 410 basar" diyerek var olmayan bir kuralı anlatıyordu.
- **Uygulanan çözüm:** `/ogren`, `FROZEN_SHELL_PAGE_ALIASES` listesine eklendi → `isFrozenShellPagePath("/ogren") === true` → kenar `frozen-410`. 404 yerine 410 seçildi çünkü `/ogren` kalıcı olarak emekli bir oda alias'ı; `/academy`, `/freelancer`, `/young` ile aynı sinyal ailesinde. `next.config.ts` ve `seo.ts` yorumları gerçek davranışı anlatacak şekilde düzeltildi (`seo.ts`'teki "tek hop ile 200'e inen alias'lar" listesinden `/ogren` çıkarıldı).

### M2 & S3 — Yetim `/legal/junior-veli` `[Orta/Düşük]` — ÇÖZÜLDÜ

- **Durum:** Sayfa noindex/no-follow basıyor.
- **Değiştirilen dosya:** `app/(public)/legal/junior-veli/page.tsx:12-22`
- **Kök neden:** Sayfa `pageMetadata` ile indexlenebilir canonical basıyor ama sitemap dışı ve kamu navigasyonunda linksiz — `junior.yetkin.ai` geçişi tamamlanana kadar kök alanda yetim indexlenebilir sayfa.
- **Uygulanan çözüm:** `pageMetadata`'nın mevcut `robots` parametresine `{ index: false, follow: false }` eklendi (geçiş sonrası tek satırla geri alınabilir). Not: `junior.yetkin.ai/legal/*` aynı sayfa bileşenini sunduğu için noindex alt alanda da geçerli — veli aydınlatması pazarlama sayfası olmadığından bu kabul edilebilir; subdomain canonical politikası ayrı faz konusu.

### S1 — `/career` ve `/tezgah` H1 marka uyumu `[Orta]` — ÇÖZÜLDÜ

- **Durum:** Her iki H1 marka terimini doğal biçimde taşıyor.
- **Değiştirilen dosyalar:** `lib/copy/sen-voice/career.ts:78`, `app/tezgah/page.tsx:46`, `tests/career/yetkincv-studio-tedavi.test.ts:30`
- **Kök neden:** Canlı `/career` H1'i "Yapay Zekâ CV Stüdyosu ve Doğrulanmış Yetkinlik Kartı" (marka terimi yok), `/tezgah` H1'i "Dakikalar içinde kullanıma hazır çıktı" ("Tezgâh" yalnız eyebrow'da) idi; `<title>` etiketleriyle H1 anahtar kelime sinyali uyuşmuyordu.
- **Uygulanan çözüm:**
  - `/career` (oturumsuz vitrin H1'i): `"YetkinCV — Yapay Zekâ CV Stüdyosu ve Doğrulanmış Yetkinlik Kartı"` — marka öneki + mevcut vaat korunur.
  - `/tezgah` hub H1'i: `"Tezgâh — Dakikalar içinde kullanıma hazır çıktı"`; `?ilk=1` varyantı: `"Tezgâh — İlk çıktını al, tek alan yeter"` — kısa, sen dili korunur.
  - Pinleyen test güncellendi; `sen-voice` tonu (em-dash marka kalıbı, "çıktı" dili) bozulmadı.

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | **Temiz** — hata yok (exit 0) |
| `npm run lint` (`eslint .`) | **Temiz** — 0 hata, 0 uyarı (exit 0). Önceki 5 hata + `hosted-sites-panel`/`sitelerim` purity hatası giderildi. |
| `npx vitest run` (etkilenen dosyalar) | **97/97 geçti** — `grant-match-route` (14), `circuit-breakers-surface` (6), `home-resources-surface` (7), `yetkincv-studio-tedavi` (5), `tezgah/surface` (11), `workbench-split-surface` (8), `hosted-sites-subscription` (33), `hosted-sites-visibility` (4), `hosted-sites-delete` (4), `dukkan-latest-draft` (5) |
| `npm run verify:api-auth -- --check` | **OK** — 225 route: `{"session":140,"public":36,"closed":11,"cron":2,"admin":24,"webhook":12}` |

Ek not: `.windsurfrules` bölüm 4'teki `verify:junior-*` / `verify:boundaries` kapıları bu turda Junior senaryo, akustik altyazı veya kernel↔dikey sınırına dokunmadığı için çalıştırılmadı; `verify:api-auth` rota değişikliği olmadığından da yeşil.

---

## 3. Kalan / Bilerek Sonraki Faza Bırakılan Maddeler

| Madde | Durum | Not |
|---|---|---|
| **P1** — `app/layout.tsx` `no-store` / CSP yapısı | Dokunulmadı | Kural gereği sonraki faz. |
| **C1** — `HOME_PROOF_MIN_COUNT` sosyal kanıt eşiği | Dokunulmadı | Kural gereği sonraki faz. |
| **C2–C4** — Diğer ticari/SEO bulguları | Dokunulmadı | Kapsam dışı. |
| **M3** — `guest-claim.ts` iş mantığı (claim token akışının yarım kalması) | Dokunulmadı | Yalnız lint hijyeni yapıldı; `CLAIM_TOKEN_TTL_MS`/`createClaimToken` re-export'ları Faz 2 Tezgâh incelemesi için yerinde duruyor. |

### Bilinçli gözlemler (aksiyon alınmadı)

- `/career` oturumlu görünümünün H1'i hâlâ `"Kariyer"` (`CAREER_SEN.title`); S1 bulgusu canlı/anonim H1'i hedeflediği için yalnız `publicRoom.title` güncellendi. Oturumlu H1'e de marka eklenmesi istenirse ayrı karar.
- `/legal/junior-veli` noindex'i `junior.yetkin.ai` alt alanındaki aynı sayfaya da yansır; subdomain kanonik/noindex politikası `junior.yetkin.ai` geçiş fazında yeniden değerlendirilmeli.
