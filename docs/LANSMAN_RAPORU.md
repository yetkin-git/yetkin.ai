# Lansman Raporu

- **Tarih:** 1 Aralık 2026
- **Dal:** `main`
- **Commit:** `55a9c1a03384598bd8eaba6e501523a6cdc8160d`
- **Mesaj:** `feat(release): P0/P1 ticari, hukuki, SEO ve güvenlik düzeltmeleri ile lansman kilitleri`
- **Push:** `b0932c82..55a9c1a0` → `origin/main` (`https://github.com/yetkin-git/yetkin.ai.git`)
- **Sonuç:** Web dağıtımı canlıda. Baraj altı açık yayın yok. İki Prisma migrasyonu ve Google kayıt rıza SQL'i hedef veritabanına uygulandı. Canlı RLS kapalı kritik tablo vermedi.

Bu tur §8.3 native derlemeyi (`apps/rail-is`, `2026-12-01`) çıkarmadı. Eski native sürüm (`2026-09-08`) sunucuya giderse 400 alır (§6.7). §6.0 bakiyeli hesap kapatma hukuk kararı açık kaldı.

## 1. Veritabanı ön kontrolü (§6.3)

Hedef: `DIRECT_URL`, Supabase direct, port `5432`, veritabanı `postgres`.

```sql
SELECT user_id, score, publication_paid_merchant_oid, published_at
FROM yetkin_cv_seals
WHERE sealed_publication = true AND score < 70
ORDER BY published_at;
```

| Alan | Sonuç |
|---|---|
| Satır sayısı | **0** |
| Satırlar | yok |

Geçiş kararı gerektirecek mühür yok. Dağıtım bu kapıda durmadı.

## 2. Migrasyonlar

`npx prisma migrate status` iki bekleyen migrasyon gösterdi. `npx prisma migrate deploy` ikisini sırayla uyguladı ve “All migrations have been successfully applied.” dedi.

| Migrasyon | Ne yapar | Sonuç |
|---|---|---|
| `20261130120000_commerce_store_plan_starter_default` | `commerce_stores.plan_code` varsayılanını `STARTER` yapar. Mevcut satırları güncellemez. | Uygulandı. `deploy` bunu atlayamaz; yenileme migrasyonundan önce gelir. |
| `20261201190000_auto_renewal_consent_evidence` | `payment_orders` ve `commerce_subscriptions` üzerine `auto_renewal_accepted` (boolean, default false) ve `auto_renewal_consent_at` (timestamp, null) ekler. | Uygulandı. `_prisma_migrations.finished_at` = `2026-12-01T17:51:01.666Z`. |

Uygulama sonrası `information_schema` dört kolonu da gördü.

Google kayıt sürümü `supabase db push` ile basılmadı. Bu depodaki `ops:migrate` tüm `supabase/migrations` dosyalarını ve tohumları yeniden çalıştırır. İstenen dosya tek başına, bir transaction içinde uygulandı:

`supabase/migrations/20261201100000_google_oauth_signup_consent_version.sql`

Doğrulama: `public.handle_new_user` gövdesi ve yorumu `2026-12-01` içeriyor. Yorum: “Google provider 18+ ve kullanım/KVKK mührünü düğme kabulü olarak yazar (sürüm 2026-12-01).”

## 3. Canlı RLS (§6.6 / P1-10)

`scripts/verify-rls-status.ts` ortam dosyasını kendi yüklemez. `DATABASE_URL` süreçte boşsa `--live` atlanır ve çıkış kodu 0 olur. Kontrol, `.env.local` yüklenerek çalıştırıldı. Bağlantı `DATABASE_URL`: Supabase pooler, port `6543`, veritabanı `postgres`.

Çıkış kodu **0**.

```text
verify:rls-status OK — Auth sync + e-posta senkronu + FORCE RLS + owner SELECT + kapsamsız deny.
verify:rls-status --live OK — 102 tablo relrowsecurity+relforcerowsecurity; pg_policies sayıldı.
```

RLS kapalı kritik tablo yok. Dağıtım bu kapıda durmadı.

## 4. Depo ve gönderim

| Kontrol | Sonuç |
|---|---|
| `npx tsc --noEmit` | çıkış 0 |
| `npx eslint .` | çıkış 0 |
| Geçici script | commit öncesi silindi; ağaçta yok |

Commit 198 dosya: 4086 ekleme, 1915 silme. Yenileme kanıtı, kart iadesi duraklatma metni, yayın barajı, Junior SEO ve bunlara bağlı şema/test dosyaları bu commit'te.

