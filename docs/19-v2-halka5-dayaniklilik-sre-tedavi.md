# 19. V2 Halka 5 — Dayanıklılık / SRE Bulguları: Tedavi Raporu

**Proje:** yetkin.ai
**Aşama:** Tedavi — **İkinci Dövme / V2 Muhkemleştirme · Halka 5**
**Tarih:** 2026-12-18
**Dayanak:** `docs/18-v2-halka5-dayaniklilik-sre-tespit.md` (B-1 … B-10)
**Kapsam:** P1'lerin tamamı + düşük riskli P2 hijyenleri. Minimal, hedefli diff; dokunulmaz dosyalara (`ANAYASA.md` A katmanı, `AKADEMI_URETIM_ANAYASASI.md`, `model-roles.ts`) dokunulmadı.

---

## 0. Özet

| Bulgu | Seviye | Durum | Tedavi |
|---|---|---|---|
| B-1 Rate-limit deposu env'siz süreç-içi | P1 | ✅ | `resolveRateLimitPort` içinde prod'da tek seferlik `operator_attention` warn |
| B-2 `recordUsage:false` platform tavanı körlüğü | P1 | ✅ | 4 çağrı noktası `recordUsage:true` + misafir `userId:null` |
| B-3 Junior misafir anlatış `guest:${requestId}` | P1 | ✅ | `assistantActorId` kalıcı IP-hash kovası |
| B-4 Vitrin pikselleri çerez rızası | P1 | ✅ | `readClientCookieConsent()==="analytics"` kapısı |
| B-5 exemption-preview limitsiz | P2 | ✅ | GET+POST `applyHttpRateLimit` (yeni `academyExamPreviewIp`) |
| B-6 Purchase pikseli eventID'siz + çift sayım | P2 | ✅ | `eventID`/`event_id` + sessionStorage tekilleştirme |
| B-8 Feedback `note` → log `reason` | P2 | ✅ | Serbest metin logdan çıkarıldı, varlık işareti kaldı |
| B-9 certificates/[hash] limitsiz | P2 | ✅ | GET `applyHttpRateLimit` (yeni `academyCertificateVerifyIp`) |
| B-10 `identifierFromRateKey` `guest:` kırması | P2 | ✅ | `checkRateLimit`'e açık `identifier` alanı + ayrıştırma düzeltmesi |
| B-7 `AiTokenUsage.idempotencyKey` hep null | P2 | ⏸ | Kapsam dışı bırakıldı (aşağıda §3) |

---

## 1. Değişiklikler

### B-1 — Rate-limit deposu görünürlüğü

**Dosya:** `lib/kernel/security/rate-limit-runtime.ts`

- `logEvent` import'u eklendi (L12).
- `warnInProcessStoreOnce()` eklendi (L102-119): `NODE_ENV==="production"` iken ve `resolveRateLimitPort` süreç-içi bellek portuna düştüğünde süreç başına **bir kez** `ops.rate_limit.store_not_shared` + `action:"operator_attention"` warn logu basar. Env eksikliği artık sessiz değil.
- Çağrı `resolveRateLimitPort`'un `createInMemoryRateLimitPort()` dönüşünden hemen önce (L136).
- Not: `instrumentation.ts` L141-166'daki OPS-5 boot kontrolü zaten aynı olayı warn'luyor; bu ek katman boot'tan bağımsız çalışan süreçlerde (script'ler, job'lar) de sinyal bırakır. `RATE_LIMIT_SINGLE_NODE_ACK` onayı boot katmanında geçerli kalır.

### B-2 — `recordUsage:false` → platform tavanı defteri

Dört çağrı noktası `recordUsage:true` yapıldı; `AiTokenUsage.userId` `User.id` FK'sine bağlı olduğundan `guest:` önekli kimlikler `null` yazılır (form-coach/autofill'deki mevcut desenle aynı):

