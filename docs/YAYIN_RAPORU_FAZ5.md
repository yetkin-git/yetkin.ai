# YAYIN RAPORU — FAZ 5

**Tarih:** 2026-12-25  
**Kapsam:** GitHub commit/push → Vercel production deployment → canlı `curl` smoke testleri  
**Genel durum:** **YAYINDA / BAŞARILI**  
**Sınırlar:** Tarayıcı kullanılmadı. `prisma migrate` çalıştırılmadı. Eski/ilgisiz `docs/*.md` silmeleri commit'e alınmadı.

---

## 1. Yönetici özeti

Faz 5 değişiklikleri production'a alındı.

- GitHub `main` dalına push edilen commit: `fda19282e2643fa6af2d02776e8b3bded6ed2cf0`
- Commit başlığı: `feat(faz5): fiyat celiskisi, hosted CTA, karar rehberi ve donusum copy onarimi`
- Vercel deployment: `https://yetkin-jrxw143sh-yetkin-git.vercel.app`
- Deployment durumu: `Ready` / `Production (Current)`
- Canlı smoke testleri:
  - `https://yetkin.ai/` → **200 OK**, `data-home-hero-trial-note` mevcut, `data-home-pilot` sayısı **0**
  - `https://yetkin.ai/fiyatlandirma` → **200 OK**, `data-pricing-renewal-floor` sayısı **0**, üç hosted CTA `href="/tezgah?tool=dukkan"` taşıyor, `pricing-commerce` anchor'ı mevcut
  - `https://yetkin.ai/e-ticaret` → **200 OK**, `data-commerce-trust` ve `data-commerce-plan-boundary` mevcut

---

## 2. Yayın öncesi yerel doğrulama

Bu yayın oturumunda çalıştırılan kapılar:

```text
npx tsc --noEmit
exit code: 0 — çıktı yok
```

```text
npx vitest run
Test Files  491 passed (491)
Tests       3198 passed (3198)
Duration    322.48s
exit code: 0
```

