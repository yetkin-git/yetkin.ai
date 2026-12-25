# TEDAVİ RAPORU — FAZ 2

Kaynak: `docs/TESPIT_RAPORU_FAZ2.md` — yüksek öncelikli, düşük riskli ticari huni maddeleri.
Tarih: 2026-12-25 · Ortam: yerel repository (`D:\yetkin.ai`).

**Kapsam notu:** Bu fazda tarayıcı/browser navigation kullanılmadı. Doğrulamalar kod incelemesi, `grep`/`rg`, `tsx` ile statik render/URL çözümleme, `vitest` ve `tsc --noEmit` üzerinden yapıldı. `PublicLead` veya başka yeni bir veritabanı tablosu açılmadı; migration yazılmadı.

---

## 1. [P2] Kurumsal Kırık Anchor Düzeltmesi — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `lib/pricing/public-vitrine.ts`
  - `tests/ui/pricing-proof-surface.test.ts`
- **Yapılan Değişiklik:** `/fiyatlandirma` vitrininde canlı kurumsal eleme paketi için üretilen `href` değeri `/kurumsal#kurumsal-paket` yerine `/kurumsal#kurumsal-paketler` oldu. Hedef, `app/(public)/kurumsal/page.tsx` içinde gerçekten bulunan `id="kurumsal-paketler"` bölümüdür; teklif formundaki `id="kurumsal-teklif"` anchor'ına dokunulmadı. Davranış yüzey testine kilitlendi.
- **Doğrulama Kanıtı:**

  ```text
  broken exact href present: false
  fixed href present: true
  target package id present: true
  target offer id present: true
  ```

  Kaynak gözlemi:

  ```text
  lib/pricing/public-vitrine.ts:479
  href: jobScreeningLive ? "/kurumsal#kurumsal-paketler" : "/kurumsal",

  app/(public)/kurumsal/page.tsx
  id="kurumsal-paketler" ve id="kurumsal-teklif" mevcut
  ```

---

## 2. [P1] "İlk 5 Satıcı Pilot" Başvurusunu Yapılandırılmış Hâle Getir — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `lib/copy/pilot-program.ts`
  - `components/pricing/pilot-banner.tsx`
  - `components/public/home-social-proof-strip.tsx`
  - `app/(public)/fiyatlandirma/page.tsx`
  - `app/(public)/iletisim/page.tsx`
  - `components/public/support-contact-form.tsx`
  - `tests/ui/pricing-proof-surface.test.ts`
  - `tests/kernel/legal-launch-surface.test.ts`
- **Yapılan Değişiklik:**
  - Pilot kopyası tek evde (`lib/copy/pilot-program.ts`) yapılandırıldı:
    - `PILOT_CONTACT_HREF = "/iletisim?konu=pilot"`
    - `PILOT_CONTACT_SUBJECT = "PILOT | İlk 5 Satıcı Pilot Başvurusu"`
    - `PILOT_CONTACT_MESSAGE = "Merhaba, İlk 5 Satıcı Pilot programına başvurmak istiyorum. Mağazam: "`
    - `PILOT_WHATSAPP_HREF`, aynı mesajı URL-encoded `text` parametresiyle taşıyor.
  - Birincil CTA artık düz `mailto:` değil; `/iletisim?konu=pilot` bağlantısı. Bu bağlantı yalnız `PilotBanner`'da değil, aynı pilot bloklarını basan ana sayfa sosyal kanıt şeridinde ve `/fiyatlandirma` içindeki satır içi pilot bölümünde de güncellendi.
  - `/iletisim` sayfası `searchParams` okuyor. `konu=pilot` değeri otomatik olarak `PILOT | İlk 5 Satıcı Pilot Başvurusu` konusuna ve hazır pilot başlangıç mesajına çevriliyor. Ayrıca `mesaj` query parametresi gelirse form mesajı onunla ön-dolduruluyor; uzunluklar sunucu/form sınırlarına (`300` / `20000`) kırpılıyor.
  - `SupportContactForm` `defaultSubject` ve `defaultMessage` kabul ediyor. Query değişirse controlled alanlar `useEffect` ile yeni prefill değerine eşitleniyor.
  - Genel destek sabitleri `LEGAL_SUPPORT_MAILTO` ve `LEGAL_WHATSAPP_HREF` kasıtlı olarak genel iletişim/yasal kullanım için korundu; pilot yüzeyleri artık bu düz sabitleri kullanmıyor.
- **Doğrulama Kanıtı:**

  ```text
  contact href: /iletisim?konu=pilot
  subject: PILOT | İlk 5 Satıcı Pilot Başvurusu
  whatsapp host/path: https://wa.me/905516751674
  decoded text: Merhaba, İlk 5 Satıcı Pilot programına başvurmak istiyorum. Mağazam:
  matches expected: true
  ```

  Statik React render kontrolü:

  ```text
  subject rendered: true
  message rendered: true
  ```

  Negatif grep kapısı:

  ```text
  pilot düz kanal: YOK
  # components/pricing/pilot-banner.tsx,
  # components/public/home-social-proof-strip.tsx ve
  # app/(public)/fiyatlandirma/page.tsx içinde
  # LEGAL_SUPPORT_MAILTO / LEGAL_WHATSAPP_HREF kalmadı.
  ```

---

## 3. [P1] `/ilan` Boş Durum Çıkmazını Kapat — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `app/(public)/ilan/page.tsx`
  - `tests/sales/kurumsal-faz1.test.ts`
- **Yapılan Değişiklik:** “Bu filtreyle açık ilan yok” metni çıkışsız paragraf olmaktan çıkarılıp kart içine alındı ve iki net CTA eklendi:
  - `İlk ilanı aç / Kurumsal teklif al` → `/kurumsal#kurumsal-teklif`
  - `YetkinCV sınavına hazırlan` → `/career`
