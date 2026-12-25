# YAYIN RAPORU — FAZ 1, FAZ 2 ve FAZ 3

**Tarih:** 2026-12-25  
**Kapsam:** Supabase migration → GitHub push → Vercel production deploy → Cloudflare/cache değerlendirmesi → canlı `curl` smoke testleri  
**Genel durum:** **YAYINDA / BAŞARILI**

---

## 1. Yönetici özeti

Faz 1, Faz 2 ve Faz 3 değişiklikleri production’a alındı.

- Supabase tarafında `20261225010000_public_leads` migration’ı uygulandı; `public_leads` tablosu RLS ve FORCE RLS ile doğrulandı.
- GitHub `main` dalına iki commit push edildi:
  - `f64ab95b27b46b1c46a02ab1ac498f7db0da5921` — Faz 1-3 ana paket
  - `05fdb98a1edcd2060565c53ed708c72d4f8338bf` — `public_leads` RLS Force sicil düzeltmesi
- Vercel ilk build’de `verify:rls-status` sapmasıyla durdu; eksik sicil kaydı düzeltildi. İkinci deployment production’da **Ready** oldu ve `https://yetkin.ai` alias’ına bağlandı.
- Cloudflare purge gerekmedi: HTML yanıtları `Cache-Control: private, no-cache, no-store` ve `cf-cache-status: DYNAMIC` dönüyor.
- İstenen altı canlı smoke testi başarılı.

---

## 2. Supabase / Prisma migration

### 2.1 Hedef ve komutlar

Çalıştırılan kontroller:

```bash
npx prisma migrate status
npx prisma migrate deploy
npx prisma migrate status
```

Prisma’nın bağlandığı hedef:

```text
PostgreSQL database "postgres", schema "public"
host: db.mflgqedoocqpxmtryvca.supabase.co:5432
```

`.env.local` localhost veya `yetkin_rail_lab` hedeflemiyordu; hosted Supabase Direct `:5432` kullanıyordu. Supabase CLI oturumu/`SUPABASE_ACCESS_TOKEN` olmadığı için proje adı CLI’den ayrıca doğrulanamadı; ancak hedef yerel/staging loopback değil, runbook’un istediği Direct hosted uçtu.

### 2.2 Migration sonucu

`npx prisma migrate deploy` çıktısı:

```text
Applying migration `20261225010000_public_leads`
The following migration(s) have been applied:
migrations/
  └─ 20261225010000_public_leads/
    └─ migration.sql
All migrations have been successfully applied.
```

Son durum:

```text
Database schema is up to date!
```

### 2.3 `public_leads` veritabanı doğrulaması

Canlı DB sorgusunda doğrulananlar:

```text
tablo: public_leads
relrowsecurity: true
relforcerowsecurity: true
policy: rls_deny_unscoped / SELECT / {anon,authenticated}
migration kaydı: 20261225010000_public_leads finished=true
```

Kolonlar:

```text
id, email, source, context_json, consent_version, marketing_consent,
status, duplicate_fingerprint, created_at, updated_at
```

Constraint’ler:

```text
public_leads_context_object
public_leads_duplicate_fingerprint_sha256
public_leads_email_shape
public_leads_marketing_consent_state
public_leads_pkey
public_leads_source_known
```

Index’ler:

```text
public_leads_duplicate_fingerprint_created_at_idx
public_leads_email_source_created_at_idx
public_leads_pkey
public_leads_source_created_at_idx
public_leads_status_created_at_idx
```

Ek güvenlik gözlemi: migration/API için kullanılan Direct Postgres rolü `rolbypassrls=true` döndürdü; bu yüzden sunucu tarafı Prisma yazması RLS deny policy’sine takılmadan çalışabilir. PostgREST `anon/authenticated` için SELECT-false policy korunuyor.

---

## 3. GitHub commit ve push

### 3.1 Commit kapsamı

İstenen eski/ilgisiz rapor silmeleri commit’e **alınmadı**. Commit sırasında working tree’de unstaged kalan tek grup bu eski `docs/*.md` silmeleriydi.

Commit’e alınan ana grup:

