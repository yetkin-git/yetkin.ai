# YetkinHibe Detay İnceleme #1 — Tedavi Raporu

**Tarih:** 2026-12-22 · **Referans:** `docs/02_YetkinHibe_Tespit_Raporu.md`
**Kapsam:** Yalnız raporda listelenen 5 tedavi maddesi. Kod değişikliği dışında DB'ye yazılmadı.

---

## 1. Tedavi Özeti

### Madde 1 — [Yüksek/CRO] Ücretsiz Widget → Ücretli Panel Veri Taşıma — **UYGULANDI**

- **Değiştirilen dosyalar:**
  - `components/hibe/grant-eligibility-widget.tsx`
  - `components/hibe/os-cockpit.tsx`
  - `components/hibe/project-desk.tsx`
- **Uygulanan çözüm:**
  - Sonuç kartına ikinci CTA eklendi: **"Panelde bu bilgilerle devam et"** → `/panel/hibe?sekme=proje&hesap=1&il=<plaka>&nace=<grup>&isletme=<kobi|startup>&calisan=<n>&yas=<n>&fikir=<300 kr>&grantId=<en iyi eşleşme>`. Yalnız ziyaretçinin yazdığı alanlar taşınır; yatırım odağı / Ar-Ge / ihracat / patent **tahmin edilip yazılmaz** (kullanıcı beyanı sayılırdı — dürüstlük ilkesi). `fikir` mevcut `fikir` query sözleşmesine oturur ve `HibeProjectDesk.initialProject`'i besler; `grantId` sihirbazı ön-seçer.
  - Anonim kullanıcı `/panel/hibe`'ye gidince `requirePageSession` login'e `next` ile geri döner; query params korunur (`require-page-session.ts:24`).
  - `projectHref` (`os-cockpit.tsx:86-103`): `il=34`, `nace=47`, `isletme=kobi` sessiz varsayılanları kaldırıldı; `defaults.*` boşsa parametre hiç basılmaz (`tabHref` boş değeri atlar). Taşınan gerçek veri artık `defaults` üzerinden forma ve proje sekmesine ön-doldurulur.
  - `HibeProjectDesk`'e `initialBusinessKind`, `initialProvinceCode`, `initialNaceGroup`, `initialEmployeeCount`, `initialCompanyAgeYears` propları eklendi; hepsi kapalı liste / regex doğrulamasından geçer, geçersiz değer sessizce yok sayılır. `seed` (kayıtlı profil) her zaman önceliklidir.
  - **Kapsam notu:** `projectHref`'te `yatirim → "makine_techizat"`, `arge → "NONE"`, `patent → "hayir"` varsayılanları bu madde kapsamında bırakıldı; aynı "sessiz varsayılan" sınıfındalar, ayrı bir tedavi maddesiyle ele alınabilir.

### Madde 2 — [Yüksek/İştah] `eligibleCount` + İlk 2-3 Çağrı Gösterimi — **UYGULANDI**

- **Değiştirilen dosyalar:**
  - `lib/yetkinhibe/public-eligibility.ts`
  - `lib/yetkinhibe/match-grant-programs-for-brief.ts`
  - `components/hibe/grant-eligibility-widget.tsx`
- **Uygulanan çözüm:**
  - `PublicGrantEligibility` çıktısına `eligibleCount` (`matched.eligible.length`) ve `topCalls` (sıralı uygun listenin ilk 3'ü: `grantId`, `title`, `sourceLabel`, `deadlineLabel`, `upperLimitLabel`) eklendi. `matchPublicGrantEligibility` içindeki `briefCalls` projeksiyonuna `applicationDeadline` ve `requiredDocuments` da eklendi (Madde 3'ün taşıyıcısı).
  - Sonuç kartında `eligibleCount > 0` ise **"N uygun çağrı bulundu"** başlığı + en yakın 3 çağrının kaynak/başlık/üst limit/son başvuru özet listesi basılır. Eşleşme yoksa kart eskisi gibi dürüst `NO_MATCH` metni verir.

### Madde 3 — [Yüksek/Çıktı] Ücretli Rapora `requiredDocuments` + Son Başvuru — **UYGULANDI**

- **Değiştirilen dosyalar:**
  - `lib/yetkinhibe/match-grant-programs-for-brief.ts` (`GrantBriefCall.requiredDocuments?`, `GrantEligibleProgramMatch.applicationDeadline` + `requiredDocuments`, `readDocuments` temizleyici: trim, ≤200 kr, ≤20 madde)
  - `lib/tezgah/grant/types.ts` (`GrantEligibleProgram`: `applicationDeadline?`, `deadlineLabel?`, `requiredDocuments?`)
  - `lib/tezgah/grant/engine.ts` (`toEligibleProgram` yeni alanları doldurur; `deadlineLabel` `formatApplicationDeadlineLabel` ile)
  - `components/tezgah/grant-project-report.tsx` (her uygun program kartında "Son başvuru" satırı + "Hazırlanacak Belgeler" listesi)
  - `lib/tezgah/grant/render.ts` ve `lib/tezgah/grant/document.ts` (aynı alanlar kopyala/DOCX/PDF/MD çıktısına da taşındı — ekranla indirme aynı gerçeği söyler)
