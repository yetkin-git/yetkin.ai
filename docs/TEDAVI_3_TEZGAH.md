# Tedavi 3 — `/tezgah` MRP bandı, kayıpsız üyelik ve `/rehber` hizası

- **Tarih:** 2 Aralık 2026
- **Kaynak:** `docs/TESHIS_3_TEZGAH.md` içindeki P0 ve P1 bulguları. Altı tedavi paketi sırasıyla uygulandı.
- **Dışarıda bırakılanlar:** P1-3 (boru sözdizimi) ve P1-14 (alan düzeyinde motor hatası) bu altı paketin içinde değildi. P2 maddelerinden yalnız ekranla çelişen “Kurs satın almak aylık kredi havuzunu yükseltmez.” cümlesi kaldırıldı.

## Doğrulama

Sıra ve sonuç (son ağaç üzerinde):

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | 0 hata |
| `npx eslint .` | 0 hata |
| `npx vitest run` | 444 dosya, 2774 test geçti |
| `npm run verify:api-auth -- --check` | 189 rota örtüşüyor. `POST /api/tezgah/claim-guest` → `session` |

`localhost:3000/tezgah` bu turda yanıt vermedi. Ekran tarayıcıda tıklanarak doğrulanmadı; davranış testleri ve kaynak sözleşmeleriyle kilitlendi.

## 1. Misafir → üye (P0-2, P0-3, P0-8)

- Kayıt dönüşü artık sabit `/tezgah` değil. Aktif araç `buildCitizenRegisterHref(tezgahToolAnchorPath(active.id))` ile taşınır (`/tezgah#pazaryeri` gibi).
- `next` ayrıştırıcısı `tool` sorgusunu tutar. Allowlist çekirdekte durur: `lib/kernel/auth/tezgah-tool-next.ts` (`TEZGAH_NEXT_TOOL_IDS`). B1, `lib/kernel`in dikey odayı import etmesini yasaklar; katalog aynı diziyi `TEZGAH_TOOL_IDS` adıyla yeniden dışa aktarır. Allowlist dışı `tool` düşer (`/tezgah?tool=evil` → `/tezgah`). Çapa (`#studio-photo`) eskisi gibi kalır.
- Form taslağı `sessionStorage` anahtarı `tezgah:draft:<tool>`. Boş alanlar dolar; adresten gelen dolu alanın üstüne yazılmaz. Taslak okunmadan boş formun depoyu silmesi engellendi.
- Misafir çıktısı `tezgah:guest-outputs` (en çok 6) içinde durur ve “Son Üretimlerim”de görünür. Oturum açılınca `POST /api/tezgah/claim-guest` (`auth = "session"`, web-only `product-tezgah-claim-guest`) bunları kullanıcının arşivine yazar. Kota düşmez. Başarılı yanıtta yerel kopya silinir.
- Görsel Stüdyo misafire kota sayacı ve üret düğmesi göstermez. Metin: “Bu araç için ücretsiz hesap gerekir.” Google ve kayıt, `#studio-photo` dönüşüne bağlıdır.

## 2. Pro dili ve 30 günlük pencere (P0-5, P0-6, P0-7)

Satın alma yüzeylerinde sözleşme cümlesi:

**30 günlük erişim paketi · 500 kredi (otomatik yenileme yok)**

`guest-checkout-card.tsx`, `upgrade-card.tsx`, `lib/tezgah/catalog.ts`, `lib/rehber/workflows.ts`, `app/(public)/fiyatlandirma/page.tsx`, `lib/pricing/public-vitrine.ts` ve `app/llms.txt/route.ts` bu dile çekildi. Teşhiste geçen `lib/copy/sen-voice/public-vitrine.ts` yoktu; vitrin kartı `lib/pricing/public-vitrine.ts` içindedir.

Tezgâh üzerindeki sayaç “üretim hakkı” der. “Kredi” sözcüğü satın alma cümlesinde kaldı.

Pro kotası takvim ayından (`YYYY-MM`) ayrıldı.

- Pencere başlangıcı: `expiresAt − 30 gün` (`readTezgahProWindowStart`).
- Satır anahtarı `pro:YYYY-MM-DD`. `tezgah_daily_quotas.date_key` 16 karakterdir; `pro:<userId>:<tarih>` sığmaz. Kullanıcı zaten `subject_key` içindedir. Anahtar 14 karakterdir.
- Pencere okunamazsa anahtar `pro:open` olur; ücretsiz ay satırına yazılmaz.
- Ay içi ücretsiz kullanım 500 haktan düşmez. Pro hattı önceki ayın devirini almaz. Ücretsiz üye havuzu ayın 1’inde yenilenmeye devam eder.