- Faz 1 SEO/`og:image`/soft-404 yüzeyleri
- Faz 2 pilot ve `/ilan` huni onarımı
- Faz 3 `PublicLead`, lead capture, ölçüm ve migration
- İstenen beş rapor:
  - `docs/TESPIT_RAPORU_FAZ1.md`
  - `docs/TEDAVI_RAPORU_FAZ1.md`
  - `docs/TESPIT_RAPORU_FAZ2.md`
  - `docs/TEDAVI_RAPORU_FAZ2.md`
  - `docs/TEDAVI_RAPORU_FAZ3.md`

### 3.2 Push edilen commit’ler

```text
f64ab95b27b46b1c46a02ab1ac498f7db0da5921
feat(faz1-3): seo og:image, soft-404 gate, pilot/ilan huni onarimi, PublicLead ve olcum

05fdb98a1edcd2060565c53ed708c72d4f8338bf
fix(faz3): public_leads RLS Force siciline ekle
```

`git ls-remote origin refs/heads/main` doğrulaması:

```text
05fdb98a1edcd2060565c53ed708c72d4f8338bf
```

Force-push yapılmadı.

---

## 4. Push öncesi yerel doğrulamalar

Ana paket için çalışan kapılar:

```text
npx tsc --noEmit                         OK
npx vitest run                           490/490 test dosyası, 3185/3185 test passed
npm run verify:api-auth -- --check       OK — 226 route
npm run verify:junior-content            OK — 111 senaryo eşit, 13 kab; 59 kapsama açığı bilgi olarak duruyor
npm run verify:junior-sync               OK
npx tsx scripts/verify-junior-visual-ops.ts
                                          OK — 123 timeline, 33 çizim vaadi, 158 görsel hareket, 80 statik sahne
npm run verify:boundaries                OK
```

Vercel build hatası sonrası eklenen RLS sicil düzeltmesi için ayrıca:

```text
npm run verify:rls-status                OK
npx vitest run tests/sales/public-lead.test.ts --reporter=dot
                                          15/15 test passed
npx tsc --noEmit                         OK
```

Not: İlk doğrulama zincirinde proje kuralındaki `tsx scripts/verify-junior-visual-ops.ts` komutu shell PATH’inde `tsx` bulunamadığı için `npx tsx ...` ile çalıştırıldı ve geçti.

---

## 5. Vercel production deployment

### 5.1 İlk deneme — hata ve kök neden

İlk push sonrası deployment:

```text
https://yetkin-qmtwkartp-yetkin-git.vercel.app
status: Error
duration: 44s
```

Build logundaki hata:

```text
verify:rls-status BAŞARISIZ:
RLS FORCE sicil sapması
```

Kök neden: yeni Prisma tablosu `public_leads` migration ve canlı DB tarafında vardı, ancak statik güvenlik sicili `RLS_FORCE_TABLES` içinde yoktu. Bu eksik `05fdb98a` commit’iyle düzeltildi ve `tests/sales/public-lead.test.ts` içine regression mührü eklendi.

### 5.2 Final deployment — Ready

Düzeltme sonrası production deployment:

```text
deployment: https://yetkin-6gxq8t7si-yetkin-git.vercel.app
deployment id: dpl_A4jFSu77cBYsWQne6RM11i1C63wS
status: READY / Production (Current)
build duration: 3m 32s
```

Alias’lar:

```text
yetkin.ai
www.yetkin.ai
junior.yetkin.ai
yetkin-ai.vercel.app
yetkin-ai-yetkin-git.vercel.app
yetkin-ai-git-main-yetkin-git.vercel.app
```

`npx vercel ls` final durumu:

```text
yetkin-6gxq8t7si-yetkin-git.vercel.app  ● Ready  Production (Current)
```

---

## 6. Cloudflare cache değerlendirmesi

Cloudflare purge yapılmadı çünkü gerek yoktu. Canlı HTML yanıtlarında ölçülen header’lar:

```text
Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
cf-cache-status: DYNAMIC
x-vercel-cache: MISS
Server: cloudflare
```

Kontrol edilen yollar:

```text
/
/fiyatlandirma
/sozluk/muhur
/rehber/trendyol-urun-aciklamasi
/ilan
```

