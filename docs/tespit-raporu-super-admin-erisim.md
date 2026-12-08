# Tespit raporu — `SUPER_ADMIN` / `yapinet360@gmail.com` uygulama geneli erişim

- **Tarih:** 8 Aralık 2026
- **Kapsam:** Yalnız okuma. Ürün kodu, test, şema ve kopyaya dokunulmadı. Tek yazılan dosya bu rapordur.
- **Yöntem:** Kaynak okuma. `tsc` / `vitest` / ops doğrulama betikleri çalıştırılmadı; bulgular kod okumasına dayanır.
- **Soru:** `yapinet360@gmail.com` / `SUPER_ADMIN` tüm ücretli ve ücretsiz fonksiyonlara sınırsız erişiyor mu?

---

## 0. Yönetici özeti

**Hayır — tam sınırsız erişim yoktur.**

`SUPER_ADMIN` bir **idari kimlik kapısıdır** (admin sığınakları, denetim satırı, Akademi izleme muafiyeti). Tezgâh kota/kredi, Tetkik çift kilidi, şablon ücretli seviyeleri, Hosted Site aboneliği, E-Ticaret lisansı, YetkinHibe dosya tahsilatı, Kariyer yayın lisansı ve Görsel Stüdyo üretim hakkı bu kimliği **okumaz**; normal üye gibi PayTR / Pro / kredi / kota ister.

| Alan | `SUPER_ADMIN` bypass? |
|---|---|
| Admin konsolu / ops / sosyal / destek / katalog yazımı | Evet (kimlik kapısı) |
| Akademi ders oynatıcı / kilitli içerik izleme | Evet (`admin-bypass`; nakit satır açmaz) |
| Akademi sınav / sertifika (üretimde) | Hayır (gerçek satır + müfredat ister) |
| Tezgâh genel kota & kredi | Hayır |
| Web Site Analizi (ömür boyu 1 + alan adı kilidi) | Hayır |
| Web Site Oluşturucu / Mobil Vitrin (Basit indirme, Standart/Kurumsal) | Hayır |
| Hosted Sites (active / domain / sohbet revizyonu) | Hayır |
| E-Ticaret lisansı | Hayır |
| YetkinHibe proje dosyası | Hayır |
| Kariyer / YetkinCV yayın | Hayır |
| Görsel & Ürün Stüdyosu (`studio-photo`) | Hayır |

---

## 1. Rol tanımı ve kaynağı

### 1.1 Veritabanında rol yok

- `User` (`prisma/schema/kernel.prisma`) alanları: `id`, `email`, `displayName`, `locale`, `timeZone`. **`role` / `SUPER_ADMIN` kolonu yoktur.**
- Audit yorumu da bunu sabitler: *«Rol tablosu yoktur. Yazılan kimlik yalnız `SUPER_ADMIN_USER_ID` UUID'sidir.»* (`lib/kernel/admin/audit-log.ts`).
- Akademi erişim yorumu: *«Prisma `role` kolonu yok. Tek kapı `isSuperAdminActor`.»* (`lib/academy/access.ts`).

Yetki **Auth JWT oturumu + ortam değişkenleri** ile çözülür; Profile / User satırından rol okunmaz.

### 1.2 Ortam ve e-posta whitelist (SSOT)

Kaynak: `lib/kernel/auth/super-admin.ts`.

| Kaynak | Rolü |
|---|---|
| `CANONICAL_SUPER_ADMIN_EMAIL` | Kanonik admin e-postası. Geliştirmede boşsa varsayılan **`yapinet360@gmail.com`**. Üretimde env boşsa kanonik e-posta **açılmaz** (fail-closed). |
| `SUPER_ADMIN_USER_ID` | Auth kullanıcı UUID'si. Üretimde **zorunlu**; boşsa yerleşik kutu dahil kimse admin olmaz (T-03). |
| `CITIZEN_TEST_ACCOUNT_EMAIL` (`yetkin.vision@gmail.com`) | Bu adres env'e yazılsa da Super Admin **olamaz**. |
| Supabase `app_metadata` / JWT `role` claim | **Okunmaz**; yetki vermez. |

`isSuperAdminActor` kuralları (özet):

1. Yerleşik kutu (`yapinet360@gmail.com`) + (geliştirmede doğrulanmış e-posta **veya** üretimde `SUPER_ADMIN_USER_ID` birebir eşleşmesi) → açık.
2. Üretimde yerleşik kutu UUID eşleşmezse → kapalı + uyarı logu.
3. Başka e-posta: üretimde **hem** kanonik e-posta env **hem** UUID eşleşmesi; geliştirmede doğrulanmış kanonik e-posta **veya** UUID.
4. `email_confirmed_at` yoksa admin yoktur — istisna: yerleşik kutu + UUID bağlanmışsa kurtarma kapısı.

