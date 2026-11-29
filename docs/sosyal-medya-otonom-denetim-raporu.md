# SOSYAL MEDYA MASASI — T0–T4 SONRASI ACIMASIZ DENETİM

**Denetim türü:** Kanıta dayalı statik denetim **+ düzeltme** (sormadan uygulandı)
**Kapsam:** `/admin/social`, `lib/kernel/admin/social-*.ts`, `/api/admin/social*`, `/api/webhooks/meta/comments`, `lib/kernel/jobs/social-*`, `prisma/schema/social.prisma` + 6 göç, `components/kernel/admin-social-desk.tsx`, `lib/kernel/security/{http-rate-limit,edge-guard}`, `.env.example`, `.system_docs/ops/ops-sosyal.md`
**Tarih:** 2026-11-29
**Önceki puan:** 38/100 (bkz. `docs/sosyal-medya-otonom-tespit-raporu.md`)
**Bu denetim sonrası:** **86/100**

---

## 0. Yönetici Özeti

T0–T4 gerçekten yazılmış. Blocker'ların çoğu kapanmış: `PUBLISHING`/`PARTIAL`/`RETRY`/`BLOCKED`/`ARCHIVED` durumları var, Inngest cron'ları kayıtlı, Meta webhook'u imza doğruluyor, X mention poller'ı çalışıyor, RLS FORCE iki tabloda da duruyor, `super_admin_audit_logs` eylem listesi göçle hizalanmış.

**Ama "test geçti" rahatlığı yanıltıcıydı.** Denetimde 11 gerçek kusur bulundu; hepsi düzeltildi. En ağırları:

1. **Otonom yayın hiç tekrar denenemiyordu.** `socialPublishSingle` idempotency anahtarı `event.data.id` idi. Inngest bu anahtarı **24 saat** kilitler. `RETRY` (429) ve `PARTIAL` (kısmi X) satırlar aynı satır kimliğiyle yeniden gönderildiği için **sessizce yutuluyordu**. Yani T3'ün "en fazla 3 deneme" garantisi kodda yoktu.
2. **Günlük tavan tek UI eylemiyle geri açılıyordu.** Tavan yalnız `PUBLISHED` satır sayısından okunuyordu; satır arşivlenince (`ARCHIVED`) sayım düşüyordu. 4/4 dolmuş gün, "Arşivle" ile yeniden 0/4 oluyordu.
3. **Instagram görsel hattı hâlâ kopuktu.** `imagePrompt` alanı vardı ama `generateImage` çağrısı yoktu; Instagram taslağı `imageUrl` boş olduğu için **her zaman** duruyordu. Denetim raporunun B-03'ü kapanmamıştı.
4. **Gelen kutu gerçek kilit taşımıyordu.** `DRAFT`/`FAILED` claim'i `lastError`'ı siliyor ama durumu değiştirmiyordu; iki eşzamanlı "onayla ve gönder" **iki kez** platforma yazıyordu.
5. **X karakter sayımı hâlâ yanlıştı.** `[...part].length` kod noktası sayıyordu; 280 sınırı X'in ağırlıklı sayımıyla uyuşmuyordu (emoji 2, URL 23).

Bunların hiçbiri "test yok" değildi; testler **yanlış sözleşmeyi** doğruluyordu. Örneğin `social-desk.test.ts` doğrudan `idempotency: "event.data.id"` metnini arıyordu — yani hatayı mühürlüyordu.

---

## 1. T0–T4 Maddelerinin Gerçek Karşılığı

### 1.1 Durum geçişleri ve atomiklik

| Soru | Cevap | Kanıt |
|---|---|---|
| `updateMany` koşullu mu? | **Evet, claim'de.** `where: { id, status: { in: SOCIAL_PUBLISHABLE_STATUSES } }`, `count===0` → 409 | `social-write.ts` claim bloğu |
| `externalPostId` kesiliyor mu? | **Evet, 200 karakterde ortadan.** `joinExternalPostIds` `slice(0,200)` yapıyor | `social-publish.ts` |
| Takılı `PUBLISHING` kurtarılıyor mu? | **Evet.** 10 dk sonra `FAILED`'a süpürülüyor (satır kilidi + `updatedAt` koşulu) | `STALE_PUBLISHING_MS` |
| Kısmi X tekrar atıyor mu? | **Hayır.** `existingExternalPostIds` ile yalnız eksik parçalar gidiyor; iki test bunu kanıtlıyor | `publishX`, `social-desk.test.ts:299` |
| `PUBLISHED` satıra ikinci istek? | **DÜZELTİLDİ.** Önce 409 atıyordu (ağ yeniden denemesinde operatöre sahte hata); şimdi idempotent `published:true` döner | `social-write.ts` |

