# Ops — Sosyal Medya Masası

İndeks: `.system_docs/OPS_RUNBOOK.md`. Kod evi: `lib/kernel/admin/social-*.ts`, `/admin/social`, `/api/admin/social*`.

Sosyal masa **elle onaylı yayın** + isteğe bağlı **zamanlı otonom** yayındır. Anahtar yoksa veya platform hata verirse uydurma başarı basılmaz. Jeton değeri istemciye ve günlüğe yazılmaz.

## Jeton rotasyonu

| Platform | Jeton türü | Tipik ömür | Yenileme |
|----------|------------|------------|----------|
| LinkedIn | OAuth 2.0 access token + kuruluş kimliği | ~60 gün | Yeni access token al; `LINKEDIN_ACCESS_TOKEN` ve `LINKEDIN_ORGANIZATION_ID` güncelle. `LINKEDIN_CLIENT_ID` yalnız uyarı metnidir; yayın jetonu değildir. |
| X | OAuth 1.0a (consumer + access çifti) | Kalıcı; iptal edilebilir | Developer Portal’da yeniden oluştur; dört anahtarı birlikte değiştir. `X_BEARER_TOKEN` yalnız okuma/mention poller içindir. |
| Meta (FB/IG) | Sayfa access token | ~60 gün (uzun ömürlü uzatma) | Sayfa jetonunu yenile; `META_PAGE_ACCESS_TOKEN` + `META_PAGE_ID` + `META_INSTAGRAM_USER_ID`. `META_APP_SECRET` dolu olmalı (`appsecret_proof`). |

Rotasyon sonrası `/admin/social` bağlantı kartları yeşil olmalı. Kart “Bağlı” demeden otonom şalteri açma. Süresi dolmuş jeton kartta **kırmızı / engelli** görünür; yayın denenmez.

## API sürüm yükseltmeleri

1. **LinkedIn:** `LINKEDIN_API_VERSION` (YYYYMM). Boşsa kod varsayılanı. LinkedIn sürümleri ~1 yıl desteklenir; destek penceresi kapanmadan `.env` güncelle.
   Başlık **koddaki yayımlanmış aralığa** kırpılır: `[MIN_LINKEDIN_API_VERSION, DEFAULT_LINKEDIN_API_VERSION]` (`lib/kernel/admin/social-env.ts`). 2026-11-29 canlı ölçümü: yayımlanmış en yeni ay `202611`, desteklenen en eski ay `202601`. Yayımlanmamış gelecek ay (`202612`) **ve** destekten düşmüş eski ay (`202512`) `426 NONEXISTENT_VERSION` döndürür; bu yüzden env'e yazıp beklemek işe yaramaz — yeni ay yayımlandığında sabit commit'lenir.
2. **Meta Graph:** kodda `graph.facebook.com/v21.0`. Meta sürüm duyurusunda `lib/kernel/admin/social-publish.ts` Graph sabiti güncellenir.
3. Canlı doğrulama: LinkedIn `GET /rest/organizationAcls?q=roleAssignee`, X `GET /2/users/me`, Meta `GET /{page}?fields=id` — `verifyConnection` aynı uçları kullanır.

> **Kaynak adı uyarısı (2026-11-29):** LinkedIn `/rest/organizationalEntityAcls` adını emekliye
> ayırdı. Emekli yol **her sürümde** `426 NONEXISTENT_VERSION` döndürür — doğru ayla bile. Yani
> 426 gördüğünde ilk şüpheli ay değil **yol** olmalı. Doğru ad `/rest/organizationAcls`; test
> (`social-desk.test.ts`) bu adı mühürler.

## Otonom şalter ve tavan

| Env | Anlam | Varsayılan |
|-----|--------|------------|
| `SOCIAL_AUTOPUBLISH_ENABLED` | `1`/`true` değilse zamanlanmış satır ağa çıkmaz | kapalı |
| `SOCIAL_DAILY_LIMIT` | TRT günü toplam tavan | 4 |
| `SOCIAL_PLATFORM_HOURLY_LIMIT` | Platform başına saatlik tavan | 1 |
| `SOCIAL_ORIGIN` | Modül CTA kökeni (staging). Boşsa `NEXT_PUBLIC_APP_URL` veya `https://yetkin.ai` | canlı köken |

Kapalı şalterde Inngest `socialPublishDue` **tek platform çağrısı yapmaz** (`skipped: engine_disabled`). Tavan dolunca `daily_limit_reached`. Panelde bugünkü sayaç ve tavan görünür.

Zamanlama: satırda `scheduledAt` + `autoApproved`. Cron `*/10 * * * *`. **Geçmiş tarih reddedilir** (gizli "hemen yayınla" kapısı); üst sınır 90 gün.

### Günlük tavan nasıl sayılır (önemli)

Günlük tavan **iki kaynağın büyüğüdür**:

1. `funnel_daily_counters` içinde `step = 'social.publish.requested'` atomik rezervasyon satırı
   (`INSERT … ON CONFLICT DO UPDATE … WHERE count < limit`). İki eşzamanlı tekil adım aynı
   slotu yakalayamaz.
2. Kuyrukta `PUBLISHED`/`PARTIAL` satır sayısı.

**Neden kuyruk satırı tek başına yetmez:** satır arşivlenir veya silinirse `PUBLISHED`
sayımı düşer, yani tavan bir UI eylemle geri açılırdı. Bu yüzden:

- `PUBLISHED` / `PARTIAL` satır **arşivlenemez** (409) ve **sert silinemez** (409).
- Deneme platforma hiç çıkmadıysa (anahtar yok, metin reddi, kilit) rezervasyon geri verilir.

