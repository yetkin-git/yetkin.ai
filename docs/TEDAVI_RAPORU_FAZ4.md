# TEDAVİ RAPORU — FAZ 4

**Tarih:** 2026-12-25  
**Kapsam:** `PublicLead` Super Admin yönetim yüzeyi, lead durum PATCH API'si ve kalan üç ücretsiz araçta `LeadCaptureInline` bağlantısı  
**Genel durum:** **Tamamlandı**  
**Sınır:** Tarayıcı kullanılmadı. Yeni veritabanı migration'ı açılmadı; mevcut `public_leads` tablosu ve `PublicLeadStatus` enum'u kullanıldı.

---

## 1. `PublicLead` Admin API ve yönetim ekranı (`/admin/leads`)

**Durum:** Tamamlandı

**Değiştirilen/Eklenen Dosyalar:**

- `app/api/(kernel)/admin/leads/[id]/route.ts` — eklendi
- `app/(kernel)/admin/leads/page.tsx` — eklendi
- `components/kernel/admin-public-leads.tsx` — eklendi
- `lib/kernel/admin/public-lead-parse.ts` — eklendi
- `lib/kernel/admin/public-lead-load.ts` — eklendi
- `lib/kernel/admin/public-lead-write.ts` — eklendi
- `lib/kernel/public-lead.ts` — güncellendi
- `lib/kernel/admin/types.ts` — güncellendi
- `lib/kernel/http/web-only-write-routes.ts` — güncellendi
- `lib/kernel/security/route-auth-map.ts` — güncellendi
- `app/(kernel)/admin/page.tsx` — güncellendi
- `lib/copy/sen-voice/admin.ts` — güncellendi
- `tests/sales/public-lead-admin.test.ts` — eklendi

**Yapılan Değişiklik:**

- `PATCH /api/admin/leads/[id]` eklendi. Rota `export const auth = "admin" as const` taşır; handler içinde repo'nun canlı admin yazma deseni olan `requireSuperAdmin` uygulanır.
- Gövdeden yalnız `status` alanı okunur. Durum whitelist'i `NEW`, `CONTACTED`, `QUALIFIED`, `WON`, `LOST`, `UNSUBSCRIBED` değerleriyle sınırlıdır; bilinmeyen durum 400 döner.
- Lead id'si yalnız `[A-Za-z0-9_-]` ve 8–40 karakter deseniyle okunur. Kayıt yoksa 404, yetkisiz kullanımda 401/403, audit mührü yazılamazsa 409 döner.
- Durum güncellemesi ve Super Admin audit kaydı tek transaction içindedir. Audit yazılamazsa lead update de rollback olur; fail-open yoktur.
- Yeni migration açılmadığı için `super_admin_audit_log` CHECK listesine yeni aksiyon eklenmedi. Mevcut lead iş akışı aksiyonu `offer_request_status` bilinçli olarak kullanıldı; audit `target` alanı `public-lead:<id>`, `detail` alanı ise `public_lead · <source> · <old>→<new>` biçimindedir. Detail'e e-posta yazılmaz.
- `/admin/leads` server page'i Super Admin erişimini `resolveSuperAdminAccess` ile çözer. Kayıtlar 50'şerli sayfalar halinde `createdAt` sırasıyla okunur.
- Liste e-posta, kaynak, durum, `marketingConsent`, minimize `contextJson` özeti ve oluşma zamanını gösterir.
- `status` ve `source` filtreleri URL query üzerinden çalışır. Whitelist dışı query değerleri `ALL`'a düşer; DB'den gelen whitelist dışı bozuk satırlar listeden düşülür.
- Satır içi durum select'i ve kaydet butonu PATCH endpoint'ine bağlanır. Başarılı yazmadan sonra server component `router.refresh()` ile yenilenir.
- Admin ana sayfasındaki üst aksiyonlara `Leadler` bağlantısı eklendi.
- `route-auth-map` ve web-only yazma siciline `PATCH /api/admin/leads/[id]` işlendi.

**Doğrulama Kanıtı:**

```text
npx tsc --noEmit
exit code: 0 — çıktı yok
```

```text
npx vitest run tests/sales/public-lead.test.ts tests/sales/public-lead-admin.test.ts
Test Files  2 passed (2)
Tests       24 passed (24)
Duration    2.79s
```

```text
npm run verify:api-auth -- --check
verify:api-auth --check OK — 227 route. {"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

```text
npm run verify:boundaries
verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine, app/api uygulama servisi (müze/donmuş/UI yasak; çalışan oda kompozisyonu yasal), freelancer oda duvarı, kariyer/freelancer↛academy (catalog-ids), çalışan oda sicili (kamu vitrin 3 oda; freelancer yüzey kilitli), donmuş oda lib/ tavanı yasak (archived/), Proof/Marketplace/Payments tablo sahipliği, Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları meta ile çelişmez, web-only yazma sayımı kapalı, katalog ON CONFLICT Super Admin tutarını korur.
```

Oturumsuz edge/API smoke testi:

```bash
curl -i -X PATCH 'http://localhost:3000/api/admin/leads/leadtest123' \
  -H 'content-type: application/json' \
  --data '{"status":"CONTACTED"}'
```

```text
HTTP/1.1 401 Unauthorized
{"ok":false,"error":"Oturum gerekli.","requestId":"30175221-95bf-4cf3-a3ec-4b94e06c9e65","apiVersion":"1","data":null}
```

Migration sınırı kanıtı:

```text
git diff --name-only -- prisma/migrations | wc -l
0

