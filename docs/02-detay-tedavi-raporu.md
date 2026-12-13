# Detay İnceleme — Tedavi Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** 2. Aşama — Detay İnceleme — Tedavi Uygulaması  
**Tarih:** 2026-12-13  
**Kaynak tespit:** [`docs/02-detay-tespit-raporu.md`](./02-detay-tespit-raporu.md)

---

## 0. Özet karar

Admin katalog tahtasına `hibe` eklendi; vitrin satır açıklamaları ürün gerçeğiyle hizalandı; Production için `updatedBy` / aktif tutar korumalı tek komutluk tohum scripti eklendi; Tezgâh yükseltme kartında Pro “aylık” dili, tetkik kredi önceliği ve satır içi fatura künyesi düzeltildi; `verify:sen-axis` ve `verify:copy-tone` **exit 0**.

---

## 1. Admin ↔ vitrin SSOT (§1.3, §1.5)

| Değişiklik | Dosya | Sonuç |
|---|---|---|
| `hibe` canlı modül listesine alındı | `lib/kernel/admin/display.ts` | `/admin/catalog` artık `hibe/dossier` ve `hibe/agency` satırlarını listeler; etiket `YetkinHibe` |
| `commerce/monthly` miras işareti | `lib/kernel/admin/catalog-write.ts` | Açıklama: *Eski miras satır (kamu vitrininde gösterilmez; starter/growth/scale kullanılır)* |
| `tezgah/pro` ürün dili | aynı | *30 Günlük Tek Seferlik Erişim Paketi (otomatik yenileme yok)* |
| `career/yetkincv-exam` netlik | aynı | *YetkinCV kamu profil yayın ücreti (sınav ücretsizdir)* |
| Ops notu | `app/(public)/fiyatlandirma/page.tsx` | `npm run ops:seed-public-vitrine-catalog` birinci tohum yolu olarak eklendi |

---

## 2. Production vitrin tohumu (§1.6)

| Madde | Detay |
|---|---|
| Script | `scripts/ops-seed-public-vitrine-catalog.ts` |
| Komut | `npm run ops:seed-public-vitrine-catalog` (`package.json`) |
| Satırlar | `commerce` starter/growth/scale/agency; `tezgah` pro/credit-pack/grant-dossier; `hibe` dossier/agency; `career` yetkincv-exam; `kurumsal` job-screening-pack |
| Tutarlar | Yerel lansman anlığıyla uyumlu (ör. Pro 590 ₺, credit-pack 190 ₺, hibe dossier 1.490 ₺) |
| Koruma | `updatedBy != null` **veya** (`isActive && amountMinor > 0`) → **SKIP** (ezilmez); yalnız eksik/pasif/sıfır tutarlı satırlar doldurulur |

---

## 3. Tezgâh hunisi (§2.3, §2.5)

| Tedavi | Uygulama |
|---|---|
| “Aylık kredi • Her ayın 1'inde yenilenir” | Kaldırıldı → *30 günlük tek seferlik paket • Otomatik yenileme yok* |
| Tetkik kota duvarı | `TezgahUpgradeCard focusTool="tetkik"`: Pro’nun tetkik hakkı vermediği açıkça yazılır; birincil CTA **10’lu Üretim Kredisi Paketi** |
| Fatura künyesi sürtünmesi | Künye yoksa `/profil`e atmak yerine kart içinde `CheckoutBillingFields` + `PUT /api/profile/billing`; isteğe bağlı Profil linki `?next=/tezgah?...` dönüş yolunu taşır |

Dosyalar: `components/tezgah/upgrade-card.tsx`, `components/tezgah/workbench.tsx`.

---

## 4. `verify:sen-axis` (§4.2)

Tüm “siz” kaçakları “sen” aksına çekildi:

- `components/tezgah/output-feedback-bar.tsx` — geri bildirimin / işine yaradı mı
- `components/tezgah/tetkik-visuals.tsx` — sayfandan
- `components/tezgah/workbench.tsx` — girebilirsin / yükleyebilirsin / `info@isletmen.com`
- `lib/tezgah/catalog.ts` — İşletme adın / `info@isletmen.com`
- `lib/tezgah/dukkan/render.ts` — hizmet veriyorsun

**Doğrulama:** `npm run verify:sen-axis` → **exit 0**  
`verify:sen-axis OK — 1041 dosya…`

---

## 5. `verify:copy-tone` (§4.3)

| Alan | Önce | Sonra |
|---|---|---|
| Growth plan maddesi | Tedarikçi katalog köprüsü | Tedarikçi ürün aktarımı |
| Plan kapısı mesajı | katalogu bağla | ürün aktarımını bağla |
| POS bildirim / durum | mühürlendi / bağlı değil | kaydedildi / POS bağlantısı yok |
| dukkan rehber / autofill / revise | uydurma / uydurulmaz | yazma / ekleme / yalnız sen yazarsan |
| hosting hata metinleri | geçerli değil / aktif değil / basılmaz | geçersiz / yayını kapalı / HTML gömülmez |
| tedarikçi hataları | Katalog kalemi / katalog kaynağı / sunucu | Tedarik ürünü / ürün kaynağı / sistem kayıtları |
| Kupon hata metinleri | PERCENT_BPS / 10000 bps (müşteri cümlesi) | yüzde veya sabit tutar / %100 olabilir |
| Kapı hijyeni | `BPS` alt çizgili kod kimliğinde de yakalanıyordu | `verify-copy-tone` BPS regex’i `_` kimlik sınırı aldı (`PERCENT_BPS` müşteri cümlesi sayılmaz) |

**Doğrulama:** `npm run verify:copy-tone` → **exit 0**  
`verify:copy-tone OK — 580 dosya, 0 hata…`

---

## 6. Tip doğrulama

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | **exit 0** |
| `npm run verify:sen-axis` | **exit 0** |
| `npm run verify:copy-tone` | **exit 0** |

---

## 7. Bilinçli sınırlar (bu turda açılmayanlar)

Tespit §5’teki bazı maddeler bu tedavinin kapsamı dışında bırakıldı (kullanıcı 6 maddeyle sınırladı):

- `commerce/agency` ve `hibe/agency` için kamu kartı hâlâ basılmıyor (satırlar admin + seed ile yönetilebilir).
- `kurumsal/job-screening-pack` tutarı kamu “Özel Teklif Al” kartına bağlanmadı.
- `commerce/monthly` satırı DB’de kalabilir; yalnız admin açıklaması miras olarak işaretlendi (silinmedi).

---

## 8. Operatör sonraki adım

Production’da kamu paket boşluğunu kapatmak için:

```bash
npm run ops:seed-public-vitrine-catalog
```

Super Admin’in daha önce yazdığı aktif satırlar korunur; eksik/pasif satırlar lansman tutarıyla açılır. Ardından `/fiyatlandirma`, `/e-ticaret`, `/hibe` canlılık durumunu tarayıcıdan doğrula.
