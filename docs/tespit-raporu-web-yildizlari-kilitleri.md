# Tespit raporu — "Web Yıldızları" kilitleri (Web Site Analizi + Web Site Oluşturucu)

- **Tarih:** 6 Aralık 2026
- **Kapsam:** Yalnız okuma. Kod, test, şema ve kopya dosyalarına dokunulmadı. Tek yazılan dosya bu rapordur.
- **Yöntem:** Kaynak okuma. `tsc`, `vitest` ve doğrulama betikleri **çalıştırılmadı**; aşağıdaki her bulgu kod okumasına dayanır. Satır numaraları okuma anındaki dosya durumudur. `~` işaretli numaralar yaklaşıktır.
- **Hedef kural (denetlenen):**
  1. Web Site Analizi: "1 hesap = 1 ücretsiz analiz" **ve** "1 alan adı = yalnız 1 kez ücretsiz analiz".
  2. Web Site Oluşturucu: ticari statü (ücretsiz mi, kapılı mı) netleştirilecek; bu rapor mevcut durumu çıkarır.

---

## 0. Yönetici özeti

| # | Bulgu | Önem |
|---|---|---|
| 1 | Ana sayfadaki birincil CTA ("Web Siteni Ücretsiz Analiz Et") **`/tetkik`** sayfasına gider. Bu sayfanın formu `/api/tezgah/tetkik/publish` uç noktasını çağırır. Bu hatta **ne kota, ne alan adı kilidi, ne oturum** vardır. Tek sınır IP başına 10 dakikada 8 istektir. Çift kilit fiilen yalnız `/tezgah?tool=tetkik` → `/api/tezgah/tetkik/generate` hattında çalışır. | **Kritik** |
| 2 | "Çift kilit" `generate` hattında kodlanmış ve çalışır (kota satırı `lifetime` + `tetkik_domain_claims` tablosu). Ancak "1 hesap" kuralı misafirde **cihaz çerezi + IP karması**dır; çerez silinince veya IP değişince yeni hak açılır. Alan adı sahipliği doğrulanmaz; başkası senin alan adının ücretsiz hakkını yakabilir. | Yüksek |
| 3 | Ana sayfa hero satırı `Kayıt veya ödeme gerekmez. Misafir günde 3 üretim; ücretsiz üye ayda 30 üretim.` iki aracın da altında durur. İkisi için de **yanlıştır**: Analiz ayrı havuzdadır (ömür boyu 1), Oluşturucu kota dışıdır. | Yüksek |
| 4 | Web Site Oluşturucu (`tool=dukkan`) **tamamen ücretsiz ve kapısızdır**: kota yok, kredi yok, lisans yok, oturum yok. Üç seviye (Basit/Standart/Pro) aynı kapısız uçtan çıkar. HTML ve ZIP aynı JSON yanıtında gövdeyle birlikte döner; istemci tarafı `Blob` indirmesidir. Sunucu tarafında indirme kapısı koymak şu an mimari olarak mümkün değildir. | Yüksek |
| 5 | Katalog bu durumu bilinçli yazmıştır (`free_template`, "Sınırsız — hak düşmez"). Yani kod kendi içinde tutarlı; çelişki **hedeflenen ticari kural** ile kod/kopya arasındadır. | Bilgi |
| 6 | Tezgâh Pro paketi Web Site Analizi için **ek hak vermez** (`tezgahProPoolLimit("tetkik") = 1`, aynı `lifetime` satırı). Hak dolunca açılan mesajlar "Pro pakete geç" der; oysa çıkış yolu yalnız tekil kredidir. Üye için gösterilen kapanış metni de "Aylık ücretsiz üretim hakkın doldu" diyen yanlış havuz metnidir. | Orta |
| 7 | Seviye adı "Pro" (Web Site Oluşturucu) ile "Tezgâh Pro" (30 günlük paket) aynı kelimeyi taşır; Oluşturucu'da "Pro" yalnız site seviyesidir, ücretli paketle ilgisi yoktur. Kullanıcı için yanıltıcıdır. | Orta |
| 8 | 8. istasyon `tool=mobil` Oluşturucu ile **aynı ücretsiz modelde** ve tutarlıdır. Ancak ana sayfa/vitrin kopyaları ikisini farklı sözcüklerle anlatır. | Düşük |

---

## 1. Web Site Analizi (`/tetkik` ve ilgili API / UI)

### 1.1 İki ayrı giriş hattı var

Aynı ürün adı iki farklı motora bağlıdır:

