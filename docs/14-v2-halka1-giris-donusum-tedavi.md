# 14. V2 Halka 1 — Giriş, Dönüşüm & Kabuk Muhkemleştirme — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (uygulandı) — **İkinci Dövme / V2 Muhkemleştirme · Halka 1**  
**Tarih:** 2026-12-14  
**Önceki belge:** `docs/14-v2-halka1-giris-donusum-tespit.md`  
**Kapsam:** P0-1, P0-2, P0-3, P1-3, P1-5. Allowlist / sanitizer, 404/500/SEO ve AppShell mobil drawer **korundu**.

---

## 1. Tedavi özeti

| ID | Zayıf halka | Tedavi | Sonuç |
|---|---|---|---|
| **P0-1** | E-posta doğrulama `emailRedirectTo` sabit `/dashboard` | `buildSignupEmailRedirectTo(origin, next?)` + kayıt/resend API `next` | Özel niyet mail linkinde kalır; yoksa callback ilk-değer Tezgâh'ına iner |
| **P0-2** | Kamu üst menü çıplak `/login` / `/register` | `HomeAccountNav` → `buildCitizen*Href("/tezgah?tool=tetkik")` | Giriş/kayıt Tezgâh niyeti taşır |
| **P0-3** | Google OAuth çıplak kayıtta boş kokpit | `RegisterForm` varsayılan `next` → `/tezgah?tool=tetkik&ilk=1` | OAuth dönüşü ilk-değer ekranı |
| **P1-3** | Claim hata CTA tokensız `/login` | `buildCitizenLoginHref(\`/claim/${token}\`)` + allowlist `/claim` | Giriş sonrası sahiplenme ekranına dönüş |
| **P1-5** | HeaderBar mobil 2–3 satır sargı | İkincil kamu bağları `lg:inline-flex`; `flex-nowrap` | 375–430px tek sıra; drawer korunur |

---

## 2. Kod değişiklikleri

### 2.1 `lib/kernel/auth/redirects.ts`

- `buildSignupEmailRedirectTo(origin, next?)` — `resolvePostLoginPath(next)` ile allowlist; güvensiz/yok → `AUTH_CALLBACK_DEFAULT_NEXT`.
- `NEXT_PREFIXES` + `/claim` (misafir Pro sahiplenme köprüsü).
- `sanitizeSignupFirstValueSearch` — yalnız `ilk=1` korunur (OAuth/register `next` taşıması).
- `resolveAuthCallbackNext` davranışı aynı: `type=signup` + özel `next` → niyet; yok/dashboard → `/tezgah?tool=tetkik&ilk=1`.

### 2.2 Kayıt / doğrulama yüzeyi

- `lib/kernel/auth/register-citizen.ts` — `RegisterCitizenInput.next` → `buildSignupEmailRedirectTo(origin, input.next)`.
- `app/api/(kernel)/auth/register/route.ts` — body `next` (max 512).
- `app/api/(kernel)/auth/resend-confirmation/route.ts` — body `next`; resend aynı niyeti taşır.
- `components/auth/register-form.tsx` — kayıt ve resend gövdesine `next`; Google için varsayılan ilk-değer `markSignupFirstValueLanding`.

### 2.3 Kamu menü & claim & kabuk

- `components/public/home-account-nav.tsx` — `buildCitizenLoginHref` / `buildCitizenRegisterHref("/tezgah?tool=tetkik")`.
- `app/(public)/claim/[token]/page.tsx` — hata CTA `buildCitizenLoginHref(\`/claim/${token}\`)`.
- `components/shell/header-bar.tsx` — ikincil bağlar mobilde gizli; Anasayfa + geçmiş + hesap kümesi kalır; drawer mimarisi dokunulmadı.

---

## 3. Bilinçli korunumlar

1. Açık yön allowlist + sanitizer gevşetilmedi; `/claim` ve `ilk=1` dar allowlist eklentisi.
2. Fiyat / e-ticaret / hibe / Tezgâh duvarı CTA’ları önceki `buildCitizen*Href` kullanımını sürdürür.
3. SEO / `not-found` / `error` / `global-error` değiştirilmedi.
4. AppShell mobil drawer (`shell-chrome.tsx`) değiştirilmedi.

---

## 4. Test ve kapı mühürleri

Güncellenen / eklenen sözleşmeler:

- `tests/kernel/auth-callback-redirects.test.ts` — signup `next` taşıma, claim allowlist, `buildSignupEmailRedirectTo(next)`.
- `tests/kernel/auth-identity-ux-surface.test.ts` — mail redirect + form `next` / Google ilk değer.
- `tests/kernel/register-citizen.test.ts` — register/resend güvenli `next` + open-redirect düşüşü.
- `tests/ui/public-home-cta-surface.test.ts` — kamu menü köprüleri.
- `tests/ui/shell-user-hub-surface.test.ts` — mobil üst şerit.
- `tests/tezgah/faz3-gelir.test.ts` — claim login köprüsü.

Çalıştırılan kapılar (**hepsi exit 0**):

1. `npx tsc --noEmit` — OK  
2. `npm run verify:sen-axis` — OK (1045 dosya)  
3. `npm run verify:copy-tone` — OK (584 dosya, 0 hata)  
4. `npx vitest run tests/kernel/ tests/ui/` — OK (280 dosya / 1706 test)

---

## 5. Bilinçli ertelenenler (tespit P1/P2, bu halkada yok)

- P1-1 / P1-2: misafir çıktı / taslak çok cihaz bağlama  
- P1-4: soft path vs mail (P0-1 birincil yolu kapattı)  
- P1-6: katalog yorum güncellemesi  
- P2-* cilâ maddeleri  

---

## 6. Kapanış

**Karar:** V2 Halka 1 tedavi uygulandı. Allowlist’li `next` altyapısı e-posta doğrulama, kamu menü ve Google kayıt varsayılanına bağlandı; claim yeniden giriş köprüsü ve mobil üst şerit sadeleştirmesi tamam.

**Sonraki aday:** P1-1/2 (misafir taslak/çıktı sürekliliği) veya P2 cilâ halkası.
