# 3. Aşama — Ödeme, Vitrin Gelir Kapıları, Dürüstlük ve Mobil UX — Tedavi Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** 3 — Tedavi uygulaması (kod değişikliği var)  
**Tarih:** 2026-12-13  
**Rol:** Baş Mimarı + Büyüme (Growth) Mühendisi  
**Kaynak tespit:** [`docs/03-odeme-performans-tespit-raporu.md`](./03-odeme-performans-tespit-raporu.md)  
**Korunan omurga:** CSP nonce + `connection()`, PayTR fail-closed webhook/clearing, `loadVerifiedPurchase` (PAID/CLEARED), verify kapıları, fiyat dürüstlüğü (katalog satırı yoksa tutar uydurulmaz).

---

## 0. Tedavi özeti

| ID | Bulgu (tespit) | Tedavi | Durum |
|---|---|---|---|
| **P4** | “Anında fatura” ↔ yasal e-Arşiv/GİB yok | Rozet → **Kurumsal e-Arşiv fatura** + e-posta iletim alt metni | ✅ |
| **V3** | `commerce/agency` aktif tohum + checkout yok | Seed’den çıkarıldı (Scale sınırsız mağaza kapsar) | ✅ |
| **V4** | Kurumsal kart “Ajans lisansı: 10 mağaza…” vaadi | Metin kaldırıldı; çoklu mağaza → Scale / teklif | ✅ |
| **V1** | `hibe/agency` satılır ama kamu basmaz | `grantAgency` + `/hibe` + `/fiyatlandirma` kartı | ✅ |
| **V2** | `job-screening` hazır; fiyatlandırma tutarsız | `loadKurumsalOfferPrices().jobScreening` senkronu | ✅ |
| **P2** | Webhook yarışı → `/cuzdan` boş ekran | Pending durum bandı + `router.refresh()` poll (2,5 sn / ≤15 sn) | ✅ |
| **§3.1** | 7 sütunlu tablo mobilde satır kaybı | İlk sütun `sticky left-0` + `border-r` | ✅ |

O1/O6 (TTFB / `connection()`) bu aşamada **bilinçli dokunulmadı** — CSP nonce güvenliği korunur.

---

## 1. P4 — Hukuki/ticari dürüstlük (fatura metni)

**Sorun:** Pazarlama “Anında fatura” diyordu; `legal-launch` B.6 otomatik e-Arşiv / anında GİB’i reddeder.

**Uygulama:**

| Dosya | Değişiklik |
|---|---|
| `lib/pricing/home-trust-badges.ts` | `label: "Kurumsal e-Arşiv fatura"`, `hint: "Ödeme sonrası faturan e-postana iletilir."` |
| `app/(public)/fiyatlandirma/page.tsx` | `TRUST_BADGES` aynı ibare |
| `app/(public)/kurumsal/page.tsx` | İlgili trust rozeti hizalandı |

**Korunan:** Checkout rızası, fatura künyesi zorunluluğu, clearing yolu değişmedi. Yalnız müşteri beklenti metni yasal gerçekliğe çekildi.

---

## 2. V3 & V4 — `commerce/agency` vaat–checkout kapanışı

**Sorun:** Katalogda `commerce/agency` (7.900 ₺) tohumlanıyordu; `COMMERCE_PLANS` agency tanımaz; vitrin “10 mağaza” vaat ediyordu.

**Uygulama (C1+C2 birleşimi):**

| Dosya | Değişiklik |
|---|---|
| `scripts/ops-seed-public-vitrine-catalog.ts` | `cat_commerce_agency` satırı **tohum dışı**; yorum: Scale kapsar |
| `lib/pricing/public-vitrine.ts` | “Ajans lisansı: 10 mağaza…” satırı silindi; çoklu mağaza → e-ticaret **Kurumsal (Scale)** veya teklif formu |

**Not:** Mevcut prod DB’de aktif `commerce/agency` satırı varsa ops’ta `is_active=false` önerilir (seed artık yeniden açmaz). Checkout eklenmedi — A1 ihlali riski bilinçli kesildi.

---

## 3. V1 & V2 — Hazır gelir kalemlerini vitrine bağlama

### 3.1 `hibe/agency` → `grantAgency` (V1)

| Dosya | Değişiklik |
|---|---|
| `lib/pricing/public-vitrine.ts` | `grantAgency`: `readHibeCatalogAmount("agency")`; live ise tutar + `/hibe#hibe-ajans-paketi` |
| `lib/copy/sen-voice/public.ts` | `agencySectionId`, `agencyVitrineHref`, `agencyPanelHref` (`/panel/hibe?mod=agency`), CTA metinleri |
| `app/(public)/hibe/page.tsx` | Canlıysa ajans kartı + giriş/kayıt köprüsü |
| `app/(public)/fiyatlandirma/page.tsx` | Canlıysa paket grid’inde ajans kartı |
| `app/(kernel)/panel/hibe/page.tsx` | `mod=agency` + sekme yok → `ajans` sekmesi |
| `lib/kernel/auth/redirects.ts` | Auth `next` allowlist: `mod=agency` korunur (giriş/kayıt köprüsü) |

**Korunan:** Yeni PayTR adapter yok; satın alma mevcut panel `HibeAgencyDesk` / `hibe-agency` checkout yolunda.

### 3.2 `kurumsal/job-screening-pack` (V2)

