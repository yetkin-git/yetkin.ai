# YAYIN RAPORU — FAZ 6 (TEZGAH)

**Tarih:** 2026-12-25  
**Kapsam:** GitHub commit/push → Vercel production deployment → canlı `curl` smoke testleri  
**Genel durum:** **YAYINDA / BAŞARILI**  
**Sınırlar:** Tarayıcı kullanılmadı. `prisma migrate` çalıştırılmadı. Eski/ilgisiz `docs/*.md` silmeleri commit'e alınmadı.

---

## 1. Yönetici özeti

Faz 6 (`/tezgah`) değişiklikleri production'a alındı.

- GitHub `main` dalına push edilen commit: `b2f361d103f5a93b400daa85dc6659798ea243ba`
- Commit başlığı: `fix(faz6-tezgah): hibe P0 bypass, hosted HTML guard, /hibe linkleri ve quota/offers rate-limit`
- Vercel deployment: `https://yetkin-d82q0glwp-yetkin-git.vercel.app`
- Deployment durumu: `Ready` / `Production (Current)`
- Canlı smoke testleri:
  - `POST https://yetkin.ai/api/tezgah/grant/generate` (`details: {}` gövdeli) → **402**, beklenen mesaj döndü
  - `GET https://yetkin.ai/api/tezgah/quota` → **200 OK**
  - `GET https://yetkin.ai/api/tezgah/offers` → **200 OK**
  - `GET https://yetkin.ai/tezgah?tool=dukkan` → **200 OK**

---

## 2. Yayın öncesi yerel doğrulama

Değişiklikler `docs/TEDAVI_RAPORU_FAZ6_TEZGAH.md` kapsamında tamamlandı ve `npx vitest run` ile 3212/3212 testten geçti (önceki oturumda doğrulandı).

---

## 3. GitHub commit ve push

### 3.1 Commit kapsamı

Commit’e yalnız Faz 6 kaynak/test dosyaları ve istenen raporlar alındı:

- `app/api/tezgah/grant/generate/route.ts`
- `app/api/tezgah/offers/route.ts`
- `app/api/tezgah/quota/route.ts`
- `components/tezgah/workbench.tsx`
- `lib/career/coach-contract.ts`
- `lib/kernel/admin/b2b-outbound.ts`
- `lib/kernel/outreach/policy.ts`
- `lib/kernel/security/http-rate-limit.ts`
- `lib/tezgah/hosting/html-guard.ts`
- `lib/tezgah/hosting/owner-board.ts`
- `tests/career/coach.test.ts`
- `tests/kernel/b2b-outbound.test.ts`
- `tests/kernel/outreach-engine.test.ts`
- `tests/tezgah/dukkan-score.test.ts`
- `tests/tezgah/hosted-sites-publish.test.ts`
- `tests/tezgah/idempotency-client.test.ts`
- `tests/tezgah/mobil-station.test.ts`
- `tests/tezgah/grant-public-dossier-gate.test.ts` (yeni)
- `tests/tezgah/hosted-owner-board.test.ts` (yeni)
- `tests/tezgah/public-read-rate-limit.test.ts` (yeni)
- `docs/TEDAVI_RAPORU_FAZ6_TEZGAH.md` (yeni)
- `docs/TESPIT_RAPORU_FAZ6_TEZGAH.md` (yeni)
- `docs/YAYIN_RAPORU_FAZ5.md` (yeni)

Eski/ilgisiz `docs/*.md` silmeleri staged edilmedi ve commit’e girmedi. Commit sonrası bu silmeler çalışma ağacında unstaged olarak kaldı.

### 3.2 Commit

```text
b2f361d103f5a93b400daa85dc6659798ea243ba
fix(faz6-tezgah): hibe P0 bypass, hosted HTML guard, /hibe linkleri ve quota/offers rate-limit
```

Commit özeti:

```text
23 files changed, 1725 insertions(+), 18 deletions(-)
create mode 100644 docs/TEDAVI_RAPORU_FAZ6_TEZGAH.md
create mode 100644 docs/TESPIT_RAPORU_FAZ6_TEZGAH.md
create mode 100644 docs/YAYIN_RAPORU_FAZ5.md
create mode 100644 tests/tezgah/grant-public-dossier-gate.test.ts
create mode 100644 tests/tezgah/hosted-owner-board.test.ts
create mode 100644 tests/tezgah/public-read-rate-limit.test.ts
```

### 3.3 Push doğrulaması

Komut:

```bash
git push origin main
```

Sonuç:

```text
fda19282..b2f361d1  main -> main
```

Force-push yapılmadı.

---

## 4. Vercel production deployment

Push sonrası GitHub entegrasyonu yeni production deployment başlattı. Browser veya Vercel web arayüzü kullanılmadı; izleme terminalde `npx vercel ls` ile yapıldı.

İlk `npx vercel ls` çıktısında deployment `Building` göründü:

