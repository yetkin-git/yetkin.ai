# 17. V2 Halka 4 — Süper Admin Kokpiti (`/admin`) & Cüzdan / Finansal Mutabakat (`/cuzdan`) — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok) — **İkinci Dövme / V2 Muhkemleştirme · Halka 4**  
**Tarih:** 2026-12-14  
**Rol:** Baş Mimarı + Baş Güvenlik Mühendisi + FinTech Operasyon Uzmanı  
**Kapsam:** Süper Admin erişim kalkanı; fiyat kataloğu / lisans boşluğu / canlı şalter / denetim izi; kullanıcı cüzdanı ve ödeme dönüş şeffaflığı.  
**Önceki zincir:** `docs/14-v2-halka1-*`, `docs/15-v2-halka2-*`, `docs/16-v2-halka3-*`. Bu belge yeni halkayı açar; önceki tedavileri kopyalamaz.  
**Sınır:** Canlı env / prod DB / gerçek PayTR iade çağrısı yok. Bulgular yalnız kaynak kod + mevcut test sözleşmelerine dayanır. Satır numaraları denetim anındaki dosya hâline göredir.

---

## 0. Yöntem

| Terim | Anlam |
|---|---|
| **Çift kapı** | Kenar (`ROUTE_AUTH_MAP` / `decideEdgeApiAuth`) + handler (`requireSuperAdmin`) + loader (`isSuperAdminActor`) |
| **Sert mühür** | Mutasyon, `writeSuperAdminAudit` false/kaçırırsa geri alınır (`SUPER_ADMIN_AUDIT_SEAL_MISSED`) |
| **Yumuşak mühür** | Mutasyon kalır; denetim satırı yazılmazsa yalnız log / sessiz `false` |
| **Kör nokta** | Ops görür ama tek tık onarım / heal yolu yok |
| **P0** | Yetki sızıntısı, mali mutabakat kırığı veya denetim izi olmadan kritik şalter |
| **P1** | Operatör / vatandaş sürtünmesi; destek üretir; şeffaflık eksiği |
| **P2** | UX / dil / sayfalama / dönüş yolu parlatma |

### Yol düzeltmesi (beklenen → gerçek)

| Beklenen | Gerçek |
|---|---|
| `app/**/admin/**` + `app/api/**/admin/**` | `app/(kernel)/admin/**` + `app/api/(kernel)/admin/**` (URL’de grup yok) |
| Lisans boşluğu «onar» (lisans bas) | Yalnız **tam tutar kart iadesi** (`license-gap-refund`); heal API yok |
| Oda kill-switch `/admin` UI | **Yok.** Env + CLI günlük: `scripts/ops-super-admin-room-flag.ts` |
| Fatura künyesi `/cuzdan` | **Yok.** Ev: `/profil#fatura-kunyesi` (`PROFILE_BILLING_SECTION_ID`) |
| Sipariş durumu listesi `/cuzdan` | **Yok.** Yalnız ledger + dönüş anlık `merchant_oid` |

---

## 1. Süper Admin Erişim Güvenliği ve Yetkilendirme Kalkanı

### 1.1 SSOT — kim admin?

Tek kapı: `isSuperAdminActor` (`lib/kernel/auth/super-admin.ts` L152–176).

| Kural | Kanıt |
|---|---|
| Prisma `role` kolonu yok | Dosya başı + `require-super-admin.ts` L10–14 |
| E-posta doğrulanmamışsa admin yok (istisna: yerleşik kutu + UUID) | L160–161, L131–141 |
| Vatandaş test kutusu (`yetkin.vision@…`) asla admin değil | L163–164, L16 |
| Üretimde `SUPER_ADMIN_USER_ID` boş → **fail-closed** (kimse admin değil) | L166–169; T-03 `scripts/ops-runtime-readiness-lib.ts` |
| Üretimde kanonik e-posta **ve** UUID birlikte | L170 |
| Geliştirmede kanonik e-posta veya UUID yeter | L172–175 |

Handler kapısı: `requireSuperAdmin` → `requireSession` + `assertSuperAdminActor` (`lib/kernel/auth/require-super-admin.ts` L16–19).  
Sayfa kapısı: `resolveSuperAdminAccess` → `unauthenticated` / `forbidden` / `ok` (L22–30).

### 1.2 Kenar API — `ROUTE_AUTH_MAP` + `decideEdgeApiAuth`

Tüm canlı admin API rotaları haritada `admin` (veya bilinçli `closed`):

