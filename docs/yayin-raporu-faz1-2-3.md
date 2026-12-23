# Yayın Raporu — Faz 1–2–3 (GitHub → Supabase → Vercel → Cloudflare)

Tarih: 2026-12-24

## 1. Yayın Özeti

| Alan | Değer |
|---|---|
| Commit | `29b3950d` |
| Mesaj | `release: faz 1-2-3 odeme donus, cro ve performans/seo iyilestirmeleri` |
| Branch | `main` → `origin/main` |
| Kapsam | 57 dosya, +1584 / −161 (kod + 6 yeni rapor + 3 yeni bileşen) |
| Genel durum | **Canlıda** — dört ayak da doğrulandı |

Not: `docs/` altındaki 15 eski markdown dosyasının silinmesi çalışma ağacında **commit'e dahil edilmedi** (kural gereği). Silmeler diskte duruyor, ayrı karar bekliyor.

## 2. Dört Ayak Durum Tablosu

| Ayak | Durum | Kanıt / Not |
|---|---|---|
| GitHub | ✅ Tamam | `3468ad3a..29b3950d main -> main` push başarılı |
| Supabase | ✅ Şema değişikliği yok | `git status`'te `prisma/` ve `supabase/` altında değişiklik yok. `verify:rls-status` → **OK** (Auth sync + e-posta senkronu + FORCE RLS + owner SELECT + kapsamsız deny) |
| Vercel | ✅ Ready (çıkarım) | Push tetikledi; canlıda yeni bileşenler (`pilot-banner`, `TezgahGuestCheckoutCard`, `sample-certificate`) servis ediliyor → deploy başarılı. Panel erişimim yok; `TRUSTED_PROXY_HOPS=2` / `RATE_LIMIT_REDIS_REST_*` runtime hatası için tüm smoke URL'leri 200/3xx döndü, hata izi yok |
| Cloudflare | ✅ Aktif | `Server: cloudflare`, `CF-RAY: a6eb173d1bc3de7a-IST` her yanıtta mevcut |

## 3. Canlı Smoke Test Tablosu

| URL / Kontrol | Beklenen | Gerçekleşen | Durum |
|---|---|---|---|
| `GET /` | 200, yeni hero CTA + PilotBanner | 200; `pilot-banner` ve hero işaretleri HTML'de mevcut | ✅ |
| `GET /pricing` | 308 → `/fiyatlandirma` | 308 → `https://yetkin.ai/fiyatlandirma` | ✅ |
| `GET /vize/portal` | 308 → `/vize` | 308 → `https://yetkin.ai/vize` | ✅ |
| `GET /fiyatlandirma` | 200, TezgahGuestCheckoutCard + "Tek seferlik ödeme" | 200; `TezgahGuestCheckoutCard`, `guest-checkout`, "Tek seferlik ödeme" mevcut | ✅ |
| `GET /e-ticaret` | 200, PilotBanner + çapraz köprüler | 200; pilot/banner işareti mevcut | ✅ |
| `GET /hibe` | 200, çapraz köprüler | 200; köprü/bridge işareti mevcut | ✅ |
| `GET /vize` | 200, SampleCertificate + 3 adımlı akış | 200; `sample-certificate` mevcut | ✅ |
| `GET /cuzdan?sonuc=fail` | Temiz yönlendirme/hata dalı | 307 → `/login?next=%2Fcuzdan` (oturumsuz temiz yönlendirme) | ✅ |
| HSTS | `strict-transport-security` | `max-age=63072000; includeSubDomains; preload` | ✅ |
| CSP nonce | `content-security-policy` nonce'lu | Header'da `script-src 'self' 'nonce-…' 'strict-dynamic' …` mevcut | ✅ |
| `x-frame-options` normal sayfa | `DENY` | `/` → `DENY` | ✅ |
| `x-frame-options` PayTR köprüsü | `SAMEORIGIN` | `/fiyatlandirma` → `SAMEORIGIN` (CSP `frame-ancestors 'self'`) | ✅ |
| `cf-ray` / Cloudflare | Aktif proxy | `CF-RAY` + `Server: cloudflare` | ✅ |
| `GET /sitemap.xml` | 200, lastmod `2026-12-23` | 200; `<lastmod>2026-12-23T00:00:00.000Z</lastmod>` (68 kayıt) | ✅ |
| `GET /robots.txt` | 200 | 200 | ✅ |

## 4. Yayın Öncesi Doğrulamalar

| Komut | Sonuç |
|---|---|
| `npm run lint` | ✅ Temiz (exit 0) |
| `npx tsc --noEmit` | ✅ Temiz (exit 0) |
| `npm run verify:copy-tone` | ✅ 596 dosya, 0 hata |
| `npm run verify:sen-axis` | ✅ 1059 dosya tarandı |
| `npm run verify:boundaries` | ✅ OK |
| `npm run verify:rls-status` | ✅ OK |

## 5. Kullanıcıya Kalan Aksiyon

1. **Vercel paneli (önerilen kontrol):** son deployment'ın "Ready" olduğunu ve runtime loglarında `TRUSTED_PROXY_HOPS` / `RATE_LIMIT_REDIS_REST_*` kaynaklı hata olmadığını gözle doğrula — canlı smoke testleri temiz ama panel loglarına erişimim yok.
2. **Cloudflare cache:** yeni HTML tüm smoke testlerinde güncel içerik döndürdüğü için acil purge gerekmiyor. Yine de ziyaretçi tarafında eski hero/CTA görünürse "Purge Everything" yeterli.
3. **`docs/` silmeleri:** 15 eski rapor dosyası diskte silinmiş durumda ama commit'e dahil edilmedi. Kalıcı silme isteniyorsa ayrıca `git add docs/ && git commit` gerekir — karar senin.
