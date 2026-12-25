# TEDAVİ RAPORU — FAZ 6 `/tezgah`

**Tarih:** 2026-12-25  
**Kapsam:** `docs/TESPIT_RAPORU_FAZ6_TEZGAH.md` içindeki P0/P1 tedavi maddeleri ve istenen iki sıfır riskli P2 iyileştirmesi  
**Genel durum:** **Tamamlandı**  
**Sınır:** Tarayıcı kullanılmadı. Prisma şemasına ve migration dosyalarına dokunulmadı. `app/api/tezgah/grant/dossier/route.ts` ile `lib/tezgah/grant/paid-dossier.ts` değiştirilmedi; meşru `dukkan`/`mobil` yayın çıktıları guard'dan geçmeye devam ediyor.

---

## 1. [P0] Tam Hibe Proje Dosyası bypass'ı

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `app/api/tezgah/grant/generate/route.ts`
- `tests/tezgah/grant-public-dossier-gate.test.ts`

**Yapılan Değişiklik:**

- Public `/api/tezgah/grant/generate` gövdesi bir kez okunuyor; gövdede üst düzey `details` alanı varsa istek şema doğrulamasından, oturum/kota işlemlerinden ve LLM motorundan **önce** `402` ile reddediliyor.
- Dönen mesaj istenen metindir: `"Tam proje başvuru dosyası tek seferlik paket ile /panel/hibe üzerinden üretilir."`
- Kontrol yalnızca şemadan geçen `details` için değil; bozuk/tipi yanlış `details` için de aynı erken kapıdadır.
- `details` içermeyen meşru public kısa dosya isteği aynı şekilde motora ulaşmaya devam eder.
- Paid akış dosyaları değiştirilmedi; `lib/tezgah/grant/paid-dossier.ts` aynı motoru `quotaMode: "prepaid"` ile çağırmaya devam ediyor.

**Doğrulama Kanıtı:**

```text
rg -n 'PUBLIC_GRANT_DOSSIER_MESSAGE|"details" in payload|generateGrantProject' app/api/tezgah/grant/generate/route.ts
23:const PUBLIC_GRANT_DOSSIER_MESSAGE =
30:    if (typeof payload === "object" && payload !== null && "details" in payload) {
31:      return jsonFail(PUBLIC_GRANT_DOSSIER_MESSAGE, 402, requestId, request);
53:    const result = await generateGrantProject({
```

```text
rg -n 'details gövdesini|bozuk details|meşru public|paid akış|not\.toHaveBeenCalled' tests/tezgah/grant-public-dossier-gate.test.ts tests/tezgah/grant-paid-before-llm.test.ts
tests/tezgah/grant-public-dossier-gate.test.ts:131:  it("details gövdesini 402 ile reddeder ve LLM motorunu çağırmaz", async () => {
tests/tezgah/grant-public-dossier-gate.test.ts:137:    expect(generateGrantProject).not.toHaveBeenCalled();
tests/tezgah/grant-public-dossier-gate.test.ts:140:  it("bozuk details alanında bile aynı ücretli akış mesajı döner ve motor çağrılmaz", async () => {
tests/tezgah/grant-public-dossier-gate.test.ts:146:    expect(generateGrantProject).not.toHaveBeenCalled();
tests/tezgah/grant-public-dossier-gate.test.ts:149:  it("details içermeyen meşru public kısa dosya isteği motora ulaşır", async () => {
tests/tezgah/grant-public-dossier-gate.test.ts:163:  it("paid akış aynı motoru prepaid kota kipinde çağırmaya devam eder", () => {
tests/tezgah/grant-paid-before-llm.test.ts:80:    expect(generateGrantProject).not.toHaveBeenCalled();
tests/tezgah/grant-paid-before-llm.test.ts:81:    expect(mocks.reservationCreate).not.toHaveBeenCalled();
```

```text
npx vitest run tests/tezgah/grant-public-dossier-gate.test.ts
Test Files  1 passed (1)
Tests       4 passed (4)
```

Paid dosyalarda diff yoktur:

```text
git diff --name-only -- app/api/tezgah/grant/dossier/route.ts lib/tezgah/grant/paid-dossier.ts
(çıktı boş)
```

---

## 2. [P1] Hosted HTML guard bypass'ları

**Durum:** Tamamlandı — bu tedavi maddesinde istenen meta-refresh ve harici form-action bypass'ları kapatıldı.

**Değiştirilen Dosyalar:**

- `lib/tezgah/hosting/html-guard.ts`
- `tests/tezgah/hosted-sites-publish.test.ts`
- `tests/tezgah/dukkan-score.test.ts`
- `tests/tezgah/mobil-station.test.ts`