```text
Age     Project                  Deployment                                         Status      Environment     Duration     Username
9s      yetkin-git/yetkin-ai     https://yetkin-d82q0glwp-yetkin-git.vercel.app     ● Building    Production      --           yetkin-git
```

Yaklaşık iki dakika sonra final `npx vercel ls` çıktısı:

```text
Age     Project                  Deployment                                         Status      Environment              Duration     Username
2m      yetkin-git/yetkin-ai     https://yetkin-d82q0glwp-yetkin-git.vercel.app     ● Ready     Production (Current)     2m           yetkin-git
5h      yetkin-git/yetkin-ai     https://yetkin-jrxw143sh-yetkin-git.vercel.app     ● Ready     Production               2m           yetkin-git
7h      yetkin-git/yetkin-ai     https://yetkin-d4zx0eqj7-yetkin-git.vercel.app     ● Ready     Production               4m           yetkin-git
17h     yetkin-git/yetkin-ai     https://yetkin-6gxq8t7si-yetkin-git.vercel.app     ● Ready     Production               4m           yetkin-git
```

Aktif production deployment:

```text
https://yetkin-d82q0glwp-yetkin-git.vercel.app
```

---

## 5. Canlı smoke testleri

Tüm testler terminalde `curl` ile yapıldı; browser/navigation kullanılmadı.

### 5.1 Hibe P0 bypass kapısı — `POST /api/tezgah/grant/generate`

Komut:

```bash
curl -s -X POST "https://yetkin.ai/api/tezgah/grant/generate" \
  -H "content-type: application/json" \
  -d '{"details":{}}'
```

Sonuç:

```text
HTTP 402
{"ok":false,"error":"Tam proje başvuru dosyası tek seferlik paket ile /panel/hibe üzerinden üretilir.","requestId":"da6312a7-cb15-4693-9314-39566c80398b","apiVersion":"1","data":null}
```

Ölçütler:

- **HTTP 402:** geçti
- Beklenen mesaj (`Tam proje başvuru dosyası tek seferlik paket ile /panel/hibe üzerinden üretilir.`): geçti — public uçta `details` gövdesi reddediliyor, tam dosya prepaid rotasında

### 5.2 Kota okuma — `GET /api/tezgah/quota`

Komut:

```bash
curl -s "https://yetkin.ai/api/tezgah/quota"
```

Sonuç:

```text
HTTP 200
{"ok":true,"error":null,"requestId":"09004152-85dc-4696-b491-ee86a5603fe3","apiVersion":"1","data":{"remaining":3,"limit":3,"used":0,"guest":true,"lane":"free","paywall":false,"poolKey":"lite","unlimited":false,"rollover":0,"periodKey":"2026-12-25","tool":null,"line":"Bugünkü ücretsiz hakkın: 3 / 3"}}
```

Ölçüt:

- **HTTP 200:** geçti — yeni `tezgahQuotaReadIp` rate-limit altında normal okuma çalışıyor

### 5.3 Teklif panosu — `GET /api/tezgah/offers`

Komut:

```bash
curl -s "https://yetkin.ai/api/tezgah/offers"
```

Sonuç:

```text
HTTP 200
{"ok":true,"error":null,"requestId":"a825a81c-d65b-470d-9c93-943a87cede91","apiVersion":"1","data":{"pro":{"open":true,"priceLabel":"₺590"},"creditPack":{"open":true,"priceLabel":"₺190","credits":10},"grantDossier":{"open":true,"priceLabel":"₺1.490"},"proActive":false,"billingReady":false}}
```

Ölçüt:

- **HTTP 200:** geçti — yeni `tezgahOffersReadIp` rate-limit altında normal okuma çalışıyor

### 5.4 Dükkan aracı — `GET /tezgah?tool=dukkan`

Komut:

```bash
curl -s -o /dev/null -w "HTTP %{http_code}" "https://yetkin.ai/tezgah?tool=dukkan"
```

Sonuç:

```text
HTTP 200
```

Ölçüt:

- **HTTP 200:** geçti

---

## 6. Sınır ve hijyen kontrolleri

- Tarayıcı/browser tool kullanılmadı.
- `prisma migrate`, `prisma migrate deploy` veya başka bir migration komutu çalıştırılmadı.
- Eski/ilgisiz `docs/*.md` silmeleri commit’e alınmadı.
- Push normal `git push origin main` ile yapıldı; force-push yok.
- Bu rapor deployment sonrası üretilen yayın artefaktıdır; release commit’inin parçası değildir.

---

## Sonuç

Faz 6 production’da aktif. `main` dalı `b2f361d103f5a93b400daa85dc6659798ea243ba` commit'ine ilerledi; Vercel deployment `https://yetkin-d82q0glwp-yetkin-git.vercel.app` `Ready / Production (Current)` durumunda. Dört canlı smoke testi istenen tüm ölçütleri doğruladı: hibe `details` gövdesi 402 ile reddediliyor, `quota` ve `offers` public okuma uçları yeni IP rate-limit mühürleriyle 200 dönüyor, `/tezgah?tool=dukkan` 200 açılıyor.