git ls-files --others --exclude-standard prisma/migrations | wc -l
0
```

---

## 2. Kalan üç ücretsiz araca `LeadCaptureInline` entegrasyonu

**Durum:** Tamamlandı

**Değiştirilen/Eklenen Dosyalar:**

- `components/commerce/pos-fee-audit-form.tsx` — güncellendi
- `components/commerce/desi-shipping-audit-form.tsx` — güncellendi
- `components/hibe/grant-eligibility-widget.tsx` — güncellendi
- `lib/kernel/public-lead-context.ts` — güncellendi
- `tests/sales/public-lead.test.ts` — güncellendi

**Yapılan Değişiklik:**

- POS komisyon denetimi sonuç ekranına `LeadCaptureInline source="pos-audit"` eklendi.
  - Context yalnız provider makine kimliği ve sayısal ücret/net/efektif maliyet alanlarını taşır.
  - İşletme adı, serbest metin veya ham form girdisi context'e girmez.
- Desi/kargo denetimi sonuç ekranına `LeadCaptureInline source="desi-audit"` eklendi.
  - Context yalnız `lengthCm`, `widthCm`, `heightCm`, `weightKg`, `volumeCm3`, `billableDesi`, `cargoMinor` sayısal özetini taşır.
- Hibe uygunluk taraması sonuç ekranına `LeadCaptureInline source="hibe-scan"` eklendi.
  - Context yalnız `matchCount`, `openCallCount`, `eligibleCount`, `matchScorePct`, `passedConstrained`, `constrainedCount` alanlarını taşır.
  - İş fikri, firma adı, kişisel bilgi, çağrı başlığı veya serbest metin context'e girmez.
- `hibe-scan` whitelist'i yukarıdaki altı sayısal özet anahtarıyla sınırlandı. `idea`, `companyName`, `sectorCode`, `topCalls` gibi alanlar sanitizer tarafından düşülür.
- Hibe sonucu ekranda `emitSemConversion("freeToolResult", { tool: "hibe-scan" })` tetiklenir.
- Lead capture yüzey sayısı beşe çıktı: `tetkik`, `profit-audit`, `pos-audit`, `desi-audit`, `hibe-scan`.
- Testler beş yüzeyin bağlantısını, hibe event'ini ve hibe context minimizasyonunu statik/uygulama seviyesinde mühürler.

**Doğrulama Kanıtı:**

Hedefli lead testleri:

```text
npx vitest run tests/sales/public-lead.test.ts tests/sales/public-lead-admin.test.ts
Test Files  2 passed (2)
Tests       24 passed (24)
Duration    2.79s
```

Tam test paketi:

```text
npx vitest run
Test Files  491 passed (491)
Tests       3194 passed (3194)
Duration    354.94s
```

Tip kontrolü:

```text
npx tsc --noEmit
exit code: 0 — çıktı yok
```

---

## 3. Whitelist, rota ve sınır mühürleri

**Durum:** Tamamlandı

**Değiştirilen/Eklenen Dosyalar:**

- `lib/kernel/public-lead-context.ts` — güncellendi
- `lib/kernel/security/route-auth-map.ts` — güncellendi
- `lib/kernel/http/web-only-write-routes.ts` — güncellendi
- `tests/sales/public-lead.test.ts` — güncellendi
- `tests/sales/public-lead-admin.test.ts` — eklendi

**Yapılan Değişiklik:**

- `pos-audit` ve `desi-audit` whitelist'leri mevcut sayısal/makine kimliği alanlarıyla yeniden kullanıldı.
- `hibe-scan` whitelist'i yalnız sayısal uygunluk özeti taşıyacak biçimde genişletildi.
- `PATCH /api/admin/leads/[id]` admin auth haritasına ve web-only yazma siciline eklendi.
- Admin testleri rota auth bildirimini, registry/map kaydını, audit transaction desenini, detail içinde e-posta bulunmamasını, admin sayfası bağlantısını ve context özetini mühürler.

**Doğrulama Kanıtı:**

```text
npm run verify:api-auth -- --check
verify:api-auth --check OK — 227 route. {"session":140,"public":37,"closed":11,"cron":2,"admin":25,"webhook":12,"hybrid":0,"internal":0}
```

```text
npm run verify:boundaries
verify:boundaries OK — kernel↛dikey, UI↛prisma/yazma motoru, oda↛oda engine, app/api uygulama servisi (müze/donmuş/UI yasak; çalışan oda kompozisyonu yasal), freelancer oda duvarı, kariyer/freelancer↛academy (catalog-ids), çalışan oda sicili (kamu vitrin 3 oda; freelancer yüzey kilitli), donmuş oda lib/ tavanı yasak (archived/), Proof/Marketplace/Payments tablo sahipliği, Junior tablo sahibi lib/junior, DRON_KAYIT hop’ları meta ile çelişmez, web-only yazma sayımı kapalı, katalog ON CONFLICT Super Admin tutarını korur.
```

```text
npx vitest run
Test Files  491 passed (491)
Tests       3194 passed (3194)
Duration    354.94s
```

---

## Sonuç

Faz 4 lead makinesi uçtan uca kapandı:

1. Super Admin `/admin/leads` üzerinden izinli lead kayıtlarını filtreleyip durumlarını güncelleyebilir.
2. Durum değişimi admin auth, whitelist validation, transaction ve audit mührüyle yazılır.
3. POS, desi ve hibe araçlarının sonuç ekranları artık lead yakalar.
4. Üç aracın `contextJson` verisi minimize edilmiş sayısal/makine özetiyle sınırlıdır.
5. `hibe-scan` sonuç event'i funnel ölçümüne bağlandı.
6. Migration açılmadı; tip, hedefli test, tam test paketi, rota-auth ve boundary doğrulamaları yeşildir.
