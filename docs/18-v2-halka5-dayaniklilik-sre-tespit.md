# 18. V2 Halka 5 — Dayanıklılık / SRE Tespiti: AI Çağrıları, Public Yazma Uçları, DB ve Telemetri — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok) — **İkinci Dövme / V2 Muhkemleştirme · Halka 5**  
**Tarih:** 2026-12-18  
**Rol:** Baş Mimarı + Baş Güvenlik Mühendisi + SRE Lideri  
**Kapsam:** (1) AI çağrılarında timeout / hata yönetimi / kredi-kota iadesi; (2) public yazma uçlarında rate-limit bütünlüğü ve serverless Prisma singleton/pooler güvenliği; (3) telemetri/log katmanında PII-secret maskesi ve dönüşüm çift sayımı.  
**Önceki zincir:** `docs/14-v2-halka1-*` … `docs/17-v2-halka4-*`. Bu belge yeni halkayı açar; önceki bulguları kopyalamaz.  
**Sınır:** Canlı env / prod DB / gerçek sağlayıcı çağrısı yok. Bulgular yalnız kaynak kod + mevcut test sözleşmelerine dayanır. Satır numaraları denetim anındaki dosya hâline göredir. `lib/kernel/analytics/` dizini **yoktur**; analitik `lib/kernel/telemetry/**` + `lib/kernel/sem/**` altındadır.

---

## 0. Yöntem ve terimler