| Yol | Kind | Not |
|---|---|---|
| `/api/admin/ai-models` … `/api/admin/support` (23 satır) | `admin` | `route-auth-map.ts` L26–49 |
| `/api/admin/curriculum-revisions` | `closed` | API 410; sayfa arşiv UI (`curriculum-revisions/route.ts` L7–15) |
| Haritada olmayan `/api/*` | kenar **404** | `edge-api-auth.ts` L179–181 |

Kenar admin kararı (`edge-api-auth.ts` L192–204): doğrulanmış JWT + `isSuperAdminActor({ id, email, emailConfirmedAt })`. Oturumlu vatandaş → **403**. Misafir → **401**.

Her `route.ts` ayrıca `export const auth = "admin"` ve gövdede `requireSuperAdmin(request)` taşır (24/24 canlı admin handler; curriculum `closed` istisna). Çift kapı tutarlı.

`app/api/(kernel)/admin/b2b/prepare.ts` **rota değildir** (yardımcı); harita sapması yok.

### 1.3 Sayfa sığınağı — kenar oturum, RSC admin

| Katman | Ne yapar | Kanıt |
|---|---|---|
| Kenar | `/admin` öneki oturumsuz → `auth-307` | `PROTECTED_KERNEL_PATHS` L65; `isProtectedKernelPath` L229–234; `decideEdgeAction` L343–349 |
| Kenar | Admin **rolü** kontrol etmez (yalnız session JWT) | `decideEdgeAction` imzası `sessionVerified: boolean` |
| RSC | Tüm 8 admin sayfası `resolveSuperAdminAccess` | `page.tsx` (admin, ops, catalog, b2b, outreach, social, support, curriculum-revisions) |
| Loader | Prisma öncesi `isSuperAdminActor` | `load.ts` L104–105, `ops-load.ts` L31–32, `funnel-load.ts`, `social-load.ts`, `b2b-load.ts`, … |

**Verdict güvenlik:** Misafir ve normal oturumlu kullanıcı admin **API** ve **veri** yükleyemez. Kenarda oturumlu vatandaş HTML iskeletini alabilir; RSC `Forbidden` basar, board yüklenmez (`admin/page.tsx` L56–62, L145–148). Bu savunma derinliği bilinçli; yetki sızıntısı kanıtı yok.

### 1.4 Açık / eksiklik (güvenlik ekseni)

| Bulgu | Severity | Kanıt |
|---|---|---|
| Kenar sayfa katmanında admin allowlist yok — yalnız oturum | P2 (bilinçli) | `decideEdgeAction` L343–349 vs API L192–204 |
| `/admin/ops` (ve diğer alt yollar) giriş sonrası `next` kaybolur; yalnız `/admin` ve `/admin/catalog` → `ADMIN_CATALOG_LOGIN_NEXT` | P2 UX | `edge-guard.ts` L41–45, L345–348 |
| `Forbidden` bileşeni `/admin` varlığını doğrular (enumeration) | P2 | Tüm admin sayfaları |
| Geliştirmede e-posta ile admin açılıp UUID eşleşmezse mutasyonlar sert mühürde patlar | P1 lab | `audit-log.ts` L91–95 + `isSuperAdminActor` L172–173 |

**Bölüm 1 özeti:** Admin API haritası eksiksiz ve fail-closed. Sayfa + loader + handler üçlüsü süper admin doğrulamasını istisnasız uygular. Normal kullanıcı / misafir için kritik açık **yok**; kenar sayfa katmanı rol değil oturum keser.

---

## 2. Süper Admin Operasyon Araçları

### 2.1 Operatör envanteri (`/admin` + `/admin/ops`)

| Araç | Yüzey | Mutasyon API | Audit action | Sert mühür? |
|---|---|---|---|---|
| `PriceCatalogEntry` tutar aç/güncelle | `/admin`, `/admin/catalog` | `PATCH/POST /api/admin/catalog` | `catalog_price` | Evet (`prisma-catalog-write.ts` L106–114, L143–151) |
| Kurs yayın | katalog listesi | `/api/admin/catalog/publish` | `catalog_publish` | Evet (`prisma-course-publish.ts`) |
| Sıfır harçlı akademi bağışı | `/admin/ops` | `/api/admin/ops/grant` | `license_grant` | Evet; **üretimde kapalı** (`access.ts` L49–53, `grant/route.ts` L21–23) |
| Sertifika iptal | ops | `/api/admin/ops/certificate-revoke` | `certificate_revoke` | Evet |
| License-gap **iade** (tam tutar) | ops gap listesi | `/api/admin/ops/license-gap-refund` | `manual_refund` | Evet (`license-gap-refund.ts` L37–45) |
| İşveren doğrulama | ops | `/api/admin/ops/employer-verify` | `employer_verify` | Evet |
| Sosyal canlı şalter (autopublish / kanal) | `/admin/social` | `/api/admin/social` | `social.settings` | **Hayır — yumuşak** |
| B2B outbound şalter | `/admin/b2b` | `/api/admin/b2b` | `b2b_switch` | **Hayır — yumuşak** |
| Destek masa mutasyonları | `/admin/support` | `/api/admin/support` | `support.*` | Evet (`support/write.ts`) |
| Oda bayrağı (ürün kill-switch) | **UI yok** | CLI env + `ops-super-admin-room-flag.ts` | `room_flag` | CLI; env değişimi betikten bağımsız |

