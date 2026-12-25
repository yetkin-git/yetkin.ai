# TEDAVİ RAPORU — FAZ 3

Kaynak: `docs/TESPIT_RAPORU_FAZ2.md` ve `docs/TEDAVI_RAPORU_FAZ2.md` sonrası istenen minimal lead yakalama + ücretsiz araç dönüşüm ölçümü kapsamı.
Tarih: 2026-12-25 · Ortam: yerel repository (`D:\yetkin.ai`).

**Kapsam notu:** Bu fazda tarayıcı/browser navigation kullanılmadı. Doğrulamalar kod incelemesi, `prisma validate`, `tsc --noEmit`, hedefli/tam `vitest`, `verify:api-auth` ve `verify:boundaries` ile yapıldı. `KurumsalOfferRequest`, `SupportThread` ve ödeme tablolarına dokunulmadı.

---

## 1. Minimal `PublicLead` Şeması ve Public API (`/api/public-lead`) — Durum: Tamamlandı

- **Değiştirilen/Eklenen Dosyalar:**
  - `prisma/schema/b2b.prisma`
  - `prisma/migrations/20261225010000_public_leads/migration.sql`
  - `app/api/public-lead/route.ts`
  - `lib/kernel/public-lead.ts`
  - `lib/kernel/public-lead-context.ts`
  - `lib/kernel/security/http-rate-limit.ts`
  - `lib/kernel/security/route-auth-map.ts` (`verify:api-auth` ile üretilen harita)
  - `lib/kernel/http/web-only-write-routes.ts`
  - `tests/sales/public-lead.test.ts`
