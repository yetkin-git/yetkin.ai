# Deploy operasyon raporu

**Tarih:** 6 Aralık 2026  
**Kaynak:** `docs/TEDAVI_RAPORU.md`, `docs/TEDAVI_RAPORU_FAZ2.md`  
**Kapsam:** Dört canlıya geçiş adımı. Bu oturumda uygulama paketi Vercel’e yayınlanmadı. Veritabanı ve Storage policy canlıya yazıldı.

Gizli anahtar, veritabanı şifresi, token ve proje referansı bu dosyada yoktur.

## Sonuç

| Adım | Durum |
|---|---|
| 1. Prisma `20261206020000_guest_claim_delivery` ve `20261206033000_rls_maintenance_execute_lock` | Uygulandı. Şema güncel. |
| 2. `supabase/storage/lesson-audios.sql` | Dosya doğrulandı ve doğrudan oturumda uygulandı. Yazma yalnız `service_role`. |
| 3. Eski misafir sipariş taraması | Salt okunur script çalıştı. Etkilenen sipariş: **0**. |
| 4. `GA4_CHECKOUT_API_SECRET` ve duman kontrolü | Yerelde boş placeholder var. Üretim Vercel listesinde bu ad ve `NEXT_PUBLIC_GA_ID` yok. Duman scripti hazır; canlıda ana sayfa ve `/tezgah` geçti, `/claim/test-token` yayın öncesi 404. |

## 1. Prisma migration

### Ortam

Kök `.env` yok. Bağlantı `.env.local` içinden okundu. Değerler yazılmadı.

| Anahtar | Durum |
|---|---|
| `DATABASE_URL` | Dolu. Supabase transaction pooler, port 6543, bölge `eu-central-1`, kullanıcı `postgres.<ref>`, `pgbouncer=true`, şifre dolu. |
| `DIRECT_URL` | Dolu. Supabase doğrudan host, port 5432, `sslmode=require`, kullanıcı `postgres`, şifre dolu. |
| `SHADOW_DATABASE_URL` | Anahtar var, değer boş. |

`prisma.config.ts` datasource olarak `DIRECT_URL` kullanır. DDL havuz portu 6543’e gitmedi. Doğrudan oturum `SELECT 1` ile açıldı (veritabanı `postgres`, sunucu portu 5432).

### Uygulama

İlk durum (çıkış kodu 1, Prisma’nın bekleyen migration kodu):

```text
108 migrations found in prisma/migrations
Following migrations have not yet been applied:
20261206020000_guest_claim_delivery
20261206033000_rls_maintenance_execute_lock
```

Ardından:

```bash
npx prisma migrate deploy
```

İki migration uygulandı. İkinci durum (çıkış kodu 0):

```text
108 migrations found in prisma/migrations
Database schema is up to date!
```

### Doğrulama

`_prisma_migrations`: her iki ad `finished=true`, `rolled_back=false`.

`payment_orders` kolonları:

| Kolon | Tip | Null |
|---|---|---|
| `claim_delivered_at` | `timestamp without time zone` | YES |
| `claim_mail_sent_at` | `timestamp without time zone` | YES |
| `claim_mail_lease_until` | `timestamp without time zone` | YES |

Tekrar çalıştırılacak doğrulama:

```sql
SELECT migration_name,
       finished_at IS NOT NULL AS finished,
       rolled_back_at IS NOT NULL AS rolled_back
FROM _prisma_migrations
WHERE migration_name IN (
  '20261206020000_guest_claim_delivery',
  '20261206033000_rls_maintenance_execute_lock'
)
ORDER BY migration_name;

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'payment_orders'
  AND column_name IN (
    'claim_delivered_at',
    'claim_mail_sent_at',
    'claim_mail_lease_until'
  )
ORDER BY column_name;
```

RLS bakım fonksiyonlarının canlı ACL’i (`proacl`, EXECUTE = `X`):

| Fonksiyon | ACL | `search_path` |
|---|---|---|
| `yetkin_apply_rls_owner_policies(text)` | `postgres`, `service_role` | `pg_catalog, public` |
| `yetkin_apply_rls_unscoped_deny(text)` | `postgres`, `service_role` | `pg_catalog, public` |
| `yetkin_seal_rls_policies_for_table(text)` | `postgres`, `service_role` | `pg_catalog, public` |
| `yetkin_rls_ownership_columns()` | `postgres`, `service_role` | `pg_catalog, public` |
| `yetkin_auth_user_id()` | `postgres`, `authenticated`, `service_role` | `pg_catalog, public` |
| `yetkin_auto_apply_rls_policies()` | `postgres`, `service_role` | `pg_catalog, public` |

PUBLIC, `anon` ve `authenticated` bakım fonksiyonlarında yok. `authenticated` EXECUTE yalnız `yetkin_auth_user_id()` üzerinde duruyor. Bu migration `yetkin_auto_apply_rls_policies()` için `service_role` GRANT etmez ve o rolden REVOKE da etmez; canlı ACL’de `service_role` EXECUTE duruyor. PUBLIC / `anon` / `authenticated` bu fonksiyonda yok.

```sql
SELECT p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.proacl::text AS acl,
       p.proconfig
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'yetkin_apply_rls_owner_policies',
    'yetkin_apply_rls_unscoped_deny',
    'yetkin_seal_rls_policies_for_table',
    'yetkin_auto_apply_rls_policies',
    'yetkin_rls_ownership_columns',
    'yetkin_auth_user_id'
  )
ORDER BY p.proname, args;
```