Ops UI eylemleri (`components/kernel/admin-ops-actions.tsx` L19, L109–241): yalnız `grant` · `revoke` · `refund` · `employerVerify`. Kullanıcı/sipariş arama yok; bağış **UUID** ister (`ops-desk.ts` L142–144: e-posta araması reddedilir).

### 2.2 License-gap — tespit var, onarım yarım

**Tespit:** CLEARED lisans siparişi ↔ koltuk karşılaştırması (`lib/kernel/payments/license-gap.ts`). Ürünler: academy, junior, commerce, career, hosted, tezgah (L34–98). Anomali `payment_anomalies.kind = license_gap` (L347+). Cron: `/api/cron/license-gap`.

**Kokpit:** `/admin/ops` snapshot + sayaçlar (`ops/page.tsx` L47–60, L117–120); gap satırları maskeli kullanıcı ile listelenir (`ops-desk.ts` L247–256).

**Onarım:** Tek tık = **kart iadesi** (`refundLicenseGapExact`). Serbest tutar yok (`OPS_FREE_AMOUNT_ERROR`, L25–26, L189–190).

Dosya başı açık sözleşme (L1–6):

> Sapma cüzdanı düzeltmez ve CREDIT yazmaz.

**Heal / lisans basma yolu yok** (`missing_purchase` için grant API yok). Akademi bağışı üretimde kapalı → ödenmiş ama tanımsız akademi lisansı için operatörün kokpitteki tek düğmesi iade. Junior / commerce / hosted / tezgah / career için bağış benzeri heal de yok.

### 2.3 Canlı yayın kilidi / kill-switch

| Şalter türü | Nerede | Audit |
|---|---|---|
| Sosyal autopublish + kanal + Gemini | `/admin/social` → `updateSocialSettings` | `social.settings` — yazım sonrası `sealSocialAudit`; `false` dönüş **yutulur** (`social-settings.ts` L121–126, L147–157) |
| Oda bayrağı (`DronBayrakları` / env) | Vercel/env + CLI günlük | `room_flag`; betik env’i **değiştirmez**, yalnız iz yazar (`ops-super-admin-room-flag.ts` L6–7, L58–61) |
| `/admin` UI oda kapatma | **Yok** | `AdminShelterActions` yalnız link şeridi |

### 2.4 Denetim izi tutarlılığı

**Sert mühür ailesi (fail-closed):** `catalog_price`, `catalog_publish`, `license_grant`, `manual_refund`, `certificate_revoke`, `employer_verify`, `offer_request_status`, `ai_model_bind`, `support.*`.

**Yumuşak mühür ailesi (mutasyon kalır, satır kaçabilir):**

| Modül | Davranış | Kanıt |
|---|---|---|
| `social-settings` / `social-write` | `writeSuperAdminAudit` false → throw yok; catch yalnız gerçek throw | `social-settings.ts` L147–157; `social-write.ts` L1201–1217 |
| `b2b-write` | Aynı yumuşak `sealAudit` | `b2b-write.ts` L50–66 |
| `outreach/write` | `audit_missed` log; mutasyon durmaz | `outreach/write.ts` L46–50 |

`planSuperAdminAuditInsert` aktör ≠ `SUPER_ADMIN_USER_ID` ise **null** döner, satır açılmaz (`audit-log.ts` L91–95). Üretimde admin olmak zaten UUID ister → pratikte aktör eşleşir; yine de yumuşak yollar `false`’u kontrol etmez.

Ops mühür masası son **24** satır (`ops-load.ts` L11, L85–95). `/admin` üzerindeki `AdminAuditChambers` canlı audit listesi değildir — sığınak linkleri (`admin-audit-chambers.tsx` L10–33).

### 2.5 Diğer kör noktalar