| | **Hat A — Kamu sayfası** | **Hat B — Tezgâh istasyonu** |
|---|---|---|
| Giriş | `/tetkik` (`app/(public)/tetkik/page.tsx`, form: `components/tezgah/public-tetkik-form.tsx`) | `/tezgah?tool=tetkik` (`components/tezgah/workbench.tsx` ~L1216–1250) |
| API | `POST /api/tezgah/tetkik/publish` | `POST /api/tezgah/tetkik/generate` |
| Motor | `measureDeterministicTetkik` (`lib/tezgah/tetkik/public-report.ts`). Skor kodda. **LLM yok.** | `generateTetkikReport` (`lib/tezgah/tetkik/engine.ts`). Skor kodda + **Hydrogen yönetici özeti / analiz kartı** (LLM). |
| Kimlik | Yok. Aktör çözümlenmez (`resolveTezgahActor` çağrılmaz). | `requireSession` isteğe bağlı; yoksa `resolveTezgahActor` misafir kovası üretir. |
| Kota | **Yok** | `tetkik` havuzu, ömür boyu 1 |
| Alan adı kilidi | **Yok** (okumaz, yazmaz) | Var (`tetkik_domain_claims`) |
| Hız sınırı | `HTTP_RATE_LIMITS.tetkikPublicIp` = **8 istek / 10 dk / IP** (`lib/kernel/security/http-rate-limit.ts` ~L54) | Uçta `llmIp` (60/10 dk), `tezgahGenerateUser` (30/10 dk), misafir için `tezgahGuestIpDay` (24/gün/IP) (`lib/tezgah/generate-guard.ts` L22–33) + LLM çağrısında 8/dk |
| Sonuç | `tetkik_reports` tablosuna anonim satır, 22 karakterlik hash, `/tetkik/[hash]` paylaşım adresi, 90 gün TTL, `noindex` | JSON yanıt + `tezgah_outputs` arşivi (üyede) |
| Maliyet | Sayfa çekimi + `robots.txt`/`sitemap.xml` yoklama + 1 DB satırı. Model maliyeti yok. | Model maliyeti var (`AiTokenUsage` defteri, `recordUsage: true`) |
| Auth haritası | `public` (`lib/kernel/security/route-auth-map.ts` L185) | `public` (L184) |

**Sonuç:** Ücretsiz-sınırlı kural yalnız Hat B'dedir. Hat A herkese, girişsiz, alan adına bakmadan, tekrar tekrar skor üretir (yalnız IP hız sınırı). `publish/route.ts` açıklaması bunu açıkça yazar: "Kota ve cüzdan yazılmaz." Bu tasarım kararı olabilir; ama hedef kural "1 alan adı = 1 ücretsiz analiz" ise Hat A bu kuralın **dışında kalır**.

### 1.2 Çift kilit — veritabanı seviyesi

**Kilit 1 — hesap/aktör başına ömür boyu 1 hak**

- Tablo: `tezgah_daily_quotas` (`prisma/schema/tezgah.prisma` model `TezgahDailyQuota`). Birincil anahtar `(date_key, subject_key, pool_key)`.
- Tetkik satırı: `pool_key = "tetkik"`, `date_key = "lifetime"` (`TEZGAH_TETKIK_DATE_KEY`, `lib/tezgah/catalog.ts` L72), `used_count` en çok 1 (`TEZGAH_TETKIK_LIFETIME_LIMIT`, L69).
- `subject_key`:
  - **Üye:** kullanıcı kimliği.
  - **Misafir:** `guest:` + `sha256(tuz : IP : guest_device_id çerezi)` (`lib/tezgah/quota.ts` `guestQuotaSubjectKey`; `lib/tezgah/guest-device.ts`).
- Tüketim atomik: `tryConsume` bir transaction'da `usedCount < limit` koşullu `updateMany` ve `tezgah_quota_commands` Idempotency defteri kullanır (`quota.ts` ~L222–291).
- İade: model boş dönerse veya sayfa okunamazsa `refundTezgahQuota` hakkı geri yazar (`engine.ts` `restore`).

**Kilit 2 — alan adı başına 1 ücretsiz analiz (global)**

- Tablo: `tetkik_domain_claims` (`TetkikDomainClaim`): `host` birincil anahtar, `claimed_by_subject_key`, `created_at`. RLS FORCE + `rls_deny_unscoped` (migration `20261120140000_tezgah_quota_pools`).
- Anahtar: `tetkikHostKey` (`lib/tezgah/tetkik/site-address.ts` ~L99–111) — küçük harf, sondaki nokta ve **yalnız baştaki `www.`** düşer. Yol, sorgu ve alt alan adı farklılığı korunur.
- Okuma: `isTetkikDomainClaimed` (`lib/tezgah/tetkik/domain-claim.ts`).
- Yazma: `claimTetkikDomain` → `create` + `P2002` yakalama; yarışta ikinci aktör `claimed` alır.

### 1.3 Çift kilit — API / motor seviyesi (`lib/tezgah/tetkik/engine.ts`)

Sıra:

1. Girdi doğrulama (`tetkikGenerateRequestSchema`), adres normalize + SSRF ön kontrolü (`inspectTetkikUrl`). Hata → 400, **hak düşmez**.
2. `host` hesapla (L125 civarı).
3. **Kilit 1 (peek)** (L137–150): `peekTezgahQuota(..., "tetkik")`. Hak yoksa `preview.error` ile 429 (misafir: `TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE`, üye: `TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE` veya ücretli kapanış metni).
4. **Kilit 2 (peek)** (L152–162): yalnız `preview.lane === "free"` ise ve `isTetkikDomainClaimed(host)` → **402** + `TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE`. Hak düşmez.
5. `consumeTezgahQuota` (L164) hakkı düşer. Pro/kredi hattında hold açılır.
6. Sayfa çekilir, skor hesaplanır, LLM çağrılır. Hata/boş yanıt → `restore` ile iade.
7. **Kilit 2 (claim)** (L280–285): yalnız `slot.lane === "free"` ise `claimTetkikDomain`; `claimed` dönerse **iade + 402**.
8. `settleTezgahSlot`: kredi hattında başarıdan sonra defter DEBIT'i.

