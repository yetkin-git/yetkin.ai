# /admin/outreach — Otonom Outreach Kokpiti Tespit Raporu

Tarih: 2026-12-20 · Kapsam: salt-okunur inceleme · Durum: rapor (kod değişikliği yok)

---

## 1. Modülün Amacı ve Erişim Guard'ı

### Sayfa

- Sayfa dosyası: `app/(kernel)/admin/outreach/page.tsx` (tam 47 satır).
- Metadata `title: "Otonom Outreach Kokpiti"`, `robots: { index:false, follow:false }` (satır 12–15).
- Guard: `resolveSuperAdminAccess()` çağrısı (satır 18). Üç dal:
  - `unauthenticated` → `<AuthNeeded>` (satır 36–37)
  - `ok` değil veya `board.access === "forbidden"` → `<Forbidden>` (satır 38–39)
  - `board.access !== "ok"` → `unavailable` metni (satır 40–41)
  - aksi → `<AdminOutreachDesk board={board.board} />` (satır 43)
- Veri yükleme: `loadOutreachBoard(access.user)` (`lib/kernel/outreach/load.ts:52`), içeride `isSupabaseUserId(actor.id) && isSuperAdminActor(actor)` kontrolü (`load.ts:53–55`) — `ok`/`forbidden`/`unavailable` üç değerli sonuç döner (`load.ts:19–22`).

### API rota → auth haritası

`lib/kernel/security/route-auth-map.ts` kayıtları:

| Rota | Harita değeri | Satır |
|---|---|---|
| `/api/admin/outreach` | `"admin"` | `route-auth-map.ts:42` |
| `/api/admin/outreach/[id]` | `"admin"` | `route-auth-map.ts:43` |
| `/api/admin/outreach/import` | `"admin"` | `route-auth-map.ts:44` |
| `/api/admin/outreach/send` | `"admin"` | `route-auth-map.ts:45` |
| `/api/outreach/unsubscribe` | `"public"` | `route-auth-map.ts:183` |

Her admin route dosyası ayrıca `export const auth = "admin" as const` ve `requireSuperAdmin(request)` çağrısı taşır:

- `app/api/(kernel)/admin/outreach/route.ts:17` ve `:28, :45, :97`
- `app/api/(kernel)/admin/outreach/[id]/route.ts:10` ve `:20, :36`
- `app/api/(kernel)/admin/outreach/import/route.ts:6` ve `:18`
- `app/api/(kernel)/admin/outreach/send/route.ts:6` ve `:20`
- `app/api/(kernel)/outreach/unsubscribe/route.ts:25` — `auth = "public"` (bilinçli: RET hakkı oturum istemez, gerekçe yorum satır 9–24).

### Web-only write kaydı

`lib/kernel/security/web-only-write-routes.ts` — dört admin ucu `admin-outreach*` etiketleriyle "Native hop değildir" notuyla kayıtlı (satır 134–163); unsubscribe GET+POST iki ayrı kayıtla `public-outreach-unsubscribe*` (satır 166–176).

### Yüzey yolu sabitleri

`lib/kernel/admin/types.ts:72–76` — `ADMIN_OUTREACH_SURFACE_PATH`, `ADMIN_OUTREACH_PATH`, `ADMIN_OUTREACH_DRAFT_PATH`, `ADMIN_OUTREACH_IMPORT_PATH`, `ADMIN_OUTREACH_SEND_PATH`.

---

## 2. Dosya ve Mimari Haritası

### Sayfa / UI

| Dosya | Rol |
|---|---|
| `app/(kernel)/admin/outreach/page.tsx` | Sunucu sayfası + guard |
| `components/kernel/admin-outreach-desk.tsx` (553 satır) | İstemci kokpiti: şalter, tavan, import, dikey seçimi, taslak kuyruğu, onay/ret, test gönderim, kara liste |
| `lib/kernel/admin/types.ts:72–76` | Yol sabitleri |
| `lib/copy/sen-voice/admin.ts` | `ADMIN_SEN.outreach` metinleri (kopya) |

### API route'ları