Env şeması: `lib/kernel/env.ts` (`SUPER_ADMIN_USER_ID`, `CANONICAL_SUPER_ADMIN_EMAIL` optional). Üretim build hazırlığı `SUPER_ADMIN_USER_ID` boşsa engelleyici sayar (`scripts/ops-runtime-readiness-lib.ts`, T-03).

### 1.3 Oturum çözümleyiciler

| Kapı | Dosya | Davranış |
|---|---|---|
| `requireSession` / `getSession` | `lib/kernel/auth/require-session.ts` | Supabase `getUser` → `{ id, email, emailConfirmedAt }`. Rol alanı yok. |
| `requireSuperAdmin` / `resolveSuperAdminAccess` | `lib/kernel/auth/require-super-admin.ts` | `requireSession` + `assertSuperAdminActor` / `isSuperAdminActor`. |
| Kenar `auth = "admin"` | `lib/kernel/security/edge-api-auth.ts` | Aynı SSOT: JWT + `isSuperAdminActor`. |
| `resolveTezgahActor` | `lib/tezgah/guest-device.ts` | Yalnız `{ userId, guest }`. **Super Admin bilmez**; üye kimliği veya misafir cihaz kovası. |

`SessionUser` (`lib/kernel/auth/ids.ts`): `id`, `email`, `emailConfirmedAt?`. Display name / role yok.

### 1.4 Supabase Auth «Display name» yetki vermez

- Kayıtta `user_metadata.display_name` / `full_name` yazılır (`lib/kernel/auth/signup-metadata.ts`); `public.users.display_name` profil/sertifika etiketi içindir.
- `isSuperAdminActor` **yalnız** `id` + `email` + `emailConfirmedAt` okur.
- Supabase Dashboard «Display name» alanı **görsel / profil etiketidir**; üretim fonksiyonlarına veya admin sığınağına yetki **açmaz**.

---

## 2. Modül bazlı kapı ve kota denetimi

### 2.1 Tezgâh genel kota & kredi (`quota.ts`, `paid-lane.ts`)

**Bypass yok.**

- `peekTezgahQuota` / `consumeTezgahQuota`: `isSuperAdminActor` import/çağrısı yok.
- `unlimited: true` yalnız `poolKey === "free_template"` için (`unlimitedSnapshot`).
- Ücretli hat Pro aboneliği (`tezgahSubscription` ACTIVE + `expiresAt`) veya `tezgahCreditBalance` okur (`paid-lane.ts` → `readTezgahProActive` / `readTezgahCreditRemaining`).
- Aktör yolu: `resolveTezgahActor(session.id)` — admin e-postası kota tavanına etki etmez.

Sonuç: `SUPER_ADMIN` misafir/üye/Pro/kredi kurallarına tabidir (ör. ücretsiz üye aylık 30, misafir günlük 3, Pro 500 / 30 gün penceresi — `lib/tezgah/catalog.ts`).

### 2.2 Web Site Analizi (`tetkik/engine.ts`, `public-gate.ts`)

**Bypass yok.**

Çift kilit (`public-gate.ts` yorum + kod):

1. Hesap (veya misafir kova) başına ömür boyu 1 — `tetkik` havuzu, `lifetime` (`TEZGAH_TETKIK_LIFETIME_LIMIT = 1`).
2. Alan adı başına 1 ücretsiz — `tetkik_domain_claims` (`claimTetkikDomain` / `isTetkikDomainClaimed`).

`generate` ve kamu `publish` kapıları aynı kota/claim yollarını kullanır; Super Admin şubesi yoktur. Pro da `tetkik` için ek hak vermez (yorum: ömür boyu 1). Hak bitince çıkış yolu tekil kredidir.

### 2.3 Web Site Oluşturucu & Mobil Vitrin (`dukkan`, `mobil`, `template-gate.ts`)

**Bypass yok.**

`openTemplateGate`:

| Seviye / teslimat | Kapı |
|---|---|
| Basit + `preview` | Ücretsiz; hak düşmez (`dukkan/engine.ts`) |
| Basit + `download` / Mobil indirme | `mode: "download"` → `consumeTezgahQuota` (`lite`) |
| Standart / Kurumsal | `mode: "paid"` → `consumeTezgahPaidOnlySlot` (Pro veya tekil kredi; ücretsiz hak yetmez) |

