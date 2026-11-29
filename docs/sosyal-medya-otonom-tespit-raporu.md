# SOSYAL MEDYA MASASI (`/admin/social`) — OTONOM PAYLAŞIM VE YORUM TASLAĞI TESPİT RAPORU

**Denetim türü:** Kanıta dayalı statik tespit + doğrulama komutları (kod değişikliği **yok**)
**Kapsam:** `/admin/social` yüzeyi, `/api/admin/social{,/publish,/reply}`, `lib/kernel/admin/social-*`, `components/kernel/admin-social-desk.tsx`, `prisma/schema/social.prisma` + göç, `lib/kernel/{jobs,security,ai}` bağları, `.env.example`, `.env.local` (yalnız anahtar **varlığı**)
**Kural:** Bu denetimde hiçbir kaynak kod, şema veya göç değiştirilmedi. Yalnız okuma + `tsc` + `vitest` + `verify:api-auth` çalıştırıldı.
**Tarih:** 2026-11-28
**Sonuç:** **38 / 100** — *Elle onaylı yayın kısmen çalışıyor; "otonom paylaşım" ve "otonom yorum" bugün kodda yok.*

---

## 0. Yönetici Özeti

Masa, `commit 9b21deda feat(admin): sosyal medya yayin ve etkilesim masasi` ile **tek seferlik, insan onaylı yayın** olarak yazılmış ve o günden beri dokunulmamış. İç mantığı (dürüstlük kapısı, jeton maskeleme, kimliksiz 201'i "yayınlandı" saymama) sektör ortalamasının **üzerinde**. Buna karşılık ürün adındaki iki kelime — **otonom** ve **zamanlanmış** — kodda hiç karşılık bulmuyor:

1. **Zamanlanmış/otonom iş yok.** `kernelInngestFunctions` listesinde (`lib/kernel/jobs/inngest.ts:834-859`) sosyal fonksiyon yok; `vercel.json` cron'ları yalnız PayTR ve lisans sapması. `social_post_queue_items` tablosunda `scheduled_at`, `attempts`, `next_retry_at` kolonu **yok** (`prisma/schema/social.prisma:26-46`). Yani "kuyruk" bir yayın takvimi değil, **elle basılan düğmelerin defteri**.
2. **Otonom yorum yok.** Gelen yorum/DM'i platformdan **çeken** hiçbir kod yok (webhook, poller, `X_BEARER_TOKEN` okuyucusu). `/api/admin/social/reply` yalnız **yapıştırılan metni** işler (`app/api/(kernel)/admin/social/reply/route.ts:13-33`). `X_BEARER_TOKEN` yalnız "okuma içindir" cümlesinde geçiyor (`lib/kernel/admin/social-desk.ts:433`) — hiçbir okuma çağrısı yapılmıyor.
3. **Instagram pratikte her zaman başarısız.** Kap (container) hazırlık yoklaması üç turu **araya bekleme koymadan** atıyor (`lib/kernel/admin/social-publish.ts:422-451`); üstelik `imageUrl` üretilmediği için Instagram taslağı `Görsel URL ister` ile duruyor — `imagePrompt` alanı var ama `generateImage` hattına **hiç bağlanmamış**.
4. **Çift yayın koruması yok.** `publishSocialQueueItem` önce satırı okur, sonra `status` koşulu olmadan günceller (`lib/kernel/admin/social-write.ts:62-95`). İki sekme / iki tık aynı taslağı **iki kez** yayınlar; idempotency anahtarı yok.
5. **TÜBİTAK CTA'sı giriş duvarına düşüyor.** `TUBITAK_1507` hedefi `https://yetkin.ai/tezgah?tool=grant` (`lib/kernel/admin/social-desk.ts:29`); `/tezgah` bu sorguyu **308 ile `/panel/hibe?sekme=proje`'ye** yollar (`lib/tezgah/catalog.ts:729-739`) ve `/panel/hibe` korumalı yoldur (`lib/kernel/security/edge-guard.ts:61`). Soğuk LinkedIn tıklaması **giriş ekranında** biter.
6. **Jeton ömrü yönetilmiyor.** Hiçbir yerde `expires_at`, `refresh_token`, yenileme çağrısı veya süre uyarısı yok. Bağlantı kartı yalnız **varlık** denetler (`lib/kernel/admin/social-env.ts:90-113`), bu yüzden süresi dolmuş bir jeton bile **"Bağlı"** basar.

Bunların hiçbiri "kötü kod" değil; **halkası kapatılmamış ürün** sorunudur. §6'daki T0–T4 planı, mevcut dürüstlük kapısını bozmadan sistemi gerçekten otonom hâle getirir.

---

## 1. Kapsam, Yöntem ve Kanıt

### 1.1 Çalıştırılan doğrulamalar

| Komut | Sonuç | Not |
|---|---|---|
| `npx tsc --noEmit` | **PASS** (exit 0) | Tip temiz |
| `npx vitest run` | **PASS** — 427 dosya / **2565 test** | Depo geneli yeşil |
| `npx vitest run tests/kernel/social-desk.test.ts` | **PASS** — 12 test | Sosyal masanın **tüm** kapsamı bu dosyada |
| `npm run verify:api-auth -- --check` | **PASS** — `183 route. {session:112, public:29, closed:11, cron:2, admin:21, webhook:8}` | Rota→auth haritası sapmasız |

### 1.2 Okunan kaynak (kanıt ekseni)

`lib/kernel/admin/social-desk.ts` · `social-env.ts` · `social-load.ts` · `social-write.ts` · `social-publish.ts` · `social-generate.ts` · `app/api/(kernel)/admin/social{,/publish,/reply}/route.ts` · `app/(kernel)/admin/social/page.tsx` · `components/kernel/admin-social-desk.tsx` · `prisma/schema/social.prisma` · `prisma/migrations/20261115224500_social_post_queue/migration.sql` · `lib/kernel/jobs/inngest.ts` · `vercel.json` · `lib/kernel/security/{route-auth-map,rls-policy-registry,edge-api-auth,edge-guard,http-rate-limit}.ts` · `lib/kernel/http/{json,web-only-write-routes,v1-response-guard}.ts` · `lib/kernel/ai/{llm-gateway,budget-shield,prisma-budget-shield,product-models,model-roles}.ts` · `lib/tezgah/catalog.ts` · `.env.example` · `.env.local` (yalnız anahtar adı/uzunluk) · `tests/kernel/social-desk.test.ts`

### 1.3 Sınırlar (dürüstlük notu)

- **Canlı platform çağrısı yapılmadı.** LinkedIn/X/Meta uçlarına istek atılmadı; jeton geçerliliği ve API sürüm ömrü *iddia edilmedi*, **risk olarak** işaretlendi.
- `.env.local` yalnız **anahtar varlığı ve uzunluğu** okundu; hiçbir değer rapora yazılmadı (§8).
- `yetkin_muze/` ve `archived/` davranış referansı alınmadı (`.cursorrules` §1).

---

## 2. Mimari ve Bileşen Envanteri

### 2.1 Uçtan uca akış (bugünkü hâli)

```mermaid
flowchart TD
  A["/admin/social<br/>RSC · resolveSuperAdminAccess"] -->|"loadSocialBoard"| B["social_post_queue_items<br/>take: 40"]
  A --> C["socialConnectionCards<br/>env VARLIĞI denetimi"]
  A --> D["AdminSocialDesk<br/>(client)"]

  D -->|"POST /api/admin/social<br/>{module}"| E["generateSocialPackage"]
  E -->|"GEMINI_API_KEY var"| F["invokeLlm LITE_STREAM"]
  E -->|"yok / kural dışı"| G["composeBrandPackage<br/>(5 modül × 4 platform)"]
  F --> H["acceptModelSocialPack"]
  H -->|"ret"| G
  E --> I["createSocialDrafts<br/>4 satır DRAFT"]
  G --> I

  D -->|"PATCH /api/admin/social"| J["validateSocialEdit → saveSocialDraft"]
  D -->|"POST /api/admin/social/publish"| K["publishSocialQueueItem"]
  K --> L["publishSocialDraft"]
  L --> M["LinkedIn /rest/posts"]
  L --> N["X /2/tweets (OAuth 1.0a)"]
  L --> O["Meta Graph /feed"]
  L --> P["Meta Graph /media → /media_publish"]
  K --> Q["status PUBLISHED / FAILED"]

  D -->|"POST /api/admin/social/reply<br/>{inbound, module}"| R["generateSocialReply"]
  R --> S["taslak metin — KENDİLİĞİNDEN GİTMEZ"]

  T["Zamanlanmış iş"] -.->|"YOK"| K
  U["Gelen yorum / DM"] -.->|"YOK"| R
```

**Kesikli iki ok raporun ana bulgusudur:** otonom tetikleyici ve gelen akış **yoktur**.

### 2.2 Dosya ve sorumluluk envanteri

| Katman | Dosya | Satır | Sorumluluk | Durum |
|---|---|---|---|---|
| Saf kural | `lib/kernel/admin/social-desk.ts` | 521 | 5 modül, 4 platform, dürüstlük regex'i, karakter limitleri, marka şablonu, model çıktısı kabulü, yorum şablonu, bağlantı kartı, düzenleme doğrulaması | **Sağlam** — yan etkisiz, jeton okumaz |
| Env | `lib/kernel/admin/social-env.ts` | 172 | 16 anahtar adı, `.env.local` + `yetkin_muze/.env.local` birleştirme, `SocialKeyReport`, `SocialCredentials` | Kısmen sağlam — §3.2/B-06 |
| Okuma | `lib/kernel/admin/social-load.ts` | 55 | Super Admin kapısı + son 40 satır | **Sessiz yutma** var |
| Yazma | `lib/kernel/admin/social-write.ts` | 151 | 4 satır ekleme, düzenleme, yayın + durum geçişi | **Yarış koruması yok** |
| Yayın | `lib/kernel/admin/social-publish.ts` | 531 | LinkedIn REST, X OAuth1+flood, Meta FB/IG, Graph sayfa çözümü, jeton maskeleme | IG'de **beklemesiz** yoklama |
| Üretim | `lib/kernel/admin/social-generate.ts` | 141 | Gemini (şablon yedeğiyle), yorum taslağı | Not metni **yanıltıcı** |
| Rota | `app/api/(kernel)/admin/social/route.ts` | 60 | `GET` tahta, `POST` paket, `PATCH` düzenleme | `forbidden` dalı **ölü** |
| Rota | `.../social/publish/route.ts` | 32 | Tek satır yayın | Onay/dry-run yok |
| Rota | `.../social/reply/route.ts` | 34 | Yorum taslağı | Girdi **yapıştırma** |
| Yüzey | `app/(kernel)/admin/social/page.tsx` | 45 | `noindex`, oturum/kapı dalları | Sağlam |
| UI | `components/kernel/admin-social-desk.tsx` | 315 | 4 bağlantı kartı, paket üretimi, kuyruk satırları, yorum kutusu | §3.3 |
| Şema | `prisma/schema/social.prisma` | 46 | 1 model, 3 enum | Zamanlama kolonu **yok** |
| Göç | `prisma/migrations/20261115224500_social_post_queue/migration.sql` | 66 | Tablo + 3 CHECK + FORCE RLS + `rls_deny_unscoped` | Sağlam |
| Test | `tests/kernel/social-desk.test.ts` | 312 | Saf kural + sahte `fetch` + sicil | Yazma/rota **yok** |
| Kopya | `lib/copy/sen-voice/admin.ts` | 365-401 | `social` bloğu | §3.3/D-04 |

### 2.3 Veritabanı modeli

```26:46:prisma/schema/social.prisma
model SocialPostQueueItem {
  id             String           @id @default(cuid())
  module         SocialModule
  platform       SocialPlatform
  title          String           @db.VarChar(180)
  body           String           @db.Text
  imageUrl       String?          @map("image_url") @db.VarChar(500)
  imagePrompt    String           @default("") @map("image_prompt") @db.VarChar(500)
  targetUrl      String           @map("target_url") @db.VarChar(300)
  status         SocialPostStatus @default(DRAFT)
  externalPostId String?          @map("external_post_id") @db.VarChar(200)
  lastError      String           @default("") @map("last_error") @db.VarChar(500)
  actorUserId    String           @map("actor_user_id")
  publishedAt    DateTime?        @map("published_at")
  createdAt      DateTime         @default(now()) @map("created_at")
  updatedAt      DateTime         @updatedAt @map("updated_at")

  @@index([status, createdAt])
  @@index([createdAt])
  @@map("social_post_queue_items")
}
```

**Göç mühürleri** (`migration.sql:36-63`) — sağlam ve bilinçli:

- `actor_user_id` UUID CHECK (Supabase kimlik biçimi)
- `target_url ~ '^https://yetkin\.ai($|[/?].*)'` (alan adı kilidi)
- `image_url IS NULL OR ~ '^https://'`
- `ENABLE` + **`FORCE ROW LEVEL SECURITY`** + `rls_deny_unscoped … USING (false)`; **yazma politikası üretilmemiş** (PostgREST'e kapalı, Prisma BYPASSRLS yazar — depo konvansiyonu, `docs/KURUMSAL_TESPIT_RAPORU.md:296` ile aynı okuma).

**Yokluk envanteri (otonomi için kritik):** `scheduled_at`, `attempts`, `next_retry_at`, `platform_account_id`, `external_url`, `metrics`, `PUBLISHING` durumu, `(module, platform, createdAt)` tekilliği.

### 2.4 Ortam değişkenleri

`.env.example:156-176` ile `social-env.ts:12-29` **birebir** uyuşuyor (16 anahtar). `lib/kernel/env.ts:29-44` hepsini `optional` olarak tanımlıyor — fail-closed davranış env şemasından değil, yayıncıdan geliyor.

| Anahtar | Yayında kullanılıyor mu? | Not |
|---|---|---|
| `LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_ORGANIZATION_ID` | **Evet** | LinkedIn organik yayın |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | **Hayır** | Yalnız karta "jeton değildir" ipucu basar (`social-desk.ts:428-430`) — OAuth akışı yok → **ölü anahtar** |
| `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET` | **Evet** | OAuth 1.0a imza |
| `X_BEARER_TOKEN` | **Hayır** | Yalnız uyarı metni (`social-desk.ts:433`) → okuma/poller yok |
| `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`, `META_INSTAGRAM_USER_ID`, `META_APP_SECRET` | **Evet** | FB `/feed`, IG `/media` |
| `META_ADS_ACCESS_TOKEN` | **Kısmen** | Sayfa jetonu yoksa `/me/accounts` fallback'i |
| `META_ADS_ACCOUNT_ID`, `META_ADS_APP_ID` | **Hayır** | Hiçbir kod okumuyor → **ölü anahtar** |
| `GEMINI_API_KEY` | **Evet** | Paket/yorum üretimi; **şablon yedeği** var |

`.env.local` envanteri (**değer yok, yalnız uzunluk**) — bugünkü gerçek yayın kapasitesi:

```
LINKEDIN_ACCESS_TOKEN len=350      LINKEDIN_ORGANIZATION_ID len=9
X_API_KEY len=25                   X_API_SECRET len=50
X_ACCESS_TOKEN len=91              X_ACCESS_TOKEN_SECRET len=91
META_APP_ID len=16                 META_PAGE_ID len=15
META_PAGE_ACCESS_TOKEN len=201     META_INSTAGRAM_USER_ID len=15
GEMINI_API_KEY len=53
ABSENT: LINKEDIN_CLIENT_ID  META_APP_SECRET  META_ADS_ACCESS_TOKEN
```

İki somut sonuç:
- **`META_APP_SECRET` yok** → `appsecret_proof` **sessizce** atlanıyor (`social-publish.ts:236-241,375-377`), oysa Meta bunu şiddetle önerir.
- **`META_INSTAGRAM_USER_ID` 15 hane**; Instagram Business hesap kimlikleri tipik olarak 17 hanedir (`17841…`). Doğrulanması gereken uyumsuzluk (§3.1/B-03).

### 2.5 Dış platform entegrasyonu

| Platform | Uç | Kimlik | Zaman aşımı | 429/`Retry-After` | Yenileme | Kimlik kanıtı |
|---|---|---|---|---|---|---|
| LinkedIn | `POST https://api.linkedin.com/rest/posts` | Bearer + `LinkedIn-Version: 202411` | 15 s | **Yok** | **Yok** | `x-restli-id` veya gövde `id` zorunlu |
| X | `POST https://api.twitter.com/2/tweets` | OAuth 1.0a HMAC-SHA1 | 15 s | **Yok** | **Yok** | `data.id` zorunlu |
| Facebook | `POST {GRAPH}/{pageId}/feed` | Sayfa jetonu (+`appsecret_proof`) | 15 s | **Yok** | **Yok** | `id` zorunlu |
| Instagram | `POST /media` → `GET /{id}?fields=status_code` → `POST /media_publish` | Sayfa jetonu | 15 s | **Yok** | **Yok** | `creation_id` + `FINISHED` + yayın `id` |

`GRAPH = https://graph.facebook.com/v21.0` (`social-publish.ts:6`), `LinkedIn-Version` **koda gömülü** (`:134`) — env'den okunmuyor.

**İyi olan (korunacak):** her platformda "kimlik dönmezse yayınlandı sayılmaz" kuralı; `scrub()` jetonları hem düz hem URL-kodlu biçimde `[gizli]` yapar (`:519-528`); anahtar yoksa **ağa hiç çıkılmaz** (`attempted:false`).

### 2.6 Yetki ve kenar kapıları

| Kapı | Kanıt | Değerlendirme |
|---|---|---|
| Rota sicili | `route-auth-map.ts:45-47` → üçü de `admin` | ✅ |
| Kenar | `edge-api-auth.ts:192-202` — JWT + `isSuperAdminActor` | ✅ |
| Handler | `requireSuperAdmin` üç rotada da (`route.ts:18`, `publish/route.ts:13`, `reply/route.ts:14`) | ✅ çift kapı |
| Sayfa | `/admin/social` → `isAdminShelterPath` (`edge-guard.ts:70-74`) → korumalı | ✅ |
| CSRF | `decideWebOriginGuard` çerezli yazmalarda Origin/Sec-Fetch-Site fail-closed (`proxy.ts:287-297`) | ✅ |
| Sicil | `WEB_ONLY_WRITE_ROUTES` üç satır (`web-only-write-routes.ts:183-205`) | ✅ |
| RLS | FORCE + `USING(false)`, yazma politikası yok | ✅ (Prisma BYPASSRLS — depo standardı) |
| Hız tavanı | `matchEdgeRateLimit` yalnız `/api/admin/funnel` ve `/api/admin/ai-models` (`http-rate-limit.ts:215-217`) | ⚠️ **sosyal rotalar tabloda yok** |

**Sonuç:** Bu denetimde **yetki açığı bulunmadı**. Aşağıdaki tüm bulgular yetki dışındaki katmanlardadır.

---

## 3. Bulgular

Önem: **B** = blocker (otonomiyi veya yayını engeller) · **Y** = yüksek · **O** = orta · **D** = düşük.

### 3.1 Blocker

#### B-01 · Zamanlanmış/otonom paylaşım işi yok — "otonom" adı kodda karşılıksız

- **Kanıt:** `lib/kernel/jobs/inngest.ts:834-859` — `kernelInngestFunctions` 22 fonksiyon sayar, **hiçbiri sosyal değil**. `vercel.json` cron'ları yalnız `/api/cron/paytr-reconcile` ve `/api/cron/license-gap`. `prisma/schema/social.prisma:26-46` — `scheduled_at` yok. `rg "social" lib/kernel/jobs` → **0 eşleşme**.
- **Etki:** Taslak kuyruğu bir yayın takvimi değil; her paylaşım için bir insanın masayı açıp düğmeye basması gerekir. Ürün iddiası ("otonom paylaşım") bugün **karşılanmıyor**.
- **Karşılaştırma:** Aynı depoda otonom outreach `outreach_settings.is_enabled` şalteri + 09:00 cron'u + `dailyLimit` ile **doğru** kurulmuş (`inngest.ts:735-833`). Sosyal masada şalter, cron ve tavan **üçü de yok**.
- **Öneri:** §6/T1.

#### B-02 · Gelen yorum/DM akışı yok — "yorum taslağı" yalnız yapıştırma

- **Kanıt:** `app/api/(kernel)/admin/social/reply/route.ts:13-19` — gövdede `inbound` **string** zorunlu; başka girdi yolu yok. `X_BEARER_TOKEN` hiçbir okuma çağrısında kullanılmıyor (`social-desk.ts:433` yalnız metin). Meta `/{page}/conversations`, `/{ig-user}/media/comments` çağrısı **yok**. Webhook rotası yok (`web-only-write-routes.ts` içinde sosyal webhook satırı yok).
- **Etki:** Yorum yanıtı tamamen insan eliyle; ölçeklenmez ve "otonom yorum" iddiası boştur.
- **Not:** `detectReplyModule` (`social-desk.ts:363-384`) hazır ve doğru çalışıyor — eksik olan **girdi hattı**, kural değil.

#### B-03 · Instagram yayını iki ayrı nedenle pratikte imkânsız

1. **Kap yoklaması beklemesiz.** `containerReady` üç turu döngüde **hiç `await` gecikmesi olmadan** atıyor:

```422:451:lib/kernel/admin/social-publish.ts
async function containerReady(
  creationId: string,
  token: string,
  appSecret: string | null,
  fetchImpl: SocialFetch,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const proof = appSecret ? `&appsecret_proof=${appSecretProof(appSecret, token)}` : "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetchImpl(
      `${GRAPH}/${encodeURIComponent(creationId)}?fields=status_code${proof}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      },
    );
    const raw = await response.text();
    if (!response.ok) {
      return { ok: false, reason: `Instagram kap durumu ${response.status}: ${scrub(raw, [token])}` };
    }
    const status = readStatusCode(raw);
    if (status === "FINISHED" || status === "PUBLISHED") {
      return { ok: true };
    }
    if (status === "ERROR" || status === "EXPIRED") {
      return { ok: false, reason: `Instagram kabı ${status}. Yayınlandı sayılmaz.` };
    }
  }
  return { ok: false, reason: "Instagram kabı hazır değil. Yayınlandı sayılmaz." };
}
```

Instagram medya kabı normalde saniyeler-mertebesinde hazırlanır; üç **ardışık** istek `IN_PROGRESS` görüp `Instagram kabı hazır değil` hatasına düşer. Bu, kodun kendi kendini sabote ettiği tek yerdir.

2. **Görsel üretim hattı bağlanmamış.** `imagePrompt` alanı üretiliyor ve DB'ye yazılıyor, ama `generateImage` (`lib/kernel/ai/llm-gateway.ts:404`, rol `IMAGE_GEN`) sosyal masada **hiç çağrılmıyor** (`rg "generateImage" lib/kernel/admin` → 0). Instagram taslağı bu yüzden `imageUrl` boş kalır ve `social-write.ts:96-104` onu `DRAFT`'ta bırakır.
- **Ek risk:** `META_INSTAGRAM_USER_ID` 15 hane (§2.4). Sayfa jetonu varsa `resolveMetaPage` bu kimliği **doğrulamadan** kullanır (`social-publish.ts:352-361`); yanlış kimlik 400 verir.

#### B-04 · Çift yayın koruması yok (yarış + idempotency)

```62:79:lib/kernel/admin/social-write.ts
export async function publishSocialQueueItem(edit: SocialEdit): Promise<{
  published: boolean;
  status: SocialPostStatus;
  reason: string;
  externalPostId: string | null;
}> {
  const prisma = getPrisma();
  const row = await prisma.socialPostQueueItem.findUnique({ where: { id: edit.id } });
  if (!row) {
    throw new NotFoundError("Taslak yok.");
  }
  if (row.status === "PUBLISHED") {
    throw new ConflictError("Bu satır zaten yayında.");
  }
```

- **Kanıt:** Durum denetimi **okuma** anında; `update` çağrılarında (`:79`, `:121`, `:136`) `status` koşulu **yok**. `PUBLISHING` gibi ara durum yok, `Idempotency-Key` başlığı okunmuyor, tabloda tekil kısıt yok.
- **Etki:** İki sekme / iki tık / ağ yeniden denemesi **aynı gönderiyi iki kez** yayınlar. Geri alma yolu olmadığı için bu, canlıda geri dönüşü olmayan bir hatadır.

#### B-05 · `TUBITAK_1507` CTA'sı giriş duvarına düşüyor

- **Zincir:** `SOCIAL_MODULE_LINKS.TUBITAK_1507 = "https://yetkin.ai/tezgah?tool=grant"` (`social-desk.ts:29`) → `/tezgah` sayfası `tezgahRelocatedOsHref("grant")` ile **308** `/panel/hibe?sekme=proje`'ye yollar (`lib/tezgah/catalog.ts:729-739`) → `/panel/hibe` `PROTECTED_KERNEL_PATHS` içinde (`edge-guard.ts:61`) → oturumsuz ziyaretçi `auth-307` ile `/login`'e düşer (`edge-guard.ts:334-340`).
- **Etki:** LinkedIn'den gelen soğuk bir KOBİ, hibe içeriğinin tamamında **giriş ekranı** görür. Yayının dönüşüm değeri sıfırlanır. Diğer dört modül kamuya açık (`/tezgah`, `/e-ticaret`, `/career`) — yalnız bu bir tanesi kırık.
- **Not:** Bu, `tests/kernel/social-desk.test.ts` içinde **yakalanmamış**, çünkü testler yalnız `body.includes(targetUrl)` denetliyor (`:76`); hedefin **açık** olduğunu denetlemiyor.

#### B-06 · Jeton ömrü, yenileme ve sağlık yoklaması yok

- **Kanıt:** `rg "expires_at|refresh_token|refreshToken|renew" lib/kernel/admin` → **0**. `socialConnectionCards` yalnız `missing.length === 0` ile "Bağlı" basar (`social-desk.ts:490-505`, `social-env.ts:90-113`). Hiçbir yerde `GET /me`, `GET /2/users/me`, `GET /{page}?fields=id` **doğrulama** çağrısı yok.
- **Etki:** Süresi dolmuş LinkedIn/X/Meta jetonu masada **yeşil** görünür; ilk gerçek yayında kırmızı hata alınır. Otonom bir sistemde bu, gece yarısı sessiz kesinti demektir.
- **Ek:** `.system_docs/ops/` altında sosyal masa runbook'u yok (`rg -i "sosyal" .system_docs` → 0). Jeton rotasyonu **belgelenmemiş**.

#### B-07 · X kısmi yayın "FAILED" olarak işaretleniyor — canlıda yetim tweet bırakıyor

```205:225:lib/kernel/admin/social-publish.ts
    if (!response.ok) {
      const reason = `X ${response.status}: ${scrub(raw || "Platform hata ayrıntısı vermedi.", secrets)}`;
      return {
        ok: false,
        attempted: true,
        reason: ids.length > 0 ? `X kısmi yayın (${ids.join(", ")}). ${reason}` : reason,
        externalPostId: ids[0] ?? null,
      };
    }
    const id = readDataId(raw);
    if (!id) {
      return {
        ok: false,
        attempted: true,
        reason: "X kimlik döndürmedi. Yayınlandı sayılmaz.",
        externalPostId: ids[0] ?? null,
      };
    }
    ids.push(id);
    previous = id;
  }
  return { ok: true, attempted: true, reason: "", externalPostId: ids.join(",").slice(0, 200) };
}
```

- **Etki:** 3 tweet'lik flood'un 1.'si gittikten sonra 2. hata alırsa durum `FAILED` olur (`social-write.ts:120`). Ekranda "Yayınlanamadı" yazar ama **tweet canlıdadır**. Operatör "tekrar dene" derse ilk tweet **ikinci kez** gider. `publishSocialQueueItem` ayrıca `publishedAt` yazmaz → kısmi yayın kaydı hiç oluşmaz.
- **Ek:** `externalPostId` `VarChar(200)` ve `ids.join(",").slice(0,200)` — çok tweet'li flood'da kimlik **ortadan kesilir** (`social-publish.ts:225`).

#### B-08 · LinkedIn API sürümü koda gömülü ve eskimiş

- **Kanıt:** `"LinkedIn-Version": "202411"` (`social-publish.ts:134`), env'den okunmuyor, kopyası yok.
- **Etki:** LinkedIn sürümleri ~1 yıl desteklenir; bugün (2026-11) `202411` destek penceresinin dışındadır. Yayın `426 Upgrade Required` benzeri bir hataya düşecekse bu **tüm LinkedIn hattını** keser. Doğrulanması için canlı tek bir `GET /rest/organizationalEntityAcls` çağrısı gerekir (§6/T0-3).

### 3.2 Yüksek

| ID | Bulgu | Kanıt | Etki |
|---|---|---|---|
| **Y-01** | **Sessiz yutulan hata (okuma).** `catch` tüm nedeni yutar, günlük satırı yazmaz | `social-load.ts:53-55` | DB kesintisi ile şema hatası ekranda aynı: "Kuyruk okunamadı". Kök neden imkânsız izlenir |
| **Y-02** | **Yanıltıcı yedek notu.** Ağ hatası/timeout/kota da "yanıt marka kuralına uymadı" olarak raporlanır | `social-generate.ts:68-77`, `:123-132` | Operatör yanlış yeri kurcalar; gerçek neden (429, timeout, jeton) saklanır |
| **Y-03** | **Yayın öncesi onay yok.** "Onayla ve Yayınla" tek tıkla canlıya gider; `confirm` kopyası katalogda var ama masada kullanılmıyor | `admin-social-desk.tsx:290-311`; `admin.ts:403-415` | Geri alınamaz eylem için yanlış tık maliyeti yüksek |
| **Y-04** | **Hata/uyarı yanlış kartta.** `DraftRow` hatası `setError` ile **paket üretimi kartında** basılır; satırın yanında değil | `admin-social-desk.tsx:123-124`, `:286`, `:302` | Operatör hangi satırın düştüğünü göremez |
| **Y-05** | **Modül senkronu kayboluyor.** Sunucu `module` döner (`reply/route.ts:29`), istemci **atar**; `resolveReplyModule` kullanıcı seçimini sessizce ezer | `admin-social-desk.tsx:185-189`; `social-desk.ts:386-388` | Kullanıcı TÜBİTAK seçer, Ticaret taslağı alır ve bunu **bilmez** |
| **Y-06** | **Denetim satırı yok.** Sosyal yayın `super_admin_audit_logs`'a yazmaz (ops yazmaları yazar) | `rg "superAdminAuditLog" lib/kernel/admin` → sosyal yok; `lib/kernel/admin/prisma-super-admin-audit.ts` | Kamuya giden geri alınamaz eylem **izsiz** |
| **Y-07** | **LLM günlük tavanı fiilen etkisiz.** `recordUsage:false` → `AiTokenUsage` satırı yazılmaz; `checkRateLimit` DB sayımı hep 0 döner, yalnız süreç içi `Map` kalır | `social-generate.ts:64,119`; `prisma-budget-shield.ts:99-113`; `budget-shield.ts:97-109` | Serverless'te her izolat kendi sayacını tutar → 30/gün tavanı **aşılabilir** |
| **Y-08** | **Platform 429 yönetimi yok.** `Retry-After` okunmuyor, geri çekilme yok, yeniden deneme yok | `social-publish.ts:140-147`, `:203-214`, `:251-260` | Hız tavanı yiyen yayın kalıcı `FAILED` olur; operatör elle tekrar basar (B-07 ile çakışır) |
| **Y-09** | **Kuyruk yönetimi yok.** Silme/arşivleme, duruma göre süzme, sayfalama yok; `take: 40` | `social-load.ts:26-30`; `admin-social-desk.tsx:126-141` | 10 paket üretimi (4×10) tahtayı doldurur; **41. satır ve eskiler sessizce görünmez** olur |
| **Y-10** | **Mükerrer taslak.** "Paketi üret" her basışta 4 yeni satır; `(module, platform)` tekilliği veya "varsa güncelle" yok | `social-write.ts:15-38` | Aynı içerik 8 kez kuyrukta; hangisinin yayınlandığı izlenemez |
| **Y-11** | **`appsecret_proof` sessizce atlanıyor.** `META_APP_SECRET` boşken kanıt eklenmez, uyarı da verilmez | `social-publish.ts:236-241`, `:375-377`; `.env.local`'de anahtar **yok** | Meta'nın önerdiği jeton bağlama güvencesi yok; hata mesajı bunu söylemez |

### 3.3 Orta

| ID | Bulgu | Kanıt |
|---|---|---|
| **O-01** | **Bayat sekme eziyor.** `saveSocialDraft` tüm alanları istemciden yazar; sürüm/`updatedAt` denetimi yok | `social-write.ts:40-59` |
| **O-02** | **Yenileme yerel düzenlemeleri siliyor.** `router.refresh()` sonrası `items` değişir, `rows` sıfırlanır | `admin-social-desk.tsx:58-61`, `:139` |
| **O-03** | **Tek `pending` bayrağı.** Bir satır yayınlanırken **tüm** satırların düğmeleri kilitlenir | `admin-social-desk.tsx:56`, `:107`, `:274` |
| **O-04** | **X karakter sayımı hatalı.** `[...part].length` kod noktası sayar; X ağırlıklı sayar (emoji 2, CJK 2) ve URL'yi 23'e kısaltır | `social-desk.ts:298-306` |
| **O-05** | **Erişilebilirlik.** Satır hatası ve yayın bildirimi `role="alert"` / `aria-live` taşımıyor (depo standardı başka yüzeylerde var) | `admin-social-desk.tsx:232`, `:123-124`; karşılaştır `components/kurumsal/offer-form.tsx:222` |
| **O-06** | **GEMINI kaynağı tutarsız.** Kart `process.env` okur, yayıncı birleşik env okur | `social-env.ts:112` vs `social-env.ts:119` |
| **O-07** | **Müze env ölü kod.** `yetkin_muze/**` izleme dışı (`next.config.ts:55-58`); dosya bu çekimde **yok**; `cachedFile` bir kez `{}` önbelleğine düşer | `social-env.ts:133-148` |
| **O-08** | **`forbidden` dalı ölü + yanlış kod.** `requireSuperAdmin` zaten 403 atar; kalan dal 403 yerine **503** üretir | `app/api/(kernel)/admin/social/route.ts:20-22` |
| **O-09** | **Kenar hız tavanı yok.** Üç rota `matchEdgeRateLimit` tablosunda değil | `http-rate-limit.ts:215-217` |
| **O-10** | **Yazma yolu test dışı.** `social-load` / `social-write` / üç rota / UI için test yok | `tests/kernel/social-desk.test.ts` tek dosya; `rg "social-load|social-write" tests` → 0 |
| **O-11** | **`LITE_STREAM` + 1800 çıktı jetonu.** 4 uzun gövde JSON'u kesilebilir → sessizce şablona düşer | `social-generate.ts:41,52` |
| **O-12** | **`OVERCLAIM` yanlış pozitif.** `onayland[ıi]` "ödeme onaylandı" gibi meşru cümleyi de bloklar | `social-desk.ts:53-54` |

### 3.4 Düşük

| ID | Bulgu | Kanıt |
|---|---|---|
| **D-01** | `external_post_id` 200 karakterde **ortadan** kesiliyor | `social-publish.ts:225` |
| **D-02** | `SOCIAL_ORIGIN` koda gömülü; staging için geçersiz kılınamıyor | `social-desk.ts:6` |
| **D-03** | `isPublicHttpsUrl` her https konağı kabul eder (Meta kendi çeker → SSRF değil, ama yanlış URL sessizce geçer) | `social-desk.ts:219-226` |
| **D-04** | Kopya dosyasında biçim kayması: `title: "…",    description:` aynı satırda | `lib/copy/sen-voice/admin.ts:367` |
| **D-05** | Sicilde biçim kayması: `),  ...verbs(` | `web-only-write-routes.ts:188-189` |
| **D-06** | Yalnız `---` içeren X gövdesi geçerli sayılır (boş parça filtresi sonrası tek parça) | `social-desk.ts:235-239` |
| **D-07** | `maxDuration = 60`; IG yoklama + 15 s zaman aşımları sınıra yaklaşabilir | `publish/route.ts:8` |

---

## 4. Çürütülen Hipotezler (dürüstlük kaydı)

Talep edilen üç şüphe **doğrulanmadı**; raporda "bulgu" olarak şişirilmedi:

| Hipotez | Sonuç | Kanıt |
|---|---|---|
| "Tanımsız stil değişkeni (`--rose` vb.)" | **YOK.** `--rose`, `--rose-soft`, `--muted`, `--border`, `--safir`, `--radius-card` hepsi `app/styles/tokens.css:11-40` içinde tanımlı; `globals.css:4` import ediyor. Masa `data-room="kernel"` altında `:root` token'larını alır (`room-theme.ts:22-52`) | `tokens.css:29-30`; `globals.css:4` |
| "`/api/admin/social/*` yetki açığı" | **YOK.** Üç rota `admin` sicilinde, kenarda + handler'da çift kapı, CSRF Origin kapısı devrede, RLS FORCE | §2.6 |
| "Jeton istemciye/günlüğe sızar" | **YOK.** `SocialKeyReport` yalnız eksik **adları** taşır; `scrub()` hem düz hem URL-kodlu biçimi maskeler; test bunu doğruluyor | `social-desk.ts:490-505`, `social-publish.ts:519-528`, `social-desk.test.ts:92-104` |

---

## 5. Canlı Yayına Hazırlık Durumu

### 5.1 Platform bazlı gerçeklik matrisi

| Platform | Elle yayın | Otonom | Bugün beklenen sonuç | Engel |
|---|---|---|---|---|
| **LinkedIn** | ✅ | ❌ | Jeton varsa **çalışabilir**; sürüm başlığı eskimiş → risk | B-08, B-06 |
| **Facebook** | ✅ | ❌ | Sayfa jetonu varsa **çalışır** | B-06, Y-11 |
| **X** | ✅ | ❌ | Tek tweet **çalışır**; flood yarıda kalırsa yetim tweet | B-07, Y-08 |
| **Instagram** | ❌ | ❌ | `imageUrl` yok → durur; URL verilse bile kap yoklaması **neredeyse her zaman** düşer | B-03 |
| **Yorum taslağı** | ✅ (yapıştır) | ❌ | Metin üretir; **hiçbir yere gitmez** (tasarım gereği) | B-02 |
| **Zamanlanmış** | — | ❌ | **Yok** | B-01 |

### 5.2 Alt sistem puanları

| Alan | Puan | Gerekçe |
|---|---|---|
| Dürüstlük kapısı (vaat/link/limit) | **9/10** | `assertDraftShape` + `acceptModelSocialPack` + DB CHECK üç katman |
| Jeton gizliliği | **9/10** | `scrub` + karta değer yazmama + test |
| Yetki / kenar | **9/10** | Çift kapı, sicil, RLS |
| Şema ve göç | **8/10** | CHECK'ler eksiksiz; **zamanlama/deneme** kolonları yok |
| Yayıncı dayanıklılığı | **4/10** | 429/`Retry-After` yok, IG yoklaması bozuk, kısmi yayın yönetilmiyor |
| Durum makinesi | **3/10** | `PUBLISHING` yok, yarış koruması yok, idempotency yok |
| Otonomi (iş + gelen akış) | **1/10** | Cron yok, webhook yok, poller yok, şalter yok |
| Operasyon (runbook, sağlık, denetim) | **2/10** | Sosyal runbook yok, jeton ömrü yok, audit satırı yok |
| UI/UX | **5/10** | Temel akış var; onay, hata yeri, a11y, kuyruk yönetimi eksik |
| Test kapsamı | **4/10** | Saf kural + yayıncı iyi; yazma/rota/UI **sıfır** |

**Ağırlıklı toplam: 38/100 — "elle onaylı yayın kısmen çalışıyor, otonom değil".**

---

## 6. Tedavi Planı

Sıra **bağımlılık** sırasıdır: önce yayını güvenli hâle getir (T0), sonra otonom tetikle (T1), sonra gelen akışı bağla (T2), sonra dayanıklılık (T3), en son operasyon (T4). Her adım kendi kabul testini taşır.

### T0 — Yayın güvenliği (blocker'ların yarısı; kod + küçük göç)

| # | İş | Dosya | Kabul kriteri |
|---|---|---|---|
| T0-1 | `PUBLISHING` ara durumu + **koşullu** güncelleme: `updateMany({ where: { id, status: "DRAFT" } })`, `count === 0` → `ConflictError`. `PUBLISHING` 10 dakikadan eski ise süpürücü `FAILED`'a çeker | `prisma/schema/social.prisma`, yeni göç (`ALTER TYPE … ADD VALUE`), `social-write.ts` | Aynı satıra **iki eşzamanlı** `publish` → biri 201, diğeri 409; platform çağrısı **tek** |
| T0-2 | Instagram kap yoklamasına **bekleme** (`await sleep(1500)` × 5, toplam ~6 s) + `Retry-After`/429 okuma + `IN_PROGRESS` dışındaki bilinmeyen durumu gerekçeye yazma | `social-publish.ts:422-451` | Sahte `fetch` 2×`IN_PROGRESS` sonra `FINISHED` → `ok:true`; 5×`IN_PROGRESS` → tek anlamlı gerekçe |
| T0-3 | **LinkedIn sürümü env'e**: `LINKEDIN_API_VERSION` (varsayılan güncel sürüm), `.env.example`'a ekle; tek `GET /rest/organizationalEntityAcls?q=roleAssignee` ile canlı doğrula | `social-publish.ts:134`, `.env.example`, `social-env.ts` | Jeton + sürüm kombinasyonu 200 döner; sürüm koddan **okunmaz** |
| T0-4 | **`TUBITAK_1507` hedefini düzelt**: kamuya açık hibe sayfası (`/hibe` vitrini veya `/tezgah` üzerinde grant anlatımı). `SOCIAL_MODULE_LINKS` tek kaynak kalsın | `social-desk.ts:26-32` | Test: her modül hedefi **korumasız** yolda; `/panel/` öneki **yasak** (yeni test) |
| T0-5 | **X kısmi yayın**: `PARTIAL` durumu (veya `FAILED` + `published_at` + `external_post_id` **dolu** + `last_error` "kısmi"). Yeniden deneme **yalnız eksik** tweet'leri atsın | `social-publish.ts:205-225`, `social-write.ts:119-151`, şema | 1/3 tweet başarılı → durum `PARTIAL`, `external_post_id` = canlı id, tekrar bastığında 2. ve 3. gider |
| T0-6 | Yayın öncesi **onay** (satır içi "Bu gönderi canlıya gidecek: <platform> / <ilk 80 karakter>" + platform + hesap) | `admin-social-desk.tsx`, `admin.ts` `social.confirm*` | Elle reddedilince ağa **hiç** çıkılmaz |

### T1 — Otonom tetikleme (B-01)

| # | İş | Kabul kriteri |
|---|---|---|
| T1-1 | Göç: `scheduled_at`, `attempts`, `next_retry_at`, `last_attempt_at`, `auto_approved` + `@@index([status, scheduledAt])` | `prisma migrate diff` temiz; `verify:rls-status` PASS |
| T1-2 | `lib/kernel/jobs/social-publish-hook.ts` (kanca deseni: `tezgah-rollover-hook` gibi) + `socialPublishDue` Inngest cron (`*/10 * * * *`), `idempotency: "event.data.id"` | Test: `SOCIAL_AUTOPUBLISH_ENABLED` kapalı → **tek platform çağrısı yok**, `skipped: engine_disabled` döner |
| T1-3 | **Şalter + tavan**: `SOCIAL_AUTOPUBLISH_ENABLED`, `SOCIAL_DAILY_LIMIT` (varsayılan 4), platform başına saatlik tavan, günlük toplam | Tavan dolduğunda iş `skipped: daily_limit_reached`; sayaç panelde görünür |
| T1-4 | Sağlık: yayın öncesi `verifyConnection(platform)` — LinkedIn `GET /rest/organizationalEntityAcls`, X `GET /2/users/me`, Meta `GET /{page}?fields=id`. Sonuç karta yazılır | Süresi dolmuş jeton kartta **kırmızı**; yayın denenmez, `FAILED` yerine `BLOCKED` |
| T1-5 | Panelde `scheduledAt` alanı + "zamanla" düğmesi + "otonom açık/kapalı" göstergesi | Elle tarih atanan satır cron'da tetiklenir |

### T2 — Gelen akış (B-02)

| # | İş | Kabul kriteri |
|---|---|---|
| T2-1 | `GET /api/webhooks/meta/comments` doğrulama (`hub.challenge`) + `POST` imza (`X-Hub-Signature-256`, `timingSafeEqual`); `ROUTE_AUTH_MAP`'e `webhook`; `WEB_ONLY_WRITE_ROUTES`'a satır | İmzasız gövde **403**; `verify:api-auth --check` PASS |
| T2-2 | X için `GET /2/users/:id/mentions` poller'ı (Inngest, 15 dk) — `X_BEARER_TOKEN` nihayet kullanılır | Aynı `mention.id` ikinci kez satır açmaz (tekil) |
| T2-3 | `SocialInboundMessage` modeli (`external_id` tekil, `platform`, `author_handle`, `text`, `received_at`, `status`) | Tekrar teslim → tek satır |
| T2-4 | Gelen kutusu UI: gelen metin + üretilen taslak + **elle gönder** (taslak asla kendiliğinden gitmez — mevcut sözleşme korunur) | Taslak onaylanmadan hiçbir platforma yazma çağrısı yok |

### T3 — Dayanıklılık ve gözlemlenebilirlik

| # | İş | Kabul kriteri |
|---|---|---|
| T3-1 | `logEvent` her yayın denemesinde (`social.publish.ok/failed`, `status`, `platform`, `requestId`, `attempted`) | Günlükte satır var; jeton **yok** |
| T3-2 | Sessiz `catch`'leri ayır: `loadSocialBoard` hatayı günlüğe yazar; `generateSocialPackage` hata sınıfını (`timeout`/`rate-limit`/`invalid-output`/`no-key`) `note`'a taşır | 4 ayrı not metni test edilir |
| T3-3 | 429/`Retry-After` + üstel geri çekilme; `attempts` ve `next_retry_at` ile en fazla 3 deneme | Sahte 429 → `next_retry_at` dolu, `FAILED` değil `RETRY` |
| T3-4 | LLM tavanını gerçek kıl: `recordUsage: true` **veya** sayacı ayrı tabloda tut; serverless'te süreç içi `Map`'e güvenme | 31. çağrı `rate-limit` döner (iki ayrı izolat simülasyonu) |
| T3-5 | `super_admin_audit_logs` satırı: `social.publish` / `social.edit` | Yayın sonrası denetim satırı sayısı +1 |
| T3-6 | Mükerrer taslak: `(module, platform, date_trunc('day', created_at))` tekilliği **veya** "bugün varsa güncelle" davranışı | İki kez "Paketi üret" → 8 değil **4** satır |
| T3-7 | `appsecret_proof` eksikse **uyarı**: kart detayına "META_APP_SECRET yok — jeton bağlama kanıtı gönderilmiyor" | Kartta görünür |

### T4 — Operasyon ve UI temizliği

| # | İş | Kabul kriteri |
|---|---|---|
| T4-1 | `.system_docs/ops/ops-sosyal.md`: jeton rotasyonu (LinkedIn OAuth 2.0 60 gün, X 1.0a kalıcı ama iptal edilebilir, Meta sayfa jetonu 60 gün), sürüm yükseltme, şalter, tavan. `SYSTEM_DOC_FILES` + `OPS_RUNBOOK` + kod atfı eklenmeli | `tests/kernel/system-docs-coverage.test.ts` PASS |
| T4-2 | Kuyruk yönetimi: durum/platform süzgeci, sayfalama, `DELETE`/arşiv (veya 90 gün TTL işi) | 50 satırlık tahtada 41. satır erişilebilir |
| T4-3 | UI: satır hatası satırın yanında + `role="alert"`; `pending` satır bazlı; `router.refresh()` öncesi "kaydedilmemiş değişiklik" koruması; yanıtta gelen `module` gösterilsin | Yeni `tests/ui/admin-social-desk.test.ts` (depo deseni: `admin-outreach-switch.test.ts`) |
| T4-4 | Temizlik: `socialKeyReport` birleşik env kullansın; `META_ADS_ACCOUNT_ID`/`META_ADS_APP_ID`/`LINKEDIN_CLIENT_SECRET` ya kullanılsın ya `.env.example`'dan **çıkarılsın** (ölü anahtar borcu); `SOCIAL_ORIGIN` env'e | `verify:no-secrets` PASS; `.env.example` ile `SOCIAL_ENV_KEYS` **birebir** |
| T4-5 | Ölü `forbidden` dalını 403'e çevir veya kaldır; biçim kaymalarını düzelt (D-04, D-05) | Kod incelemesi |
| T4-6 | Test kapsamı: `social-write` (yarış, durum geçişleri), üç rota (auth/envelope), yayıncı (429, kısmi X, IG bekleme), link açıklık testi | Kapsam: `social-*` için ≥ 30 test |

### 6.1 Doğrulama komutları (her faz sonunda)

```bash
npx tsc --noEmit
npx vitest run
npm run verify:api-auth -- --check
npm run verify:rls-status          # yeni göç sonrası
npm run verify:no-secrets
npm run verify:boundaries
npm run verify:web-security-seals  # T2 webhook imzası sonrası
```

### 6.2 Faz kabul eşikleri

| Faz | Blocker kapanışı | Puan hedefi | "Bitti" sayılma şartı |
|---|---|---|---|
| T0 | B-03, B-04, B-05, B-07, B-08 | 55 | Aynı satır iki kez yayınlanamıyor **ve** IG yayını sahte `fetch` ile uçtan uca geçiyor |
| T1 | B-01, B-06 | 70 | Şalter kapalıyken **tek** platform çağrısı yok; açıkken zamanlanmış satır kendiliğinden gidiyor |
| T2 | B-02 | 80 | İmzasız yorum webhook'u 403; aynı yorum ikinci kez satır açmıyor |
| T3 | Y-01…Y-11 | 88 | 429 → `RETRY` + `next_retry_at`; LLM tavanı iki izolatta da tutuyor |
| T4 | O-*, D-* | 92 | Sosyal runbook `system-docs-coverage` testinden geçiyor |

---

## 7. Tek Cümlelik Karar

**Bugünkü hâliyle masa "elle onaylı, tek platformluk bir yayın defteri"dir; "otonom paylaşım ve yorum" iddiası T1 ve T2 tamamlanmadan doğru değildir — ve otonomiyi açmadan önce T0 (çift yayın, IG yoklaması, kırık CTA, sürüm başlığı) kapatılmalıdır, aksi hâlde otomasyon hataları da otomatikleşir.**

---

## 8. Ek — Env Anahtar Envanteri (değer içermez)

Kaynak: `.env.example:156-176` · `lib/kernel/env.ts:29-44` · `lib/kernel/admin/social-env.ts:12-29`

| # | Anahtar | Şablonda | Yerelde | Kodda tüketici |
|---|---|---|---|---|
| 1 | `LINKEDIN_CLIENT_ID` | ✅ | — | yalnız uyarı metni |
| 2 | `LINKEDIN_CLIENT_SECRET` | ✅ | — | **yok** |
| 3 | `LINKEDIN_ORGANIZATION_ID` | ✅ | ✅ | `publishLinkedIn` |
| 4 | `LINKEDIN_ACCESS_TOKEN` | ✅ | ✅ | `publishLinkedIn` |
| 5 | `X_API_KEY` | ✅ | ✅ | OAuth 1.0a |
| 6 | `X_API_SECRET` | ✅ | ✅ | OAuth 1.0a |
| 7 | `X_ACCESS_TOKEN` | ✅ | ✅ | OAuth 1.0a |
| 8 | `X_ACCESS_TOKEN_SECRET` | ✅ | ✅ | OAuth 1.0a |
| 9 | `X_BEARER_TOKEN` | ✅ | — | **yok** (T2-2'de kullanılacak) |
| 10 | `META_ADS_ACCESS_TOKEN` | ✅ | — | sayfa fallback |
| 11 | `META_ADS_ACCOUNT_ID` | ✅ | — | **yok** |
| 12 | `META_ADS_APP_ID` | ✅ | — | **yok** |
| 13 | `META_APP_SECRET` | ✅ | — | `appsecret_proof` |
| 14 | `META_PAGE_ID` | ✅ | ✅ | FB/IG |
| 15 | `META_PAGE_ACCESS_TOKEN` | ✅ | ✅ | FB/IG |
| 16 | `META_INSTAGRAM_USER_ID` | ✅ | ✅ (15 hane — §3.1/B-03) | IG |
| — | `GEMINI_API_KEY` | ✅ (LLM bölümü) | ✅ | paket/yorum üretimi |

**Ölü anahtar borcu:** #2, #11, #12 bugün hiçbir davranış üretmiyor; #1 ve #9 yalnız metin/uyarı düzeyinde. T4-4 bunları ya işlevsel kılar ya şablondan çıkarır.