Not: Pro hattı ve kredi hattı **alan adı kilidini atlar** (kod yorumu: "Pro / kredi bu tabloyu aşar"). Ücretsiz hat ise hem hesap hem alan adı kilidine tabidir.

### 1.4 Misafir erişimi var mı, giriş şartı var mı?

| Hat | Misafir | Giriş şartı |
|---|---|---|
| A (`/tetkik` → `publish`) | Evet, tam erişim | Yok |
| B (`/tezgah?tool=tetkik` → `generate`) | Evet. İlk analiz girişsiz çalışır; kova çerez+IP'dir | Yok (limit aşımında "giriş yap" yönlendirmesi) |

`app/tezgah/page.tsx` oturum zorlamaz; `signedIn` yalnız arayüz ipucudur. Oturum zorunluluğu yalnız `studio-photo` için vardır (`workbench.tsx` ~L1521 `studioLocked`).

### 1.5 Limit aşımında ne gösteriliyor?

Metinler `lib/tezgah/catalog.ts` L102–108:

| Durum | Kod | Metin |
|---|---|---|
| Misafir, hak bitti | 429 | "Ücretsiz web site analizi hakkın kullanıldı. Giriş yapıp 30 günlük erişim paketi veya üretim kredisi ile yeni analiz al." |
| Üye, hak bitti, ücretli kapı kapalı | 429 | "Ücretsiz web site analizi hakkın (ömür boyu 1) kullanıldı." |
| Üye, hak bitti, kredi paketi satışta | 429 | `TEZGAH_MEMBER_PAID_MESSAGE`: "Aylık ücretsiz üretim hakkın doldu. 30 günlük erişim paketi · 500 kredi … veya tekil üretim kredisiyle devam et." (**yanlış havuz dili**, bkz. §1.6-D) |
| Alan adı daha önce alınmış | 402 | "Bu web sitesi için ücretsiz analiz hakkı daha önce kullanıldı. Yeni veya tekrar analiz için Pro pakete geç veya kredi kullan." |
| Rozet (Tezgâh) | — | Hak varken "Kalan ücretsiz analiz hakkın: 1 / 1"; yokken "0 / 1 — Pro veya Kredi gerekli"; Pro hattında "Pro — ömür boyu analiz hakkı · kalan N" (`catalog.ts` ~L880–905) |
| Kamu sayfası (Hat A) | 429 | Genel hız sınırı yanıtı (`rateLimitedJsonResponse`); form hatayı metin olarak basar. "Ücretsiz hakkın doldu" gibi bir ürün dili **yoktur**. |

Arayüz: `workbench.tsx` ~L1009–1021 — misafir için `TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE` veya (alan adı mesajı + misafir) → misafir ödeme kartı; üye için `TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE` / `TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE` → üye yükseltme kartı. Alan adı kilidi arayüzde **önceden** gösterilmez; yalnız denemeden sonra 402 ile öğrenilir.

### 1.6 Kilit açıkları ve tutarsızlıklar (teknik)

- **A. Hat A kapısızdır.** Bkz. §1.1. Ücretsiz skor ve paylaşılabilir rapor sınırsız üretilebilir (IP başına 8/10 dk). Alan adı kilidine yazmaz; yani Hat A'da analiz edilen alan adının Hat B'de ücretsiz hakkı **yanmaz**; tersi de geçerli (Hat B'de yanmış alan adı Hat A'da yine ücretsiz skorlanır).
- **B. "1 hesap" misafirde zayıftır.** Kova = çerez + IP. Çerez silme, gizli pencere veya IP değişimi yeni kova açar (`quota.ts` üst yorumu bunu kabul eder: "Çerez silinirse yeni cihaz kimliği yeni kova açar").  Üyede ise yeni hesap = yeni ömür boyu hak; yalnız aynı alan adı kilidi durdurur.
- **C. Alan adı kilidi atlatma yolları.** (1) Alt alan adı: `blog.ornek.com` ve `ornek.com` ayrı anahtardır. (2) `ornek.com.tr` vb. ayrı alan adıdır. (3) Pro/kredi hattı kilidi atlar. (4) Sahiplik doğrulanmaz: üçüncü kişi bir alan adının tek ücretsiz hakkını tüketebilir (rakip/müşteri alan adı yakma riski).
- **D. Kapanış metni havuz uyumsuzluğu.** `closedMessage` (`quota.ts` ~L488–507) `tetkik` için üyede `paywall ? TEZGAH_MEMBER_PAID_MESSAGE : ...` döner; bu metin "Aylık ücretsiz üretim hakkın doldu" der. Analiz hakkı aylık değil ömür boyudur. Pro hattında da aynı dal çalışır (tetkik dalı `pro` dalından önce döner).
- **E. Pro paketi analizde ek hak vermez.** `tezgahProPoolLimit("tetkik")` = 1 ve satır aynı `lifetime` satırı (`quota.ts` ~L449–452, test: `tests/tezgah/quota.test.ts` ~L247–249). Pro alıp ücretsiz hakkını kullanmamış kullanıcı **bir** analiz yapar (ve o analiz alan adı kilidini atlar); sonrasında yalnız tekil kredi açar. Hak bitiş mesajlarındaki "30 günlük erişim paketi ile yeni analiz al" / "Pro pakete geç" vaadi bu davranışla örtüşmez.
- **F. Claim zamanı.** Claim LLM'den **sonra** yazılır (L280). Eşzamanlı iki ücretsiz istek ikisi de peek'i geçer; ikincisi pahalı LLM çağrısından sonra 402 + iade alır (maliyet sızıntısı, küçük).
- **G. Kamu raporları.** `tetkik_reports` satırı anonim ve hash ile açıktır (`noindex`); 90 gün sonra silinir (`cleanupExpiredTetkikReports`). Alan adına göre tekilleştirme yoktur.

