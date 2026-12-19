# Sosyal Medya Masası (`/admin/social`) — Tespit Raporu

Tarih: 2026-12-19 · Kapsam: salt-okunur inceleme. Bu rapor yalnız mevcut kodu betimler;
hiçbir dosya değiştirilmemiştir.

---

## 1. Modülün Amacı ve Erişim Guard'ı

### Sayfa

- Rota: **`/admin/social`** — dosya `app/(kernel)/admin/social/page.tsx` (route group
  `(kernel)` URL'de görünmez). `metadata.robots = noindex/nofollow` (satır 12–15).
- Sunucu bileşeni `AdminSocialDesk`'i `loadSocialBoard` sonucu ile besler
  (`page.tsx:22, 40–60`). Üç erişim hâli ayrıdır: `unauthenticated` → `AuthNeeded`,
  `forbidden`/`!isAdmin` → `Forbidden`, `unavailable` → bağlantı/ayar kartları + boş kuyruk.

### Guard zinciri

1. **Sayfa:** `resolveSuperAdminAccess()` — `app/(kernel)/admin/social/page.tsx:18`.
   Uygulama: `lib/kernel/auth/require-super-admin.ts:22-31` → `getSession` +
   `isSupabaseUserId` + `isSuperAdminActor`.
2. **RBAC SSOT:** `isSuperAdminActor` — `lib/kernel/auth/super-admin.ts:152-176`.
   Üretimde `SUPER_ADMIN_USER_ID` + kanonik e-posta env çifti birlikte şart
   (`productionAdminEnvReady`, `isCanonicalSuperAdminEmail`, `isSuperAdminUser`);
   `email_confirmed_at` zorunlu (yerleşik kutu istisnası `builtInRecoveryOpen`, L131-142).
   `SUPER_ADMIN_USER_ID` boşsa **hiçbir** hesap admin olmaz (fail-closed, L147-150).
3. **İkinci savunma hattı (board):** `loadSocialBoard` aktörü tekrar denetler —
   `lib/kernel/admin/social-load.ts:41-43` (`isSupabaseUserId` + `isSuperAdminActor`,
   değilse `{ access: "forbidden" }`).
4. **API route'ları:** her route `export const auth = "admin"` +
   `requireSuperAdmin(request)` çağırır (örn. `app/api/(kernel)/admin/social/route.ts:24,74`).

### Kayıt haritaları

- `lib/kernel/security/route-auth-map.ts:46-49` — dört uç `"admin"`:
  `/api/admin/social`, `/api/admin/social/inbound`, `/api/admin/social/publish`,
  `/api/admin/social/reply`.
- `lib/kernel/http/web-only-write-routes.ts:181-212` — hepsi `"admin"` sınıfı ve
  **web-only** (`true`): native/Dron istemcisi bu uçları tüketmez. Kayıt açıklamaları:
  - `admin-social` — GET/POST/PATCH/DELETE, "Anahtar yoksa yayın yazılmaz. Native hop değildir." (L181-188)
  - `admin-social-publish` — POST, "Hata PUBLISHED sayılmaz." (L189-196)
  - `admin-social-reply` — POST, "Kendiliğinden gitmez." (L197-204)
  - `admin-social-inbound` — POST, "Taslak onaylanmadan platforma yazılmaz." (L205-212)
- Webhook ayrı sınıftadır: `route-auth-map.ts:221` →
  `/api/webhooks/meta/comments` = `"webhook"`; imza doğrulaması route içinde yapılır
  (`app/api/(kernel)/webhooks/meta/comments/route.ts:60`).

---

## 2. Dosya ve Mimari Haritası

### Sayfa ve UI

| Dosya | Rol |
|---|---|
| `app/(kernel)/admin/social/page.tsx` | Sunucu sayfası; guard + board yükleme (64 satır) |
| `components/kernel/admin-social-desk.tsx` | 1340 satırlık client bileşeni: bağlantı kartları + şalterler, otonomi sayacı, özel gün kartı, paket üretimi, kuyruk tablosu (sayfalama/süzgeç/düzenle/zamanla/yayınla/arşivle/sil), gelen kutu satırları (taslak/oto/onayla-gönder), serbest yanıt kutusu |
| `lib/copy/sen-voice/admin.ts` | `ADMIN_SEN.social` metinleri |
| `lib/kernel/admin/types.ts:84-88` | `ADMIN_SOCIAL_*_PATH` istemci uç sabitleri |

### API route'ları (`app/api/(kernel)/`)

| Uç | Metot | İş |
|---|---|---|
| `admin/social/route.ts` | GET | `loadSocialBoard` (süzgeçli kuyruk) — L31-65 |
| | POST | `{settings}` şalter yaması (L80-90); `{specialDay:true}` tek tık üretim (L91-129); `{module}` paket üret + taslak yaz (L130-164) |
| | PATCH | `{scheduledAt}` zamanlama / taslak düzenleme (L170-191) |
| | DELETE | `mode:"archive"` (varsayılan) / `"delete"` (L193-211) |
| `admin/social/publish/route.ts` | POST | Onaylı yayını tetikler; `200/202/422` gerçek durum kodu (L12-43) |
| `admin/social/reply/route.ts` | POST | Serbest gelen metinden yanıt **taslağı** (L15-47) |
| `admin/social/inbound/route.ts` | POST | `action: draft \| send \| auto` (L29-103) |
| `webhooks/meta/comments/route.ts` | GET/POST | Meta abonelik doğrulama + imzalı yorum/DM ingest (L18-135) |

### İş mantığı ve adaptörler (`lib/kernel/admin/`)

| Dosya | Rol |
|---|---|
| `social-desk.ts` | Saf kurallar: modül/platform/satır tipleri, 5 modül × 4 platform marka paketleri (`PACKS` L314-390), X flood (`splitXFlood`, ağırlıklı uzunluk L126-137), `OVERCLAIM` vaat kapısı (L162-175), `publishTextIssue` (L651-676), edit/zamanlama doğrulayıcıları (L903-981) |
| `social-env.ts` | `SOCIAL_ENV_KEYS` (17 anahtar, L13-30); `loadMergedSocialEnv` = `process.env` + **`yetkin_muze/.env.local`** yedeği (L215-230); LinkedIn sürüm kelepçesi `[202601, 202611]` (L42-50, 176-184); `socialKeyReport`/`readSocialCredentials` |
| `social-policy.ts` | Şalter/env kararı (DB > env), kanal eşlemesi, `SOCIAL_PUBLISH_REQUESTED_COUNT_KEY`, günlük/saatlik tavan env okuyucuları, `socialDayStartUtc` (TRT) |
| `social-settings.ts` | `social_settings` tek satır okuma/yazma + `super_admin_audit_logs` mührü (`social.settings`); `sealSocialReplyAudit` |
| `social-load.ts` | Board birleştirici: anahtar raporu + sağlık + şalterler + kuyruk + gelen kutu + otonomi görünümü |
| `social-verify.ts` | Üç platform sağlık yoklaması: LinkedIn `GET /rest/organizationAcls`, X `GET /2/users/me`, Meta `GET /{page}?fields=id`; 401/403 ayrı mesajlar (L206-219) |
| `social-publish.ts` | Platform adaptörleri: LinkedIn `POST /rest/posts` (Bearer + `LinkedIn-Version`), X `POST /2/tweets` OAuth1.0a imza (`buildOAuth1Authorization` L108-141) + flood devamı, Meta Graph `v21.0` FB feed / IG container→publish; 429/Retry-After → `RETRY` |
| `social-write.ts` | Kuyruk CRUD + claim (`PUBLISHING`), `STALE_PUBLISHING_MS` 10 dk süpürücü, `publishSocialQueueItem` (anahtar→sağlık→saatlik tavan→claim→yayın→durum), `publishDueSocialQueueItem` (otonom: kanal→günlük tavan→atomik rezervasyon→yayın), `reserveSocialDailyPublish` (`funnel_daily_counters` INSERT…ON CONFLICT, L1116-1141) |
| `social-generate.ts` | Gemini üretimi (`LITE_STREAM` rolü, `resolveProductModel("textEasy")`, JSON paket kapıları `acceptModel*Pack`); her hata sınıfında marka şablonu fallback |
| `social-image.ts` | `IMAGE_GEN` → R2 (`media/social/<sha>`) → `NEXT_PUBLIC_MEDIA_BASE_URL` https URL; R2 yoksa `BLOCKED` |
| `social-special-days.ts` | 15 sabit/n. hafta günü + Diyanet 2026-2030 Ramazan/Kurban eşlemesi; `pickPrimarySpecialDay` (anma>kutlama>farkındalık), `özel-gün:{id}` mührü |
| `social-special-day-produce.ts` | `ensureSpecialDayDrafts` — cron ve panel tek tık kapısı |
| `social-inbound.ts` | Meta `X-Hub-Signature-256` + `hub.verify_token` doğrulama, Meta comment/DM parse, X mention parse |
| `social-inbound-write.ts` | `upsertSocialInboundMessages` (P2002 → replayed), L1 işleyici `processSocialInboundAutoReply`, L2 `draftSocialInboundReply`/`sendSocialInboundReply` (SENDING claim) |
| `social-triage.ts` | Saf L1/L2 karar tablosı + Türkçe-güvenli regex'ler (insan/hassas/duygu/enjeksiyon/DM) |
| `social-inbound-reply.ts` | Yanıtın platforma yazımı: X reply tweet, Meta `/{comment}/replies` (IG) / `/{comment}/comments` (FB) |
| `social-inbound-queue.ts` | Inngest `social/auto-reply-requested` veya arka plan fallback |
| `social-x-mentions.ts` | X mention poller: `X_BEARER_TOKEN` → `/users/me` → `/users/:id/mentions`, sayfa başı 100 × 3, `start_time` son kayıt −10 dk örtüşme |
| `jobs/social-publish-hook.ts` | `readSocialAutopublishGate`, `listDueSocialIdsForAutopublish`, `ensureSpecialDayDraftsForAutopublish`, `notifySocialPublishSingle` |
| `jobs/social-inbound-hook.ts` | `runSocialXMentionsPoll` |

### Prisma ve migrasyonlar

`prisma/schema/social.prisma` üç model tanımlar (hepsi FORCE RLS `rls_deny_unscoped`):

- `SocialSettings` → `social_settings` (L41-58): tek satır `id="social-engine"`,
  `key="SOCIAL_SETTINGS"`, 7 bayrak + `auto_reply_confidence_floor`, `updated_by`.
- `SocialPostQueueItem` → `social_post_queue_items` (L90-116): modül/platform/başlık/
  gövde/görsel/hedef, `status`, `external_post_id` VarChar(500), `last_error`,
  `actor_user_id`, `scheduled_at`, `attempts`, `next_retry_at`, `auto_approved`.
- `SocialInboundMessage` → `social_inbound_messages` (L61-87): `external_id` tekil,
  `reply_draft`, `ai_confidence`, `escalation_reason`, `auto_replied`, `reply_external_id`.

Migrasyonlar (10): `20261115224500_social_post_queue` (tablo+enumlar),
`…20261128233000_social_post_publishing_partial` (PUBLISHING/PARTIAL),
`…20261129010000_social_autopublish_schedule` (scheduled_at/attempts/auto_approved/BLOCKED),
`…20261129030000_social_inbound_messages` (gelen kutu),
`…20261129140000_social_resilience_t3` (RETRY + audit eylemleri),
`…20261129180000_social_queue_archived` (ARCHIVED + `social.archive`),
`…20261129200000_social_inbound_sending` (SENDING kilidi),
`…20261129210000_social_external_id_and_auto_audit` (`external_post_id`→500, `social.publish.auto`),
`…20261129233000_social_settings_and_l1_l2` (`social_settings` tablosu + L1/L2 kolonları +
`social.settings`/`social.reply.*` audit CHECK genişletmesi),
`…20261130090000_social_special_days_enabled` (`special_days_enabled` kolonu).

### Zamanlayıcı / kuyruk

- **Inngest** (`lib/kernel/jobs/inngest.ts`, kayıt `kernelInngestFunctions` L1212-1216):
  - `socialPublishDue` — cron `TZ=Europe/Istanbul */10 * * * *` (L971-1036): kapı oku →
    `ensure-special-day` adımı → vadesi gelen `autoApproved` satırları tekil olaylara böl
    (üst sınır `min(remaining,10)`).
  - `socialPublishSingle` — `social/publish-requested` olayı; idempotency
    `event.data.attemptKey` = `social-publish:{id}:{10dk pencere}` (L1047-1049).
  - `socialXMentionsPoll` — cron `*/15` (L1091-1123).
  - `socialAutoReplyRequested` — `social/auto-reply-requested` olayı, idempotency
    `event.data.inboundId` (L1133-1158).
- **Vercel Cron** (`vercel.json:4-13`): yalnız `paytr-reconcile` ve `license-gap`.
  Sosyal yayın **Inngest Cloud**'a bağlıdır; Inngest yapılandırılmamışsa
  `inngestNotConfiguredResponse` (L1219-1231) ve `canSendInngestEvents` false döner —
  L1 yanıtları arka plan `void` çağrısına düşer (`social-inbound-queue.ts:44-62`).

---

## 3. Kanal Bazlı Durum ve Anahtar/Token Önceliği

### Ortak gerçek: anahtarlar yalnız env'den okunur

Hiçbir platform anahtarı DB'de **tutulmaz**. `readSocialCredentials(loadMergedSocialEnv())`
her yayın/yanıt öncesi env'den taze okunur (`social-write.ts:707`,
`social-inbound-write.ts:269`, `social-load.ts:56`). Panel yalnız **şalter** yazar;
anahtar girişi `.env.local` + (varsa) `yetkin_muze/.env.local` dosyasıdır
(`social-env.ts:215-230` — müze dosyası yalnız process.env boşluğunu doldurur,
`SOCIAL_ENV_KEYS` dışı anahtarlar elenir, L84-86).