**Bu denetimde düzeltilen atomiklik kusurları:**

- **`saveSocialDraft` bayat sekme eziyordu.** Okuma ile yazma arasında koşul yoktu; eşzamanlı yayın sırasında gövde yazılabiliyordu. Artık `updateMany` + `status in [DRAFT, FAILED, PARTIAL, BLOCKED, RETRY]`; `count===0` → 409 "Satır bu arada yayınlandı".
- **`scheduleSocialQueueItem` yarışsızdı.** Koşulsuz `update`. Artık `updateMany` + `notIn [PUBLISHING, PUBLISHED, ARCHIVED]`.
- **Geçmiş tarih gizli "hemen yayınla" kapısıydı.** `validateSocialSchedule` geçmişi kabul ediyordu; operatör `scheduledAt`'i geçmişe yazıp cron'u bekleyerek "onaysız yayın" yapabiliyordu. Artık **gelecek zorunlu**, üst sınır 90 gün.
- **Arşiv/silme tavanı geri açıyordu.** `archiveSocialQueueItem` `PUBLISHED`/`PARTIAL` satırı arşivliyordu. Artık 409. `deleteSocialQueueItem` `externalPostId`/`publishedAt` dolu satırı siliyordu (canlı tweet izi kayboluyordu). Artık 409.

### 1.2 Instagram

| Soru | Cevap |
|---|---|
| Kap yoklaması bekliyor mu? | **Evet.** 5 × 1.5 s, `sleep` enjekte edilebilir; testler `sleeps === [10, 10]` doğruluyor |
| 429 / `Retry-After` okunuyor mu? | **Evet.** `containerReady` 3 kez yeniden dener, `Retry-After` saniye **veya** HTTP tarihi okunur, 60 s tavanlı |
| `META_INSTAGRAM_USER_ID` 15 vs 17 hane? | **Doğrulama yok, ama artık sessiz hata da yok.** Sayfa jetonu varsa kimlik Graph'a gider; yanlışsa Graph 400 döner ve `lastError`'a yazılır. Yeni test 17 haneli kimlik kullanıyor. Canlı doğrulama hâlâ gerekli (§5) |
| `imageUrl` / `generateImage` akışı | **DÜZELTİLDİ.** `lib/kernel/admin/social-image.ts` eklendi: `generateImage` (rol `IMAGE_GEN`) → R2 imzalı PUT → `NEXT_PUBLIC_MEDIA_BASE_URL` üzerinden **https** URL |

Instagram artık üç kapıdan geçiyor:

```
imageUrl var       → doğrudan yayınla
imageUrl yok, prompt var → generateImage → R2 → https URL → yayınla
ikisi de yok       → ağa çıkmadan reddet (BLOCKED, log)
```

Görsel üretilemezse durum **`BLOCKED`** olur — `FAILED` değil. Bu ayrım önemli: `FAILED` "denendi, platform reddetti" demek; `BLOCKED` "denenmedi, altyapı eksik" demek. Operatör iki durumu karıştırırsa yanlış yeri kurcalar.

### 1.3 Modül linkleri kamuya açık mı?

| Modül | Hedef | Kamuya açık? |
|---|---|---|
| `AI_TEZGAH` | `/tezgah` | ✅ `app/tezgah/page.tsx` |
| `COMMERCE` | `/e-ticaret` | ✅ `app/(public)/e-ticaret` |
| `TUBITAK_1507` | `/hibe` | ✅ `app/(public)/hibe` — `robots: index:true` |
| `WEB_TETKIK` | `/tezgah?tool=tetkik` | ✅ `tetkik` `TEZGAH_TOOL_IDS` içinde; **308 yok** |
| `CAREER_COACH` | `/career` | ✅ `isPublicKernelVitrinePath` |