---

## 2. Kopya denetimi — Web Site Analizi

### 2.1 Doğru yansıyan yerler

- `lib/tezgah/catalog.ts` L68–72, L102–108, ~L880–905: ömür boyu 1 ve alan adı metinleri kodla tutarlıdır (Hat B için).
- `components/tezgah/workbench.tsx`: rozet ve duvar mantığı `tetkik` havuzunu ayrı okur.

### 2.2 Çelişen / eksik yansıtan yerler

| # | Dosya / bileşen | İfade | Sorun |
|---|---|---|---|
| K1 | `lib/copy/sen-voice/public.ts` L84 `primaryQuota` → `app/(public)/page.tsx` ~L270–278 (`#home-production-quota`) | "Kayıt veya ödeme gerekmez. Misafir günde 3 üretim; ücretsiz üye ayda 30 üretim." | Hem "Web Siteni Ücretsiz Analiz Et" (Hat A, kotasız) hem "Web Sitesi Oluştur" (kota dışı) düğmesinin `aria-describedby` hedefidir. Analiz için gerçek kural ömür boyu 1 + alan adı; Oluşturucu için kota yok. Sayı iddiası ikisine de uymaz. Kaynak sabit: `lib/copy/free-quota.ts` L10–11. |
| K2 | `public.ts` L66 yorum ve L70–71 | "`/tetkik`, kayıtsız form" · CTA "Web Siteni Ücretsiz Analiz Et" | CTA, kilitsiz Hat A'ya gider. Aynı ürünün Tezgâh kartı (L102–107, `href: "/tezgah?tool=tetkik"`) Hat B'ye gider. Aynı ad, iki kural. |
| K3 | `public.ts` L102–107 (bench kartı) | "Sitenin SEO, ikna ve dönüşüm karnesini çıkar; eksikleri çözümüyle gör." | Ücretsiz/sınır statüsü hiç belirtilmez; kullanıcı hattı B'de ilk sınırı ancak kullanınca öğrenir. |
| K4 | `app/(public)/tetkik/page.tsx` L14–22, L28–38 (`TipPanel`) | "Genel sağlık puanı ve SEO / ikna / dönüşüm / güven **alt skorları**", "**eski → yeni metin önerileri**" | Bu içerik yalnız Hat B'nin LLM analiz kartında vardır (`components/tezgah/tetkik-report.tsx` `AnalysisCardView`). Hat A'nın sonucu `/tetkik/[hash]` sayfasıdır; orada kategori alt skoru ve metin yeniden yazımı **yoktur** (yalnız kontrol listesi, fırsatlar, aksiyon). Sayfa, ücretsiz gördüğünden fazlasını vaat eder. |
| K5 | `public-tetkik-form.tsx` ~L92–95 | "…analiz eder; eksikleri hazır çözümlerle sunar." | Limit, giriş veya alan adı kuralından söz etmez. |
| K6 | `lib/copy/guides.ts` ~L341 (`web-sitesi-tetkik`) | "…karnesini **kayıt olmadan** alın. Skor kodda; **yönetici özeti Hydrogen ile üretilir**." | Yönetici özeti yalnız Hat B'dedir ve kilitlidir; "kayıt olmadan" yalnız Hat A için doğrudur. |
| K7 | `lib/rehber/workflows.ts` ~L100–107 | `OPEN_GUEST_TRY_PATHS` içinde `/tetkik` | "Ücretsiz Dene (Kayıt Gerekmez)" bağı basılır. Hat A için doğru; çift kilit anlatısıyla çelişir. |
| K8 | `lib/copy/sem-keywords.ts` L90–94 (`HOME_LANDING_FAQ`) | "Tezgâh ile ne üretebilirim? Misafir günde 3 üretim; ücretsiz üye ayda 30…" | Analiz havuzu ve Oluşturucu'nun kota dışı statüsü SSS'te yok. |
| K9 | `lib/tezgah/catalog.ts` L108 ve L102 | "Pro pakete geç", "30 günlük erişim paketi … ile yeni analiz al" | Pro, analizde ek hak vermez (bkz. §1.6-E). |
| K10 | `lib/copy/seo.ts` ~L201–206 (`PAGE_SEO.tetkik`) | "Site adresini yaz; … Eksikler hazır çözümlerle gelir." | Sınır/ücret bilgisi yok (SEO için sorun değil; hedef kural kopyaya taşınacaksa buradan da geçmeli). |
| K11 | `lib/tezgah/catalog.ts` L116, `workbench.tsx` ~L1797 | "Sınırsız" | Oluşturucu için kullanılır (bkz. §3). Analiz için kullanılmaz; doğru. |