`socialKeyReport` (`social-env.ts:114-140`) uzunluk tabanlı "var/yok" raporu üretir;
değer istemciye/gitge asla dönmez — yalnız eksik ad listesi.

### Meta (Facebook + Instagram)

- **Gerekli:** `META_PAGE_ID` (min 4), `META_PAGE_ACCESS_TOKEN` (min 8);
  `META_INSTAGRAM_USER_ID` yalnız IG için. Opsiyonel ama önerilen: `META_APP_SECRET`
  (`appsecret_proof` kanıtı, `social-publish.ts:475-477, 648-655`; yoksa kart uyarısı
  `social-desk.ts:873-875`), `META_ADS_ACCESS_TOKEN` (sayfa jetonu yoksa
  `/me/accounts` üzerinden sayfa çözümü, L465-519 — reklam anahtarı organik sayfa
  anahtarı değildir, kart metni L869-871), `META_WEBHOOK_VERIFY_TOKEN` (GET challenge).
- **Şalter:** `social_settings.meta_enabled` / `SOCIAL_META_ENABLED`; Facebook ve
  Instagram aynı `META` kanalına bağlı (`social-policy.ts:120-122`).
- **Akış:** FB → `POST /{page}/feed` (message+link); IG → `POST /{ig-user}/media`
  (image_url+caption) → `status_code` yoklaması (5×1.5 sn, 429'da 3 ek deneme,
  `social-publish.ts:521-598`) → `media_publish`.