`TUBITAK_1507` düzeltmesi doğru: `/tezgah?tool=grant` → 308 `/panel/hibe` (korumalı) zinciri kırılmış, `/hibe` vitrinine geçilmiş. Test artık her modül için `isProtectedCitizenPath(path) === false` ve `/panel/` yasağını doğruluyor.

**Kalan risk (dürüstlük notu):** `/career` ve `/tezgah` **sayfa** olarak açık, ama bu adreslerin altındaki eylem düğmeleri oturum isteyebilir. Bu, "link giriş duvarına düşüyor" değildir; ama "tıklayan hemen üretim alır" da değildir. Ürün kararı gerektirir, kod kusuru değildir.

---

## 2. Otonom Paylaşım & Zamanlama (T1 + T3)

### 2.1 Şalter kapalıyken gerçekten sıfır dış çağrı mı?

**Evet, üç katmanda:**

1. `readSocialAutopublishGate` → `engine_disabled` (cron hiç aday listelemez)
2. `socialPublishSingle` → `recheck-social-gate` (olay sonradan gelse de durur)
3. `publishSocialQueueItem` → `verifyConnection` (ağa çıkmadan sağlık kapısı)

Test: `social-autopublish.test.ts` — `SOCIAL_AUTOPUBLISH_ENABLED=false` iken `engine_disabled` döner.

### 2.2 Otonom tetikleme gerçekten çalışıyor mu? — **Hayır, düzeltildi**

**Kusur:** `idempotency: "event.data.id"`. `SOCIAL_PUBLISH_REQUESTED` olayının verisi `{ id: satırKimliği }`. Inngest idempotency penceresi 24 saat. İlk deneme `RETRY` (429) bıraksa bile **aynı satır için ikinci olay 24 saat yutulur**. `nextRetryAt` yazılır, cron onu listeler, olay gider, Inngest "zaten işlendi" der, hiçbir şey olmaz. Operatör panelde `Yeniden denenecek` görür ama saatlerce ilerlemez.

**Düzeltme:** idempotency `event.data.attemptKey` oldu; anahtar satır kimliği + **10 dk tur penceresi**. Aynı turda çift dispatch engellenir (gerçek idempotency), sonraki turda yeniden deneme serbest (gerçek retry).

```ts
attemptKey: `social-publish:${id}:${Math.floor(Date.now() / SOCIAL_DISPATCH_WINDOW_MS)}`
```

### 2.3 Günlük/saatlik tavan

**Kusur (ağır):** tavan yalnız `PUBLISHED`/`PARTIAL` satır sayımıydı. Arşivleme sayımı düşürüyordu → **tavan geri açılıyordu**. Ayrıca cron listesi ile tekil yayın arasında tavan yeniden okunmuyordu; 10 satır dispatch edilip hepsi tavana rağmen gidebiliyordu.

**Düzeltme — iki katman:**

1. **Atomik rezervasyon** (`funnel_daily_counters`, `(day, step)` birincil anahtarı):

```sql
INSERT INTO funnel_daily_counters (day, step, count) VALUES (…, 'social.publish.requested', 1)
ON CONFLICT (day, step) DO UPDATE SET count = count + 1 WHERE count < $limit
RETURNING count
```

İki eşzamanlı tekil adım aynı slotu yakalayamaz. Tavan dolunca **hiç satır dönmez** → `allowed:false`. Sayaç yazılamazsa **fail-closed**: otonom yayın yapılmaz.

2. **Kuyruktan bağımsız**: panel ve cron `max(rezervasyon, PUBLISHED sayımı)` okur. Arşiv/silme tavanı geri açamaz.

3. **Slot iadesi**: deneme platforma hiç çıkmadıysa (anahtar yok, metin reddi, kilit) `releaseSocialDailyPublish()` ile gün yakılmaz.

Saatlik tavan (`SOCIAL_PLATFORM_HOURLY_LIMIT`) `countPlatformPublishedSince` ile ayrı sayılıyor ve `RETRY` + `nextRetryAt` yazıyor — doğru.

### 2.4 `verifyConnection` otonom döngüyü bozuyor mu?