"Sınırsız / kayıtsız" ifadelerinin geçtiği ana yerler: `public.ts` L66, L84, L118–119, L159, L197, L239, L243; `lib/pricing/public-vitrine.ts` L225, L248; `lib/tezgah/catalog.ts` L116; `workbench.tsx` ~L1797; `lib/rehber/workflows.ts` L101–107, L247–260.

---

## 3. Web Site Oluşturucu (`/tezgah?tool=dukkan`)

### 3.1 Mevcut işleyiş

- Araç kimliği geriye dönük uyum için `dukkan` kalır; kullanıcı adı "Web Site Oluşturucu" (`lib/tezgah/dukkan/copy.ts` L10).
- Seviyeler (`copy.ts` ~L22–26): **Basit** (tek sayfa iletişim vitrini), **Standart** (paket/fiyat, yorum, SSS), **Pro** (çok bölümlü kurumsal yapı, SEO meta, Schema/JSON-LD, ZIP içinde `robots.txt` + `schema.jsonld`). Varsayılan seviye `standart`.
- Havuz: `TEZGAH_TOOL_POOL.dukkan = "free_template"` (`lib/tezgah/catalog.ts` L129); `isTezgahQuotaExemptPool` bu havuzu kota dışı sayar (L140–142).
- API: `app/api/tezgah/dukkan/generate/route.ts` — `auth = "public"`; `requireSession` isteğe bağlı; sonuçta `recordSignedTezgahOutput` yalnız üyede kayıt yazar. Yanıt gövdesi: `html`, `guide`, `zipBase64`, `seals`, `level`, dosya adları (L60–72).
- Motor: `lib/tezgah/dukkan/engine.ts` L66–81 — açık yorum: "Şablon basımı. AI maliyeti yoktur; **ortak kota düşmez**." `actorId` ve `commandKey` kullanılmaz (`void`). Sayaç `{ remaining: 1, limit: 1 }` sabit döner (sahte hak göstergesi).
- Hız sınırı: yalnız `guardTezgahGenerateRate` (misafir 24/gün/IP; aktör başına 30/10 dk) ve kenarda `llmIp` 60/10 dk. Bunlar kötüye kullanım kalkanıdır, ticari kapı değildir.
- Önizleme: `components/tezgah/dukkan-preview.tsx` L88–93 — sandbox'lı `iframe` (`allow-popups allow-forms`, betik yok).
- İndirme: aynı dosya L95–106 — `web-site.html` ve `web-site.zip` için kapısız `Blob` indirme düğmeleri. Veri zaten tarayıcıdadır.
- Üye arşivi: `archive-work-order.tsx` HTML'i arşivden tekrar indirmeye izin verir (`dukkan`/`mobil`).

### 3.2 Ücretli mi, ücretsiz mi?

**Tamamen ücretsiz ve kapısızdır.** Üç seviyenin hiçbiri kredi, lisans, ödeme veya hesap kapısına bağlı değildir:

| Kapı | Durum | Kanıt |
|---|---|---|
| Oturum | Yok | `route.ts` `auth = "public"`; `resolveTezgahActor` misafire düşer |
| Günlük/aylık kota | Yok | `engine.ts` L66–81, `catalog.ts` L129 |
| Kredi / Pro / lisans | Yok | `quota.ts` `free_template` dalı `unlimitedSnapshot` döner; `paid-lane.ts` bu araçta çağrılmaz |
| Seviye kapısı | Yok | `dukkanGenerateRequestSchema` `level` alanını serbest enum olarak kabul eder; Pro seviyesi için yetki kontrolü yoktur |
| İndirme kapısı | Yok | HTML ve ZIP yanıt gövdesinde; `dukkan-preview.tsx` istemci tarafı indirir |
| Fiyat kataloğu | Yok | `dukkan` için `lib/pricing/*` içinde kalem yoktur |

Test sözleşmeleri bunu kilitler: `tests/tezgah/quota.test.ts` L194–211 (`free_template` kota düşürmez; `tezgahToolQuotaLine("dukkan", …)` → "Sınırsız — hak düşmez"), `tests/tezgah/dukkan-engine.test.ts` (sabit `remaining: 1`, `limit: 1`).

### 3.3 Fiyatlandırma ve kopyada statü

`lib/pricing/public-vitrine.ts` (tek fiyat kaynağı):