- **Kapsamlar (kodda sabit yok, Meta Graph v21.0 `social-publish.ts:7`):**
  sayfa jetonu için `pages_manage_posts` + `pages_read_engagement` (+ `pages_show_list`
  keşif için); IG için `instagram_basic` + `instagram_content_publish`. Webhook için
  `pages_manage_metadata`/`instagram_manage_comments` aboneliği ve
  `META_WEBHOOK_VERIFY_TOKEN` eşleşmesi gerekir. Yeniden yetkilendirme tamamen panel/
  Meta App Dashboard işidir; kodda OAuth callback ucu **yoktur**.

### Gemini (üretim + L1 yanıt)

- **Gerekli:** `GEMINI_API_KEY` (process.env; `social-env.ts:138`).
- Model kimliği kodda değil `lib/kernel/ai/model-roles.ts` + ürün model haritasında;
  sosyal çağrılar `LITE_STREAM` rolü + `resolveProductModel("textEasy")` kullanır
  (`social-generate.ts:103-104, 185-186, 271-272`). Görsel için `IMAGE_GEN` rolü
  (`social-image.ts:92`).
- **Şalter:** `gemini_auto_reply_enabled` / `SOCIAL_GEMINI_AUTO_REPLY_ENABLED`
  (varsayılan **kapalı**, `social-policy.ts:75`).
