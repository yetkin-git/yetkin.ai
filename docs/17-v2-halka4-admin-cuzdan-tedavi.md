# 17. V2 Halka 4 — Süper Admin Operasyonları & Cüzdan Finansal Mutabakat — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (uygulandı) — **İkinci Dövme / V2 Muhkemleştirme · Halka 4**  
**Tarih:** 2026-12-14  
**Önceki belge:** `docs/17-v2-halka4-admin-cuzdan-tespit.md`  
**Kapsam:** H4-P0-1, H4-P0-2, H4-P0-3, H4-P1-4, H4-P1-5, H4-P1-6.  
**Korunanlar:** `isSuperAdminActor` / `ROUTE_AUTH_MAP` çift kapı; fail-closed üretim admin; serbest tutarsız exact-refund; self-servis bakiye iadesi yasağı; PaymentAnomaly append-only.

---

## 1. Tedavi özeti

| ID | Zayıf halka | Tedavi | Sonuç |
|---|---|---|---|
| **H4-P0-1** | License-gap heal yok — tek tık yalnız iade | `POST /api/admin/ops/license-gap-heal` + `healLicenseGapExact` ürün kancası yeniden çalıştırır | Ödenmiş CLEARED siparişte lisans basılır |
| **H4-P0-2** | Prod grant kapalı + heal yok = çıkmaz sokak | Heal, sıfır harçlı `license_grant` bağışından ayrı; ücretli siparişten idempotent fulfill | Akademi/junior/commerce/career/hosted/tezgah onarılır |
| **H4-P0-3** | Sosyal / B2B / outreach şalterlerinde yumuşak audit | `!sealed` → `ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED)`; şalter yazıları `$transaction` içinde | Katalog standardı fail-closed |
| **H4-P1-4** | `/cuzdan` sipariş geçmişi yok | `loadWalletRecentOrders` + «Son Siparişlerim» listesi | Tamamlandı / Bekliyor / İade rozetleri |
| **H4-P1-5** | Fatura künyesi cüzdanda yok | Üst şerit → `/profil#fatura-kunyesi` | Tek tık künye düzenleme |
| **H4-P1-6** | Dönüş sinyali lisans ürününde bakiye dili | `creditsWallet` / `isWalletTopUpPurpose` ayrımı | Paket: «tanımlandı»; yükleme: «Bakiyen hesabına işlendi.» |

---

## 2. Kod değişiklikleri

### 2.1 License-gap heal (H4-P0-1 / H4-P0-2)

- **Yeni:** `lib/kernel/payments/license-gap-heal.ts`
  - `notifyLicenseGapProductHooks` — academy / junior / commerce / career / hosted|tezgah kancaları
  - `healLicenseGapExact` — CLEARED + canlı gap; kanca sonrası sapma sürüyorsa mühür yazılmaz; `license_gap_heal` sert mühür
- **Yeni:** `app/api/(kernel)/admin/ops/license-gap-heal/route.ts`
  - `auth = "admin"` + `requireSuperAdmin`
  - `registerPaytrValorLicenseHooks` → idempotent ürün teslimatı
  - Serbest tutar yok (`parseLicenseGapHealBody`)
- `lib/kernel/admin/audit-log.ts` — `license_gap_heal` eylem listesine eklendi
- `prisma/migrations/20261214100000_license_gap_heal_audit/migration.sql` — CHECK constraint güncellendi
- `ROUTE_AUTH_MAP` + `web-only-write-routes` — admin kaydı
- Ops UI: birincil **Lisansı Tanımla (Onar)**; ikincil **Sipariş tutarını iade et** (`admin-ops-actions.tsx`)

**Anomali «çözüldü» işareti:** `PaymentAnomaly` append-only kaldı (update yok). Çözüm = canlı `evaluateClearedLicenseGaps` listesinden düşme + audit detayında `anomaly=license_gap`.

### 2.2 Sert audit mühürleri (H4-P0-3)

| Modül | Değişiklik |
|---|---|
| `social-settings.ts` | `updateSocialSettings` upsert+audit aynı transaction; `sealSocialAudit` false → ConflictError |
| `social-write.ts` | `sealSocialAudit` false → ConflictError |
| `b2b-write.ts` | `setB2bOutboundEnabled` transaction; `sealAudit` false → ConflictError |
| `outreach/write.ts` | `updateOutreachSettings` transaction; `sealAudit` false → ConflictError |

### 2.3 Cüzdan şeffaflığı (H4-P1-4 / 5 / 6)

- `lib/kernel/ledger/wallet-orders.ts` — kullanıcının son 20 `PaymentOrder` satırı; SUCCEEDED kart iadesi → İade rozeti
- `app/(kernel)/cuzdan/page.tsx` — fatura künyesi linki + Son Siparişlerim
- `components/kernel/cuzdan-return-signal.tsx` — `creditsWallet` ile dürüst dönüş metni
- `lib/copy/sen-voice/cuzdan.ts` / `admin.ts` — yeni etiketler

---

## 3. Bilinçli korunumlar

1. Çift kapı bozulmadı: kenar haritası `admin` + handler `requireSuperAdmin`.
2. License-gap **iade** yolu duruyor; serbest tutar hâlâ reddedilir.
3. Heal cüzdan CREDIT yazmaz; yalnızca mevcut ürün kancalarını yeniden çalıştırır.
4. Self-servis bakiye iade düğmesi yok (P0-04).
5. Cüzdan dönüşü hâlâ `sonuc=ok` ile şişmez; IDOR `merchant_oid` kilidi aynı.
6. Üretim sıfır harçlı akademi bağışı (`license_grant`) kapalı kaldı; heal ondan ayrıdır.

---

## 4. Test ve kapı mühürleri

Çalıştırılan kapılar (**hepsi exit 0**):

1. `npx tsc --noEmit` — OK  
2. `npm run verify:sen-axis` — OK (1053 dosya)  
3. `npm run verify:copy-tone` — OK (590 dosya, 0 hata)  
4. `npm run verify:api-auth` / `--check` — OK (224 route; admin: 24)  
5. `npx vitest run tests/kernel/ tests/ui/` — OK (280 dosya / 1706 test)  

Test sözleşmesi güncellemeleri: `admin-ops-desk`, `super-admin-audit`, `ga4-funnel`, `social-write`, `social-inbound-send`.

---

## 5. Bilinçli ertelenenler (tespit P1/P2 — bu halkada yok)

- H4-P1-1 oda kill-switch UI  
- H4-P1-2 ops e-posta / oid arama  
- H4-P1-3 PENDING force-reconcile CTA  
- H4-P2-* login `next`, audit sayfalama, ledger cursor  

---

*Tedavi `docs/17-v2-halka4-admin-cuzdan-tespit.md` matrisindeki seçili P0 + cüzdan P1 maddelerini kapatır.*