Hiçbir yerde `isSuperAdminActor` yok. Super Admin Standart/Kurumsal veya tam HTML/ZIP için **kredisiz/aboneliksiz** geçemez.

### 2.4 Hosted Sites (`lib/tezgah/hosting/*`)

**Bypass yok.** `hosting/` altında `SUPER_ADMIN` / `isSuperAdmin` eşleşmesi yok.

| İşlev | Kapı |
|---|---|
| `active` + süre | PayTR CLEARED → `fulfillHostedSiteOrder` (`subscription.ts`). Yeni site `draft` + `basit` doğar; yayına alma abonelik teslimidir. |
| Özel domain | `checkHostedSiteDomainGate`: `status === "active"`, süre dolmamış, tier `standart` \| `kurumsal` (`plans.ts` / `attach-domain.ts`). |
| Sohbet revizyonu | `reviseHostedSite`: canlı abonelik + `revisionQuotaRemaining > 0` atomik düşüm (Basit 5 / Standart 15 / Kurumsal 40). |

Super Admin PayTR olmadan siteyi `active` yapamaz, domain bağlayamaz, sınırsız revizyon kullanamaz.

### 2.5 Diğer dikeyler

#### E-Ticaret lisansı (`lib/commerce/*`)

**Bypass yok.** `lib/commerce` içinde `isSuperAdmin` / `SUPER_ADMIN` yok. Plan kapıları (`plan-gates.ts`), abonelik checkout, `allowsOutgoing` lisans okuması normal mağaza/PayTR akışına bağlıdır.

#### YetkinHibe proje dosyası (`lib/tezgah/grant/*`, `lib/yetkinhibe/*`)

**Bypass yok.** Tam dosya `paid-dossier.ts` + katalog tutarı (`hibe/dossier`); `prepaid` rezervasyon / DEBIT. `lib/yetkinhibe` ve `lib/tezgah/grant` Super Admin okumaz. Günlük ücretsiz hat varsa o da `consumeTezgahQuota` ile düşer — admin istisnası yok.

#### Kariyer / YetkinCV (`lib/career/*`)

**Bypass yok.** Yayın `career-license:yetkincv-publication` + PayTR CLEARED (`yetkincv-publication.ts`). `lib/career` Super Admin import etmez.

#### Görsel & Ürün Stüdyosu (`studio-photo`)

**Bypass yok.** `lib/tezgah/pro/studio-photo-engine.ts` → `consumeTezgahQuota(..., "lite")` + kredi settle. Canlı ürün stüdyosu Tezgâh `lite` havuzundadır; arşiv `archived/lib/studio` canlı referans değildir.

#### Akademi (karşılaştırma — ürün muafiyeti var)

**İzleme bypass var; nakit / sınav muafiyeti sınırlı.**

- `hasAcademyAdminBypass` = `isSuperAdminActor` → `resolveAcademyEntitlement` `admin-bypass` ile ders/oynatıcı açar.
- Üretimde sıfır harçlı `sa_grant` kalıcı yazımı **kapalı** (`isZeroFeeAcademyGrantOpen` → `NODE_ENV !== "production"`).
- Ops `POST .../admin/ops/grant` üretimde `OPS_GRANT_CLOSED`.
- Yorum: sınav ve sertifika bu muafiyetle atlanmaz; üretimde gerçek satır + bitmiş müfredat ister.

#### Junior

`isJuniorAuditActor` Super Admin'i denetim aktörü sayar (`junior-gate.ts`); bu **ürün ücretsizleştirme** değildir, beta/denetim izin listesi ile aynı sınıftadır.

#### Freelancer

`isSuperAdminActor` yalnız eksik `public.users` satırında `ensureUser` tohumu için (`freelancer/engine.ts`); ilan/ödeme duvarı bypass'ı değildir.

---

## 3. Sonuç tablosu ve öneri

### 3.1 Araç / yüzey matrisi