- **Doğrulama Kanıtı:**

  ```text
  app/(public)/ilan/page.tsx:96   İlk ilanı aç / Kurumsal teklif al
  app/(public)/ilan/page.tsx:102  YetkinCV sınavına hazırlan
  ```

  `tests/sales/kurumsal-faz1.test.ts` içinde `/ilan` dizini için bu iki hedef ve metin kilitlendi.

---

## 4. [P2] Editoryal Hibe Köprülerini Kamu Yüzeyine (`/hibe`) Çevir — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `lib/copy/glossary.ts`
  - `lib/copy/guides.ts`
  - `tests/career/talent-directory.test.ts`
- **Yapılan Değişiklik:**
  - `adam-ay` sözlük teriminin eski `/tezgah?tool=grant` bağlantısı `/hibe` oldu; etiket `Hibe ön taramasını aç` olarak güncellendi.
  - `kosgeb-is-plani` ve `hibe-proje-dosyasi` rehberlerindeki `toolHref` ve `examHref` değerleri, misafiri `/panel/hibe` kayıt duvarına taşıyan `buildCitizenRegisterHref("/panel/hibe")` yerine doğrudan `/hibe` oldu.
  - Artık kullanılmayan `buildCitizenRegisterHref` importu `lib/copy/guides.ts` içinden kaldırıldı. İlgili açıklama satırı kamu ön tarama davranışıyla uyumlu hale getirildi.
- **Doğrulama Kanıtı:**

  ```text
  lib/copy/glossary.ts:216  toolHref: "/hibe"
  lib/copy/guides.ts:109    toolHref: "/hibe"
  lib/copy/guides.ts:111    examHref: "/hibe"
  lib/copy/guides.ts:490    toolHref: "/hibe"
  lib/copy/guides.ts:492    examHref: "/hibe"

  hibe eski baglanti: YOK
  # guides.ts + glossary.ts içinde /panel/hibe veya tezgah?tool=grant kalmadı
  ```

---

## 5. [P2] Kurumsal Lead Sayfa Metni ↔ Gerçek Operasyon Uyumu — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `app/(public)/kurumsal/page.tsx`
  - `components/kurumsal/offer-form.tsx`
  - `tests/sales/offer-form-surface.test.ts`
- **Yapılan Değişiklik:**
  - Sayfadaki “panelin dakikalar içinde açılması” beklentisi kaldırıldı. Yeni metin: `Talebin kaydedilir; ekibimiz iş günü içinde inceleyip e-posta ile dönüş yapar.`
  - Form başarı mesajı `Panelin hazır olunca e-posta ile haber veririz` yerine `Talebin kaydedildi. Ekibimiz iş günü içinde inceleyip e-posta ile dönüş yapacak.` oldu.
  - Otomasyon vaadi kalmadığı için mevcut admin board/insan incelemesi gerçeğiyle copy uyumlu hale geldi.
- **Doğrulama Kanıtı:**

  ```text
  app/(public)/kurumsal/page.tsx:185
  Talebin kaydedilir; ekibimiz iş günü içinde inceleyip e-posta ile dönüş yapar.

  components/kurumsal/offer-form.tsx:117
  Talebin kaydedildi. Ekibimiz iş günü içinde inceleyip e-posta ile dönüş yapacak.

  eski kurumsal vaat: YOK
  # "panelin dakikalar içinde açılsın" ve "Panelin hazır olunca" kalmadı
  ```

---

## Genel Doğrulama Özeti

| Kontrol | Sonuç |
|---|---|
| Hedefli vitest: 5 yüzey testi | **52/52 PASS** |
| `npx vitest run` (tam suite) | **489/489 test dosyası PASS — 3169/3169 test PASS** |
| `npx tsc --noEmit` | **PASS** |
| `npm run verify:api-auth -- --check` | **PASS — 225 route** |
| `npm run verify:boundaries` | **PASS** |
| `npm run verify:junior-content` | **PASS — 111 senaryo eşit, 13 kab; mevcut 59 açık çıktı bilgisi derlemeyi kırmıyor** |
| Hedefli `npx eslint` | **PASS** |
| Tarayıcı/browser navigation | **Kullanılmadı** |
| Veritabanı migration / yeni `PublicLead` tablosu | **Açılmadı** |

Tam vitest özeti:

```text
Test Files  489 passed (489)
Tests       3169 passed (3169)
Duration    319.25s
```

Hedefli vitest özeti:

```text
Test Files  5 passed (5)
Tests       52 passed (52)
```

## Kapsam Dışı / Notlar

- `verify:junior-sync` ve `verify-junior-visual-ops` çalıştırılmadı; bu fazda Junior ses, altyazı veya görsel-op üretim dosyası değişmedi. `verify:junior-content` yine de çalıştırılıp PASS alındı.
- Pilot başvurusu bu fazda yeni CRM/tablo açmadan mevcut destek kuyruğu yüzeyine bağlandı. Kalıcı yapılandırılmış `PublicLead`/CRM modeli bilinçli olarak sonraki faza bırakıldı.
- Genel destek WhatsApp ve e-posta sabitleri yasal/iletişim yüzeylerinde kullanılmaya devam ediyor; yalnız pilot hunisindeki düşük bağlamlı kullanım kaldırıldı.
- Çalışma ağacı bu görevin başında da değişiklikler içeriyordu (ör. Faz 1 dosyaları ve `docs/` altındaki önceki silmeler). Bu mevcut değişiklikler geri alınmadı; Faz 2 düzeltmeleri üzerine uygulandı.