**Yapılan Değişiklik:**

- `<meta>` ve `<form>` açılış etiketleri tırnak içindeki `>` karakterlerini hesaba katan küçük bir tarayıcıyla toplanıyor.
- `http-equiv` ve `action` öznitelikleri artık öznitelik sırasından, büyük/küçük harften ve tek/çift/tırnaksız yazımdan bağımsız okunuyor; HTML sayısal/isimli entity'leri çözülüyor.
- `http-equiv="refresh"` her sıra/yazım biçiminde reddediliyor.
- Form hedeflerinde boş, `#...` ve göreli adresler serbest; scheme'li ve protocol-relative dış hedefler reddediliyor.
- Ürünün meşru şablonlarının kullandığı tek dış hedef olan `https://api.whatsapp.com/send` için dar bir HTTPS/host/path allowlist'i korundu. Böylece `dukkan` ve `mobil` çıktıları bozulmadı.
- Not: tespit raporundaki daha geniş "keyfî arşiv HTML provenance" mimari ayrımı bu maddede genişletilmedi; burada istenen guard bypass'ları kapatıldı.

**Doğrulama Kanıtı:**

```text
rg -n 'hasMetaRefresh|safeFormAction|hasExternalFormAction|api\.whatsapp\.com|dışarıya form' lib/tezgah/hosting/html-guard.ts
97:function hasMetaRefresh(html: string): boolean {
108:      url.hostname === "api.whatsapp.com" &&
116:function safeFormAction(rawAction: string | null): boolean {
131:function hasExternalFormAction(html: string): boolean {
158:  if (/<\s*(iframe|object|embed|base)\b/i.test(withoutData) || hasMetaRefresh(withoutData)) {
161:  if (hasExternalFormAction(withoutData)) {
162:    return { ok: false, reason: "Yayınlanacak sayfada dışarıya form gönderimi bulunamaz." };
```

```text
rg -n 'meta refresh yönlendirmesini|harici form action|inspectHostedHtml\(html\)\.ok' tests/tezgah/hosted-sites-publish.test.ts tests/tezgah/dukkan-score.test.ts tests/tezgah/mobil-station.test.ts
tests/tezgah/hosted-sites-publish.test.ts:118:  it("meta refresh yönlendirmesini öznitelik sırası ve yazım biçiminden bağımsız reddeder", () => {
tests/tezgah/hosted-sites-publish.test.ts:136:  it("harici form action hedefini reddeder; parçalı/göreli ve izinli WhatsApp hedefini korur", () => {
tests/tezgah/dukkan-score.test.ts:51:      expect(inspectHostedHtml(html).ok, sector.id).toBe(true);
tests/tezgah/mobil-station.test.ts:120:    expect(inspectHostedHtml(html).ok).toBe(true);
```

Hedefli paket sonucu:

```text
tests/tezgah/hosted-sites-publish.test.ts  19 passed
tests/tezgah/dukkan-score.test.ts           3 passed
tests/tezgah/mobil-station.test.ts         10 passed
```

---

## 3. [P1] Hibe dış bağlantılarının `/hibe` kamu vitrinine çevrilmesi

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/kernel/outreach/policy.ts`
- `lib/kernel/admin/b2b-outbound.ts`
- `lib/career/coach-contract.ts`
- `tests/kernel/outreach-engine.test.ts`
- `tests/kernel/b2b-outbound.test.ts`
- `tests/career/coach.test.ts`

**Yapılan Değişiklik:**

- `OUTREACH_VERTICAL_LINKS.HIBE` artık `https://yetkin.ai/hibe`.
- `B2B_GRANT_URL` artık `https://yetkin.ai/hibe`.
- Career coach grant kartının dahili `href` değeri artık `/hibe`.
- Katalog redirect/action-plan davranışı gibi tedavi maddesi dışında kalan eski `/tezgah?tool=grant` referanslarına dokunulmadı.

**Doğrulama Kanıtı:**

```text
rg -n 'HIBE:|B2B_GRANT_URL|href: "/hibe"' lib/kernel/outreach/policy.ts lib/kernel/admin/b2b-outbound.ts lib/career/coach-contract.ts
lib/kernel/outreach/policy.ts:25:  HIBE: "https://yetkin.ai/hibe",
lib/kernel/admin/b2b-outbound.ts:15:export const B2B_GRANT_URL = "https://yetkin.ai/hibe";
lib/career/coach-contract.ts:109:    href: "/hibe",
```

