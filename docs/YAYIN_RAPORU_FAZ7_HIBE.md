# YAYIN RAPORU — FAZ 7 `/hibe`

**Tarih:** 2026-12-25  
**Kapsam:** GitHub commit/push → Vercel production deployment → canlı `curl` smoke testleri  
**Genel durum:** **YAYINDA / BAŞARILI**  
**Sınır:** Tarayıcı kullanılmadı. Prisma migration çalıştırılmadı. Çalışma ağacındaki eski/ilgisiz `docs/*.md` silmeleri commit'e alınmadı.

---

## 1. GitHub yayını

**Commit:** `5fb797d847d6e5ac13382b2d71fed5eea47edebd`  
**Kısa commit:** `5fb797d8`  
**Commit mesajı:**

```text
fix(faz7-hibe): P0 ledger tx, ajans entitlement, odeme UUID, auth baglam ve dossier rate-limit
```

**Push hedefi:** `origin main` (`https://github.com/yetkin-git/yetkin.ai.git`)  
**Push sonucu:** `b2f361d1..5fb797d8 main -> main`

Commit'e alınan dosya grubu yalnız Faz 7 uygulama/test değişiklikleri ve istenen raporlardır:

- `app/(kernel)/panel/hibe/page.tsx`
- `app/api/tezgah/grant/dossier/route.ts`
- `app/api/yetkinhibe/clients/route.ts`
- `components/hibe/agency-desk.tsx`
- `components/hibe/grant-dossier-buy.tsx`
- `components/hibe/project-desk.tsx`
- `components/tezgah/grant-detail-wizard.tsx`
- `lib/kernel/auth/redirects.ts`
- `lib/kernel/security/http-rate-limit.ts`
- `lib/tezgah/grant/paid-dossier.ts`
- `lib/yetkinhibe/agency-entitlement.ts`
- `lib/yetkinhibe/os-load.ts`
- `lib/yetkinhibe/payment-command-key.ts`
- ilgili Faz 7 regression testleri
- `docs/TEDAVI_RAPORU_FAZ7_HIBE.md`
- `docs/TESPIT_RAPORU_FAZ7_HIBE.md`
- `docs/YAYIN_RAPORU_FAZ6_TEZGAH.md`

Eski/ilgisiz `docs/*.md` silmeleri unstaged bırakıldı ve commit'e girmedi.

---

## 2. Commit öncesi yerel doğrulama

```text
npx tsc --noEmit
# Exit code: 0

npx vitest run
# Test Files 498 passed (498)
# Tests       3226 passed (3226)
# Duration    320.18s

npm run verify:api-auth -- --check
# OK — 227 route
# {"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

Ödeme/defter ve sınır dokunuşları nedeniyle çalıştırılan ek kapılar:

```text
npm run verify:boundaries
# OK — kernel↛dikey ve ilgili sınır mühürleri geçti

npm run verify:paytr-reconciliation-seals
# OK — HMAC/IP allowlist/mismatch/gece defter taraması mühürleri geçti
# Test Files 4 passed (4)
# Tests       55 passed (55)

npm run ops:list-paytr-pending
# OK — yazma yok; PENDING PayTR siparişi yok

npm run ops:audit-academy-ledger
# OK — yazma yok
```

---

## 3. Vercel production deployment

**Deployment URL:** `https://yetkin-73su03ewv-yetkin-git.vercel.app`  
**Deployment ID:** `dpl_4ku7bq95MU5EWVS4Tv6RqwnJYFWh`  
**Durum:** `● Ready`  
**Hedef:** `production`  
**Alias durumu:** `Production (Current)`  
**Build süresi:** 2m 2s  
**Post-build süresi:** 56s  
**Oluşturulma:** 2026-12-25 23:47:28 GMT+0300

`npx vercel inspect` alias çıktısında production alan adları bu deployment'a bağlı göründü:

- `https://yetkin.ai`
- `https://www.yetkin.ai`
- `https://junior.yetkin.ai`
- `https://yetkin-ai.vercel.app`
- `https://yetkin-ai-yetkin-git.vercel.app`
- `https://yetkin-ai-git-main-yetkin-git.vercel.app`

---

## 4. Canlı smoke test sonuçları

Tüm istekler terminalden `curl` ile yapıldı; tarayıcı kullanılmadı.

| # | İstek | Beklenen | Alınan | Sonuç |
|---:|---|---:|---:|---|
| 1 | `GET https://yetkin.ai/hibe` | `200` | `200` | **PASS** |
| 2 | `GET https://yetkin.ai/api/yetkinhibe/grant/catalog` | `200` | `200` | **PASS** |
| 3 | `POST https://yetkin.ai/api/yetkinhibe/clients` (oturumsuz) | `401` | `401` | **PASS** |
| 4 | `POST https://yetkin.ai/api/tezgah/grant/dossier` (oturumsuz) | `401` | `401` | **PASS** |

### Yanıt kanıtları

`GET /api/yetkinhibe/grant/catalog` gövdesi `ok:true` ve canlı katalog `calls` verisiyle başladı. İlk 350 bayt:

```text
{"ok":true,"error":null,"requestId":"7e8eb995-1c5f-4eda-bb38-15319ad7d1bb","apiVersion":"1","data":{"calls":[{"id":"kalkinma-ajansi-mali-destek-2026","source":"KALKINMA_AJANSI","sourceLabel":"Kalkınma Ajansı","title":"Kalkınma Ajansı Bölgesel Mali Destek Programı","summary":"Bölgesel kalkınma önceliklerine uygun üretim ve istihdam projele
```

Oturumsuz `POST /api/yetkinhibe/clients` gövdesi:

```json
{"ok":false,"error":"Oturum gerekli.","requestId":"1c77fa81-4e28-4295-b4c8-a5dfac2f1968","apiVersion":"1","data":null}
```

Oturumsuz `POST /api/tezgah/grant/dossier` gövdesi:

```json
{"ok":false,"error":"Oturum gerekli.","requestId":"1ee8ebd2-0246-4bd3-84e7-2ead741b0a3d","apiVersion":"1","data":null}
```

`GET /hibe` gövdesi HTML document olarak döndü.

---

## 5. Kapanış hükmü

Faz 7 `/hibe` değişiklikleri GitHub `main` dalına push edildi, Vercel production deployment `Ready` ve current alias durumuna geldi, dört canlı smoke testinin tamamı beklenen HTTP durumlarını verdi.

**Sonuç:** **Faz 7 production yayını başarılı.**