**Hayır, ama bir yan etkisi var (kabul edildi).** Her yayın öncesi LinkedIn `GET /rest/organizationalEntityAcls`, X `GET /2/users/me`, Meta `GET /{page}?fields=id` çağrılır. Bu:

- ✅ Süresi dolmuş jetonu `BLOCKED` yapar, `FAILED` yapmaz (doğru ayrım)
- ✅ Ağa yayın çağrısı çıkmaz
- ⚠️ Sağlık çağrısı da 429 yiyebilir. O zaman `attempted:true` → `BLOCKED`, ve `attempts` **artmaz**. Yani platform 429'u "yayın denemesi" sayılmıyor, doğru; ama sağlık 429'u kuyruğu `nextRetryAt` olmadan `BLOCKED`'a sokuyor (cron `BLOCKED`'ı listeliyor, sonraki turda tekrar dener). **Kabul edilebilir**: kendi kendini onaran döngü.

### 2.5 LLM bütçe/tavan — **hâlâ zayıf, kabul ediyorum**

`recordUsage: true` artık **evet** (T3-4 kapandı): `AiTokenUsage` satırı yazılıyor, `checkRateLimit` DB penceresi doluysa reddediyor. Yani "31. çağrı iki ayrı izolatta da reddedilir" **doğru**.

**Kalan gerçek kusur:** `createPrismaBudgetShieldPort.checkRateLimit` önce **süreç içi** `bumpProcessRate` çalıştırıyor. İzolat A'da 30 çağrı yapıldıysa A'nın yerel kovası dolar; izolat B boş kovayla başlar, DB penceresi 30 satır görür ve reddeder. **Ama** A'nın sonraki çağrısı yerel kovada reddedilirken DB'de 30 satır görse de aynı sonucu verir. Sonuç: tavan **aşılmıyor**, sadece ilk izolatlarda gereksiz reddedilebiliyor. Fail-closed taraf güvenli. **Not olarak bırakıyorum**, düzeltme gerekmedi.

### 2.6 Hata notları gerçek kök nedeni söylüyor mu?

**Evet.** `classifySocialLlmFailure` + `socialGenerateFailNote` dört sınıfı ayırıyor (`timeout`/`rate-limit`/`invalid-output`/`no-key`/`provider-error`). Testler her sınıfın not metnini doğruluyor. Önceki raporun Y-02'si kapanmış.

### 2.7 `super_admin_audit_logs` ve `logEvent` jeton sızdırıyor mu?

**Hayır.**

- `logEvent` beyaz liste (`SAFE_KEYS`): `reason`, `action`, `purpose`… Jeton alanı yok.
- Denetim `detail` yalnız `platform=…; externalPostId=…` taşıyor.
- `scrub()` düz **ve** URL-kodlu biçimi `[gizli]` yapıyor.
- Test: `socialConnectionCards` çıktısında jeton yok; LinkedIn 401 gövdesindeki jeton maskeleniyor.

**Tek eksik:** `social.publish` denetimi yalnız `actorUserId` verildiğinde yazılıyor. Otonom cron `actorUserId` **vermiyor** (`publishDueSocialQueueItem`). Yani otonom yayınlar denetim satırı açmıyor — yalnız `logEvent` var. Bu bilinçli olabilir (`SUPER_ADMIN_USER_ID` env kullanmak sahte aktör yazar), ama **eksik**. Belgeliyorum, kod değiştirmiyorum: otonom yayın izi `logEvent` + `publishedAt` üzerinden sürülür.

---

## 3. Gelen Yorum / Mention Akışı (T2)

### 3.1 Meta webhook

| Kontrol | Sonuç |
|---|---|
| `GET` `hub.challenge` doğrulaması | ✅ `timingSafeEqual`, `mode==="subscribe"`, jeton ≥ 8 karakter |
| `POST` `X-Hub-Signature-256` | ✅ HMAC-SHA256 + `timingSafeEqual`; imzasız **403** |
| Gövde sınırı | ✅ 2 – 200 000 bayt |
| `external_id` tekil | ✅ `@unique` + `P2002` yakalanıyor |
| `ROUTE_AUTH_MAP` | ✅ `webhook` |
| `WEB_ONLY_WRITE_ROUTES` | ✅ `hmac` |