| Kör nokta | Etki |
|---|---|
| PENDING PayTR listesi salt okunur; kokpitten force-reconcile yok | Cron `/api/cron/paytr-reconcile` ayrı; ops tek tık yok |
| Escrow «ghost» sayacı salt okunur | `ops-load.ts` L68–84; onarım UI yok |
| Kullanıcı/sipariş inceleme: e-posta/oid arama yok | Destek UUID/merchantOid’i dış kanaldan getirmek zorunda |
| Üretimde grant kapalı | License-gap heal yokluğu ile birleşince akademi sapması = iade veya manuel DB/script |

**Bölüm 2 özeti:** Fiyat ve mali iade yolları sert mühürlü ve sağlam. Lisans boşluğunda **onarım = iade**; ürün teslimi heal’i yok (P0 ops). Sosyal/B2B/outreach şalterlerinde denetim yumuşak (P0/P1 denetim). Oda kill-switch kokpitte yok (P1).

---

## 3. Kullanıcı Cüzdanı (`/cuzdan`) ve Finansal Şeffaflık

### 3.1 Sayfa envanteri

`app/(kernel)/cuzdan/page.tsx`:

| Beklenen | Durum | Kanıt |
|---|---|---|
| Oturum zorunlu | Var | `requirePageSession` L31; kenar `/cuzdan` korumalı |
| Bakiye (TRY) | Var | `loadWalletBoard` + `StatGrid` L51–86 |
| CREDIT / DEBIT geçmişi | Var (Giriş / Harcama) | `LedgerHistory` + `ledgerDirectionLabel` (`display.ts` L6–8) |
| Son N satır + dürüst kesme | Var | `WALLET_LEDGER_TAKE = 50`; sayfalama yok (`display.ts` L3–4; `ledger-history.tsx` L76–80) |
| Kart yükleme | Var | `WalletTopUpForm` L89–95 |
| Bakiye iade düğmesi | Bilinçli yok | L97–100 (P0-04 kredi kuralı) |
| Sipariş durumları (`PaymentOrder`) | **Yok** | Sayfada `paymentOrder` yok |
| Fatura künyesi | **Yok** | `loadIdentityBoard` yalnız displayName (L51–54); fatura `/profil#fatura-kunyesi` |
| Defter okunamazsa sahte satır | Yok (dürüst) | `loadWalletBoard` null → unbound band L105–109 |

### 3.2 `CuzdanReturnSignal` ↔ defter

Sözleşme sağlam (`cuzdan-return-signal.tsx` L10–18; `verified-purchase.ts` L10–16, L41–70):

- Başarı yalnız sunucu `PAID`/`CLEARED` + oturum sahibi (IDOR kilidi).
- `sonuc=ok` yok / kullanılmaz.
- PENDING → poll + timeout bandı (L29–31, L131–149, L188–218).
- GA4 `purchase` idempotent `sessionStorage`.

**Kafa karıştıran noktalar:**

| Nokta | Neden | Severity |
|---|---|---|
| Başarı metni: «Bakiyen ve satın aldığın paket hesabına işlendi.» (kurumsal/career hariç) | Akademi / junior / hosted lisansları çoğu zaman **wallet CREDIT yazmaz**; kullanıcı bakiyede artış bekler | P1 (`cuzdan-return-signal.tsx` L168–172) |
| `deskForPurpose("academy-license:…")` → `"cuzdan"` | Akademi dönüşü nötr masaya düşer; «Cüzdanda Kal» + bakiye dili | P1 (`verified-purchase.ts` L89–127) |
| PENDING timeout sonrası destek / sipariş no görünür takip yolu zayıf | Band metni yenilemeyi söyler; emir durumu listesi yok | P2 |
| Dönüş kartı tutarı gösterir; ledger’da aynı `merchant_oid` satırı her zaman görünmeyebilir | Lisans ürünü deftere CREDIT basmazsa «ödeme alındı» ile «hareket yok» yan yana | P1 |
| Fatura künyesi cüzdandan kopuk | Kullanıcı mali şeffaflığı tek sayfada bulamaz | P1 |

### 3.3 Mutabakat perspektifi (vatandaş)

Cüzdan = platform içi kredi defteri (LEGAL copy). Kart tahsilat emirleri (`PaymentOrder`) ve lisans koltukları ayrı tablolarda; `/cuzdan` bunları birleştirmez. Bu, FinTech «tek ekran mutabakat» beklentisine göre bilinçli veya eksik — ürün olarak **eksik şeffaflık** (P1).

**Bölüm 3 özeti:** Bakiye + CREDIT/DEBIT defteri anlaşılır ve dürüst. Sipariş durumları ve fatura künyesi cüzdanda yok. Dönüş sinyali güvenlik olarak doğru; lisans ürünlerinde bakiye vaadi yanıltıcı.