| Dosya | Satır | Değişiklik |
|---|---|---|
| `lib/kernel/ai/assistant-chat.ts` | L205-209 | `recordUsage:false→true`; `userId` guest ise `null` |
| `lib/kernel/ai/form-coach.ts` | L164-168 | `recordUsage:false→true` (`userId` null'lama zaten vardı) |
| `lib/tezgah/dukkan/autofill.ts` | L268-272 | `recordUsage:false→true` (`userId` null'lama zaten vardı) |
| `lib/junior/service.ts` (`evaluateJuniorGuestPilotTrialTell`) | L1132-1136 | `recordUsage:false→true`; `userId` guest ise `null` |

Sonuç: `/api/ai/chat`, `/api/ai/form-coach`, `/api/tezgah/dukkan/autofill`, Junior misafir anlatış artık `AiTokenUsage` satırı yazar → `getPlatformDailySpendMinor` (`prisma-budget-shield.ts` L54-60) bu harcamayı görür. Kapsam dışı kalan `recordUsage:false` noktaları: `lib/kernel/outreach/generate.ts` L286, `lib/freelancer/dispute-engine.ts` L210 (public yüzey değil; ayrı karar gerekir).

### B-3 — Junior misafir anlatış kalıcı kova

**Dosya:** `app/api/junior/live-tutor/route.ts`

- `assistantActorId` + `resolveRequestIp` import'u eklendi (L21-27).
- L111: `userId = session?.id ?? \`guest:${requestId}\`` → `assistantActorId(session?.id, resolveRequestIp(request)).userId`. Misafir artık `guest:<sha256(tuz:IP)>` kalıcı kimliği taşır; `evaluateJuniorGuestPilotTrialTell`'in 2/gün `rateLimit` kovası (`lib/junior/service.ts` L1126-1131) gerçekten dolar. `guestSubjectSalt` üretimde env'sizse rastgele süreç tuzu + `operator_attention` üretir (mevcut `assistant-guest-actor.ts` davranışı).

### B-4 — Vitrin pikselleri çerez rızası

**Dosya:** `components/commerce/storefront-pixel-bootstrap.tsx`

- `COOKIE_CONSENT_EVENT` + `readClientCookieConsent` import'u (L6-9).
- `analyticsAllowed` state + `useLayoutEffect` senkronu (L99-110) — `Ga4ConsentScripts` ile aynı sözleşme: `readClientCookieConsent()==="analytics"` ve `COOKIE_CONSENT_EVENT` dinleyicisi.
- Script basımı üç pikselde de `analyticsAllowed &&` kapısına bağlandı (L218, L232, L237).
- Üç `useEffect` (page_view/view_item, initiate-checkout, purchase) `!analyticsAllowed` iken erken döner; bağımlılık dizilerine `analyticsAllowed` eklendi. Rıza sonradan verilirse efektler yeniden kurulup olaylar akar.

### B-6 — Purchase eventID + tekilleştirme

Aynı dosyada:

- `purchaseAlreadyEmitted(transactionId)` (L64-85): `sessionStorage["yetkin:storefront-purchase:<transactionId>"]` ile sipariş başına tek geçiş; `transactionId` yoksa veya storage erişilemezse tekilleştirme atlanır (fail-open).
- `onPurchase` başında dedupe kontrolü (L184-186).
- Meta: `trackMeta(event, params, eventId?)` → `fbq("track", event, params, { eventID })` (L42-51); Purchase çağrısı `transactionId` geçirir (L206).
- TikTok: `CompletePayment` payload'ına `event_id: transactionId` eklendi (L209).
- GA4 zaten `transaction_id` taşıyordu; davranış değişmedi.

### B-5 / B-9 — Public okuma uçlarına rate-limit

**`lib/kernel/security/http-rate-limit.ts`** — iki yeni kova (L45-48):
- `academyExamPreviewIp`: 30/10dk IP (notlandırma CPU+DB).
- `academyCertificateVerifyIp`: 60/10dk IP (`careerVerifyIp` deseni).

**`app/api/academy/courses/[id]/exemption-preview/route.ts`** — GET (L22-25) ve POST (L57-60) başına `applyHttpRateLimit` + `rateLimitedJsonResponse`.

**`app/api/academy/certificates/[hash]/route.ts`** — GET başına aynı kapı (L41-44).

### B-8 — Feedback serbest metni

**Dosya:** `app/api/tezgah/feedback/route.ts` L47 — `reason: parsed.data.note || undefined` → `reason: parsed.data.note ? "note_present" : undefined`. `reason` kontrollü sözlükte kalır; kullanıcı metni loga yazılmaz.

### B-10 — Bütçe-zırhı kimlik ayrıştırması

| Dosya | Satır | Değişiklik |
|---|---|---|
| `lib/kernel/ai/budget-shield.ts` | L41-47, L99-106 | `checkRateLimit` girdi tipine `identifier?: string` eklendi; `assertGatewayBudgetAllows` çözülen kimliği açık geçirir |
| `lib/kernel/ai/prisma-budget-shield.ts` | L27-43, L108-114 | `checkRateLimit` önce açık `identifier`'ı kullanır; `identifierFromRateKey` yedek yolu `llm:` + scope'u (ilk `:`'e kadar) soyup kalanı bütün identifier olarak korur — `guest:<sha256>` öneki kırılmaz |

Neden açık alan: scope'un kendisi `:` içerebiliyor (`studio:image`, test L82); `llm:<scope>:<identifier>` anahtarından sınır belirsizdir. Üretim çağrısı her zaman `assertGatewayBudgetAllows` üzerinden geçtiği için ayrıştırma yedek yola düşmez; fonksiyon yine de raporun önerdiği yönde düzeltildi.

---

## 2. Kapı sonuçları

| Kapı | Komut | Sonuç |
|---|---|---|
| Tip | `npx tsc --noEmit` | ✅ temiz (exit 0) |
| Test | `npx vitest run` | 485/487 dosya, 3120/3123 test geçti; **3 başarısız** — aşağıda |
| Rota→auth haritası | `npm run verify:api-auth -- --check` | ✅ OK — 224 route |
| Sınır | `npm run verify:boundaries` | ✅ OK |

### Vitest'teki 3 başarısızlık — değişiklikle ilgisiz, tarih-bağımlı

- `tests/kernel/b2b-outbound.test.ts` › "1507 eşlemesi 25 Kasım 2026 atfını taşır…" → `listedEligible` false.
- `tests/yetkinhibe-core/grant-catalog-nov2026.test.ts` › 2 test → `tubitak-1507-2026-2` eligible listesi boş.

Bunlar TUBITAK 1507 hibe penceresi (bitiş 25 Kasım 2026) ile ilgili; bugün 2026-12-18 olduğundan pencere kapanmış ve beklenti tarih-geçmişe takılıyor. Bu turda dokunulan hiçbir dosyayla (`grant`, `yetkinhibe`, `b2b`) ilgisi yok; tedavi öncesi de aynı şekilde kırmızı olmaları beklenir.

---

## 3. Kapsam dışı / kalan notlar

- **B-7** (`AiTokenUsage.idempotencyKey` hep `null`): dedupe yolu ölü ama maliyet zaten çağrı başına yeniden yazılıyor; `commandKey`/`requestHash`'ten idempotency türetme ayrı bir kontrat kararı gerektirir — bu turun minimal diff kapsamına alınmadı.
- **`recordUsage:false` kalan noktalar:** `lib/kernel/outreach/generate.ts`, `lib/freelancer/dispute-engine.ts` — public LLM yüzeyi değiller; platform tavanına dahil edilmeleri ürün/maliyet kararı ister.
- **B-1 operasyon adımı:** Kod artık prod'da env eksikliğini `operator_attention` ile işaretliyor; asıl kapatma `RATE_LIMIT_REDIS_REST_*` veya `KV_REST_API_*` çiftinin prod env'de dolu olduğunun doğrulanmasıdır (rapor §5.1).
- **B-6 artığı:** Dönüş URL'sinin (`?odeme=ok&siparis=`) tek-kullanımlık imzalı hâle getirilmesi ayrı sertleştirme adımı; bu turda piksel tarafındaki eventID + sessionStorage dedupe kapatıldı.
- **Soru kotaları iade politikası** (tespit raporu "Not" satırı): ürün kararı bekliyor, dokunulmadı.

---

*Rapor sonu.*