| Dosya | Değişiklik |
|---|---|
| `lib/pricing/public-vitrine.ts` | `kurumsal` kartı `loadKurumsalOfferPrices().jobScreening` ile senkron; live → tutar + `/kurumsal#kurumsal-paket`; planned → `PUBLIC_KURUMSAL_QUOTE_LABEL` + `/kurumsal` |
| `app/(public)/fiyatlandirma/page.tsx` | CTA metni tutara göre “eleme paketini incele” / “teklife git” |

**Korunan:** Tutar kod sabiti değil; katalog pasifse teklif dili kalır.

---

## 4. P2 — `/cuzdan` webhook yarışı UX

**Sorun:** `merchant_oid` varken emir PENDING ise başarı kartı yoktu; kullanıcı boş yüzeye düşüyordu. Poll yalnız cüzdan top-up formundaydı.

**Uygulama:**

| Dosya | Değişiklik |
|---|---|
| `app/(kernel)/cuzdan/page.tsx` | `pendingMerchantOid = merchantOid && !purchase` |
| `components/kernel/cuzdan-return-signal.tsx` | Pending bandı: *“Ödemen onaylanıyor, hesabına tanımlanıyor…”*; `router.refresh()` 2,5 sn aralıkla ≤15 sn; timeout’ta başarı iddia edilmez |

**Korunan:** GA4 `purchase` yalnız `loadVerifiedPurchase` PAID/CLEARED sonrası; URL spoofing dönüşüm basmaz.

---

## 5. Mobil karşılaştırma tablosu (§3.1)

| Dosya | Değişiklik |
|---|---|
| `app/(public)/fiyatlandirma/page.tsx` | `COMPARE_COLUMNS` tablosunda ilk sütun (`th` / satır `th`): `sticky left-0 z-10` + `border-r` + yüzey rengi |

`min-w-[46rem]` + `overflow-x-auto` bilinçli kaldı; yatay kaydırmada özellik etiketi sabit.

---

## 6. Dokunulan dosya listesi

### Üretim kodu
- `lib/pricing/home-trust-badges.ts`
- `lib/pricing/public-vitrine.ts`
- `lib/copy/sen-voice/public.ts`
- `lib/kernel/auth/redirects.ts`
- `scripts/ops-seed-public-vitrine-catalog.ts`
- `app/(public)/fiyatlandirma/page.tsx`
- `app/(public)/hibe/page.tsx`
- `app/(public)/kurumsal/page.tsx`
- `app/(kernel)/cuzdan/page.tsx`
- `app/(kernel)/panel/hibe/page.tsx`
- `components/kernel/cuzdan-return-signal.tsx`

### Testler
- `tests/ui/pricing-proof-surface.test.ts`
- `tests/ui/public-purchase-next-step.test.ts`
- `tests/kernel/ga4-funnel.test.ts`
- `tests/kernel/auth-callback-redirects.test.ts`

### Doküman
- `docs/03-odeme-performans-tedavi-raporu.md` (bu dosya)

---

## 7. Doğrulama sonuçları

Çalıştırıldığı tarih: 2026-12-13. Hepsi **exit 0**.

| Kapı | Komut | Sonuç |
|---|---|---|
| Tip | `npx tsc --noEmit` | ✅ exit 0 |
| SEN ekseni | `npm run verify:sen-axis` | ✅ OK — 1041 dosya |
| Copy tonu | `npm run verify:copy-tone` | ✅ OK — 580 dosya, 0 hata |
| Vitest (etkilenen) | aşağı | ✅ 8 dosya / 109 test |

```bash
npx vitest run \
  tests/ui/pricing-proof-surface.test.ts \
  tests/ui/public-purchase-next-step.test.ts \
  tests/kernel/ga4-funnel.test.ts \
  tests/kernel/closed-rooms-copy-guard.test.ts \
  tests/ui/treatment-surface.test.ts \
  tests/commerce/e-ticaret-vitrine-surface.test.ts \
  tests/tezgah/faz3-gelir.test.ts \
  tests/kernel/auth-callback-redirects.test.ts
```

---

## 8. Bilinçli kapsam dışı (tespit §6’dan kalanlar)

| Madde | Neden bu aşamada yok |
|---|---|
| O1 / O6 TTFB (`connection()`, katalog cache, session hole) | CSP nonce gevşetilmeden ayrı performans paketi gerekir |
| P3 Misafir claim e-posta | Altyapı / SMTP; vitrin dürüstlüğü zaten claim dilinde |
| P5 Tezgâh hook try/catch genellemesi | Ops anomaly; gelir kapısı değil |
| Native `/kasa/donus` pending poll | Bu aşama web `/cuzdan` P2’ye odaklı |
| Prod DB’de mevcut `commerce/agency` pasifleştirme | Seed kapatıldı; canlı satır ops CLI ile kapatılmalı |

---

## 9. Hüküm

3. Aşama tedavileri uygulandı: vaat–kod çelişkileri (P4, V3, V4) kapatıldı; hazır gelir kalemleri (`hibe/agency`, `job-screening`) kamu vitrine bağlandı; ödeme dönüşündeki webhook yarışı boş ekran yerine dürüst pending UX’e alındı; mobil fiyat matrisi sticky ilk sütunla okunabilir kaldı. Güvenlik ve dürüstlük omurgası (CSP nonce, fail-closed PayTR, verify kapıları, katalog fiyatı) bilinçli olarak bozulmadı.