**Commit'e alınmayanlar:** çalışma ağacında duran 32 tarihî `docs/*.md` silmesi. Tedavi raporu §6.15 bu silmeleri bu turun dışında bırakır. `main`'de duruyorlar; yerelde `D` olarak görünmeye devam ederler. `docs/LANSMAN_RAPORU.md` doğrulamadan sonra yazıldı ve bu push'ta yok.

## 5. Vercel

Genel `vercel` komutu yoktu. `npx vercel@latest` hesabı `yetkin-git`.

| Alan | Değer |
|---|---|
| Proje | `yetkin-git/yetkin-ai` |
| Deployment | `dpl_4U38WHzPpGeEtadLnhPSvsr8r5CY` |
| URL | `https://yetkin-k4wmufj5m-yetkin-git.vercel.app` |
| Hedef | Production |
| Durum | **Ready** |
| Oluşturma | 1 Aralık 2026, 20:57:28 +03 |
| Derleme | 2 dk 46 sn |
| Bölge | `fra1` |
| Takma ad (inspect çıktısı) | `yetkin-ai-yetkin-git.vercel.app`, `yetkin-ai-git-main-yetkin-git.vercel.app` |

`inspect` listesi `yetkin.ai` satırını basmadı. Canlı alan adı yeni H1 ve meta açıklamayı verdiği için bu production sürümünü sunuyor.

## 6. Cloudflare

Önbellek temizliği yapılmadı. HTML yanıtları eski kopyayı tutmuyordu.

| Uç | `server` | `cf-cache-status` | `x-vercel-cache` | `age` |
|---|---|---|---|---|
| `/` | cloudflare | DYNAMIC | MISS | 0 |
| `/fiyatlandirma` | cloudflare | DYNAMIC | MISS | 0 |
| `/kasa/donus` | cloudflare | DYNAMIC | MISS | 0 |
| `/robots.txt` | cloudflare | EXPIRED (yeniden doğrulandı) | MISS | 0 |
| `/sitemap.xml` | cloudflare | DYNAMIC | MISS | 0 |

`CF-RAY` İstanbul (`-IST`) ile döndü. Ana sayfa `Cache-Control: private, no-cache, no-store`.

## 7. Canlı duman testi

Tümü `https://yetkin.ai` üzerinde, 1 Aralık 2026 akşamı.

| Uç | HTTP | Gözlem |
|---|---|---|
| `/` | 200 | H1: `KOBİ ve e-ticaret için akıllı iş araçları`. Meta: `KOBİ'ler ve e-ticaret satıcıları için teklif, ürün metni, pazaryeri stoku ve hibe fırsatları tek panelde. Kayıt gerekmeden Tezgâh'ı dene.` |
| `/fiyatlandirma` | 200 | Yenileme tutarları sayfada: `30 gün sonra ₺1.990 / Ay otomatik yenilenir`, `₺3.990`, `₺7.990`. Tezgâh Pro: `Tek seferlik ödeme · 30 gün · aylık otomatik yenileme yok`. Onay kutusu bu kamu sayfasında yok; kutu mağaza kasasında. |
| `/kasa/donus` | 200 | Parametresiz. H1 `Ödemen işleniyor`. `data-kasa-return-pending` var. `data-kasa-purchase-emitted` yok. HTML'de `gtag` purchase yok. |
| `/robots.txt` | 200 | `User-Agent: *` ve `Googlebot` aynı kuralda. `Disallow: /junior` ve `Disallow: /junior/checkout` var. |
| `/sitemap.xml` | 200 | Ürün yolu `/junior` yok. Tek eşleşme yasal sayfa: `https://yetkin.ai/legal/junior-veli`. |

Tarayıcıda `https://yetkin.ai/kasa/donus` 3,5 saniye izlendi. Adres aynı kaldı. H1 `Ödemen işleniyor`. Bekleyen dönüş işareti duruyor. `dataLayer` uzunluğu 0. `purchase` olayı yok. Google Analytics kaynağı yüklenmedi (çerez bandı analitiği onay bekliyor).

## 8. Açık kalanlar

1. Native istemci `2026-12-01` sürümü bu turda yayınlanmadı (§8.3, §6.7).
2. Bakiyeli hesap kapatma hukuk kararı duruyor (§6.0). Kart iadesi duraklatması açık.
3. 32 tarihî rapor silmesi commit dışında, yerelde duruyor.
4. Bu dosya `main`'e gönderilmedi.