| Araç / yüzey | Super Admin durumu | Kanıt özeti |
|---|---|---|
| `/admin/*`, ops, sosyal, destek, katalog PATCH, grant-calls | **Açık** (kimlik) | `requireSuperAdmin` / `auth: "admin"` |
| Akademi ders izleme / Antre içerik | **Açık** (muafiyet) | `admin-bypass`; nakit satır yazılmaz |
| Akademi sa_grant (lab) | Lab açık / **üretim kapalı** | `isZeroFeeAcademyGrantOpen` |
| Akademi sınav & sertifika (üretim) | **Kilitli** (normal kural) | access.ts yorumları |
| Tezgâh ücretsiz aylık / misafir günlük | **Normal kullanıcı** | `quota.ts` admin yok |
| Tezgâh Pro / tekil kredi tüketimi | **Normal kullanıcı** | `paid-lane.ts` |
| Tetkik ömür boyu 1 + domain claim | **Kilitli** | `public-gate.ts` / `engine.ts` |
| Dukkan Basit önizleme | **Açık** (herkese ücretsiz) | seviye kuralı; admin özel değil |
| Dukkan Basit indirme / Mobil ZIP | **Normal kullanıcı** (kota/kredi) | `template-gate` `download` |
| Dukkan Standart / Kurumsal | **Kilitli** (Pro/kredi) | `template-gate` `paid` |
| Hosted `active` / domain / revise | **Kilitli** (PayTR abonelik) | `subscription.ts`, `revise.ts` |
| E-Ticaret plan / sync lisansı | **Kilitli** | commerce Super Admin yok |
| YetkinHibe tam dosya | **Kilitli** (ödeme/prepaid) | `paid-dossier.ts` |
| Kariyer YetkinCV yayın | **Kilitli** | publication license |
| `studio-photo` | **Normal kullanıcı** (lite kota) | `studio-photo-engine.ts` |
| Display name / User.role | **Yetki yok** | kolon/rol yok; SSOT e-posta+UUID |

### 3.2 Güvenli sınırsız erişim önerisi (bu turda kod yok)

Amaç: yalnız **gerçek** `isSuperAdminActor` için ürün kapılarını açmak; misafir, vatandaş test hesabı ve normal üyeye sızdırmamak.

1. **Tek yardımcı, tek SSOT**  
   Örn. `assertProductAdminBypass(actor)` → içeride yalnız `isSuperAdminActor({ id, email, emailConfirmedAt })`. E-posta string karşılaştırması, Display name, `app_metadata.role`, istemci bayrağı **yasak**.

2. **Aktöre e-posta taşı**  
   Bugün `resolveTezgahActor` yalnız `userId` verir. Bypass için oturumdan `{ id, email, emailConfirmedAt }` geçirilmeli; misafir kovasında (`guest: true`) bypass **asla** açılmamalı.

3. **Kapı noktalarına dar ek**  
   - `peek`/`consume` Tezgâh: admin ise `unlimitedSnapshot` benzeri, sayaç yazmadan `allowed: true` (veya ayrı `lane: "admin"`).  
   - Tetkik: lifetime + domain claim peek/claim atlanır; yine yalnız admin aktör.  
   - `openTemplateGate`: `download` ve `paid` admin için açık.  
   - Hosting: `active` / domain / revise için admin grant yolu — tercihen **audit satırı** (`writeSuperAdminAudit`) ile; sessiz `status=active` yazımı önerilmez.  
   - Commerce / Hibe / Kariyer: aynı helper; lisans satırı uydurmak yerine «erişim kararı» katmanında bypass (Akademi `admin-bypass` modeli).

4. **Fail-closed üretim kilidi korunur**  
   Üretimde `SUPER_ADMIN_USER_ID` + kanonik e-posta bağını gevşetme. Bypass helper env boşken `false` dönmeli.

5. **Denetim ve test**  
   - Her bypass yolunda `super_admin_audit_logs` veya yapılandırılmış log.  
   - Testler: `yetkin.vision@gmail.com` ve rastgele üye → bypass yok; yalnız bağlı UUID+e-posta → var.  
   - Kenar `auth: "admin"` ile ürün generate uçlarını karıştırma; ürün uçları `session` + helper kalsın.

6. **Kapsam seçimi**  
   Operatör «tüm ücretli araçlar» isterse Tezgâh+Hosted+Commerce+Hibe+Kariyer tek PR’da değil, dikey dikey mühürlü kapı; Akademi zaten izleme muafiyetine sahip — sınav/sertifikayı bilerek dışı bırakın.

---

## 4. Kısa hüküm

`yapinet360@gmail.com`, env’de `SUPER_ADMIN_USER_ID` (ve üretimde kanonik e-posta) ile bağlandığında **admin sığınaklarını** ve **Akademi izleme muafiyetini** açar. Tezgâh ve diğer ticari dikeylerde kota, kredi, abonelik ve lisans kapıları **Super Admin’i tanımaz**; hesap normal vatandaş gibi kilitlenir. Display name yetki değildir. Tam sınırsız ürün erişimi isteniyorsa yalnızca `isSuperAdminActor` SSOT’una bağlı, misafire kapalı, audit’li bir ürün bypass katmanı ayrıca tasarlanmalıdır — bu denetimde koda dokunulmamıştır.