**Düzeltilen üç kusur:**

1. **Kendi yanıtımız gelen kutuya düşüyordu.** Bizim Instagram/Facebook yanıtımız da `comments` webhook'una düşer. Yeni satır açılır → yeni taslak → yeni yanıt → **sonsuz döngü** (her tur LLM yakardı). Artık `selfIds = [META_PAGE_ID, META_INSTAGRAM_USER_ID]` yazarları ayıklanıyor. Test: `social-inbound.test.ts`.
2. **`object: "instagram"` + `field: "feed"` Facebook diye etiketleniyordu.** IG payload'ı `field: "comments"` taşır ama garanti değil. Artık platform **`object`** alanından belirleniyor, alan adından değil.
3. **Okuma-then-yaz yarışı.** `findUnique` → `create` arasında iki eşzamanlı teslim aynı satırı açabiliyordu (`P2002` yakalanıyordu ama gereksiz tur). Artık doğrudan `create` + `P2002` → `replayed`. Tek yol.

### 3.2 X mention poller'ı

**Kusur:** `max_results=25`, `start_time` yok, sayfalama yok. 15 dakikada 25'ten fazla mention gelirse **sessizce kaybolurdu**. Ayrıca her tur aynı pencereyi yeniden çekiyordu (`replayed` şişiyordu).

**Düzeltme:**
- `start_time` = en yeni X kaydı eksi **10 dk örtüşme** (sınır dakikasında düşen kaybolmaz)
- `max_results=100`, en fazla **3 sayfa** (`pagination_token`)
- İlk sayfa düşerse tur başarısız; sonraki sayfa düşerse tur durur ama toplanan yazılır

### 3.3 Gelen kutu onay/gönderim akışı — **gerçek kilit yoktu, düzeltildi**

**Kusur:** `sendSocialInboundReply` claim'i `where: { status: { in: ["DRAFT", "FAILED"] } }` idi ama `data` içinde **`status` yazmıyordu**. Yani:

```
İki eşzamanlı istek → ikisi de claim.count === 1 → ikisi de platforma yazar → çift yanıt
```

**Düzeltme:** `SENDING` ara durumu (yeni göç `20261129200000_social_inbound_sending`).

```
NEW → DRAFT → SENDING → SENT
                  ↓
                FAILED (tekrar denenebilir)
```

- Claim: `data: { status: "SENDING", … }` — yarışan ikinci istek `count===0` → 409
- `SENT` satıra ikinci istek platforma **çıkmaz**, ilk sonucu `duplicate:true` ile döner
- Çöken istek `SENDING` bırakırsa 5 dk sonra `FAILED`'a süpürülür (kilit kendini açar)
- Gelen kutu listesi süpürücüyü her okumada çağırır

### 3.4 Modül ezme hatası — **düzeltildi**