### Inngest idempotency

`socialPublishSingle` idempotency anahtarı `event.data.attemptKey`'dir (satır kimliği + 10 dk
tur penceresi). Kalıcı `social-publish:{id}` olsaydı Inngest 24 saat aynı olayı yutardı ve
`RETRY` / `PARTIAL` satırın yeniden denemesi **hiç çalışmazdı**.

## Instagram görsel hattı

Instagram görselsiz yayınlanmaz. Sıra:

1. Satırda `imageUrl` varsa o kullanılır.
2. Yoksa `imagePrompt` ile `generateImage` (rol `IMAGE_GEN`) çağrılır → PNG/JPEG → R2
   (`media/social/<sha>.png`) → `NEXT_PUBLIC_MEDIA_BASE_URL` üzerinden **https** URL.
3. R2 anahtarları veya sağlayıcı yoksa durum `BLOCKED` olur; platforma **hiç** çıkılmaz.
   `imagePrompt` de boşsa istek ağa çıkmadan reddedilir.

Gereken anahtarlar: `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`R2_ENDPOINT` veya `R2_ACCOUNT_ID`, `NEXT_PUBLIC_MEDIA_BASE_URL`. Üretim görseli
`IMAGE_GEN` model kimliğinden geçer (`lib/kernel/ai/model-roles.ts`).

## Gelen kutu gönderim kilidi

`social_inbound_messages.status` akışı: `NEW → DRAFT → SENDING → SENT` (hata: `FAILED`).
`SENDING`, iki eşzamanlı "onayla ve gönder" tıklamasında platforma **tek** yazma çağrısı
çıkmasını sağlar (koşullu `updateMany`). Çöken istek 5 dakika sonra `FAILED`'a süpürülür.
`SENT` satıra ikinci istek **platform çağrısı yapmaz**, ilk sonucu döner (`duplicate: true`).

Kendi yanıtımız webhook'a geri düşerse gelen kutuya **yazılmaz**
(`META_PAGE_ID` / `META_INSTAGRAM_USER_ID` yazar kimliği olarak ayıklanır) — sonsuz yanıt
döngüsü kapalıdır.

X mention poller: `start_time` en yeni kayıttan 10 dk örtüşmeyle başlar, `max_results=100`,
en fazla 3 sayfa (`pagination_token`). Aynı mention ikinci kez satır açmaz (`external_id` tekil).

## Olay müdahalesi

| Belirti | İlk adım | Kod / log |
|---------|----------|-----------|
| Kart yeşil, yayın 401/403 | Jetonu yenile; `verifyConnection` sonucuna bak | `social.publish.failed` |
| Kart “sağlık 426: NONEXISTENT_VERSION” | Jeton değil **sürüm/yol** hatası. İlk iki adım: (1) yol `/rest/organizationAcls` mi? Emekli `organizationalEntityAcls` yolu her sürümde 426 döndürür. (2) `LINKEDIN_API_VERSION` desteklenen aralıkta mı (`MIN`–`DEFAULT`)? Kod env'i aralığa kırpar | `sanitizeLinkedInApiVersion` |
| Instagram “BLOCKED: görsel” | `R2_*` + `NEXT_PUBLIC_MEDIA_BASE_URL` dolu mu? `imagePrompt` var mı? | `social-image.ts` |
| Instagram “kap hazır değil” | 5 yoklama × 1.5 s aşıldı; Graph sürümü / IG kullanıcı kimliği | `social-publish` kap yoklaması |
| X “kısmi yayın” | Durum `PARTIAL`; `external_post_id` canlı id’leri tutar. Tekrar bas → yalnız eksik tweet | `PARTIAL` |
| 429 / rate limit | Durum `RETRY` + `next_retry_at`; en fazla 3 deneme | `Retry-After` / üstel geri çekilme |
| Çift tık / yarış | İkinci istek 409; `PUBLISHING` claim | `ConflictError` |
| “Tavan doldu” ama panel boş | `funnel_daily_counters` rezervasyon satırına bak (aşağıdaki SQL) | `social.publish.requested` |
| Otonom sessiz | Şalter, tavan, `scheduledAt`, jeton sağlığı | `ops-sosyal` + Inngest run |

```sql
SELECT day, count FROM funnel_daily_counters
 WHERE step = 'social.publish.requested'
 ORDER BY day DESC LIMIT 5;
```

Rezervasyon sayacı **elle düşürülmez**. Gerçekten yanlış sayıldıysa (ör. platforma hiç
çıkmayan deneme geri verilemedi) satır arşivlenip gün kapatılır; sayaç ertesi gün sıfırlanır.

Denetim: `super_admin_audit_logs` eylemleri `social.publish` / `social.edit` / `social.archive`. Günlükte jeton **yok**.

Kuyruk: durum/platform süzgeci + sayfalama. Arşiv `ARCHIVED` durumuna çeker; arşiv satırı varsayılan listede görünmez. Silme yalnız arşivlenmiş (veya taslak/başarısız) satırda sert siler.

## Ortam anahtarları

Şablon: `.env.example` sosyal bloğu. Sicil: `SOCIAL_ENV_KEYS` (`lib/kernel/admin/social-env.ts`) ile **birebir**. Ölü anahtar (`META_ADS_ACCOUNT_ID`, `META_ADS_APP_ID`, `LINKEDIN_CLIENT_SECRET`) şablonda tutulmaz.

```
npm run verify:no-secrets
npx vitest run tests/kernel/social-desk.test.ts
```