- "Ücretsiz Başlangıç": L221–226 — "Misafir günde 3 üretim; ücretsiz üye ayda 30 üretim." + "Kayıt olmadan Tezgâh ve ön taramalar açık."
- "Tezgâh Pro": L243–251 — "30 günde 500 üretim hakkı", "Word, PDF ve **zip** indirmeleri Tezgâh'ta hesap açmadan da açıktır". Bu satır Pro'nun avantajı gibi durur ama herkes için doğrudur; Oluşturucu'nun ZIP'i de bu kapsamdadır.
- "Tezgâh Kredi": L168–175 — "Ücretsiz üretim hakkın dolduğunda … 10 üretim kredisi". Oluşturucu bu kredilerle ilişkilendirilmemiştir.
- Oluşturucu için ne fiyat satırı ne ücretsiz/ücretli rozeti vardır. Ana sayfa kartı (`public.ts` L109–114): "Tek tıkla kurumsal veya vitrin sitesi kur; Basit, Standart ya da Pro seç, canlı önizle, HTML ve ZIP olarak indir." Hiçbir limit ya da ücret ifadesi yoktur. `buildHint` (L78): "Basit, Standart, Pro hazır site."
- Katalog kartı (`catalog.ts` L399–403): aynı metin; ayrıca `cta: { href: "/panel/e-ticaret", label: "E-Ticaret Mağazası Aç" }` yan satış köprüsü.
- Ayrı bir rehber (`lib/copy/guides.ts` ~L498–531, `dijital-dukkan`) "Şablon Tezgâh'tan iner. Tahsilat bu sayfada yoktur." der.

### 3.4 Terminoloji çakışması: "Pro"