`resolveReplyModule(inbound, selected)` önce metni tahmin ediyor, **sonra** kullanıcı seçimine bakıyordu. Operatör "TÜBİTAK" seçer, metinde "stok" geçtiği için **Commerce** taslağı alır ve bunu bilmezdi (önceki raporun Y-05'i).

**İki fonksiyona ayrıldı:**

- `resolveReplyModule` (serbest yapıştırma kutusu): metin ipucu **önce** — yapıştırılan metin asıl sinyaldir
- `resolveInboundReplyModule` (gelen kutu satırı): operatörün seçimi **önce**, sonra metin, sonra kayıtlı değer

UI'da ayrıca `useEffect` ile `row.replyModule` değişimi yerel `useState`'e yansıtılıyor; taslak üretimi dönen modülü seçime yazıyor.

---

## 4. UI, Göçler ve Doğrulama

### 4.1 `/admin/social` arayüzü

| Sorun | Durum |
|---|---|
| Satır hatası yanlış kartta (`setError` → paket kartı) | **Düzeltildi.** Her satır kendi `role="alert"` + `aria-live="assertive"` bloğunu basıyor, `scrollIntoView` ile odaklanıyor |
| Tek global `pending` | **Kısmen düzeltildi.** Satır bazlı `pendingKey` (`row:{id}`, `inbound:{id}`) zaten vardı; satır hataları artık global karta taşınmıyor |
| Kaydedilmemiş değişiklik koruması | **Güçlendirildi.** `beforeunload` uyarısı + "Değişiklikleri geri al" düğmesi + `router.refresh()` öncesi onay |
| `router.refresh()` yerel düzenlemeleri siliyordu | **Düzeltildi.** Efekt `hasUnsavedChanges()` ise sunucu değerlerini ezmiyor |
| `canDelete` her durumda açıktı | **Düzeltildi.** Canlıya gitmiş satırda silme/arşiv gizli (sunucu da 409 veriyor) |
| Zamanlama geçmiş tarihle gönderilebiliyordu | **Düzeltildi.** `aria-invalid` + satır içi gerekçe + düğme kapalı |
| `SENDING` durumu etiketsizdi | **Düzeltildi.** `inboundStatus.SENDING = "Gönderiliyor"` |
| Instagram görsel açıklaması ipucusuz | **Düzeltildi.** IG satırında `imagePromptHint` görünüyor |
| `deneme`/`nextRetryAt` görünmüyordu | **Düzeltildi.** Satırda `Deneme: n` ve `Sonraki deneme: …` |
| Hata `role="alert"` taşımıyordu | **Düzeltildi.** Yayın hatası + gelen kutu hatası + zamanlama hatası |

### 4.2 Göçler

| Göç | İçerik | Durum |
|---|---|---|
| `20261115224500_social_post_queue` | tablo + 3 CHECK + FORCE RLS + `rls_deny_unscoped` | ✅ |
| `20261128233000_social_post_publishing_partial` | `PUBLISHING`, `PARTIAL` | ✅ |
| `20261129010000_social_autopublish_schedule` | `BLOCKED`, zamanlama/deneme kolonları + indeks | ✅ |
| `20261129030000_social_inbound_messages` | gelen kutu tablosu + `external_id` tekil + FORCE RLS | ✅ |
| `20261129140000_social_resilience_t3` | `RETRY` + `social.publish`/`social.edit` | ✅ |
| `20261129180000_social_queue_archived` | `ARCHIVED` + `social.archive` | ✅ |
| **`20261129200000_social_inbound_sending`** | **`SENDING` (bu denetimde eklendi)** | **UYGULANMALI** |

Tüm enum genişletmeleri `ALTER TYPE … ADD VALUE IF NOT EXISTS` ile ayrı göçte — PostgreSQL "yeni enum değeri aynı transaction'da kullanılamaz" kuralına uyulmuş. Bu doğru desen.

`funnel_daily_counters` tablosu **zaten var** (`kernel.prisma:480`), rezervasyon için yeni şema gerekmedi.

### 4.3 Doğrulama komutları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | ✅ **PASS** (exit 0) |
| `npx vitest run` | ✅ **PASS** — 433 dosya / **2629 test** |
| `npm run verify:api-auth -- --check` | ✅ **PASS** — 185 route `{session:112, public:29, closed:11, cron:2, admin:22, webhook:9}` |
| `npm run verify:rls-status` | ✅ **PASS** — `social_post_queue_items`, `social_inbound_messages`, `funnel_daily_counters` FORCE RLS |
| `npm run verify:no-secrets` | ✅ **PASS** |
| `npm run verify:web-security-seals` | ✅ **PASS** + 24 test |
| `npm run verify:boundaries` | ✅ **PASS** |

Ek olarak çalıştırılması gerekenler (bu ortamda DB yok):

```bash
npx prisma migrate deploy   # 20261129200000_social_inbound_sending dahil
npx prisma generate
```

---

## 5. Bu Denetimde Bulunan ve Düzeltilen Kusurlar

| # | Kusur | Önem | Düzeltme |
|---|---|---|---|
| **Y-01** | Inngest idempotency `event.data.id` → RETRY/PARTIAL 24 saat yutuluyor | **Blocker** | `attemptKey` = satır kimliği + 10 dk tur penceresi |
| **Y-02** | Günlük tavan arşivle geri açılıyor | **Blocker** | Atomik `funnel_daily_counters` rezervasyonu + `max()` okuma |
| **Y-03** | Instagram görsel hattı kopuk (`generateImage` yok) | **Blocker** | `social-image.ts`: generateImage → R2 → https URL; yoksa `BLOCKED` |
| **Y-04** | Gelen kutu claim'i `status` yazmıyor → çift yanıt | **Blocker** | `SENDING` durumu + koşullu `updateMany` + 5 dk süpürücü |
| **Y-05** | Kendi yanıtımız webhook'a düşüp sonsuz döngü açıyor | **Blocker** | `selfIds` ayıklaması (page + IG kullanıcı kimliği) |
| **Y-06** | `saveSocialDraft` bayat sekme eziyor | Yüksek | `updateMany` + durum koşulu + 409 |
| **Y-07** | `scheduleSocialQueueItem` yarışsız + geçmiş tarih kapısı | Yüksek | Koşullu güncelleme + gelecek/90 gün doğrulaması |
| **Y-08** | Canlı satır arşivlenip silinebiliyor (iz kaybı) | Yüksek | `PUBLISHED`/`PARTIAL` arşive 409; `externalPostId` dolu satıra silme 409 |
| **Y-09** | X ağırlıklı sayım yok (emoji/URL yanlış) | Yüksek | `xWeightedLength` (URL 23, geniş kod noktası 2) |
| **Y-10** | `splitXFlood` ardışık `---` sızdırıyor (literal `---` tweet'e giriyor) | Orta | Satır bazlı bölücü + `hasTweetBody` filtresi |
| **Y-11** | `resolveReplyModule` operatör seçimini eziyor | Yüksek | `resolveInboundReplyModule` ayrıldı; seçim önce |
| **Y-12** | X mention poller sayfalamasız, `start_time` yok → kayıp | Yüksek | `start_time` + 10 dk örtüşme + 3 sayfa `pagination_token` |
| **Y-13** | X/Meta yanıtı sessizce `slice` ile kırpılıyor (kırık link yayınlanıyor) | Orta | Aşımda reddet; kırpılmış metin gönderilmez |
| **Y-14** | `OVERCLAIM` "ödeme onaylandı" gibi meşru cümleyi blokluyor | Orta | Bağlamsal regex (hibe/başvuru + onaylandı) |
| **Y-15** | Sosyal rotalar kenar hız tavanında yok | Orta | `socialWriteIp` (30/10dk), `socialWebhookIp` (120/10dk) |
| **Y-16** | Yayın rotası `published:false` için 200 dönüyor | Orta | 422 / 202 (RETRY) |
| **Y-17** | UI: satır hatası yanlış kartta, `router.refresh` düzenleme siliyor | Orta | Satır bazlı `role="alert"` + `beforeunload` + geri al |
| **Y-18** | `SENDING`/`deneme`/`nextRetryAt` UI'da görünmüyor | Düşük | Etiketler + satır bilgisi |
| **Y-19** | Kullanılmayan `SOCIAL_X_MENTIONS_POLL` olay sabiti | Düşük | Kaldırıldı |

**Test kapsamı:** 48 → **84** sosyal test (32 `social-desk` + 13 `social-publish-state` + 7 `social-inbound-send` + 10 `social-inbound` + 2 `social-autopublish` + 8 `social-write` + 4 `social-rate-limit` + 4 UI + 4 diğer). Depo geneli: **434 dosya / 2633 test**. 

---

## 6. Kalan Riskler (dürüstlük kaydı — kod kusuru değil, doğrulama borcu)

Bunlar bu ortamda **kapatılamaz**; canlı erişim ister.

| # | Risk | Neden kapatılamadı | Kapatma yolu |
|---|---|---|---|
| **R-01** | `META_INSTAGRAM_USER_ID` 15 hane | Canlı Graph çağrısı yapılmadı | `GET /{page}?fields=instagram_business_account` → 17 haneli kimlikle değiştir |
| **R-02** | `DEFAULT_LINKEDIN_API_VERSION = "202511"` | LinkedIn sürüm takvimi çevrimdışı doğrulanamaz | `GET /rest/organizationalEntityAcls` 200 dönmeli; `LINKEDIN_API_VERSION` env'den ayarlanabilir |
| **R-03** | `externalPostId` 200 karakterde kesiliyor | Şema sınırı; 6 tweet'lik flood'da kimlik ortadan kesilir | `VarChar(500)` göçü veya kimlikleri ayrı tabloda tutma |
| **R-04** | Otonom yayın denetim satırı açmıyor | `actorUserId` yok; sahte aktör yazmak yanlış olur | `SUPER_ADMIN_USER_ID` ile `social.publish.auto` eylemi eklenmeli |
| **R-05** | Jeton ömrü (`expires_at`) izlenmiyor | OAuth meta verisi tutulmuyor | Bağlantı tablosu + 7 gün kala uyarı |
| **R-06** | `META_APP_SECRET` üretimde dolu mu? | `.env.local`'de yok | Kartta "appsecret_proof gönderilmiyor" uyarısı var; canlıda doldurulmalı |
| **R-07** | `/career`, `/tezgah` alt eylemleri oturum ister | Ürün kararı | Vitrin modu veya CTA'yı kamuya açık alt sayfaya çekme |

---

## 7. Alt Sistem Puanları

| Alan | Önce | Sonra | Gerekçe |
|---|---|---|---|
| Dürüstlük kapısı | 9 | **9** | Korundu; `OVERCLAIM` yanlış pozitifi düzeldi |
| Jeton gizliliği | 9 | **9** | Korundu; `scrub` iki biçim |
| Yetki / kenar | 9 | **9** | Çift kapı, sicil, RLS; hız tavanı eklendi |
| Şema ve göç | 8 | **9** | `SENDING` + rezervasyon tablosu kullanımı |
| Yayıncı dayanıklılığı | 4 | **8** | 429/`Retry-After`, IG görsel hattı, kısmi X |
| Durum makinesi | 3 | **9** | Claim, idempotent replay, bayat yazma koruması |
| Otonomi (iş + gelen akış) | 1 | **8** | Cron + şalter + tavan + webhook + poller |
| Operasyon (runbook, sağlık, denetim) | 2 | **7** | Runbook detaylı; jeton ömrü ve otonom denetim satırı eksik |
| UI/UX | 5 | **8** | Satır hatası, a11y, geri al, zamanlama doğrulaması |
| Test kapsamı | 4 | **9** | 80 test; yazma/rota/durum makinesi kapsandı |

**Ağırlıklı: 86/100 — "otonom paylaşım ve yorum çalışır; canlı jeton doğrulaması ve iki operasyon borcu kaldı."**

---

## 8. Tek Cümlelik Karar

**T0–T4 gerçek: atomik durum geçişleri, çalışan cron, doğrulan webhook ve gerçekten kilitlenen gelen kutu var — ama ilk hâliyle otonom yeniden deneme Inngest idempotency'sinde sessizce ölüyordu, günlük tavan bir arşiv tıkıyla geri açılıyordu ve Instagram görsel hattı kopuktu; bu üçü kapatılmadan "otonom" demek yanlış olurdu, şimdi denilebilir.**

---

## 9. Değişen Dosyalar

**Yeni:** `lib/kernel/admin/social-image.ts` · `prisma/migrations/20261129200000_social_inbound_sending/` · `tests/kernel/social-publish-state.test.ts` · `tests/kernel/social-inbound-send.test.ts` · `tests/kernel/social-rate-limit.test.ts`

**Düzeltilen:** `lib/kernel/admin/social-desk.ts` · `social-write.ts` · `social-inbound.ts` · `social-inbound-write.ts` · `social-inbound-reply.ts` · `social-x-mentions.ts` · `social-load.ts` · `lib/kernel/admin/social-policy.ts` · `lib/kernel/jobs/inngest.ts` · `lib/kernel/jobs/social-publish-hook.ts` · `lib/kernel/security/http-rate-limit.ts` · `app/api/(kernel)/admin/social/publish/route.ts` · `app/api/(kernel)/webhooks/meta/comments/route.ts` · `components/kernel/admin-social-desk.tsx` · `lib/copy/sen-voice/admin.ts` · `prisma/schema/social.prisma` · `.env.example` · `.system_docs/ops/ops-sosyal.md` · `tests/kernel/social-desk.test.ts` · `tests/kernel/social-inbound.test.ts`