- **Önemli uyumsuzluk (bulgu R-1):** `social-policy.ts:17-18` yorumu GEMINI
  şalterini "içerik üretimi ve L1 otomatik yanıtın tek kapısı" diye tanımlar; ancak
  üretim yolu (`POST /api/admin/social` → `generateSocialPackage`,
  `social-special-day-produce.ts`, cron `ensure-special-day`) **hiçbir yerde**
  `switches.channels.GEMINI` kontrolü yapmaz — yalnız `GEMINI_API_KEY` varlığına bakar
  (`social-generate.ts:89, 171, 257`). `isSocialGeminiEnabled` (`social-policy.ts:142`)
  üretimde **hiç çağrılmaz** (tek çağıran test: `tests/kernel/social-settings-l1l2.test.ts:114`).
  GEMINI şalteri fiilen yalnız L1 otomatik yanıtı kapatır
  (`social-triage.ts:144-146`). Yani "Gemini kapalı" iken bile panelden paket üretimi ve
  özel gün taslakları Gemini ile yazılmaya devam eder.

### LinkedIn (`403 ACCESS_DENIED` durumu)

- **Gerekli:** `LINKEDIN_ACCESS_TOKEN` (OAuth2 bearer, min 8) +
  `LINKEDIN_ORGANIZATION_ID` (kuruluş `id` veya `urn:li:organization:…`, min 4).
  Opsiyonel: `LINKEDIN_API_VERSION` (YYYYMM; env boşsa `202611`, aralık
  `[202601,202611]`'e kırpılır — `social-env.ts:159-184`),
  `LINKEDIN_CLIENT_ID` (kart uyarısı için; **yayın jetonu değildir**, L859-861).
- **Sağlık:** `GET https://api.linkedin.com/rest/organizationAcls?q=roleAssignee`
  Bearer + `LinkedIn-Version` başlığı (`social-verify.ts:22, 84-94`). 403 →
  "jetonu geçerli ama yetkisi yok (403 ACCESS_DENIED). Gerekli OAuth kapsamlarıyla
  yeniden yetkilendirin" (`social-verify.ts:210-214`).
- **Yayın:** `POST https://api.linkedin.com/rest/posts` — `author=urn:li:organization:{id}`,
  `content.article` (hedef link), `lifecycleState=PUBLISHED` (`social-publish.ts:164-235`).
- **Şalter:** `linkedin_enabled` / `SOCIAL_LINKEDIN_ENABLED`.
- **Yeniden yetkilendirme (kodda OAuth akışı yok — manuel):** LinkedIn Developer
  Portal'da üye token'ı şu kapsamlarla alınmalıdır: `openid`, `profile`,
  `w_organization_social` (kuruluş adına paylaşım — 403'ün asıl nedeni büyük olasılıkla
  bu kapsamın eksikliği), ve sağlık yoklaması için `r_organization_social`
  (`organizationAcls` okur). Sonra `LINKEDIN_ACCESS_TOKEN` + `LINKEDIN_ORGANIZATION_ID`
  `.env.local`'e yazılır, süreç yeniden başlatılır. `LINKEDIN_API_VERSION` yalnız
  `2026MM` biçiminde ve destek aralığında olmalı; `426 NONEXISTENT_VERSION` sürüm
  hatasıdır, jeton değil (`social-env.ts:199-201`).

### X (geçersiz/süresi dolmuş jeton)

- **Yayın için gerekli (OAuth 1.0a user context):** `X_API_KEY`, `X_API_SECRET`,
  `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET` — dördü birden (`social-publish.ts:242-251`).
  İmza `HMAC-SHA1` elle kurulur (`buildOAuth1Authorization`, L108-141).
- **Okuma/mention poller için:** `X_BEARER_TOKEN` (App-only bearer;
  `social-x-mentions.ts:30-33`; "okuma içindir; yayın OAuth 1.0a ister" kart notu
  `social-desk.ts:863-865`).
- **Kapsamlar (kodda sabit yok):** tweet gönderimi için `tweet.write`; mention
  poller `/2/users/:id/mentions` için `tweet.read` + `users.read`; kullanıcı bağlamı
  OAuth 1.0a ile üretilir (X Developer Portal → Keys and tokens → OAuth 1.0a User
  Access Token; `offline.access` önerilir). Mevcut belirti "geçersiz/süresi dolmuş
  jeton" ise dört anahtarın tamamı Developer Portal'dan yeniden üretilip
  `.env.local`'e yazılmalı; bearer ayrı ve uzun ömürlüdür.
- **Flood:** `---` bölücülü metin en fazla 6 tweet (`SOCIAL_X_MAX_PARTS`),
  her biri 280 **ağırlıklı** karakter; kısmi yayın `PARTIAL` + virgüllü
  `external_post_id` ile devam eder (`social-publish.ts:237-330`,
  `social-write.ts:578-593, 915-942`).
- **Şalter:** `x_enabled` / `SOCIAL_X_ENABLED`.

### Şalter yazım noktası

Panel `SwitchToggle` → `POST /api/admin/social {settings:{…}}` →
`parseSocialSettingsPatch` (`social-policy.ts:150-186`, yalnız boolean + 0-100 tam
sayı eşik) → `updateSocialSettings` upsert + `writeSuperAdminAudit`
(`action:"social.settings"`, `social-settings.ts:64-137`; mühür yoksa transaction
geri alınır, L132-134). Okuma `readSocialSwitches` (L35-61): satır varsa DB,
yoksa/okuma hatasıysa env (`resolveSocialSwitches`, `social-policy.ts:93-113`;
kartta `switchSource: database|env` gösterilir, `social-desk.ts:198, 877-880`).

---

## 4. Otonom / Zamanlı Yayın Akışı

### Ana şalter önceliği

`SOCIAL_AUTOPUBLISH_ENABLED` env'i **yalnız yedektir**. `readSocialSwitches` önce
`social_settings` satırını okur; satır varsa `autopublish_enabled` kazanır
(`social-settings.ts:35-61`, `social-policy.ts:101-112`). Satır yoksa env okunur
(`isSocialAutopublishEnabled`: `1|true`, yoksa kapalı — `social-policy.ts:222-230`).
Cron kapısı `readSocialAutopublishGate` (`social-publish-hook.ts:35-58`) önce
`DATABASE_URL` sonra şalteri denetler; kapalıysa `engine_disabled` ile **tek
platform çağrısı yapılmaz**.

### Üst limitler

| Limit | Kaynak | Varsayılan | Saklandığı yer |
|---|---|---|---|
| Günlük yayın | `SOCIAL_DAILY_LIMIT` env **yalnız** (panelde yok) | 4 (1–40) | `funnel_daily_counters` `(day, step='social.publish.requested')` atomik rezervasyon + kuyruk `PUBLISHED/PARTIAL` sayımının büyüğü (`social-write.ts:1059-1080, 1099-1183`; `social-publish-hook.ts:64-70`) |
| Platform/saat | `SOCIAL_PLATFORM_HOURLY_LIMIT` env **yalnız** | 1 (1–10) | `social_post_queue_items` `publishedAt >= hourStart` sayımı (`social-write.ts:738-768, 1172-1183`) |

- Gün sınırı **TRT**'dir (`socialDayStartUtc`, `social-policy.ts:248-252`), saat
  sınırı UTC saat dilimidir (`socialHourStartUtc`, L254-258).
- Sıfırlanma doğal: `day` anahtarı tarih olduğu için TRT gece yarısı yeni satır açılır;
  saatlik sayaç UTC saat başında kendiliğinden düşer. Elle sıfırlama yok ve
  **önerilmez** (`ops-sosyal.md:188-189`).
- Rezervasyon "deneme platforma hiç çıkmadıysa" geri verilir
  (`releaseSocialDailyPublish`, `social-write.ts:1159-1170`); sayaç yazılamazsa
  fail-closed (`reserve_failed` → `allowed:false`, L1131-1140).
- `PUBLISHED`/`PARTIAL` satırlar arşivlenemez ve silinemez (409, `social-write.ts:190-227`)
  — tavan UI eylemiyle geri açılamaz.

### "Taslak insan onayı ister" kapısı — teknik zorunluluk

**Evet, zorunludur.** Otonom tur yalnız şu üç koşulu birden taşıyan satırı alır
(`listDueSocialPublishIds`, `social-write.ts:533-560`):

1. `auto_approved = true`,
2. `scheduled_at <= now` (gelecek tarih; `validateSocialSchedule` geçmişi reddeder,
   `social-desk.ts:967-970`, üst sınır 90 gün L945),
3. durum `DRAFT/FAILED/PARTIAL/BLOCKED/RETRY` + `next_retry_at` penceresi.

`autoApproved`'ı yalnız **insan eylemi** set eder: panel "Zamanla" →
`scheduleSocialQueueItem` (`social-write.ts:488-530`, `autoApproved:true` yazar) —
yani zamanlama itself onaydır. Elle "Onayla ve Yayınla" (`POST /publish`) ayrı yoldur.
`createSocialDrafts` ve `createSpecialDayDrafts` her zaman `status:"DRAFT"`,
`autoApproved:false`, `scheduledAt:null` yazar (`social-write.ts:313-324, 416-428`) —
**onaysız taslak dış ağa çıkamaz**; tek istisna, admin'in bilinçli olarak
`scheduledAt` + onay vermesidir. Ek olarak `publishDueSocialQueueItem` satır
bazında tekrar `autoApproved && scheduledAt` denetler (`social-write.ts:1026-1034`).

Not: panelden modül paketi üretimi ve cron'un özel gün üretimi taslak **biriktirir**;
`autoApproved` olmadan asla yayınlanmaz. Özel gün taslaklarının `scheduledAt`'ı yoktur
— insan ayrıca zamanlamadıkça bekler.

---

## 5. L1 / L2 Katmanları, Özel Günler ve Taslak Kuyruğu

### L1 / L2 (gelen etkileşim)

- **L2 (varsayılan, fail-closed):** `NEW` gelen kayıt admin onayı bekler.
  `decideSocialReply` (`social-triage.ts:138-164`) sırasıyla: DM → `dm_request`;
  enjeksiyon → `prompt_injection`; insan/avukat → `human_request`; şikâyet/iade/
  KVKK → `sensitive`; olumsuz duygu → `sentiment`; Gemini şalteri kapalı →
  `auto_reply_disabled`; şablon yanıt veya `confidence:null` → `low_confidence`
  (`ai_unavailable`); `autoReplied` zaten true → `followup`; güven < eşik
  (varsayılan 80, `SOCIAL_AUTO_REPLY_CONFIDENCE` / `auto_reply_confidence_floor`)
  → `low_confidence`. Modelden **önce** durdurulan nedenlerde LLM hiç çağrılmaz
  (`isPreflightStopReason`, `social-inbound-write.ts:345-353`).
- **L1:** yalnız `source:"gemini"` + güven ≥ eşik + ilk temas standart yorumu.
  Koşullu claim `NEW + autoReplied:false` → `SENDING` (`social-inbound-write.ts:254-267`),
  platform yanıtı, başarı → `SENT` + `autoReplied:true` + `social.reply.auto` denetim
  mührü (L308-323). Gönderim düşerse satır `DRAFT`'a iner (uydurma başarı yok, L281-306).
- **Panel:** her gelen satırda `L1 otomatik` rozeti, güven sayısı, eskalasyon nedeni
  (`admin-social-desk.tsx:850-859`); eylemler `draft` / `auto` (yeniden dene) / `send`
  (onaylı gönderim, L903-977). `send` yalnız `DRAFT|FAILED` + dolu taslak kabul eder;
  `SENT` satıra ikinci istek platform çağrısı yapmaz (`duplicate:true`,
  `social-inbound-write.ts:399-408, 440-446`).

### Özel günler (`special_days_enabled`)

- Tanım: `social-special-days.ts:66-217` — 15 sabit/n. hafta günü (Yılbaşı,
  Sevgililer, Orman/Polis Haftası, 23 Nisan, 1 Mayıs, Anneler/Babalar Günü,
  19 Mayıs, 30 Ağustos, 29 Ekim, 10 Kasım, 24 Kasım) + `mapped` Ramazan/Kurban
  Bayramı için Diyanet 2026–2030 tarih tablosu (L223-241).
- Akış: cron `socialPublishDue` → `ensure-special-day` adımı
  (`inngest.ts:997-1002`) veya panel `POST {specialDay:true}` / modül paketi üretimi
  → `ensureSpecialDayDrafts` (`social-special-day-produce.ts:27-58`): şalter →
  `pickPrimarySpecialDay` (bugün aktif, anma öncelikli) → Gemini veya şablon paket
  (4 platform, hedef `SOCIAL_ORIGIN`) → `createSpecialDayDrafts`.
- Mükerrer kapısı: `imagePrompt` içinde `özel-gün:{id}` mührü; aynı TRT gününde
  ARCHIVED dışı satır varsa yazılmaz (`hasSpecialDayDraftToday`,
  `social-write.ts:338-351`; `createSpecialDayDrafts` içinde transaction-içi ikinci
  kontrol L403-414). **Otomatik içerik üretir ama otomatik yayınlamaz** — DRAFT kalır.
- Şalter: `special_days_enabled` kolonu (varsayılan true) + env yedeği
  `SOCIAL_SPECIAL_DAYS_ENABLED` (`social-policy.ts:84`). Panelde liste ilk 8 gün +
  "aktif" rozeti (`admin-social-desk.tsx:479-543`).

### Taslak kuyruğu ve hata kaydı

- Kuyruk `social_post_queue_items`; durum makinesi:
  `DRAFT → PUBLISHING → PUBLISHED | PARTIAL | FAILED | BLOCKED | RETRY → ARCHIVED`.
- "Sonuç kayıttan okunur": hata metni **`last_error`** kolonuna (VarChar 500)
  yazılır (`social-write.ts:612, 636-649, 670-680, 979` vb.) ve UI'da satır kartında
  `row.lastError` olarak gösterilir (`admin-social-desk.tsx` DraftRow; `lastError`
  `rowFingerprint`/`signature` içinde olduğundan yenileme korunur, L95-105, 214-224).
  `nextRetryAt`, `attempts`, `externalPostId` de satırda görünür.
- Yapısal loglar `logEvent` → `social.publish.ok|failed`, `social.cron.skipped`,
  `social.board.*`, `social.meta.webhook.*`, `social.reply.*` olaylarıdır
  (`lib/kernel/observability/log`) — DB log tablosu değil.
- Denetim izi `super_admin_audit_logs`: `social.settings`, `social.publish`,
  `social.publish.auto`, `social.edit`, `social.archive`, `social.reply.auto`,
  `social.reply.admin` (CHECK listesi `20261129233000` migrasyonu L87-113). Jeton ve
  metin yazılmaz.

---

## 6. Test Kapsamı, Eksikler, Riskler ve Öneri

### Mevcut testler

`tests/kernel/social-*.test.ts` + `tests/ui/admin-social-desk.test.ts` — toplam
**152 `it/test` vakası**:

| Dosya | Vaka |
|---|---|
| `social-desk.test.ts` | 40 (paketler, flood, OVERCLAIM, doğrulayıcılar, orgAcls yolu mührü) |
| `social-settings-l1l2.test.ts` | 24 (şalter çözümü, triyaj regex'leri, L1/L2) |
| `social-publish-state.test.ts` | 16 | 
| `social-inbound.test.ts` | 10 (Meta imza/parse, X mention parse) |
| `social-inbound-l1.test.ts` | 10 |
| `social-rate-limit.test.ts` | 10 |
| `social-special-days.test.ts` | 11 |
| `social-inbound-send.test.ts` | 7 |
| `social-meta-outbound-flow.test.ts` | 7 |
| `social-write.test.ts` | 8 |
| `social-autopublish.test.ts` | 2 |
| `admin-social-desk.test.ts` (ui) | 7 |

Ayrıca `tests/helpers/memory-social.ts` bellek-içi port sağlar. B3 bellek
regresyonu (sonsuz `useEffect`) `EMPTY_SPECIAL_DAYS` modül sabitiyle kapatılmış
(`admin-social-desk.tsx:154-163`).

### Bulgular / riskler

- **R-1 (orta): Gemini şalteri üretimi kapatmıyor.** `social-policy.ts:17-18`
  yorumuyla çelişen davranış: `geminiAutoReplyEnabled=false` iken panelden
  `POST {module}` ve cron özel gün adımı `GEMINI_API_KEY` varsa Gemini ile taslak
  üretmeye devam eder; `isSocialGeminiEnabled` ölü kod. "Gemini kapalı" beklentisi
  yalnız L1 yanıtı için geçerlidir.
- **R-2 (orta): anahtar kaynağı `yetkin_muze/.env.local`.** `social-env.ts:215-230`
  arşiv/müze klasöründeki env dosyasını canlı credential kaynağı olarak okur;
  dosya sessizce credential sağlayabilir ve izlenebilirliği zayıftır. Proje
  kuralları `yetkin_muze/`yi "canlı ürün kodu değildir" diye işaretler — sosyal
  anahtarların oradan beslenmesi bu ilkeyle çelişir.
- **R-3 (orta): LinkedIn `403 ACCESS_DENIED`.** Kod tabanında OAuth akışı yok;
  `LINKEDIN_ACCESS_TOKEN` elle env'e yazılır. 403, jeton canlı ama `w_organization_social`
  (ve sağlık için `r_organization_social`) kapsamı eksik demektir. Çözüm kod
  değişikliği değil Developer Portal re-auth + env güncellemesidir; `.env.example`
  bu kapsamları belgelemez.
- **R-4 (orta): X OAuth 1.0a jeton rotasyonu tamamen manuel.** Dört anahtar
  birlikte; `X_BEARER_TOKEN` ayrı bir app-token'dır ve yalnız mention okur. Kod
  kapsam listesi içermez; "geçersiz/süresi dolmuş jeton" için tek çare Developer
  Portal'dan yeni User Access Token üretip env'e yazmaktır.
- **R-5 (düşük-orta): Inngest bağımlılığı.** `socialPublishDue`/`socialPublishSingle`/
  `socialXMentionsPoll`/`socialAutoReplyRequested` Inngest Cloud olmadan çalışmaz;
  `canSendInngestEvents` false iken L1 arka plan `void` çağrısına düşer
  (`social-inbound-queue.ts:44-62`) — sunucu soğuk başlatma/timeout'ta L1 işi
  sessizce kaybolabilir (satır NEW kalır, tekrar webhook gelmezse bekler).
- **R-6 (düşük): `listNewInboundIds` kapsamı.** Meta webhook'u bu teslimde açılan
  `created` kadar **en yeni** `NEW` satırı kuyruğa atar (`webhooks/meta/comments/
  route.ts:141-153`); eski bekleyen bir `NEW` satır yanlışlıkla erken L1'e girebilir
  (idempotent olduğu için zararsız ama deterministik değil).
- **R-7 (düşük): süre bütçesi.** `maxDuration = 60` (`admin/social/route.ts:25` vb.)
  iken X flood 6 tweet × 15 sn timeout + IG kap yoklaması 5×1.5 sn + sağlık yoklaması
  aynı istekte üst üste binebilir; Vercel function timeout riski var.
- **R-8 (düşük): günlük/saatlik tavan panelde değiştirilemez.** İki limit de yalnız
  env; `SOCIAL_DAILY_LIMIT`/`SOCIAL_PLATFORM_HOURLY_LIMIT` panel yaması kabul etmez
  (`parseSocialSettingsPatch` yalnız 6 bayrak + eşik, `social-policy.ts:156-181`).
- **R-9 (bilgi): `verifySocialConnections` her board yüklemesinde 3 canlı ağ çağrısı
  yapar** (`social-load.ts:55-56`) — panel açılışı platform RTT'sine bağlıdır;
  hata `health=null`'a düşer (fail-soft).
- **R-10 (bilgi): Instagram zorunlu görsel hattı.** `imageUrl` yoksa `imagePrompt`
  ile `IMAGE_GEN`+R2 gerekir; R2_* eksikse `BLOCKED` (platforma çıkılmaz). R2
  yapılandırması canlıda doğrulanmalı.

### Meta + Gemini ile canlıya çıkma hazırlığı

Kod tarafı **olgun**: taslak onay kapısı teknik olarak zorunlu, tavanlar atomik,
denetim mühürlü, test kapsamı geniş. Ancak **canlı yayın için kritik engeller
kod değil credential'dadır:**

1. **LinkedIn 403 ACCESS_DENIED** — `w_organization_social` (+ `r_organization_social`)
   kapsamıyla token yenilenmeden LinkedIn satırları `BLOCKED` kalır.
2. **X jetonu** — dört OAuth 1.0a anahtarı yenilenmeden X yayın/yanıt düşer;
   `X_BEARER_TOKEN` da mention akışı için taze olmalı.
3. **Meta** — `META_PAGE_ACCESS_TOKEN` ~60 gün ömürlü; sağlık kartı yeşil değilse
   sayfa jetonu + (IG için) `META_INSTAGRAM_USER_ID` + `META_APP_SECRET`
   doğrulanmalı.
4. **Instagram** — R2_* + `NEXT_PUBLIC_MEDIA_BASE_URL` canlıda tanımlı olmalı;
   yoksa IG satırları `BLOCKED` olur.
5. **Gemini** — `GEMINI_API_KEY` dolu ve `LITE_STREAM`/`textEasy` modeli
   `model-roles.ts` haritasında canlıda çözümleniyor olmalı; Gemini'siz de şablon
   fallback çalışır (kaynak `template` notu panelde görünür).

**Öncesinde kapatılması/karara bağlanması gereken kritik madde:** R-1 (Gemini
şalteri semantiği) — paneldeki "Gemini" düğmesi kullanıcıya içerik üretimini de
kestiği izlenimi verir ama vermiyor; ya kod kapıya bağlanmalı ya da etiket/doküman
düzeltilmelidir. Ayrıca R-2 müze env kaynağı canlı credential hijyeni açısından
gözden geçirilmelidir. Bunlar dışında "önce elle 1 taslak → yayınla" duman testi
yeterlidir; `SOCIAL_AUTOPUBLISH_ENABLED` yalnız manuel yayın yeşil olduktan sonra
DB satırından açılmalıdır.

---

## Ek: Komutla doğrulananlar

- Tip: `npx tsc --noEmit` · Test: `npx vitest run` · Auth haritası:
  `npm run verify:api-auth -- --check` (`.windsurfrules` §4).
- Runbook: `.system_docs/ops/ops-sosyal.md` (jeton rotasyonu, sürüm kelepçesi,
  tavan sayımı, L1/L2 akışı, olay müdahalesi tablosu) — bu rapordaki iddiaların
  çoğu orada da mühürlüdür.