- **Uygulanan çözüm:** Katalog `requiredDocuments`'ı `loadYetkinhibeGrantCatalog` → `GrantBriefCall` → `GrantEligibleProgramMatch` → `GrantEligibleProgram` → rapör zinciriyle artık taşınıyor. `applicationDeadline` zaten `GrantBriefCall`'da opsiyoneldi; eşleşme çıktısına ve rapora eklendi. Belge listesi boşsa hiçbir şey basılmaz (uydurma satır yok).

### Madde 4 — [Orta/SEO] Sözlük CTA'ları ve Meta Açıklama — **UYGULANDI**

- **Değiştirilen dosyalar:**
  - `lib/copy/glossary.ts` (kosgeb, tubitak, teydeb, kobigel, turquality)
  - `lib/copy/seo.ts` (`PAGE_SEO.hibe.description`)
- **Uygulanan çözüm:** Beş sözlük maddesinin `toolHref`'i `/tezgah?tool=grant` (turquality'de `/tezgah?tool=pazaryeri`) yerine doğrudan `/hibe` vitrinine çevrildi; `toolLabel`'lar da "Uygun çağrıları tara" olarak vitrin davranışıyla uyumlu hâle getirildi. Meta açıklamasındaki vaat/gerçek uyuşmazlığı giderildi: "Ücretsiz uygunluk **skoru**" → "Ücretsiz uygunluk **kontrolü**" (widget skoru bilinçli basmaz).

### Madde 5 — [Yüksek/Güvenlik Ağı] Fiyat Yokken Huni Kapanmasın + Etiket Dürüstlüğü — **UYGULANDI**

- **Değiştirilen dosyalar:**
  - `app/(public)/hibe/page.tsx`
  - `components/hibe/grant-dossier-buy.tsx`
  - `lib/yetkinhibe/program-fit.ts`
- **Uygulanan çözüm:**
  - `priceLabel` null iken vitrin bölümü artık CTA'sız kalmıyor: **"Fiyat listesi açıldığında haber ver"** → `/iletisim` bağlantısı basılır (`data-hibe-price-fallback`).
  - `HibeGrantDossierBuy` `priceLabel` yoksa `null` dönmek yerine "satışa kapalıyız, liste açılınca bize ulaş" metni + `/iletisim` linki basar (`data-hibe-buy-unavailable`).
  - `formatCatalogCheckLabel` "Son program listesi kontrolü" yerine **"Katalog güncelleme tarihi: …"** / "…yok" basar; damganın gerçek niteliği (kaynak kontrolü değil, katalog tazelik damgası — `grant-catalog-verify.ts:16-19`) etiketle aynı dili konuşur. `public-eligibility.ts` ve `program-fit.ts` yorumları da eşitlendi.

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | ✅ Temiz (exit 0, hata yok) |
| `npm run lint` | ✅ Temiz (exit 0) |
| `npx vitest run tests/yetkinhibe-core tests/tezgah tests/hibe tests/copy tests/commerce tests/career tests/ui` | ✅ **182 dosya / 1296 test — tamamı geçti** |
| `npm run verify:api-auth -- --check` | ✅ OK — 225 route, auth haritası sapması yok |

Not: `verify:junior-content` / `verify:junior-sync` / `verify:boundaries` çalıştırılmadı — değişiklikler Junior müfredatı, akustik altyazı ve kernel↔dikey sınırına dokunmuyor. Kasa/ödeme akışına dokunulmadı (yalnız fiyat-yok fallback metni).

---

## 3. Canlı Operasyonel Kontrol Listesi (3 madde)

1. **DB seed durumu:** `yetkinhibe_grant_calls` tablosunda `isPublished=true` satır sayısını ve `sourceVerifiedAt` dağılımını kontrol et. Boşsa `tsx scripts/ops-grant-call.ts seed` (veya `scripts/emit-grant-seed-sql.ts` çıktısı) gerekir — aksi hâlde vitrin widget'ı 503, `generate` 503 döner. Örnek okuma:
   ```sql
   SELECT count(*) FILTER (WHERE "isPublished") AS published,
          min("sourceVerifiedAt") AS oldest_stamp, max("sourceVerifiedAt") AS newest_stamp
   FROM yetkinhibe_grant_calls;
   ```
   30 günlük kapı (`GRANT_VERIFICATION_MAX_AGE_MS`) içinde olmayan damga → eşleşme `unverified`'a düşer.

2. **`PriceCatalogEntry` fiyatı:** `hibe/dossier` (birincil) ve `tezgah/grant-dossier` (yedek — `HIBE_DOSSIER_CATALOG_KEYS`, `paid-lane.ts`) anahtarlarında aktif satır var mı ve `amountMinor > 0` mı bak. Yoksa `/hibe` artık CTA'sız kalmaz ama satış da olmaz; fiyat satırı eklenmeden huni "para" adımına ulaşamaz. Panel tarafında `loadHibeCockpit` → `data.price.priceLabel` üzerinden de doğrulanabilir.

3. **`grant-catalog-verify` cron logu:** Inngest'te Pazartesi 08:00 koşusunun gerçekten çalıştığını doğrula — `VERIFY_SWEEP` log event'i / Inngest dashboard run geçmişi. Tespit raporundaki kritik tarih ~23–24 Aralık: cron atlanırsa 32 çağrının tamamı tek seferde "doğrulanmamış" kovasına düşer ve ücretsiz eşleşme `matches: []` üretir. `grant-catalog-verify.ts:16-19` notu gereği bu damga resmî kurum kontrolü **değildir**; arayüz artık bunu "Katalog güncelleme tarihi" diye dürüstçe etiketler.