```text
rg -n 'hibe kartı|hibe bağlantısı|OUTREACH_VERTICAL_LINKS\.HIBE|/hibe' tests/career/coach.test.ts tests/kernel/b2b-outbound.test.ts tests/kernel/outreach-engine.test.ts
tests/career/coach.test.ts:46:  it("hibe kartı eski masa adresi yerine kamu vitrinine bağlanır", () => {
tests/career/coach.test.ts:54:    expect(grant?.tezgahHref).toBe("/hibe");
tests/kernel/b2b-outbound.test.ts:71:  it("hibe bağlantısı anonim kullanıcıyı kamu vitrinine indirir", () => {
tests/kernel/b2b-outbound.test.ts:72:    expect(B2B_GRANT_URL).toBe("https://yetkin.ai/hibe");
tests/kernel/outreach-engine.test.ts:215:    expect(OUTREACH_VERTICAL_LINKS.HIBE).toBe("https://yetkin.ai/hibe");
```

Hedefli paket sonucu:

```text
tests/kernel/outreach-engine.test.ts  43 passed
tests/kernel/b2b-outbound.test.ts     11 passed
tests/career/coach.test.ts             9 passed
```

---

## 4. [P1] `GET /api/tezgah/quota` ve `GET /api/tezgah/offers` rate-limit koruması

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/kernel/security/http-rate-limit.ts`
- `app/api/tezgah/quota/route.ts`
- `app/api/tezgah/offers/route.ts`
- `tests/tezgah/public-read-rate-limit.test.ts`

**Yapılan Değişiklik:**

- `tezgahQuotaReadIp` ve `tezgahOffersReadIp` için ayrı IP kovaları tanımlandı: 60 istek / 10 dakika.
- İki public GET ucu da oturum çözümü ve DB okumasından önce `applyHttpRateLimit` uyguluyor.
- Kova dolunca standart `rateLimitedJsonResponse` ile `429` ve `Retry-After` dönüyor; endpoint `auth = "public"` semantiği değişmedi.

**Doğrulama Kanıtı:**

```text
rg -n 'tezgahQuotaReadIp|tezgahOffersReadIp|applyHttpRateLimit' lib/kernel/security/http-rate-limit.ts app/api/tezgah/quota/route.ts app/api/tezgah/offers/route.ts
lib/kernel/security/http-rate-limit.ts:77:  tezgahQuotaReadIp: { keyPrefix: "tezgah-quota-read-ip", limit: 60, windowMs: TEN_MINUTES_MS },
lib/kernel/security/http-rate-limit.ts:78:  tezgahOffersReadIp: { keyPrefix: "tezgah-offers-read-ip", limit: 60, windowMs: TEN_MINUTES_MS },
app/api/tezgah/quota/route.ts:52:    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahQuotaReadIp);
app/api/tezgah/offers/route.ts:17:    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahOffersReadIp);
```

```text
rg -n '60 istek|kova.*429|not\.toHaveBeenCalled' tests/tezgah/public-read-rate-limit.test.ts
55:  it("60 istek / 10 dakika IP kovaları tanımlıdır", () => {
68:  it("quota kovası dolunca 429 döner; oturum, aktör ve kota okuması çalışmaz", async () => {
76:    expect(requireSession).not.toHaveBeenCalled();
77:    expect(resolveTezgahActor).not.toHaveBeenCalled();
78:    expect(peekTezgahQuota).not.toHaveBeenCalled();
81:  it("offers kovası dolunca 429 döner; oturum ve katalog okuması çalışmaz", async () => {
89:    expect(requireSession).not.toHaveBeenCalled();
90:    expect(loadTezgahOffers).not.toHaveBeenCalled();
```

```text
tests/tezgah/public-read-rate-limit.test.ts  3 passed
```

---

## 5. [P2] Misafir `Idempotency-Key` ve owner-board `publishedHtml` yükü

### 5.a Misafir üretimlerinde `Idempotency-Key`

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `components/tezgah/workbench.tsx`
- `tests/tezgah/idempotency-client.test.ts`

**Yapılan Değişiklik:**

- `productionHeaders()` içindeki `signedIn` kapısı kaldırıldı. Misafir üretim istekleri de istemci tarafında üretilen UUID `Idempotency-Key` başlığını gönderiyor.
- `rotateProductionKey()` içindeki `signedIn` kapısı da kaldırıldı; başarılı üretim veya gövde/niyet değişimi sonrası misafir anahtarı da dönebiliyor.
- Sunucu tarafında schema veya kota davranışı değiştirilmedi; mevcut `readTezgahCommandKey` zaten geçerli UUID anahtarını kabul ediyordu.

**Doğrulama Kanıtı:**

```text
rg -n 'function productionHeaders|Object\.assign\(headers|function rotateProductionKey|productionIdempotency\.rotate' components/tezgah/workbench.tsx
1481:  function productionHeaders(body?: unknown): HeadersInit {
1486:    Object.assign(headers, productionIdempotency.headers());
1509:  function rotateProductionKey() {
1510:    productionIdempotency.rotate();
```

```text
tests/tezgah/idempotency-client.test.ts:49:  it("misafir üretimi de aynı niyet anahtarını gönderir ve anahtar dönebilir", () => {
tests/tezgah/idempotency-client.test.ts  6 passed
```

### 5.b Owner-board `publishedHtml` select yükü

**Durum:** Tamamlandı

**Değiştirilen Dosyalar:**

- `lib/tezgah/hosting/owner-board.ts`
- `tests/tezgah/hosted-owner-board.test.ts`

**Yapılan Değişiklik:**

- Ana owner-board sorgusunun `select` listesinden `publishedHtml` kaldırıldı; 50 siteye kadar büyük HTML gövdeleri pano yüklenirken artık taşınmıyor.
- `live` bayrağının eski semantiğini korumak için ikinci, küçük bir sorgu yalnız `{ id: true }` seçiyor ve veritabanında `status = active`, `subscriptionEndsAt > now`, `publishedHtml IS NOT NULL`, `publishedHtml <> ''` koşullarını uyguluyor.
- Böylece boş HTML'li veya süresi geçmiş satır yayında görünmemeye devam ederken HTML payload'ı uygulama belleğine çekilmiyor.

**Doğrulama Kanıtı:**

```text
rg -n 'publishedHtml|liveRows|liveSiteIds|live:' lib/tezgah/hosting/owner-board.ts
101:  const liveRows =
109:            AND: [{ publishedHtml: { not: null } }, { publishedHtml: { not: "" } }],
113:  const liveSiteIds = new Set(liveRows.map((row) => row.id));
126:        live: liveSiteIds.has(row.id),
```

```text
tests/tezgah/hosted-owner-board.test.ts:59:  it("publishedHtml select listesinde yoktur; canlılık yalnız kimlik sorgusuyla korunur", async () => {
tests/tezgah/hosted-owner-board.test.ts:96:  it("canlı aday sorgusu boşsa site yayında görünmez", async () => {
tests/tezgah/hosted-owner-board.test.ts  2 passed
```

---

## Genel doğrulama özeti

### Hedefli tedavi paketi

```text
npx vitest run tests/tezgah/grant-public-dossier-gate.test.ts tests/tezgah/grant-paid-before-llm.test.ts tests/tezgah/hosted-sites-publish.test.ts tests/tezgah/hosted-sites-subscription.test.ts tests/tezgah/dukkan-score.test.ts tests/tezgah/mobil-station.test.ts tests/tezgah/idempotency-client.test.ts tests/tezgah/hosted-owner-board.test.ts tests/tezgah/public-read-rate-limit.test.ts tests/kernel/outreach-engine.test.ts tests/kernel/b2b-outbound.test.ts tests/career/coach.test.ts

Test Files  12 passed (12)
Tests       144 passed (144)
Duration    9.12s
```

### Tip kontrolü

```text
npx tsc --noEmit
exit 0 — çıktı yok
```

### Tam test paketi

```text
npx vitest run --reporter=dot

Test Files  494 passed (494)
Tests       3212 passed (3212)
Duration    302.92s
```

### API auth haritası

```text
npm run verify:api-auth -- --check

verify:api-auth --check OK — 227 route. {"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

### Mimari sınırlar

```text
npm run verify:boundaries

verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine, app/api uygulama servisi (müze/donmuş/UI yasak; çalışan oda kompozisyonu yasal), freelancer oda duvarı, kariyer/freelancer↛academy (catalog-ids), çalışan oda sicili (kamu vitrin 3 oda; freelancer yüzey kilitli), donmuş oda lib/ tavanı yasak (archived/), Proof/Marketplace/Payments tablo sahipliği, Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları meta ile çelişmez, web-only yazma sayımı kapalı, katalog ON CONFLICT Super Admin tutarını korur.
```

### Ek hijyen kontrolleri

```text
npx eslint <değişen ve yeni tedavi dosyaları>
exit 0 — çıktı yok

git diff --check -- <değişen tedavi dosyaları>
exit 0 — çıktı yok

git diff --name-only -- prisma prisma.config.ts
(çıktı boş)

git diff --name-only -- prisma/migrations | wc -l
0
```