Oluşturucu'da "Pro" yalnız **site seviyesidir** (`DUKKAN_LEVELS`). Tezgâh'ta "Pro" ise 30 günlük ücretli erişim paketidir (`TEZGAH_PRO_PERIOD_LABEL`). Ana sayfa ipucu "Basit, Standart, Pro hazır site." fiyatlandırma sayfasındaki "Tezgâh Pro" ile aynı sözcüğü kullanır; kullanıcı Pro seviyeyi ücretli sanabilir (veya tersine ücretli Pro'nun otomatik "Pro site" verdiğini düşünebilir).

---

## 4. 8. istasyon `tool=mobil` ile tutarlılık

- `lib/tezgah/catalog.ts` L130: `mobil: "free_template"`. Kota dışı, kredi yok, lisans yok.
- `app/api/tezgah/mobil/generate/route.ts`: `auth = "public"`; yapı `dukkan` ile birebir aynı (aynı hız kalkanı, aynı üye-yalnız arşiv kaydı). Yanıt: `html`, `manifest`, `guide`, `zipBase64`.
- `lib/tezgah/mobil/copy.ts` L1–4 ve `engine.ts` ~L65: "AI maliyeti ve kota yoktur."
- Test: `tests/tezgah/mobil-station.test.ts` L85.
- Ana sayfa kartı (`public.ts` ~L147–151): "…ana ekrana eklenebilir mobil vitrin kur; telefon önizlemesiyle gör, ZIP indir." Ücret/limit ifadesi yok.

**Tutarlılık notu:** Mobil ve Oluşturucu aynı ticari modeldedir (ücretsiz şablon). İki aracın çıktısı da kapısız ZIP olduğundan, **yalnız Oluşturucu'ya** kapı koymak mobili haksız biçimde açık bırakır (aynı sektör alanları, aynı `dukkan` render çekirdeği; `lib/tezgah/mobil/render.ts` L1–3 `dukkan/render` ve `dukkan/copy` içe aktarır). Bir karar verilirse ikisi birlikte değerlendirilmelidir. Mobil → Oluşturucu köprüsü (`lib/tezgah/mobil/bridges.ts`) de ön-dolgu ile Oluşturucu'ya yönlendirir; Oluşturucu kapılanırsa bu köprü kapı sayfasına gider.

---

## 5. Çelişki matrisi (kod ↔ hedeflenen ticari kural)

| # | Hedeflenen kural | Mevcut kod/kopya | Dosya / bileşen | Durum |
|---|---|---|---|---|
| C1 | Analiz: 1 hesap = 1 ücretsiz | Hat B: var (`lifetime` satırı). Hat A: **yok** | `engine.ts` L137–150; `publish/route.ts` (tamamı); `public-tetkik-form.tsx` L26–35 | **Çelişki** |
| C2 | Analiz: 1 alan adı = 1 ücretsiz | Hat B: var (`tetkik_domain_claims`). Hat A: **yok**. Alt alan adı ayrı sayılır | `engine.ts` L153, L280; `site-address.ts` ~L99–111; `publish/route.ts` | **Çelişki** |
| C3 | Misafir ücretsiz hakkı hesaba bağlı | Misafir kovası çerez + IP karması; çerez silinince yenilenir | `lib/tezgah/guest-device.ts`; `quota.ts` `guestQuotaSubjectKey` | **Zayıf** |
| C4 | Alan adı hakkı sahibine ait | Sahiplik doğrulanmaz; üçüncü kişi hakkı yakabilir | `domain-claim.ts`; `engine.ts` L280–285 | **Boşluk** |
| C5 | Ana sayfa: doğru kural | `primaryQuota` "Misafir günde 3 … ayda 30" iki aracın altında | `public.ts` L84; `page.tsx` ~L270–278; `free-quota.ts` L10–11 | **Yanlış** |
| C6 | Ana sayfa CTA = kural uygulanan hat | CTA kilitsiz Hat A'ya gider; bench kartı Hat B'ye | `public.ts` L70–71 vs L102–107 | **Tutarsız** |
| C7 | `/tetkik` sayfası ürünü doğru anlatsın | Alt skor ve "eski → yeni" vaadi, kamu sonucunda yok | `app/(public)/tetkik/page.tsx` L28–38; `app/(public)/tetkik/[hash]/page.tsx` | **Fazla vaat** |
| C8 | Limit mesajı doğru çıkış yolunu söylesin | "Pro pakete geç / paket ile yeni analiz al"; Pro ek hak vermez | `catalog.ts` L102, L108; `quota.ts` `tezgahProPoolLimit` | **Yanlış yönlendirme** |
| C9 | Üye kapanış metni analiz dilinde | `TEZGAH_MEMBER_PAID_MESSAGE` ("Aylık ücretsiz …") | `quota.ts` `closedMessage` ~L488–507 | **Yanlış metin** |
| C10 | Hat A'da limit aşımı ürün dilinde | Genel 429 hız sınırı | `publish/route.ts`; `http-rate-limit.ts` ~L54 | **Eksik** |
| C11 | Alan adı kilidi önceden bildirilsin | Yalnız 402 sonrası görünür | `engine.ts` L153–162; `workbench.tsx` ~L1009–1021 | **Eksik** |
| C12 | Oluşturucu: statü tanımlı (ücretli/ücretsiz) | Tam ücretsiz, kapısız; "Sınırsız" | `catalog.ts` L129, L140–142, L116; `engine.ts` L66–81; `workbench.tsx` ~L1797 | **Hedef netleşmeli** |
| C13 | Oluşturucu: indirme kapısı (varsa) | Sunucu ZIP/HTML'i yanıt gövdesinde verir; istemci `Blob` ile indirir | `dukkan/generate/route.ts` L60–72; `dukkan-preview.tsx` L95–106 | **Mimari engel** |
| C14 | Oluşturucu: seviyeye göre fiyat | Seviye yetkisi yok; Pro seviye de açık | `dukkan/copy.ts` ~L22–26; `dukkan/schema.ts` L31 | **Yok** |
| C15 | Oluşturucu sayaç dürüstlüğü | Sabit `{1,1}` döner; "Sınırsız" etiketi ama misafir için 24/gün/IP hız kalkanı vardır | `dukkan/engine.ts` ~L66–81; `generate-guard.ts` L27–33; `workbench.tsx` ~L1797 | **Eksik beyan** |
| C16 | Fiyat sayfası Oluşturucu'yu anlatsın | Yok; ZIP "hesap açmadan da açık" satırı Pro'da duruyor | `public-vitrine.ts` L248 | **Eksik / yanıltıcı** |
| C17 | "Pro" tek anlam taşısın | Site seviyesi ve ücretli paket aynı ad | `dukkan/copy.ts` ~L22–26; `public-vitrine.ts` L243 | **Terim çakışması** |
| C18 | Mobil ile Oluşturucu tutarlı | Aynı model; ikisi birlikte yönetilmeli | `catalog.ts` L129–130; `mobil/render.ts` L1–3 | **Bağımlı** |

### Etkilenecek mevcut testler (bilgi — değiştirilmedi)

- `tests/ui/public-home-cta-surface.test.ts` L56–57 ve `tests/e2e/faz1-nav.spec.ts` L26: `primaryQuota` içeriğini kilitler (K1/C5).
- `tests/tezgah/quota.test.ts` L194–228, L247–249: `free_template` sınırsız, Pro `tetkik` limiti 1.
- `tests/tezgah/tetkik-engine.test.ts` ~L295–306: hesap ve alan adı kilidi davranışı.
- `tests/tezgah/dukkan-engine.test.ts`: sabit `remaining: 1 / limit: 1`.
- `tests/tezgah/faz3-gelir.test.ts` ~L179 ve `tests/ui/pricing-proof-surface.test.ts` ~L125, L140: `FREE_QUOTA_PUBLIC_LINE` kullanımını kilitler.

---

## 6. Uygulama seçenekleri (bu turda uygulanmadı)

### Bölüm A — Web Site Analizi

**A1. Metin hizalaması (kod davranışı değişmez).** Hat A'yı "ücretsiz ön skor", Hat B'yi "tam analiz (yönetici özeti, alt skor, metin önerileri)" olarak açıkça ayır. `primaryQuota`'yı araca özel yap; `/tetkik` TipPanel'i kamu sonucuna indir. *Artı:* sıfır risk, hızlı. *Eksi:* "1 alan adı = 1 ücretsiz" kuralı Hat A'da hâlâ uygulanmaz.

**A2. Kuralı Hat A'ya da uygula (kota + alan adı kilidi paylaşımı).** `publish` aynı aktör çözümlemesini ve `tetkik_domain_claims` kontrolünü kullanır. *Artı:* kural gerçekten tek. *Eksi:* girişsiz viral akış ve SEO girişi daralır; cüzdan yazmama ilkesi gevşer; paylaşılan rapor adresi akışı değişir.

**A3. Hat A'yı kapat, tek hat bırak.** `/tetkik` formu Hat B'ye (`/tezgah?tool=tetkik`) yönlendirsin. *Artı:* tek motor, tek kural. *Eksi:* `/tetkik/[hash]` paylaşım ve SEO kazancı kaybolur; LLM maliyeti artar.

**A4. Karma (önerilen yön, karar sizde).** Hat A kalsın ama: (a) alan adı başına tek **kamu raporu** (aynı host için son raporu yeniden göster; yeniden ölçüm kilitli), (b) ücretsiz yönetici özeti yalnız Hat B + çift kilit, (c) limit mesajı ürün dilinde. *Artı:* SEO girişi korunur, kötüye kullanım alan adına bağlanır, kural anlaşılır. *Eksi:* en çok iş; host başına önbellek politikası ve süre kararı gerekir.

**A-ortak düzeltmeler (hangi seçenek seçilirse):**
- `closedMessage` içinde `tetkik` için ayrı ücretli metin (aylık metin değil).
- Pro'nun analizde ek hak vermediği kararını netleştir: ya Pro `tetkik` limitini artır, ya da mesajlardan "Pro pakete geç" ifadesini kaldır ve yalnız tekil krediyi söyle.
- Alan adı kilidini arayüzde önceden göster (adres yazılınca peek, hak düşmeden).
- Alan adı sahipliği için hafif doğrulama (ör. meta etiketi/DNS TXT) veya kilidi yalnız "başarılı tam analiz"e bağlama.

### Bölüm B — Web Site Oluşturucu (+ Mobil)

Karar önce **ticari statü**: ücretsiz kalacak mı, indirme mi kapılanacak, yoksa tam lisans mı?

**B1. Mevcut durumu resmileştir (ücretsiz kal).** Katalog/vitrin kopyasına "Ücretsiz şablon — kayıt gerekmez" yaz; `primaryQuota` satırını araca göre düzelt; Pro seviye adını "Kurumsal" gibi bir adla ayır. *Artı:* ürün-pazar uyumu için düşük sürtünme. *Eksi:* gelir yok; ZIP'in değeri ücretsiz.

**B2. Önizleme açık + indirme (HTML/ZIP) paket/kredi kapılı.** Üretim ve iframe önizleme ücretsiz kalır; **sunucu** `html` ve `zipBase64` alanlarını yalnız hak/kredi doğrulanırsa döndürür (önizleme için ayrı, filigranlı/kırpılmış `previewHtml`). Hak: ya `lite` havuzundan 1 hak/indirme, ya ayrı kredi birimi. *Artı:* "dene–gör–öde" akışı; mevcut kredi ve Pro altyapısı yeniden kullanılır. *Eksi:* mimari değişiklik gerekir (bugün indirme istemci tarafı); idempotency/`hold` akışı eklenmeli; seviye başına fiyat kararı gerekir; test setleri güncellenir.

**B3. Tam lisanslı (üretim de kapılı).** Üretim uç noktası kredi/Pro olmadan yanıt vermez; yalnız örnek galeri açık. *Artı:* maksimum gelir kontrolü. *Eksi:* girişsiz keşif kaybolur; ana sayfa "Web Siteni Oluştur" vaadi ve kayıtsız anlatı değişir; dönüşüm düşer.

**B4. Seviye bazlı kapı.** Basit ücretsiz; Standart ve Pro (Schema/SEO paketi, `robots.txt` + `schema.jsonld`) kredi/Pro ile açılır. Sunucu `level` doğrulaması eklenir. *Artı:* fiyat–değer doğal örtüşür. *Eksi:* "Pro" ad çakışması çözülmeli; seviye başına fiyat tablosu ve kopya gerekir.

**B-ortak:**
- Mobil (`free_template`) kararı Oluşturucu ile birlikte verilmeli (`mobil/render.ts` aynı çekirdeği kullanır). Yalnız birini kapılamak diğerini yan kapı yapar.
- "Sınırsız" etiketi ve sabit `{1,1}` sayaç (`dukkan/engine.ts`) seçilen modele göre gerçek sayaçla değiştirilmeli veya kaldırılmalı.
- `public-vitrine.ts` L248 ("Word, PDF ve zip indirmeleri … hesap açmadan da açıktır") seçilen modele göre yeniden yazılmalı.

### Önerilen karar sırası

1. Hat A'nın kaderi (A1 / A2 / A3 / A4) — çünkü ana sayfa CTA'sı ve `primaryQuota` buna bağlı.
2. Oluşturucu statüsü (B1 / B2 / B3 / B4) ve Mobil'in aynı karara dahil edilmesi.
3. Kopya turu: `public.ts`, `free-quota.ts` kullanım yerleri, `/tetkik` sayfası, `guides.ts`, `public-vitrine.ts`.
4. Test güncellemesi (§5 listesi) ve ardından `.cursorrules` §4'teki bitiş komutları (`npx tsc --noEmit`, `npx vitest run`, `npm run verify:api-auth -- --check`; içerik/şablon değişirse ek doğrulamalar; kasa/ödeme dokunulursa PayTR doğrulamaları).

---

## 7. Kapsam dışı ve sınırlar

- Üretim veritabanı, canlı fiyat kataloğu ve gerçek kullanım sayıları incelenmedi; yalnız kaynak kod okundu.
- Kredi birim fiyatı ve Pro fiyatı canlı kataloğa bağlıdır (`readTezgahPackAmount`, `catalog.findActiveEntry("tezgah","pro")`); kodda sabit tutar okunmadı.
- `.system_docs` içindeki anayasa ve ürün vitrini belgeleri bu turda okunmadı; hedef ticari kural kullanıcı talebinden alındı. Belge ile kod arasında ayrıca bir uyumsuzluk varsa `.cursorrules` gereği kod/yapılandırma belgeye göre eşitlenir; bu rapor o karşılaştırmayı yapmaz.