`wrangler whoami` çıktısı Cloudflare CLI oturumu olmadığını gösterdi; ancak HTML cache’lenmediği için purge gerekmedi. Cache kullanan statik asset’ler zaten içerik-hash’li `/_next/static/immutable/...` yollarından servis ediliyor.

---

## 7. Canlı smoke test sonuçları (`curl`)

Test zamanı: `2026-12-25T01:22:20Z` — `2026-12-25T01:22:28Z`

### 7.1 Soft-404 kapısı

```text
/sozluk/olmayan-terim -> HTTP 404
/rehber/olmayan-rehber -> HTTP 404
```

**Sonuç:** Başarılı.

### 7.2 `og:image`

```text
/sozluk/muhur -> HTTP 200 og:image_count=1
og:image_first=<meta property="og:image" content="https://yetkin.ai/opengraph-image"/>

/rehber/trendyol-urun-aciklamasi -> HTTP 200 og:image_count=1
og:image_first=<meta property="og:image" content="https://yetkin.ai/opengraph-image"/>
```

**Sonuç:** Başarılı.

### 7.3 Pilot CTA ve kurumsal anchor

```text
/fiyatlandirma -> HTTP 200
pilot_href_count=2
fixed_kurumsal_anchor_count=2
broken_exact_href_count=0
```

Yani:

- `/iletisim?konu=pilot` canlı HTML’de var.
- Düzeltilmiş `/kurumsal#kurumsal-paketler` bağlantısı var.
- Kırık exact `href="/kurumsal#kurumsal-paket"` yok.

**Sonuç:** Başarılı.

### 7.4 Boş `/ilan` çıkışı

```text
/ilan -> HTTP 200
empty_state=yes
first_job_cta=yes
yetkincv_cta=yes
kurumsal_offer_href_count=1
career_href_count=2
```

Yani boş durumda:

- “İlk ilanı aç” bağlantısı var ve `/kurumsal#kurumsal-teklif` hedefine gidiyor.
- “YetkinCV sınavına hazırlan” bağlantısı var ve `/career` hedefine gidiyor.

**Sonuç:** Başarılı.

### 7.5 Lead API honeypot güvenlik testi

İstek honeypot `website` alanı dolu gönderildi:

```text
POST https://yetkin.ai/api/public-lead -> HTTP 200
```

Yanıt özeti:

```json
{
  "ok": true,
  "error": null,
  "apiVersion": "1",
  "data": {
    "received": true,
    "duplicate": false,
    "lead": {
      "id": "csdqdzcf7p8s5tjekchvw0000",
      "status": "NEW"
    }
  }
}
```

DB doğrulaması:

```text
public_leads smoke+honeypot@example.com row_count=0
```

Yani honeypot isteği beklenen şekilde sahte 200 döndü ve veritabanına yazmadı.

**Sonuç:** Başarılı.

### 7.6 Ana sayfa proof yüzeyi

```text
/ -> HTTP 200
data_home_proof_fallback section_exact=1
data_home_proof_fallback_item_count=8
data_home_social_proof_count=0
```

`data-home-social-proof` dinamik veri henüz olmadığı için `data-home-proof-fallback` görünür durumda.

**Sonuç:** Başarılı.

---

## 8. Kalan/not edilen noktalar

1. İlk Vercel deployment’ı (`yetkin-qmtwkartp-yetkin-git.vercel.app`) geçmişte `Error` olarak duruyor; aktif production değildir. Aktif production `yetkin-6gxq8t7si-yetkin-git.vercel.app` deployment’ıdır.
2. Eski/ilgisiz `docs/*.md` silmeleri talimat gereği commit’e alınmadı ve working tree’de unstaged durmaya devam ediyor.
3. Bu yayın raporu deployment sonrası artefakt olarak yazıldı; ayrı bir docs-only production deploy tetiklememek için bu commit akışına dahil edilmedi.
4. Cloudflare token/oturumu yoktu; ancak HTML `no-store`/`DYNAMIC` döndüğü için operasyonel engel oluşmadı.

---

## 9. Kapanış hükmü

Faz 1, Faz 2 ve Faz 3 production’da doğrulandı. İstenen altı canlı smoke testinin tamamı geçti.