```text
npm run verify:api-auth -- --check
verify:api-auth --check OK — 227 route. {"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

```text
npm run verify:junior-content
verify:junior-content OK — 111 senaryo eşit, 13 kab, takvim planla aynı.
Not: 59 açık çıktı bilgi olarak raporlandı; kapı derlemeyi kırmadı.
```

```text
npm run verify:junior-sync
verify:junior-sync OK
```

```text
npx tsx scripts/verify-junior-visual-ops.ts
A5 görsel op kapısı — 123 timeline · 33 çizim vaadi · 158 görsel hareket · 80 statik sahne
junior.storyboard.debt — 80 ders tek sahne kurulumuyla açılıyor (yayın engeli değil, bilinen kalite borcu).
verify:junior-visual-ops OK
```

Not: Kuraldaki `tsx scripts/verify-junior-visual-ops.ts` komutu bu shell oturumunda `tsx: command not found` ile durdu; aynı script yerel paket çözümlemesiyle `npx tsx` üzerinden çalıştırıldı ve yukarıdaki şekilde geçti.

```text
npm run verify:boundaries
verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine, app/api uygulama servisi (müze/donmuş/UI yasak; çalışan oda kompozisyonu yasal), freelancer oda duvarı, kariyer/freelancer↛academy (catalog-ids), çalışan oda sicili (kamu vitrin 3 oda; freelancer yüzey kilitli), donmuş oda lib/ tavanı yasak (archived/), Proof/Marketplace/Payments tablo sahipliği, Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları meta ile çelişmez, web-only yazma sayımı kapalı, katalog ON CONFLICT Super Admin tutarını korur.
```

Kasa/ödeme akışı bu faza ait değişiklik kapsamında olmadığı için PayTR reconciliation/ledger komutları çalıştırılmadı.

---

## 3. GitHub commit ve push

### 3.1 Commit kapsamı

Commit’e yalnız Faz 5 kaynak/test dosyaları ve istenen raporlar alındı:

- `app/(public)/e-ticaret/page.tsx`
- `app/(public)/fiyatlandirma/page.tsx`
- `app/(public)/page.tsx`
- `components/public/home-social-proof-strip.tsx`
- `lib/copy/sen-voice/public.ts`
- `lib/pricing/home-trust-badges.ts`
- `lib/pricing/public-vitrine.ts`
- `tests/commerce/e-ticaret-vitrine-surface.test.ts`
- `tests/e2e/faz1-nav.spec.ts`
- `tests/tezgah/surface.test.ts`
- `tests/ui/pricing-proof-surface.test.ts`
- `tests/ui/public-home-cta-surface.test.ts`
- `tests/ui/public-purchase-next-step.test.ts`
- `docs/TEDAVI_RAPORU_FAZ5.md`
- `docs/TESPIT_RAPORU_FAZ5.md`
- `docs/YAYIN_RAPORU_FAZ4.md`

Eski/ilgisiz `docs/*.md` silmeleri staged edilmedi ve commit’e girmedi. Commit sonrası bu silmeler çalışma ağacında unstaged olarak kaldı.

### 3.2 Commit

```text
fda19282e2643fa6af2d02776e8b3bded6ed2cf0
feat(faz5): fiyat celiskisi, hosted CTA, karar rehberi ve donusum copy onarimi
```

Commit özeti:

```text
16 files changed, 1396 insertions(+), 68 deletions(-)
create mode 100644 docs/TEDAVI_RAPORU_FAZ5.md
create mode 100644 docs/TESPIT_RAPORU_FAZ5.md
create mode 100644 docs/YAYIN_RAPORU_FAZ4.md
```

### 3.3 Push doğrulaması

Komut:

```bash
git push origin main
git ls-remote origin refs/heads/main
git rev-parse HEAD
```

Sonuç:

```text
567f6c87..fda19282  main -> main
fda19282e2643fa6af2d02776e8b3bded6ed2cf0	refs/heads/main
fda19282e2643fa6af2d02776e8b3bded6ed2cf0
```

Force-push yapılmadı.

---

## 4. Vercel production deployment

Push sonrası GitHub entegrasyonu yeni production deployment başlattı. Browser veya Vercel web arayüzü kullanılmadı; izleme terminalde `npx vercel` ile yapıldı.

İlk `npx vercel ls` çıktısında deployment `Building` göründü:

```text
Age     Project                  Deployment                                         Status         Environment     Duration     Username
17s     yetkin-git/yetkin-ai     https://yetkin-jrxw143sh-yetkin-git.vercel.app     ● Building     Production      --           yetkin-git
```

`npx vercel inspect https://yetkin-jrxw143sh-yetkin-git.vercel.app` kimliği:

```text
id      dpl_4pb1FEnPRmfPrvRCJxjuS9KqhXqD
name    yetkin-ai
target  production
url     https://yetkin-jrxw143sh-yetkin-git.vercel.app
```

Yaklaşık iki dakika sonra final `npx vercel ls` çıktısı:

```text
Age     Project                  Deployment                                         Status      Environment              Duration     Username
2m      yetkin-git/yetkin-ai     https://yetkin-jrxw143sh-yetkin-git.vercel.app     ● Ready     Production (Current)     2m           yetkin-git
2h      yetkin-git/yetkin-ai     https://yetkin-d4zx0eqj7-yetkin-git.vercel.app     ● Ready     Production               4m           yetkin-git
13h     yetkin-git/yetkin-ai     https://yetkin-6gxq8t7si-yetkin-git.vercel.app     ● Ready     Production               4m           yetkin-git
```

Aktif production deployment:

```text
https://yetkin-jrxw143sh-yetkin-git.vercel.app
```

---

## 5. Canlı smoke testleri

Tüm testler terminalde `curl` ile yapıldı; browser/navigation kullanılmadı. HTML işaretleri sıkıştırma açık (`curl --compressed`) canlı yanıt gövdesinde fixed-string sayımıyla ölçüldü.

Pozitif işaretlerde sayım 2 görülebiliyor; bunun nedeni aynı bileşenin bir kez HTML çıktısında, bir kez de Next/RSC serileştirilmiş yükünde yer almasıdır. Negatif mühürlerde kullanıcı tarafından istenen ölçüt kesin sayıdır ve ikisi de 0 döndü.

### 5.1 Ana sayfa — `https://yetkin.ai/`

Komut:

```bash
curl -L --compressed -sS --max-time 30 --max-redirs 3 \
  -o "$SMOKE_TMP/home.html" \
  -w 'status=%{http_code}\ncontent_type=%{content_type}\nfinal_url=%{url_effective}\nbytes=%{size_download}\n' \
  'https://yetkin.ai/'
```

Sonuç:

```text
status=200
content_type=text/html; charset=utf-8
final_url=https://yetkin.ai/
bytes=23616
data-home-hero-trial-note=2
data-home-pilot=0
```

Ölçütler:

- **200 OK:** geçti
- `data-home-hero-trial-note` mevcut: geçti
- `data-home-pilot` sayısı **0**: geçti

Ek bağlam: canlı HTML’de hero CTA `/e-ticaret#eticaret-planlar` hedefini ve `30 gün denemeyi incele` metnini taşıyor; deneme notu `İlk 30 gün ücretsiz · ₺1 kart doğrulama (TCKN/VKN) · tek tıkla iptal` olarak görünüyor.

### 5.2 Fiyatlandırma — `https://yetkin.ai/fiyatlandirma`

Komut:

```bash
curl -L --compressed -sS --max-time 30 --max-redirs 3 \
  -o "$SMOKE_TMP/pricing.html" \
  -w 'status=%{http_code}\ncontent_type=%{content_type}\nfinal_url=%{url_effective}\nbytes=%{size_download}\n' \
  'https://yetkin.ai/fiyatlandirma'
```

Sonuç:

```text
status=200
content_type=text/html; charset=utf-8
final_url=https://yetkin.ai/fiyatlandirma
bytes=25469
data-pricing-renewal-floor=0
href="/tezgah?tool=dukkan"=3
href="#pricing-commerce"=1
id="pricing-commerce"=1
```

Ölçütler:

- **200 OK:** geçti
- `data-pricing-renewal-floor` sayısı **0**: geçti
- `href="/tezgah?tool=dukkan"` mevcut: geçti — üç hosted paket CTA'sında bulundu
- `pricing-commerce` anchor'ı mevcut: geçti — hem rehber bağlantısı `href="#pricing-commerce"` hem hedef `id="pricing-commerce"` bulundu

### 5.3 E-ticaret — `https://yetkin.ai/e-ticaret`

Komut:

```bash
curl -L --compressed -sS --max-time 30 --max-redirs 3 \
  -o "$SMOKE_TMP/ecommerce.html" \
  -w 'status=%{http_code}\ncontent_type=%{content_type}\nfinal_url=%{url_effective}\nbytes=%{size_download}\n' \
  'https://yetkin.ai/e-ticaret'
```

Sonuç:

```text
status=200
content_type=text/html; charset=utf-8
final_url=https://yetkin.ai/e-ticaret
bytes=17193
data-commerce-trust=2
data-commerce-plan-boundary=2
```

Ölçütler:

- **200 OK:** geçti
- `data-commerce-trust` mevcut: geçti
- `data-commerce-plan-boundary` mevcut: geçti

---

## 6. Sınır ve hijyen kontrolleri

- Tarayıcı/browser tool kullanılmadı.
- `prisma migrate`, `prisma migrate deploy` veya başka bir migration komutu çalıştırılmadı.
- Eski/ilgisiz `docs/*.md` silmeleri commit’e alınmadı.
- Push normal `git push origin main` ile yapıldı; force-push yok.
- Bu rapor deployment sonrası üretilen yayın artefaktıdır; release commit’inin parçası değildir.

---

## Sonuç

Faz 5 production’da aktif. `main` dalı `fda19282e2643fa6af2d02776e8b3bded6ed2cf0` commit'ine ilerledi; Vercel deployment `https://yetkin-jrxw143sh-yetkin-git.vercel.app` `Ready / Production (Current)` durumunda. Üç canlı sayfanın `curl` smoke testleri istenen tüm pozitif ve negatif HTML mühürlerini doğruladı.