| Dosya | Metotlar | Görev |
|---|---|---|
| `app/api/(kernel)/admin/outreach/route.ts` | GET / POST / PATCH | Tahta okuma; taslak üretimi (`items` varsa `manualSeed`, yoksa `listOutreachSeeds` havuzu, `route.ts:54–88`); ayar yaması veya `action:"block"` kara liste (`route.ts:95–117`). `maxDuration = 180` (satır 19) |
| `app/api/(kernel)/admin/outreach/[id]/route.ts` | PATCH / POST | Taslak düzenleme (`saveOutreachDraft`, düzenlenen taslak `PENDING_APPROVAL`'a döner) ve onay/ret kararı (`decideOutreachDraft`) |
| `app/api/(kernel)/admin/outreach/import/route.ts` | POST | CSV/paste hedef içe aktarma → `importOutreachTargets` |
| `app/api/(kernel)/admin/outreach/send/route.ts` | POST | Tek gönderim veya `testTo` test gönderimi → `sendOutreachDraft` |
| `app/api/(kernel)/outreach/unsubscribe/route.ts` | GET / POST / OPTIONS | Public tek tıkla RET; RFC 8058 one-click POST desteği (satır 118–132); IP rate-limit `outreachUnsubscribeIp` (`http-rate-limit.ts:104,256–257`) |

### İş mantığı (`lib/kernel/outreach/`)

| Dosya | Rol |
|---|---|
| `policy.ts` (635 satır) | Saf kurallar: dikeyler, adres kapıları, spam/overclaim desenleri, RET altbilgisi, CSV planlayıcı, ayar ayrıştırıcı |
| `load.ts` | `readOutreachSettings`, `loadOutreachBoard` — DB okuma, sender durumu |
| `write.ts` (571 satır) | `updateOutreachSettings`, `createOutreachDrafts`, `saveOutreachDraft`, `decideOutreachDraft`, `sendOutreachDraft`, `sendOneApprovedOutreach`, `listApprovedOutreachIds`, `importOutreachTargets`, `suppressOutreachEmail`, `blockOutreachEmail` — hepsi audit mührü ister |
| `generate.ts` (317 satır) | Hedef havuzu (`listOutreachSeeds`), elle hedef (`manualSeed`), Gemini taslak (`generateOutreachDraft`, `LITE_STREAM` rolü, `textEasy` modeli, satır 259–288) + şablon yedeği (`composeOutreachTemplate`, `policy.ts:243`) |
| `sender.ts` | `readOutreachSender` (fail-closed alan adı kapısı) ve `sendOutreachMail` (Resend veya SMTP taşıma) |
| `token.ts` | HMAC-SHA256 imzalı unsubscribe jetonu (`buildOutreachUnsubscribeToken`, `verifyOutreachUnsubscribeToken`, `buildOutreachUnsubscribeUrl`) |

### Bağlantılı eski B2B modülü (hedef havuzunun diğer besleyicisi)

- `lib/kernel/admin/b2b-outbound.ts`, `lib/kernel/admin/b2b-write.ts`, `lib/kernel/admin/b2b-load.ts`
- API: `app/api/(kernel)/admin/b2b/route.ts`, `.../b2b/prepare.ts`, `.../b2b/send/route.ts`, `.../b2b/reply/route.ts`
- `prepareB2bDraft` (`prepare.ts:46–111`): `measurePublicTetkik` (web ölçümü) ve `assessB2bGrant` (hibe katalog eşleşmesi) ile `b2b_lead_campaign_items` satırı hazırlar.

### Prisma modelleri ve migrasyonlar

`prisma/schema/b2b.prisma`:

- `OutreachSettings` → `outreach_settings` (satır 194–204): `id='outreach-engine'`, `key='OUTREACH_ENGINE_ENABLED'`, `isEnabled`, `dailyLimit` (15–20), `sendHourTrt`, `updatedBy`.
- `OutreachCampaignDraft` → `outreach_campaign_drafts` (satır 208–228): şirket, alıcı, sektör, `vertical`, `sourceUrl`, `subject`, `bodyText`, `status`, `approvedBy/At`, `sentAt`, `errorMessage`.
- `OutreachSuppression` → `outreach_suppressions` (satır 232–239): tekil `email`, `reason`, silinmez (kanıt).
- `B2bLeadCampaignItem` → `b2b_lead_campaign_items` (satır 39–61): hedef havuzu; `channel` (`WEB_TETKIK`/`TUBITAK_HIBE`), `status` (`QUEUED`/`DRAFT_READY`/`SEND_LOCK`/`SENT`/`FAILED`), `findingsJson`.
- `KurumsalOfferRequest` → `kurumsal_offer_requests` (satır 74–93): kamu teklif formu; `status` `NEW|CONTACTED|QUALIFIED|WON|LOST`. Yazıcı: `app/api/lead/route.ts` (public, honeypot + rate-limit + 24 saat mükerrer kilidi).
- Enumlar: `OutreachVertical` (satır 177–181), `OutreachDraftStatus` (satır 184–190), `B2bLeadChannel`, `B2bLeadStatus`.

Migrasyonlar:

- `prisma/migrations/20261127210000_outreach_engine/migration.sql` — 3 tablo, FORCE RLS + `rls_deny_unscoped` SELECT deny (satır 123–156), CHECK kısıtları: `daily_limit` 15–20 (satır 39–41), `send_hour_trt` 6–18 (satır 44–46), tek anahtar `OUTREACH_ENGINE_ENABLED` (satır 34–36), `SENT ⇔ sent_at` (satır 101–106), motor `false` doğar (satır 56–57), audit action CHECK genişletmesi (satır 159–178).
- `prisma/migrations/20261127223000_outreach_import_audit/migration.sql` — `outreach_import` action'ı ekler.

### Inngest / cron

`lib/kernel/jobs/inngest.ts`:

- `outreachDailySend` (`inngest.ts:867–962`): `id: "outreach-daily-send"`, cron `"TZ=UTC 0 6 * * *"` = **09:00 TRT** (satır 871; yorum satır 851–865). `OUTREACH_STEP_GAP = "45s"` (`inngest.ts:22`) ile adımlar arası `step.sleep` (satır 940). Fonksiyon listesinde `outreachDailySend` (`inngest.ts:1232`).
- Başka outreach tetikleyicisi yok; taslak **üretimi** cron'da değil, yalnız panel POST'unda çalışır (`admin/outreach/route.ts:43–92`).

---

## 3. Hedef Listesi ve Araştırma / Eşleştirme Mekanizması

### Kaynaklar (`generate.ts:72–156`, `listOutreachSeeds`)

Üç gerçek kaynak; web kazıma/scraper **yok** (gerekçe `generate.ts:6–15` — KVKK dayanağı ayrı tasarım ister):

1. **`b2b_lead_campaign_items`** — iki sorgu (`generate.ts:90–103`):
   - `findingsJson` içinde `"source":"admin-csv"` mührü taşıyanlar önce (`OUTREACH_IMPORT_FINDINGS_MARK`, `policy.ts:424`);
   - tüm `QUEUED|DRAFT_READY|FAILED` satırlar sonra. Durum filtresi `LEAD_QUEUE_STATUSES` (`generate.ts:53`).
   - Dikey çözümü `verticalOfLead` (`generate.ts:64–66`): admin-csv findings → `readOutreachImportVertical`; yoksa `CHANNEL_VERTICAL` (`WEB_TETKIK→KURUMSAL`, `TUBITAK_HIBE→HIBE`, `generate.ts:48–51`).
   - Bu tabloya yazanlar: (a) outreach CSV import (`write.ts:491–509`), (b) eski B2B paneli `POST /api/admin/b2b` (`app/api/(kernel)/admin/b2b/route.ts:100–136`) + `prepareB2bDraft` araştırması.
2. **`kurumsal_offer_requests`** (`generate.ts:127–153`): `NEW|CONTACTED` teklif talepleri; dikey taşımaz → yalnız `KURUMSAL` dikeyi istenirse (`generate.ts:139–141`) seed olur, `origin: "offer-request"`.
3. **Elle ekleme**: `manualSeed` (`generate.ts:159–178`) — panel POST `items` gövdesiyle, `admin-csv`/`manual` origin.

### Modül bazlı segmentasyon — VAR ama sınırlı

- `OutreachVertical` üç değer: `KURUMSAL`, `ETICARET`, `HIBE` (`policy.ts:11`). Kariyer/Tezgâh dikeyi **yok**.
- Segmentasyon taşıyıcıları:
  - `OutreachCampaignDraft.vertical` kolonu (`b2b.prisma:213`) — taslak dikeyi burada yaşar.
  - `b2b_lead_campaign_items.findingsJson` → `{"source":"admin-csv","vertical":...}` (`policy.ts:606–615`) — yalnız CSV import satırları dikey etiketi taşır.
  - `channel` (`WEB_TETKIK`/`TUBITAK_HIBE`) yedek eşleme (`generate.ts:48–51`); **`ETICARET` için kanal karşılığı yok** — e-ticaret seed'i ancak admin-csv findings etiketiyle veya `manual`/elle `items` POST'uyla dikeylenebilir.
- Eşleştirme: `listOutreachSeeds({vertical})` dikey filtresi uygular (`generate.ts:107–109, 139–141`); panelde dikey `<select>` (`admin-outreach-desk.tsx:47, 272–285`, `OUTREACH_VERTICALS` `policy.ts:11`).

### Yeni hedef bulma + doğrulama

- **Yeni hedef bulma**: otomatik yok. Elle CSV (`/api/admin/outreach/import`), B2B paneli prepare akışı (web ölçümü `measurePublicTetkik` + hibe katalog eşleşmesi `assessB2bGrant`), veya teklif formu.
- **Doğrulama katmanları** (`planOutreachImport` `policy.ts:526–593` + `createOutreachDrafts` `write.ts:123–155`):
  - Regex e-posta + 160 kr sınırı (`policy.ts:97, 570`)
  - Ücretsiz/şahsi posta reddi — 27 domain + alt alan (`policy.ts:65–128`)
  - Kara liste (`outreach_suppressions`) ve kuyrukta/taslakta olan adres mükerrer engeli (`write.ts:112–117`)
  - Metin kapısı `outreachDraftCopyIssue` — overclaim + spam desenleri + dikey bağlantısı zorunluluğu (`policy.ts:166–192`)
- **Yok olanlar**: MX/domain canlılık kontrolü, bounce/şikâyet webhook'u, İYS (İleti Yönetim Sistemi) kayıt kontrolü, e-posta doğrulama servisi. En temiz uzantı noktası: `planOutreachImport` sonrası `importOutreachTargets`'a (`write.ts:463`) tek bir `verifyLeadBatch` adımı eklemek veya `listOutreachSeeds` çıkışına asenkron doğrulama katmanı koymak; İYS kontrolü hukuken ticari ileti öncesi gereklidir ve `OutreachSuppression`'a `reason` genişletmesiyle izlenebilir.

---

## 4. Otonom Gönderim Akışı ve Şalter Mantığı

### Şalter ve tavan nerede

- DB: `outreach_settings` tek satır (`id='outreach-engine'`), `is_enabled`, `daily_limit` (CHECK 15–20), `send_hour_trt` (CHECK 6–18) — migrasyon `20261127210000_outreach_engine/migration.sql:19–57`.
- Yazma: `PATCH /api/admin/outreach` → `parseOutreachSettingsPatch` (`policy.ts:309–348`) → `updateOutreachSettings` (`write.ts:55–97`) — upsert + `outreach_switch` audit mührü, mührü yoksa transaction rollback (`write.ts:86–94`).
- Okuma: `readOutreachSettings` (`load.ts:30–40`, varsayılan kapalı/15/9).

### 09:00 işi bunları nasıl okur

`inngest.ts:874–903` `read-outreach-gate` adımı:
1. `DATABASE_URL` yoksa skip.
2. `readOutreachSettings()` → `isEnabled === false` ise `engine_disabled` ile çık (`inngest.ts:882–884`).
3. `readOutreachSender()` hazır değilse `sender_unconfigured` (`:885–888`).
4. `OUTREACH_UNSUBSCRIBE_SECRET` yoksa `unsubscribe_secret_missing` (`:889–891`).
5. Bugünkü `SENT` sayısı (`outreachDayStartUtc`, TRT günü — `policy.ts:379–385`) ile `dailyLimit` farkı `remaining` (`:893–902`).
6. `listApprovedOutreachIds(min(remaining,20))` (`:916–920`) → her id için `step.sleep(45s)` + `sendOneApprovedOutreach` (`:937–951`).
7. `sendOutreachDraft` içinde tekrar fail-closed kontroller: `status==='APPROVED'` (`write.ts:297`), kurumsal adres (`:300`), kara liste (`:304`), ayar açık (`:325`), günlük tavan (`:329–337`), metin+RET kapısı (`:339–349`).

### Onay zorunluluğu — nerede duruyor

- Taslaklar `PENDING_APPROVAL` doğar (`write.ts:149`). `APPROVED` **yalnız** `decideOutreachDraft` ile oluşur (`write.ts:198–263`) — panel `[id] POST {decision:"approve"}` (`admin-outreach-desk.tsx` DraftRow onay butonu). AI taslakları üretim anında (`createOutreachDrafts` → `generateOutreachDraft`, Gemini `LITE_STREAM`/`textEasy`, `generate.ts:259–288`; model kapıdan geçmezse `composeOutreachTemplate` şablonu, `generate.ts:241–254, 294–304`) yazılır — **onay aşamasından önce**.
- Gönderim kapısı: cron ve manuel send yalnız `APPROVED` kabul eder (`write.ts:297, 412`).

### Tek şalterle tam otonom için eksikler

Şu an "Açık" yalnız **gönderimi** açar; araştırma ve üretim hâlâ elle:

1. **Otomatik hedef bulma yok** — havuz CSV import + B2B prepare + teklif formuna bağlı; cron hedef keşfetmez.
2. **Otomatik taslak üretimi yok** — `createOutreachDrafts` yalnız panel POST'undan çağrılır; cron `APPROVED` dışına dokunmaz.
3. **Onay kapısı zorunlu** — `APPROVED` yalnız insan kararıyla (`decideOutreachDraft`); otonom mod için "şalter açık + metin kapısı geçti" koşuluyla otomatik onay (veya ayrı `AUTO_APPROVE` politikası + denetim) gerekir.
4. **`sendHourTrt` ölü ayar** — DB'de saklanır, UI'da gösterilmez, cron sabit `0 6 * * *` UTC okur (`inngest.ts:871`); ayar değiştirilse saat kaymaz.
5. **`senderReady` tek yönlü** — panel sender durumunu gösterir (`load.ts:56, 89–91`) ama `OUTREACH_FROM_EMAIL`/DKIM yoksa şalter açılsa bile cron `sender_unconfigured` ile çıkar.

---

## 5. Teslim Edilebilirlik, Güvenlik ve İzleme

### Alan adı izolasyonu

- Kural: outreach postası transactional (`AUTH_MAIL_FROM`/`NOTICE_MAIL_FROM`) alan adıyla **çakışamaz** (`sender.ts:38–59`); `readOutreachSender` fail-closed (`sender.ts:61–99`).
- Taşıma: `AUTH_RESEND_API_KEY` varsa Resend (`sender.ts:86–89, 157–167`), yoksa `NOTICE_SMTP_*` (`sender.ts:90–98, 168–182`). `ekip@iletisim.yetkin.ai` örneği `.env.example:261–272` ve test `outreach-engine.test.ts:67–82`.
- **DKIM/SPF/DMARC doğrulaması kodda yok** — yalnız `.env.example:266` yorumu "ayrı SPF/DKIM kaydı" der; DNS kaydı canlı kontrolü, MX/SPF lookup veya bounce webhook'u mevcut değil.
- `List-Unsubscribe` e-posta başlığı **gönderilmiyor** — `sendOutreachMail` yalnız `text`+`html` basar (`sender.ts:145–187`); one-click POST ucu var ama başlık yoksa istemciler POST'u tetikleyemez. Gövdede imzalı RET bağlantısı var (`write.ts:339–340`, `policy.ts:224–236`).

### Unsubscribe / suppression

- Jeton: HMAC-SHA256, sürümsüz-payload-imza, `exp` yok (bilinçli, `token.ts:1–14`), ≥32 kr sır (`token.ts:21–28`), `timingSafeEqual` (`token.ts:59–66`).
- Uç: GET sayfa + POST one-click, public, IP rate-limit, bilgi sızdırmaz yanıt (`unsubscribe/route.ts:25–132`).
- Etki: `suppressOutreachEmail` (`write.ts:522–556`) — suppression upsert + `PENDING_APPROVAL|APPROVED|FAILED` taslakları `REJECTED`'e çeker; `outreach.unsubscribe.applied` logEvent.
- **Bounce/complaint otomasyonu yok** — Resend webhook'u veya bounce işleyicisi bulunamadı; tek yol admin'in elle `block` (`write.ts:559–571`, UI `admin-outreach-desk.tsx:342–364`).

### Log / denetim

- `super_admin_audit_logs` — action'lar: `outreach_switch`, `outreach_draft`, `outreach_send`, `outreach_import` (`lib/kernel/admin/audit-log.ts:25–31`; SQL CHECK `20261127223000_outreach_import_audit/migration.sql:9–25`). Her yazma `sealAudit` ile transaction içinde mühürlenir, mühür yoksa `SUPER_ADMIN_AUDIT_SEAL_MISSED` rollback (`write.ts:42–52`).
- Draft hataları: `outreach_campaign_drafts.error_message` (Varchar 500, `b2b.prisma:221`); FAILED durumu `write.ts:360–366`.
- Olay logları: `outreach.cron.skipped/done` (`inngest.ts:906–913, 922–930, 953–959`), `outreach.unsubscribe` (`unsubscribe/route.ts:89–96, 120–127`), `outreach.unsubscribe.applied` (`write.ts:548–554`).
- Panelden gönderilen/geçmiş mailler: `loadOutreachBoard` son 60 taslak + durum sayaçları (`load.ts:64–82`); gönderim içeriği DB'deki `body_text` + gönderim anında basılan RET altbilgisi — gönderilen **birebir** metin (altbilgi dahil) saklanmaz, yeniden üretilebilir (`policy.ts:223–236` yorumu, `b2b.prisma:206–207`).

---

## 6. Test Kapsamı, Eksikler, Riskler ve Öneri

### Mevcut testler

- `tests/kernel/outreach-engine.test.ts` (433 satır) — sender izolasyonu, RET jetonu, kurumsal adres, metin kapıları, TRT gün sayacı, ayar bandı, şalter yanıtı, CSV planlayıcı, RLS/CHECK/enum şema mühürleri, Inngest cron sicili, env şablonu.
- `tests/ui/admin-outreach-switch.test.ts` (179 satır) — happy-dom'da şalter açık/kapalı görünümü ve `false` yanıtının kapalı sayılması.
- `tests/kernel/b2b-outbound.test.ts` — eski B2B motoru (ortak `b2b_lead_campaign_items` havuzu).

### Bug / güvenlik / hukuki riskler

1. **`sendHourTrt` ölü ayar** — `policy.ts:337–343` + `write.ts:76` ile yazılır/okunur ama `inngest.ts` cron'u sabit `0 6 * * *` UTC kullanır; admin saati değiştirse de 09:00 TRT'de gider. Ya cron dinamikleşmeli ya da ayar kaldırılmalı.
2. **Onay kapısı otonom akışı kırıyor** — `APPROVED` yalnız `decideOutreachDraft` ile; cron onaylı bulamazsa `no_approved_drafts` ile çıkar (`inngest.ts:922–931`). "Tek şalter" vaadi için otomatik onay/üretim eksik.
3. **DKIM/SPF/DMARC doğrulaması yok** — alan adı çakışması kontrol edilir ama DNS kayıtları doğrulanmaz; yanlış yapılandırmada mailler spam'e düşer, kod bunu bilemez.
4. **`List-Unsubscribe` başlığı yok** — one-click POST ucu hazır ama başlık basılmadığı için Gmail/Yahoo one-click'i tetikleyemez; Gmail toplu gönderici kuralları (2024+) `List-Unsubscribe` + `List-Unsubscribe-Post` ister.
5. **Bounce/complaint geri beslemesi yok** — sert bounce alan adres kara listeye ancak admin elle `block` ile girer; tekrar gönderim denemesi itibar kaybettirir.
6. **İYS/KVKK ticari ileti kontrolü yok** — `OUTREACH_COMMERCIAL_NOTICE` + RET bağlantısı var (`policy.ts:56–58`) ama İYS izin kaydı sorgusu yok; B2B'de "ticari elektronik ileti" için muhatap tüzel kişi + kurumsal adres koşulu kısmen karşılanıyor (ücretsiz posta reddi `policy.ts:65–128`) ancak açık rıza/İYS kontrolü yapılmıyor. Soğuk e-posta tavanı 15–20/gün DB CHECK ile kilitli — makul ama İYS yükümlülüğü ayrıca hukuki inceleme ister.
7. **Hedef havuzu tükenmesi** — `listOutreachSeeds` yalnız mevcut kuyruk/teklif satırlarını okur; `b2b_lead_campaign_items` satırları outreach taslağı ürettikten sonra `QUEUED`'da kalır (durum güncellenmez, `write.ts:140–151` yalnız draft yazar). Adres `taken` setiyle korunur ama kuyruk "tüketildi" işaretlenmez — B2B paneli ve outreach aynı satırı iki kez farklı bağlamda görebilir.
8. **`ETICARET` dikeyi yalnız CSV ile beslenir** — `CHANNEL_VERTICAL`'da karşılığı yok (`generate.ts:48–51`); B2B prepare akışı e-ticaret lead'i üretemez.
9. **Test gönderimi ayar şalterini atlar ama gerçek alıcı kapılarını atlamaz** — bilinçli (`send/route.ts:14–17`), ancak `testTo` herhangi bir kurumsal adrese gidebilir; audit'e `manual ·` yerine test ayrımı yazılmaz (`write.ts:384` yalnız gerçek gönderimde mühürler — test için sealAudit çağrılmaz, `write.ts:375` `!isTest` koşulu). Test gönderimleri denetim izsizdir.
10. **AI notu/draft içeriği audit detail'e yazılmaz** — `outreach_draft` mührü yalnız `created=N skipped=M` sayar (`write.ts:157–162`); hangi metnin onaylandığı `approvedBy/approvedAt` + satır revizyonuyla izlenir ama metin diff'i audit'te yok.

### En küçük ve güvenli sonraki adım önerisi

Tam otonom + modül bazlı eşleştirme için tek seferde büyük iş yerine:

1. **Otomatik üretim adımı**: `outreachDailySend`'e cron'dan **önce** ikinci bir Inngest job (örn. `outreach-daily-draft`, 08:30 TRT) ekle — `isEnabled` açıkken `listOutreachSeeds({vertical})` ile her dikey için eksik kadarı `createOutreachDrafts`'a beslesin. `APPROVED` zorunluluğu korunur; insan onayı kalır ama iş yükü sıfırlanır. *Alternatif*: şalter açıkken `generate.ts`'deki Gemini notuna "oto-onay" bayrağı ekleyip `decideOutreachDraft`'ı cron actor'üyle çağırmak — ama bu metin kapısı + audit zincirini zayıflatır, önerilmez.
2. **Modül bazlı eşleştirme**: `b2b_lead_campaign_items`'e `vertical` kolonu (veya findingsJson şemasını tüm kanallara yayma) ekleyip `CHANNEL_VERTICAL`'ı kaldırmak; `ETICARET` için yeni `channel`/`vertical` değeri tanımlamak. En küçük diff: `findingsJson`'a `vertical` yazan tek bir `writeLeadVertical()` yardımcısı + `verticalOfLead`'in kanal fallback'ini koruması.
3. **`List-Unsubscribe` başlığı**: `sendOutreachMail`'e `list-unsubscribe` + `list-unsubscribe-post: List-Unsubscribe=One-Click` başlığı eklemek (5 satır; teslim edilebilirlik riski en düşük, getirisi yüksek).
4. **`sendHourTrt`**: ya cron'u `sendHourTrt` okuyacak şekilde dinamikleştir ya da kolonu/UI'dan kaldır — ölü ayar güven üretmez.

---

*Rapor sonu. Tüm iddialar yukarıdaki dosya/satır referanslarıyla doğrulanabilir.*