| Terim | Anlam |
|---|---|
| **Kenar rate-limit** | `proxy.ts` → `matchEdgeRateLimit` → `applyHttpRateLimit` (istek IP'si) |
| **Handler rate-limit** | Rota/servis içindeki `applyHttpRateLimit` / `consumeHttpRateLimit` (aktör veya IP) |
| **Bütçe zırhı** | `invokeLlm` öncesi `assertGatewayBudgetAllows` — hız → platform günlük tavan → kullanıcı günlük token; fail-closed |
| **Kredi hattı** | Tezgâh ücretli üretim: `paidCommandReservation` RESERVED → SETTLED/FAILED + `AiTokenUsage` defteri |
| **Kota hattı** | Ücretsiz/Pro günlük hak: `tezgahDailyQuota` + `tezgahQuotaCommand` idempotency |
| **P0** | Yetki/mali mutabakat kırığı, veri sızıntısı, prod'u durduran kusur |
| **P1** | Maliyet/limit güvencesini örnek sayısıyla bölen, rıza ihlali veya doğrulanamayan kritik varsayım |
| **P2** | Sınırlı etkili sapma, hijyen, ürün kararı gerektiren davranış |

### Özet verdict

| Alan | Verdict |
|---|---|
| AI timeout + fail-soft + Tezgâh kredi iadesi | **Sağlam** — tek zincirde atomik iade + TTL süpürücü kanıtlı |
| AI kota iadesi (soru kotaları) | **Kasıtlı tasarım, dokümante edilmeli** — fail-safe yanıt verildiği için hak düşer; iade yok |
| Platform AI harcama tavanı | **Kısmen kör** — `recordUsage:false` çağrılar `AiTokenUsage`'a yazılmaz, tavan gerçek harcamayı eksik sayar |
| Edge + handler rate-limit | **Kapsamlı ama depoya bağımlı** — Redis/KV env yoksa her şey süreç-içi belleğe düşer |
| Prisma serverless | **Sağlam** — globalThis singleton, `max:1`, pooler `family:4`, ısınma devresi + transient retry |
| Telemetri PII | **Platform tarafı sağlam** — whitelist log + GA4 rota şablonu + rıza kapısı; **vitrin pikselleri rızayı atlar** |
| Dönüşüm çift sayımı | **Platform tarafı kontrollü** — `transaction_id` + `markPurchaseEmitted` + 1.2s dedupe; **satıcı Meta/TikTok pikseli korumasız** |

---

## 1. AI Çağrıları — Timeout, Hata Yönetimi, Kredi/Kota İadesi

### 1.1 Timeout ve deneme bütçesi (sağlam)

| Katman | Kanıt |
|---|---|
| Metin LLM varsayılanı 30 sn | `lib/kernel/ai/llm-gateway.ts` L39 (`DEFAULT_TIMEOUT_MS = 30_000`) |
| Görsel 60 sn, konuşma 120 sn | L40, L42 |
| Deneme başına `AbortController` + `setTimeout` → `controller.abort()` | L337-339, L443-445, L623-625 |
| Varsayılan deneme: metin/görsel 2, konuşma 3; 50x upstream için 2 | L43-47 |
| TTS kota (429) sonrası 10 dk cooldown | L49 (`SPEECH_QUOTA_COOLDOWN_MS`), L63-65 |
| Çağıran override'ları | Kariyer koçu 25 sn (`lib/career/coach.ts` L103, L152); Tezgâh 25 sn/`maxAttempts:1` (`lib/tezgah/engine.ts` L149-150); Reklam 45 sn (`tests/tezgah/reklam-engine.test.ts` L176) |

### 1.2 Hata yönetimi — fail-soft, fail-closed sınırı doğru yerde

- `invokeLlm` hata/timeout'ta **`null` döner**, asla throw etmez (L367-387). Çağıranlar `llm?.text` boşluğunu fail-safe yanıtla kapatır.
- Bütçe zırhı **ağdan önce** ve **fail-closed** çalışır: `assertGatewayBudgetAllows` → rate-limit / platform-cap / user-quota; port hatası `guard-unavailable` ile reddeder (`lib/kernel/ai/budget-shield.ts` L89-141). Varsayılan port üretimde Postgres: `createPrismaBudgetShieldPort()` (`llm-gateway.ts` L312).
- Model rolü canlı mühürden geçer: `assertLiveAiModelRole` (L306-308); model çözülemezse `null` (L314-317).
- Kullanım kaydı **çağrıyı bloklamaz**: `recordGatewayUsage` tüm yazım hatalarını yutar (L223-225).

### 1.3 Kredi iadesi — Tezgâh ücretli hat **atomik ve doğrulanmış**

| Adım | Kanıt |
|---|---|
| Tüketim tek transaction + idempotency tablosu | `lib/tezgah/quota.ts` L235-297 (`tezgahQuotaCommand`, unique ihlalinde geri sarım) |
| Kredi hold: `RESERVED` satırı, commandKey+requestHash çakışma sınıflandırması | `lib/tezgah/paid-lane.ts` L291-350; `lib/kernel/ai/paid-command.ts` L182-196 |
| Herhangi bir üretim hatasında iade | `lib/tezgah/engine.ts` L175-190 → `refundTezgahQuota`; aynı desen `pazaryeri/engine.ts`, `tetkik/engine.ts`, `reklam/engine.ts`, `grant/engine.ts`, `pro/studio-photo-engine.ts` |
| İade gövdesi: komut anahtarı unutulur + sayaç decrement / `releaseTezgahCredit` (RESERVED→FAILED) | `lib/tezgah/quota.ts` L1170-1218 |
| Başarıda tek commit: `settleTezgahSlot` → `commitTezgahCredit` (SETTLED) | `quota.ts` L1225-1233; `paid-lane.ts` L385+ |
| Crash güvenliği: 15 dk TTL'de eski RESERVED → FAILED süpürücü | `lib/tezgah/grant/reservation-ttl.ts` L19-50; Inngest cron `*/15` `lib/kernel/jobs/inngest.ts` L782-798; kayıt `app/api/(kernel)/jobs/register-grant-hooks.ts` L8-12 |
| Ödeme fulfill idempotent: `merchantOid` + ledger `idempotencyKey` | `paid-lane.ts` L493-544 (`fulfillTezgahProInTransaction`) |

**Verdict:** Ücretli kredi hattında "tüket → başarısızsa iade → başarıda settle" zinciri atomik, idempotent ve çökmeye karşı süpürgeli. Bu alan temiz.

### 1.4 Soru kotaları — LLM hatasında iade **yok** (ürün kararı)

Aşağıdaki akışlarda günlük soru hakkı LLM çağrısından **önce** düşer; sağlayıcı `null` döndüğünde fail-safe metin servis edilir ve hak iade edilmez:

| Akış | Tüketim | Fail-safe |
|---|---|---|
| Kariyer koçu | `app/api/career/coach/route.ts` L32-35 (`careerCoachUser` 20/gün) → `runCareerCoach` | `lib/career/coach.ts` L119-127, L168-183 (fallback dossier/reply) |
| Asistan sohbet | `lib/kernel/ai/assistant-chat.ts` L166-176 (`aiChatUser` 5/gün) | L214-221 (`source:"fail-safe"`, `ok:true`) |
| Form koçu | `lib/kernel/ai/form-coach.ts` L136-146 (`formCoachUser` 20/10dk) | L173-181 (`FAIL_SAFE_TIP`) |
| Akademi ders asistanı | `lib/academy/lesson-assistant.ts` L223-234 (üye 5/ders/30g, misafir 3/gün) | L281-289 (`ACADEMY_LESSON_ASSISTANT_FAIL`) |

Kullanıcı her durumda bir yanıt aldığı için "hizmet verildi" savunulabilir; ancak **kredi** (para) ile **soru hakkı** (kota) aynı kefeye konmamalı — Tezgâh'ta ikisi de ayrı ve kredi iadesi var, soru kotasında yok. → **P2** (aşağıda).

### 1.5 Kullanım defteri boşlukları (P1/P2)

- `AiTokenUsage` şeması `idempotencyKey String? @unique` taşır (`prisma/schema/kernel.prisma` L402-422) ve store bu anahtarla dedupe yapar (`lib/kernel/ai/prisma-usage-store.ts` L46-53). Ancak gateway **her zaman `idempotencyKey: null` yazar** (`llm-gateway.ts` L220) → dedupe yolu pratikte ölü; aynı mantıksal üretimin replay'i ayrı satır açar. → **P2**.
- `recordUsage:false` çağrılar `AiTokenUsage`'a **hiç yazılmaz** (`llm-gateway.ts` L183-191). Platform günlük tavanı yalnız bu tablodan okur (`prisma-budget-shield.ts` L54-60, `budget-shield.ts` L113-115) → bu kaynaklar tavanın dışında kalır. Public yüzeyde etkilenenler: `/api/ai/chat` (`assistant-chat.ts` L205-209), `/api/ai/form-coach` (`form-coach.ts` L164-168), `/api/tezgah/dukkan/autofill` (`lib/tezgah/dukkan/autofill.ts` L268-272), Junior misafir anlatış (`lib/junior/service.ts` L1132-1136), ayrıca outreach/dispute/arşiv motorları. → **P1** (aşağıda B-2).

---

## 2. Public Yazma Uçları & DB — Rate-Limit ve Prisma/Serverless

### 2.1 Rate-limit mimarisi (sağlam iskelet)

- Tek edge girişi `proxy.ts` (Next 16). Sıra: bakım → özel alan adı → akış dosyası kapısı → soft-404 → frozen room → hop/sürüm kapısı → **Origin guard** → **edge rate-limit** → edge API auth → rewrite/redirect (L96-403).
- `matchEdgeRateLimit` kataloğu: wallet top-up, checkout mutasyonları, LLM mutasyonları (`isLlmMutationPath` = kesin liste + `*/generate`, `http-rate-limit.ts` L184-187), finansal mutasyonlar, kurumsal mutasyonlar, `/api/auth/*`, outreach unsubscribe, admin/social/support/webhook önekleri (L222-283).
- 36 `auth="public"` rota + 5 `auth="webhook"` rota sayıldı. Public **yazma** uçlarının tamamı ya edge ya handler seviyesinde limit taşır; tek istisna B-5.
- Webhook'lar: PayTR edge'de JWT/Origin/rate-limit'i **bypass** eder (`proxy.ts` L76-83, L162-174) — bilinçli; HMAC handler'da (`lib/kernel/paytr/webhook.ts` timingSafeEqual). Diğer webhook'larda edge `socialWebhookIp`/`supportWebhookIp` (120/10dk) gövde patlamasını keser.
- IP çözümü spoof-güvenli: `resolveTrustedForwardedIp` sağdan `TRUSTED_PROXY_HOPS` kadar geri sayar; varsayılan 1 hop, CF→Vercel reçetesi 2 (`lib/kernel/security/trusted-proxy.ts` L23-36, L115-129).
- Redis portu: Upstash REST `/pipeline` `INCR`+`EXPIRE NX`; her hata fail-closed deny, yalnız unsubscribe kovası süreç-içi pencereye düşer (`redis-rate-limit-port.ts` L89-145; `rate-limit-runtime.ts` L111-113). Kısmi env de fail-closed (`rate-limit-port.ts` L41-53).

### 2.2 Prisma singleton / pooler (sağlam)

| Savunma | Kanıt |
|---|---|
| Tek client: `globalThis.__yetkinKernelDb` + `globalThis.prisma` | `lib/kernel/db.ts` L22-38, L503-547 |
| Serverless havuz: `max:1`, connect 5s, idle 4s, `maxUses:500`, `maxLifetime:60s`, `allowExitOnIdle` | L59-63, L196-213 |
| Pooler URL → `family:4` (IPv4 sabitleme) | L531 |
| Isınma: bütçe 1.5s serverless / 30s uzun süreç; circuit breaker; TIMEOUT'ta tek taze havuz + retry | L628-729, L92-97 |
| Transient retry: koptu sokette bir kez `refreshPrismaConnection` | L480-494 |
| İstek sonunda `$disconnect` yasak; yalnız havuz yenilemede | L447 yorumu, L430-466 |
| Havuz dolu fail-early (`isKernelDbPoolBusy`) | L327-360 |

Not: `lead` route'u serverless `max:1` gerçeğini yorumla belgeliyor — katalog okumasını `$transaction` içine almamanın nedeni (`app/api/lead/route.ts` L111-116). Bu bilinçli tasarım doğru.

### 2.3 Bulgular

**B-1 (P1) — Rate-limit deposu env'e bağlı; env yoksa tüm kotalar örnek başına çoğalır.**
`resolveRateLimitPort` önce `RATE_LIMIT_REDIS_REST_*`, yoksa `KV_REST_API_*` arar; ikisi de boşsa `createInMemoryRateLimitPort()` döner (`rate-limit-runtime.ts` L96-115). Bellek portu süreç-içi Map + 10k LRU (`rate-limit-port.ts` L79-130). Vercel'de N örnek = her limit fiilen N×'e çıkar; `classifyRateLimitStore`/`in-process-single-node` modu başlangıçta assert veya loglanmaz. Aynı zayıflık Bütçe Zırhı'nda da var: `processRateBuckets` süreç-içi Map (`prisma-budget-shield.ts` L18, L99-112) — `llm:*` hız kovası örnek başına sayılır; DB tarafı yalnız `AiTokenUsage` satırı olan çağrılarda işler (L105-111). **Doğrulama adımı:** prod env'de Redis/KV çiftinin dolu olduğunu operasyonel olarak kanıtlamak gerekir; kod bunu garanti edemez.

**B-2 (P1) — `recordUsage:false` LLM çağrıları platform harcama tavanını kör eder.**
`recordGatewayUsage` bayrak yoksa/`false` ise satır yazmaz (`llm-gateway.ts` L183-191); `getPlatformDailySpendMinor` yalnız `aiTokenUsage` toplamını okur (`prisma-budget-shield.ts` L54-60). Public yüzeyde `/api/ai/chat`, `/api/ai/form-coach`, `/api/tezgah/dukkan/autofill`, Junior trial tell bu kovada. `AI_PLATFORM_DAILY_CAP_MINOR` (varsayılan 500k minor, `budget-shield.ts` L5, L59-71) bu kaynakların maliyetini **hiç görmez**; tek koruma IP/aktör hız limitleri + (env yoksa B-1'e bağlı) bellek kovaları.

**B-3 (P1) — Junior misafir anlatışta bütçe-zırhı tanımlayıcısı istek başına benzersiz.**
`app/api/junior/live-tutor/route.ts` L107: `userId = session?.id ?? guest:${requestId}` — `requestId` her istekte yeni. `evaluateJuniorGuestPilotTrialTell` bunu `rateLimit.identifier` yapar (`lib/junior/service.ts` L1126-1131, limit 2/gün) ama benzersiz kimlikle kova hiç dolmaz; `recordUsage:false` ile birleşince B-2'yi de büyütür. Gerçek koruma yalnız `llmIp` 60/10dk/IP (route L95; edge L237-239). Sesli (multimodal) çağrı başına maliyet yüksek; IP başına günde yüzlerce deneme teorik olarak mümkün. Misafir için kalıcı cihaz/oturum kovası (örn. Tezgâh `guest-device` HMAC çerezi deseni) yok.

**B-4 (P1) — Satıcı vitrin pikselleri çerez onayını atlar.**
`StorefrontPixelBootstrap` satıcı ID'si varsa `gtag`/`fbq`/`ttq` scriptlerini **koşulsuz** basar (`components/commerce/storefront-pixel-bootstrap.tsx` L164-190); sayfa `pixels.enabled` + geçerli ID yeterli sayar (`app/(public)/magaza/[slug]/page.tsx` L103-114). Platform GA4'ün aksine `readClientCookieConsent` kontrolü yok — GA4 tarafı `Ga4ConsentScripts` yalnız `analytics` rızasında yükler (`components/kernel/ga4-consent-scripts.tsx` L50) ve `emitGa4Event` rıza + ölçüm kimliği ister (`funnel.ts` L121). Meta/TikTok pikselleri rızasız çalışır → KVKK/aydınlatma riski; satıcı vitrinleri `/magaza/*` herkese açık.

**B-5 (P2) — `academy/courses/[id]/exemption-preview` public yazma ucu limitsiz.**
`export const auth = "public"` (route L6); GET ve POST'ta `applyHttpRateLimit`/`consumeHttpRateLimit` yok (L12-80). Her POST kurs + sınav satırlarını DB'den okur ve CPU'da notlandırır (`lib/academy/off101-exemption.ts` L254-293); sınav oturumu/mühür **yazılmaz** (L213-214) ama anonim istek sınırsız DB+CPU üretir. GET de her seferinde HMAC oturum jetonu üretir. Düşük-orta etki; tek satırlık `applyHttpRateLimit` ile kapanır.

**B-6 (P2) — Satıcı Purchase pikseli korumasız çift sayım + link sızıntısı.**
`/magaza/[slug]?odeme=ok&siparis=<id>` her mount'ta `StorefrontPurchaseSignal` → `storefront:purchase` dispatch eder (`page.tsx` L115-120; `storefront-pixel-bootstrap.tsx` L131-162, L219-229). GA4 `transaction_id` ile tekilleşir ama **fbq `Purchase` ve ttq `CompletePayment` eventID'siz** — yenileme/geri dönüş/paylaşımda satıcı panelinde mükerrer satın alma görünür. Ayrıca sipariş `PREPARED|SHIPPED|DELIVERED` ise URL'yi bilen herkes (satıcı paneli linki, referer, ekran görüntüsü) pikseli tetikler; alıcı oturumu/cihaz bağlaması yok (`lib/commerce/storefront-pos/checkout.ts` L589-607). Platform `purchase` akışındaki `markPurchaseEmitted` (sessionStorage, `kasa-return-panel.tsx` L103-120) ve 1.2s dedupe (`funnel.ts` L32-65) burada yok.

**B-7 (P2) — `AiTokenUsage.idempotencyKey` hep null.**
Şema unique kolon hazır (`kernel.prisma` L414); store dedupe yapar (`prisma-usage-store.ts` L46-53); gateway null yazar (`llm-gateway.ts` L220). Replay/retry'da çift satır riski ve `countUserRowsSince` hız sayacının şişmesi. Maliyet zaten yeniden çağrıldığı için satır "doğru" sayılabilir; sorun defterin tekil üretim komutuna bağlanamaması.

**B-8 (P2) — Feedback serbest metni `reason` alanına loglanıyor.**
`app/api/tezgah/feedback/route.ts` L39-49: kullanıcı `note` (≤280 char) `reason`'a yazılır. `SAFE_KEYS` `reason`'ı izinli sayar (`lib/kernel/observability/log.ts` L30-48) — anahtar-bazlı whitelist değer-bazlı maskeleme yapmaz; e-posta/telefon/ad içeren not loga sızabilir. `purpose`/`action` kontrollü sözlük, `reason` serbest.

**B-9 (P2) — `academy/certificates/[hash]` public GET limitsiz.**
Hash yüksek entropili olduğundan enumeration pratik değil; yine de her istek DB okur (`route.ts` L30-57). `careerVerifyIp` deseniyle aynı ucuz kapı önerilir. Hijyen.

**B-10 (P2) — Bütçe-zırhı kimlik ayrıştırması `guest:` önekini kırar.**
`identifierFromRateKey` anahtarın **son** `:` sonrası parçasını alır (`prisma-budget-shield.ts` L27-34). `llm:<scope>:guest:<sha256>` biçiminde DB sayacı `guest:<sha256>` yerine yalnız `<sha256>` ile `aiTokenUsage.userId` sorgular → misafir DB-sayımı fiilen çalışmaz (zaten guest billing `userId:null`, L105-111 comment'iyle uyumlu); asıl etki: `guest:<requestId>` gibi istek-başına benzersiz kimliklerde (B-3, lesson-assistant route L67) `getUserDailyTokenUsage` 200k kota kontrolü hiçbir zaman dolmaz. Platform cap kayıtlı çağrılarda çalışmaya devam eder.

---

## 3. Telemetri & Log — PII/Secret Maskesi ve Çift Sayım

### 3.1 Platform analitik (sağlam)

| Savunma | Kanıt |
|---|---|
| Yapılandırılmış log anahtar whitelist'i; e-posta/token/Base64/SQL alanı yok | `lib/kernel/observability/log.ts` L3, L30-65 |
| GA4 yalnız `analytics` çerez rızası + geçerli ölçüm ID ile | `ga4-consent-scripts.tsx` L50; `funnel.ts` L121; `checkout-start.ts` L37-38 |
| Özel yollar GA4'e hiç çıkmaz: `/claim`, `/sifre-yenile`, `/auth`, aday/vize/tetkik | `ga4-privacy.ts` L36-42; `Ga4ConsentScripts` opt-out getter L34-41 |
| Sayfa yolu şablona indirgenir; UTM allowlist; güvenli referrer | `ga4-privacy.ts` L44-74; `funnel.ts` L127-136 |
| `begin_checkout` istemciden basılamaz; yalnız sunucu MP collect, PSP oturumu dönünce, 2 sn timeout, `after()` | `funnel.ts` L112; `checkout-start.ts` L27-76 |
| MP collect `ad_user_data`/`ad_personalization: DENIED`; `api_secret` env'den | `checkout-start.ts` L31-33, L46, L54 |
| `purchase` tekilleştirme: `markPurchaseEmitted` sessionStorage + GA4 `transaction_id` + 1.2s dedupe | `kasa-return-panel.tsx` L103-120; `funnel.ts` L137-146; `trackPurchase` L182-184 |
| Dönüşüm parametrelerinde `email`/`password` anahtarları atılır | `lib/kernel/sem/conversion.ts` L77-82 |
| GA4 admin raporu yalnız `isSuperAdminActor` | `lib/kernel/telemetry/ga4-data-client.ts` (admin kapısı ~L596-603) |

Register akışındaki `sem.conversion` kaydı **sunucu logEvent**'idir, GA4 değil (`app/api/(kernel)/auth/register/route.ts` L113-122) → çift sayım yok; istemci `emitSemConversion("register")` GA4 `sign_up` basar (`register-form.tsx` L135-140).

### 3.2 Bulgular

- **B-4 (P1)** ve **B-6 (P2)** yukarıda: satıcı pikselleri platform rıza/dedupe disiplininin dışında.
- **B-8 (P2)**: feedback `note` → log `reason` (PII serbest metin).
- Pozitif not: `checkout-start.ts`'te `api_secret` URL query'de gider — MP protokolünün standart biçimi; secret env'de, loglanmıyor. `client_id` yalnız `_ga` çerezinden türetilir (L18-20), ham çerez değeri gönderilmez.

---

## 4. P0 / P1 / P2 Matrisi

| # | Seviye | Bulgu | Birincil kanıt | Etki | Öneri yönü |
|---|---|---|---|---|---|
| — | **P0** | Yok | — | — | — |
| B-1 | **P1** | Rate-limit deposu env'siz → süreç-içi bellek; bütçe-zırhı hız kovası da süreç-içi | `rate-limit-runtime.ts` L96-115; `rate-limit-port.ts` L79-130; `prisma-budget-shield.ts` L18, L99-112 | Vercel çok-örnekliğinde tüm limitler N×'e çıkar; `llmIp`, `tezgahGenerateUser`, `aiChatUser`, `careerCoachUser`, `guestCheckoutIp`, `leadIp` zayıflar | Prod env'de `RATE_LIMIT_REDIS_REST_*`/`KV_REST_API_*` varlığını kanıtla; yoksa başlangıçta `classifyRateLimitStore()==="in-process-single-node"` iken `operator_attention` logla veya boot'ta fail et |
| B-2 | **P1** | `recordUsage:false` çağrılar `AiTokenUsage`'a yazılmaz → platform cap kör | `llm-gateway.ts` L183-191; `prisma-budget-shield.ts` L54-60; `budget-shield.ts` L113-115; `assistant-chat.ts` L205-209; `form-coach.ts` L164-168; `autofill.ts` L268-272; `junior/service.ts` L1132-1136 | `AI_PLATFORM_DAILY_CAP_MINOR` gerçek harcamayı eksik sayar; public LLM uçları tavan dışı | Ya bu kaynaklar için de usage satırı yaz (maliyet `estimateLlmCostMinor` ile), ya da cap hesabına providerside sayaç ekle |
| B-3 | **P1** | Junior misafir anlatış `guest:${requestId}` benzersiz kimlik → 2/gün kova hiç dolmaz; sesli multimodal maliyet | `live-tutor/route.ts` L107; `junior/service.ts` L1126-1136 | IP başına llmIp (60/10dk) kadar sesli LLM çağrısı; B-2 ile görünmez | Misafir için kalıcı cihaz kovası (Tezgâh `guest-device` HMAC deseni) veya `assistantActorId` hash'li IP kovası kullan |
| B-4 | **P1** | Vitrin pikselleri (GA4/Meta/TikTok) çerez onayını atlar | `storefront-pixel-bootstrap.tsx` L164-190; `page.tsx` L103-114; karşılaştırma `ga4-consent-scripts.tsx` L50 | Rıza yokken 3. taraf izleme; KVKK/aydınlatma riski | Bootstrap'a `readClientCookieConsent()==="analytics"` kapısı ekle (platform GA4 ile aynı sözleşme) |
| B-5 | **P2** | `exemption-preview` public POST/GET limitsiz | `exemption-preview/route.ts` L6-80 | Anonim sınırsız DB+CPU (notlandırma) | `applyHttpRateLimit` ekle (örn. `llmIp` veya yeni `examPreviewIp`) |
| B-6 | **P2** | Satıcı Purchase pikseli eventID'siz + doğrulanmış-sipariş linki herkese açık | `storefront-pixel-bootstrap.tsx` L131-162, L219-229; `page.tsx` L115-120; `checkout.ts` L589-607 | Meta/TikTok'ta mükerrer/izinsiz Purchase; satıcı ROAS bozulur | `eventID=transactionId` geçir; sessionStorage dedupe; dönüş URL'sini tek-kullanımlık imzalı yap |
| B-7 | **P2** | `AiTokenUsage.idempotencyKey` hep null → dedupe ölü | `llm-gateway.ts` L220; `kernel.prisma` L414; `prisma-usage-store.ts` L46-53 | Replay'de çift defter satırı; hız sayacı şişmesi | Çağrıya `commandKey`/`requestHash`'ten türetilmiş idempotencyKey geçir |
| B-8 | **P2** | Feedback `note` serbest metni log `reason`'a yazılır | `feedback/route.ts` L39-49; `log.ts` L30-48 | PII serbest metin loga sızabilir | `note`'u logdan çıkar veya hash/kırp + maskele; `reason`'ı enum'a indir |
| B-9 | **P2** | `academy/certificates/[hash]` public GET limitsiz | `certificates/[hash]/route.ts` L30-57 | Anonim DB okuma flood'u (düşük) | `careerVerifyIp` tipi ucuz IP kovası ekle |
| B-10 | **P2** | `identifierFromRateKey` son `:` parçasını alır; `guest:` önekli kimliklerde DB sayacı yanlış | `prisma-budget-shield.ts` L27-34, L105-111 | Misafir DB-hız sayımı fiilen ölü; istek-başına kimliklerde user kotası anlamsız | Anahtarı `llm:` ve scope'u soyup kalanını bütün identifier olarak kullan |
| — | Not | Soru kotaları LLM hatasında iade edilmez (fail-safe yanıt verilir) | `coach/route.ts` L32-35; `assistant-chat.ts` L166-176, L214-221; `form-coach.ts` L136-146, L173-181; `lesson-assistant.ts` L223-234, L281-289 | Kullanıcı hak kaybı algılayabilir; Tezgâh kredisiyle tutarsız görünüm | Ürün kararı: fail-safe'te kotayı iade et ya da "yanıt hakkı" olarak belgele |

---

## 5. Doğrulama adımları (tedavi öncesi)

1. **B-1:** Vercel env'de `RATE_LIMIT_REDIS_REST_URL/TOKEN` veya `KV_REST_API_URL/TOKEN` dolu mu? Değilse önce bu kapatılmadan diğer P1'ler "kâğıt üstünde" kalır.
2. **B-2:** `AiTokenUsage` tablosunda `source` dağılımını sorgula — `support`, `junior`, `tezgah(autofill)` satırlarının yokluğunu doğrula.
3. **B-3:** `live-tutor` guest tell için gerçek istek başına `requestId` üretimini ve `rateLimit.identifier` akışını tek istekle izle.
4. **B-4/B-6:** `/magaza/<slug>` sayfasında consent çerezi yokken Network'te `fbevents.js`/`ttq` isteği ve `Purchase` beacon'unu yakala; `odeme=ok&siparis=` URL'sini iki kez açıp Meta/TikTok event sayısını karşılaştır.
5. **B-5:** `POST /api/academy/courses/<id>/exemption-preview`'e limitsiz 429'suz istek serisi at (dev ortamında).

---

*Rapor sonu — kod değişikliği yapılmamıştır.*