---

## 4. V2 Halka 4 Önceliklendirilmiş Muhkemleştirme Matrisi

### P0 — mali / denetim / teslim kırığı

| ID | Zayıf halka | Kanıt (özet) | Önerilen muhkemleştirme yönü (tespit; kod yok) |
|---|---|---|---|
| H4-P0-1 | License-gap **heal yok** — ödenmiş lisans için tek tık iade | `license-gap.ts` L1–6; ops yalnız refund | Ürün bazlı idempotent fulfill (academy purchase / junior seat / …) + sert audit; iade ikinci yol kalsın |
| H4-P0-2 | Üretimde akademi grant kapalı + heal yok = akademi sapması çıkmaz sokak | `isZeroFeeAcademyGrantOpen` L49–53 | Prod’da «ücretli siparişten lisans bas» (sıfır harçlı bağıştan ayrı) |
| H4-P0-3 | Sosyal / B2B / outreach kritik şalterlerde **yumuşak audit** | `social-settings.ts` L147–157; `b2b-write.ts` L50–66 | Catalog ile aynı: `!sealed` → mutasyonu geri al / ConflictError |

### P1 — operatör / vatandaş sürtünmesi

| ID | Zayıf halka | Kanıt |
|---|---|---|
| H4-P1-1 | Oda kill-switch `/admin` UI’da yok; yalnız env+CLI | `room-flag-audit.ts`; `ops-super-admin-room-flag.ts` |
| H4-P1-2 | Ops’ta kullanıcı e-posta / sipariş arama yok | `parseOpsGrantBody` e-posta reddi; UI UUID |
| H4-P1-3 | PENDING / ghost salt okunur; force-reconcile / escrow onarım yok | `ops/page.tsx` EventDesk |
| H4-P1-4 | `/cuzdan` sipariş geçmişi yok | `cuzdan/page.tsx` |
| H4-P1-5 | Fatura künyesi cüzdanda yok / link yok | `PROFILE_BILLING_SECTION_ID` yalnız profil |
| H4-P1-6 | `CuzdanReturnSignal` lisans ürününde bakiye dili | L168–172 + `deskForPurpose` academy→cuzdan |
| H4-P1-7 | Lab’ta e-posta-admin + UUID uyumsuzluğu sert mühürde kör mutasyon hatası | `audit-log.ts` L91–95 |

### P2 — parlatma

| ID | Zayıf halka | Kanıt |
|---|---|---|
| H4-P2-1 | `/admin/ops` login `next` kaybı | `decideEdgeAction` L345–348 |
| H4-P2-2 | Kenar sayfada admin rolü yok (HTML Forbidden) | bilinçli savunma derinliği |
| H4-P2-3 | Audit UI son 24; `/admin` «AuditChambers» sahte isim | `ops-load.ts` L11; `admin-audit-chambers.tsx` |
| H4-P2-4 | Ledger sayfalama yok (50 tavan) | `WALLET_LEDGER_TAKE` |
| H4-P2-5 | PENDING timeout sonrası destek CTA zayıf | `cuzdan-return-signal.tsx` L206–214 |

---

## 5. Sağlam bulunanlar (regresyon kilidi — bozma)

1. **T-03 fail-closed** üretim admin env’si.  
2. **Çift kapı API:** harita `admin` + `requireSuperAdmin` + loader `isSuperAdminActor`.  
3. **Fiyat mutasyonu** decision ledger + sert `catalog_price` mührü.  
4. **License-gap iade** serbest tutar yok; sipariş tutarına kilitli.  
5. **Cüzdan dönüşü** `sonuc=ok` ile şişmez; IDOR’lu `merchant_oid` dönüşüm üretmez.  
6. **Self-servis bakiye iade düğmesi** bilinçli kaldırılmış (kredi / nakit ayrımı).

---

## 6. Halka 4 tedavi sırası (öneri)

1. **P0-1 + P0-2:** License-gap fulfill borusu (ürün registry) + audit.  
2. **P0-3:** Yumuşak mühürleri sertleştir (social / b2b / outreach).  
3. **P1 cüzdan şeffaflığı:** sipariş şeridi + fatura linki + dönüş metnini ürüne göre ayır.  
4. **P1 ops:** oid/e-posta arama (maskeli), PENDING reconcile CTA, isteğe bağlı oda bayrağı paneli.  
5. **P2:** login `next`, audit sayfalama, ledger cursor.

---

*Bu belge yalnız tespittir. Tedavi ayrı commit / `docs/17-v2-halka4-admin-cuzdan-tedavi.md` ile açılmalıdır.*