Pro kartı artık “yalnız Pro’da DOCX/ZIP” ve “%50 sonraki aya devreder” demez. Word, PDF ve zip hesabı olmayan kullanıcıya da açıktır. Ücretsiz kullanımın paketten düşülmediği satır karttadır.

## 3. Modüller ve iş emri (P0-4, P1-4, P1-5, P1-6, P1-7, P1-16)

- E-ticaret havuzu (`action: "pool"`) hedef satış fiyatı olmadan 422 döner (“Hedef satış fiyatı zorunludur.”, kuruş > 0). Başlangıç stoğu 0 ile 1.000.000 arasında tam sayı olmak zorundadır. `onHandQty` taslağa ve `approvedStockQty` alanına yazılır. Tezgâh aktarım formu ve ürün kartı stüdyosu her iki alanı da gönderir.
- “Son Üretimlerim” her satırda “Bu aracı aç”, “Aynı girdilerle yeniden üret” ve araca göre E-Ticaret / Hibe / Reklam / Stüdyo köprüsünü gösterir. Yeniden üretim `inputSummary` alanlarını forma yükler. Liste boşsa “İlk çıktın burada birikecek.” Misafirin yerel üretimi de listelenir.
- Dükkan ve Siteye Eklenecek Küçük Araç köprüleri oturumlu kullanıcıyı doğrudan `/panel/e-ticaret`e, misafiri `buildCitizenRegisterHref` ile kayıt duvarına götürür.
- Pazaryeri önizlemesi misafire “Master SKU Havuzuna Aktar (Kayıt ol ve mağazana aktar)” düğmesini gösterir.
- Teklif çıktısına “Bu proje için aday eleme soruları oluştur” köprüsü eklendi. Oturumsuz kullanıcıda hedef kayıt `next`i ile sarılır.

## 4. İlk ekran, örnek ve dil (P1-1, P1-2, P1-11, P1-12, P1-13, P1-15)

Dokuz araç üç grupta:

| Grup | Araçlar |
|---|---|
| Satış & Teklif | Teklif, E-ticaret |
| Web & Görsel | Dijital Dükkan, Görsel Stüdyo, Web Site Analizi |
| Katalog & Web Aracı | Pazaryeri Ürün Listesi, Reklam Metni Paketi, Ölçülü Ürün Şeması, Siteye Eklenecek Küçük Araç |

Varsayılan araç (teklif) “Buradan başla” etiketini taşır. Üstte tek satır: ne yapmak istediğini ve «Örnekle doldur»u söyler.

Her formun üstünde «Örnekle doldur» vardır. Senaryolar `lib/tezgah/examples.ts` içindedir.

Adlar: “Pazaryeri Ürün Listesi”, “Reklam Metni Paketi”, “Siteye Eklenecek Küçük Araç”, “Ölçülü Ürün Şeması”. Aynı adlar ana sayfa, koç sözleşmesi, masa brifingi, ticaret kokpiti ve tetkik kartında da kullanılır.

Üret düğmesinin yanında “1 üretim hakkı harcar” veya kota dışı araçta “Sınırsız — hak düşmez” yazar. Boş kart başlıkları “Analiz burada açılır”, “Dükkan önizlemesi burada”, “Reklam metni burada”, “Ürün listesi burada”, “Görsel burada açılır”, “Şema burada açılır” oldu.

## 5. `/rehber` (P0-1, P0-9, P1-8, P1-9, P1-10)

`lib/rehber/workflows.ts` tezgâh adımları:

- “şablon listesi”, “10'lu kredi kartı yan yana” ve “«Yeniden yaz / kısalt» düğmeleri” yok.
- Sayaç metni «Bugünkü ücretsiz hakkın» ve «Örnekle doldur» var.
- Adım 1 → `/tezgah?tool=proposal`. Adım 3 → `/tezgah?tool=pazaryeri`.
- Adım 2 çıktısı sözleşme cümlesidir. 10’lu paket fiyatlandırma sayfasında ayrı kart değildir.
- Görsel Stüdyo için ücretsiz hesap gerektiği davette ve adım çıktısında yazılır.

`lib/copy/guides.ts` içindeki iki hibe rehberi `/tezgah?tool=grant` yerine `buildCitizenRegisterHref("/panel/hibe")` kullanır. Düğme metinleri “Hibe masasını aç” / “Hibe masasında devam et”.

Rozet (`lib/rehber/progress.ts`):

- `tezgahOutput.count > 0` → adım 1 ve 3.
- Pro aktif veya kredi paketi bakiyesi > 0 → adım 2.
- Pro tek başına adım 1’i işaretlemez.

## Şema notu

Pro periyot anahtarına yeni kolon eklenmedi. `date_key` genişliği yüzünden anahtar `pro:YYYY-MM-DD` oldu. Ücretsiz havuz `YYYY-MM` satırında kaldı.