## 2. Storage policy

`supabase/storage/lesson-audios.sql` güncel hali:

- `lesson-audios` kovası public okuma, 20 MB, `audio/wav` ve `audio/mpeg`.
- SELECT: `public`.
- INSERT, UPDATE, DELETE: yalnız `service_role`, klasör `lessons` veya `demo`.
- Eski `lesson_audios_authenticated_insert` ve `lesson_audios_authenticated_update` politikaları DROP ediliyor.

Dosya doğrudan Postgres oturumunda olduğu gibi çalıştırıldı. Hata yok.

Canlı policy:

| Policy | Komut | Rol |
|---|---|---|
| `lesson_audios_public_read` | SELECT | `public` |
| `lesson_audios_service_insert` | INSERT | `service_role` |
| `lesson_audios_service_update` | UPDATE | `service_role` |
| `lesson_audios_service_delete` | DELETE | `service_role` |

Kova `lesson-audios` var ve `public=true`. Authenticated yazma politikası kalmadı.

```sql
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname LIKE 'lesson_audios%'
ORDER BY policyname;
```

## 3. Eski misafir siparişleri

Script: `scripts/ops-check-undelivered-guest-claims.ts`  
Komut: `npx tsx scripts/ops-check-undelivered-guest-claims.ts`  
Bağlantı: doğrudan oturum. Yazma yok.

Sorgu, `user_id` dolu, `claim_delivered_at` boş ve misafir izi (`guest_email` veya `claim_token`) olan satırları sayar. Yeni kolon tüm eski üye siparişlerinde de NULL olduğu için üye siparişleri bu kapının dışındadır. Çıktı sipariş `id`, `status`, `purpose` ve token kullanıldı bayrağıdır. E-posta, kullanıcı kimliği, token ve merchant oid yazdırılmaz.

Sonuç: **0 sipariş.**

```sql
SELECT id,
       status::text AS status,
       purpose,
       claim_token_used_at IS NOT NULL AS claim_token_used
FROM payment_orders
WHERE user_id IS NOT NULL
  AND claim_delivered_at IS NULL
  AND (guest_email IS NOT NULL OR claim_token IS NOT NULL)
ORDER BY created_at ASC, id ASC;
```

## 4. Analitik sırrı ve duman kontrolü

### Yerel ve şablon

| Dosya | `GA4_CHECKOUT_API_SECRET` |
|---|---|
| `.env.example` | Zaten var. Değer boş: `""`. |
| `.env.local` | Yoktu. GA4 bloğunun altına boş placeholder eklendi: `GA4_CHECKOUT_API_SECRET=""`. |

Boş değer, `scheduleCheckoutStart` içinde sunucu `begin_checkout` olayını keser. Yerel makineden ölçüm gitmez. `NEXT_PUBLIC_GA_ID` yerelde dolu; değeri bu rapora yazılmadı.

### Vercel Production (`yetkin-git/yetkin-ai`)

`npx vercel env ls --environment production` ad listesi okundu. Değerler Hidden / kısaltılmış Config olarak geldi; hiçbiri rapora kopyalanmadı. Bu oturumda Vercel’e değişken yazılmadı. Measurement Protocol sırrı yerelde olmadığı için uydurulmadı.

Production listesinde olmayan ve yayın için eklenecek adlar:

| Ad | Ortam | Tür | Neden |
|---|---|---|---|
| `GA4_CHECKOUT_API_SECRET` | Production | Sensitive, sunucu | Measurement Protocol. `NEXT_PUBLIC_` öneki yok. |
| `NEXT_PUBLIC_GA_ID` | Production | Public ölçüm kimliği | İkisi birden dolu olmadan sunucu `begin_checkout` çıkmaz. |

Operatör, GA4 Admin → Data stream → Measurement Protocol API secret değerini kendisi girer:

```bash
npx vercel env add GA4_CHECKOUT_API_SECRET production
npx vercel env add NEXT_PUBLIC_GA_ID production
```

Preview aynı ölçümü kullanacaksa aynı adlar Preview ortamına da eklenir. Repoya ve bu rapora değer yazılmaz.

### Duman kontrolü

Script: `scripts/ops-live-smoke-check.ts`

```bash
npx tsx scripts/ops-live-smoke-check.ts --base https://yetkin.ai
```

Kontroller: `GET /` 200, `GET /tezgah` 200 ve oturum duvarına yönlenmeme, `GET /claim/test-token` 200 + `Referrer-Policy: no-referrer` + CSP ve gövdede GA yüzeyi yok. `test-token` 43 karakterlik claim token biçiminde değildir; gerçek sipariş okunmaz.

Bu oturumda, uygulama paketi yayınlanmadan önceki canlı sonuç:

```text
OK    ana sayfa           GET / → 200 /
OK    tezgah misafir      GET /tezgah → 200
FAIL  claim GA izolasyonu GET /claim/test-token → status=404; referrer-policy=strict-origin-when-cross-origin; csp içinde GA kaynağı
```

Ana sayfa ve misafir Tezgâh canlıda açık. `/claim/test-token` yayındaki uygulamada 404 ve varsayılan referrer / GA CSP ile duruyor. Uygulama sürümü çıktıktan sonra aynı komut yeniden çalıştırılır; üç satır da OK olmadan claim kapısı kapanmış sayılmaz.