- **Yapılan Değişiklik:**
  - `PublicLead` modeli eklendi: `id`, `email`, `source`, `contextJson`, `consentVersion`, `marketingConsent`, `status`, `duplicateFingerprint`, `createdAt`, `updatedAt`.
  - `PublicLeadStatus` enum'u eklendi: `NEW`, `CONTACTED`, `QUALIFIED`, `WON`, `LOST`, `UNSUBSCRIBED`.
  - `source` wire değerleri küçük harf ve tireli olduğu için Prisma enum'u yerine `String` + uygulama whitelist'i + veritabanı `CHECK` ile disipline edildi: `tetkik`, `profit-audit`, `pos-audit`, `desi-audit`, `hibe-scan`, `pilot`, `newsletter`.
  - Migration el yazımı SQL olarak eklendi. `public_leads` tablosu snake_case kolonlar, dört yardımcı index, e-posta/source/fingerprint/context constraint'leri, `marketing_consent` için `true OR status = UNSUBSCRIBED` CHECK'i, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY` ve `anon/authenticated` için `rls_deny_unscoped` SELECT-false policy taşıyor.
  - `/api/public-lead` `/api/lead` desenini izliyor:
    - `export const auth = "public" as const`
    - `website`, `companyWebsite`, `homepage` honeypot alanları doluysa veritabanına yazmadan gerçek yanıtla aynı şekilli sahte 200/cuid döner.
    - IP başına `publicLeadIp` limiti: 10 dakikada 5 istek; kenar eşlemesi `matchEdgeRateLimit("/api/public-lead", "POST")` içine işlendi.
    - E-posta regex'i, source whitelist, güncel `consentVersion` ve `marketingConsent === true` zorunluluğu var.
    - 24 saatlik mükerrer penceresi `sha256(source + email)` fingerprint üzerinden kontrol ediliyor; ham e-posta fingerprint'te tutulmuyor.
    - Kontrol + yazma aynı transaction içinde ve ayrı advisory-lock namespace'i (`74_210_003`) altında; `/api/lead` namespace'iyle çakışmıyor.
  - `contextJson` serbest JSON olarak saklanmıyor. Sunucuda kaynak bazlı kök anahtar whitelist'i uygulanıyor; nested object/array kaldırılıyor, anahtar/boyut/derinlik/string sınırları var, e-posta/URL/telefon/ad/ürün-adı benzeri hassas anahtarlar düşüyor. `marketplace` ve `provider` gibi kimlik alanları yalnız makine kimliği biçiminde saklanıyor. Böylece `productName`, rapor URL'si, ham form girdisi veya serbest not `context_json`'a girmiyor.
- **Doğrulama Kanıtı:**

  ```text
  npx prisma validate
  The schemas at prisma\schema are valid 🚀

  npx prisma generate
  ✔ Generated Prisma Client (7.9.1) to .\generated\prisma

  npm run verify:api-auth -- --check
  verify:api-auth --check OK — 226 route.
  {"session":140,"public":37,"closed":11,"cron":2,"admin":24,"webhook":12,"hybrid":0,"internal":0}
  ```

  Hedefli API/schema testi:

  ```text
  npx vitest run tests/sales/public-lead.test.ts --reporter=dot
  Test Files  1 passed (1)
  Tests       15 passed (15)
  ```

  Kilitlenen davranışlar: honeypot sahte 200, transaction + advisory lock, 24 saat duplicate, consent zorunluluğu, source whitelist, IP limiti, context minimizasyonu, RLS migration yüzeyi, auth/web-only sicili.

---

## 2. Tek Alanlı Lead Yakalama Bileşeni (`LeadCaptureInline`) ve İki Yüksek Niyetli Yüzey — Durum: Tamamlandı

- **Değiştirilen/Eklenen Dosyalar:**
  - `components/public/lead-capture-inline.tsx`
  - `app/(public)/tetkik/[hash]/page.tsx`
  - `components/commerce/marketplace-profit-audit-form.tsx`
  - `lib/copy/legal-launch.ts`
  - `tests/sales/public-lead.test.ts`
- **Yapılan Değişiklik:**
  - `LeadCaptureInline` client bileşeni eklendi: tek e-posta inputu, varsayılanı işaretsiz açık rıza checkbox'ı, honeypot input ve `Sonucu e-postama gönder` butonu.
  - Submit kanonik `withRailApiVersion` ile `/api/public-lead` çağrıyor; v1 zarfı `parseRailClientJson` ile okunuyor. E-posta analitik detayına yazılmıyor.
  - Başarı, duplicate ve hata durumları görünür `role="status"` / `role="alert"` metinleriyle ayrılıyor.
  - Bileşen `/tetkik/[hash]` raporuna eklendi. Context yalnız skor, toplam/başarılı kontrol sayısı, TTFB, HTML baytı ve teknik SEO sinyal sayısıdır; rapor URL'si ve sayfa başlığı gönderilmez.
  - Bileşen `/pazaryeri-kar-hesaplama` sonuç bölümüne eklendi. Context yalnız marketplace kimliği, komisyon/net/minor tutarlar, marj bps ve başabaş minor değeridir; ürün adı gönderilmez.
  - KVKK/gizlilik metni güncellendi: eski `Pazarlama izni alınmaz; pazarlama e-postası gönderilmez.` cümlesi kaldırıldı. Yeni metin, ücretsiz araç lead iletişiminin açık rızaya bağlı olduğunu ve rıza yoksa pazarlama amaçlı ileti gönderilmeyeceğini söylüyor.
- **Doğrulama Kanıtı:**

  ```text
  tests/sales/public-lead.test.ts içinde yüzey mühürleri:
  - tetkik sayfası LeadCaptureInline + source="tetkik" içerir
  - marketplace sonucu LeadCaptureInline + source="profit-audit" içerir
  - report.url context'e girmez
  - productName context'e girmez
  - checkbox useState(false) ve marketingConsent: consent taşır
  - hukuk metni açık rıza modeliyle uyumludur

  npx vitest run tests/sales/public-lead.test.ts --reporter=dot
  Tests 15 passed (15)
  ```

---

## 3. Ücretsiz Araç ve Lead Dönüşüm Ölçümü — Durum: Tamamlandı

- **Değiştirilen/Eklenen Dosyalar:**
  - `lib/kernel/sem/conversion.ts`
  - `components/public/free-tool-result-beacon.tsx`
  - `app/(public)/tetkik/[hash]/page.tsx`
  - `components/commerce/marketplace-profit-audit-form.tsx`
  - `components/commerce/pos-fee-audit-form.tsx`
  - `components/commerce/desi-shipping-audit-form.tsx`
  - `tests/copy/seo-surface.test.ts`
  - `tests/kernel/ga4-funnel.test.ts`
- **Yapılan Değişiklik:**
  - `SEM_CONVERSION_NAMES` iki yeni key ile genişledi:
    - `freeToolResult: "free_tool_result"`
    - `leadSubmit: "lead_submit"`
  - `/tetkik/[hash]` sonucu client beacon ile `free_tool_result` basıyor (`tool: "tetkik"`).
  - Pazaryeri kâr hesaplayıcı başarılı hesaplamada `free_tool_result` basıyor (`tool: "profit-audit"`, marketplace kimliğiyle).
  - POS komisyon hesaplayıcı başarılı hesaplamada `free_tool_result` basıyor (`tool: "pos-audit"`, provider kimliğiyle).
  - Desi/kargo hesaplayıcı başarılı hesaplamada `free_tool_result` basıyor (`tool: "desi-audit"`).
  - `LeadCaptureInline` başarılı submitte `lead_submit` basıyor (`source` ve `duplicate` detayıyla). `email` ve `password` detaylarının GA4'e gitmeme kuralı korunuyor.
  - `tests/copy/seo-surface.test.ts` exact conversion object kilidi yeni iki key ile güncellendi.
  - `tests/kernel/ga4-funnel.test.ts` içine davranış testi eklendi: event adları, `tool`/`source` parametreleri ve e-postanın GA4'e sızmaması doğrulanıyor.
- **Doğrulama Kanıtı:**

  ```text
  npx vitest run tests/kernel/ga4-funnel.test.ts tests/copy/seo-surface.test.ts --reporter=dot
  Test Files  2 passed (2)
  Tests       47 passed (47)
  ```

  Ek yüzey kilidi:

  ```text
  tests/sales/public-lead.test.ts
  - dört sonuç yüzeyinde freeToolResult tetikleri görülüyor
  - lead-capture-inline içinde emitSemConversion("leadSubmit") görülüyor
  ```

---

## Genel Doğrulama Özeti

| Kontrol | Sonuç |
|---|---|
| `npx prisma validate` | **PASS — schema valid** |
| `npx prisma generate` | **PASS — Prisma Client 7.9.1 üretildi** |
| Hedefli `tests/sales/public-lead.test.ts` | **PASS — 15/15 test** |
| Hedefli `tests/kernel/ga4-funnel.test.ts` + `tests/copy/seo-surface.test.ts` | **PASS — 47/47 test** |
| `npx tsc --noEmit` | **PASS — çıktı yok, exit 0** |
| `npx vitest run` (tam suite) | **PASS — 490/490 test dosyası, 3185/3185 test** |
| `npm run verify:api-auth -- --check` | **PASS — 226 route** |
| `npm run verify:boundaries` | **PASS** |
| Tarayıcı/browser navigation | **Kullanılmadı** |
| `curl` | **Gerekmedi; route doğrudan `POST(new Request(...))` ile test edildi** |

Tam vitest özeti:

```text
Test Files  490 passed (490)
Tests       3185 passed (3185)
Duration    310.52s
```

`verify:boundaries` özeti:

```text
verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine,
app/api uygulama servisi, freelancer oda duvarı, kariyer/freelancer↛academy,
çalışan oda sicili, donmuş oda lib/ tavanı, Proof/Marketplace/Payments tablo sahipliği,
Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları meta ile çelişmez,
web-only yazma sayımı kapalı, katalog ON CONFLICT Super Admin tutarını korur.
```

---

## Kapsam Dışı / Operasyon Notları

- Migration dosyası yazıldı ve Prisma şeması doğrulandı; canlı veritabanına `prisma migrate deploy` uygulanmadı. Uygulama adımı operasyon kararıdır.
- Bu faz yalnız izinli lead kaydını ve dönüşüm ölçümünü kurar. Otomatik sonuç e-postası gönderim/outbox akışı bilinçli olarak eklenmedi; kamuya açık uçtan üçüncü kişi adreslerine ileti bastırmak spam ve suistimal yüzeyi açardı. Gönderim gerekiyorsa sonraki fazda double-opt-in veya imzalı/outbox kuyruğuyla bağlanmalı.
- `UNSUBSCRIBED` status değeri modelde hazır; bu fazda kamu unsubscribe akışı istenmediği için ayrıca yazılmadı.
- Çalışma ağacı görev başında da Faz 1/2'den ve kullanıcı değişikliklerinden izler içeriyordu. Mevcut unrelated değişiklikler geri alınmadı; Faz 3 yalnızca yukarıdaki dosyalar üzerine uygulandı.
