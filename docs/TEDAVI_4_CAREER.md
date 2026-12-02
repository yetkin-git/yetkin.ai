# Tedavi 4 — `/career` Kanıtla ve Eşleş hattı

- **Tarih:** 2 Aralık 2026
- **Kaynak:** `docs/TESHIS_4_CAREER.md` içindeki P0 ve P1 bulguları ve ilgili sözlük temizliği.
- **Veritabanı:** `prisma/migrations/20261202220000_career_yetkincv_seal_stamp`
  - `CareerVisaSourceKind` değerine `YETKINCV_SEAL` eklendi (kaynak `yetkin_cv_seals.id`).
  - `career_portfolio_items.body_public` eklendi (`BOOLEAN NOT NULL DEFAULT false`). Kamu kartında tezgâh gövdesi yalnız bu sütun `true` ise basılır.

Şema değişince `npx prisma generate` çalıştı. `YETKINCV_SEAL` v1 vize damgası enum'una girdiği için `npm run generate:openapi-v1` ve `npm run generate:v1-client` da çalıştı (`lib/kernel/http/openapi-v1.json`, `packages/kernel/src/generated/v1.ts`, `apps/rail-is/src/generated/v1.ts`).

## Doğrulama

| Komut | Sonuç |
|---|---|
| `npx prisma generate` | Prisma Client üretildi |
| `npm run generate:openapi-v1` | `openapi-v1.json` yazıldı |
| `npm run generate:v1-client` | v1 istemci tipleri yazıldı |
| `npx tsc --noEmit` | 0 hata |
| `npx eslint .` | 0 hata |
| `npx vitest run` | 444 dosya, 2775 test geçti |
| `npm run verify:api-auth -- --check` | 189 rota örtüşüyor. Yeni rota yok. Portföy gövde anahtarı mevcut `POST /api/career/portfolio` (`session`) |

İlk tam `vitest` turunda tek kırık, vatandaş zarfının artık ekrana `İşlem tamamlanamadı, yeniden dene.` yazmasıydı. Test bu cümleye çekildi. Yukarıdaki sayı ikinci, temiz turdandır.

`/career` bu turda tarayıcıda tıklanarak gezilmedi. Davranış, kaynak sözleşmeleri ve birim testleriyle kilitlendi.

## 1. Sınav, rozet, yol ve sözlük (P0-1, P0-2, P0-3, P0-9, P1-1, P1-8)

70 ve üzeri mühür `YETKINCV_SEAL` damgası üretir.

- `sealYetkinCvSitting` mühür satırını yazdıktan sonra (ve aynı oturumun P2002 tekrarında) `issueCareerVisaStamp` çağırır. Anahtar `yetkincv.seal:<mühür id>`, modül `career`. Puan eşiğin altındaysa damga yazılmaz.
- Çağrı düşerse bir sonraki `/career` yüklemesi `syncCareerVisaStamps` ile aynı listeyi `listYetkinCvSealProofRows` üzerinden tamamlar. Eşik `lib/kernel/proof/prisma-read.ts` içinde `YETKINCV_BADGE_SCORE = 70` olarak durur. Çekirdek kariyer odasını import etmez.
- Pasaport etiketi "YetkinCV rozeti". Mum mühür işareti `YCV`. B2C huni sayacı yalnız `ACADEMY_CERTIFICATE` okumaya devam eder.

`/career` en üstte 4 adımlı çubuk basar: Uzmanlık Seç → Testi Çöz (70+) → Kartını Yayınla → İlanlara Başvur. Tamamlanma, son YetkinCV kartından okunur: kart varsa 1, 70+ ise 2, `sealedPublication` ise 3, kurumsal başvuru varsa 4. Misafir panelinde çubuk 1. adımdadır.

Sayfa sırası: çubuk, sınav, rozet bandı, ilan eşleşmeleri, başvurular, davetler, CV editörü, tezgâh çıktıları, çalışma odası, AI koç, SWOT ve 30/60/90, köprüler, gizlilik, paylaşım, dipnot, SSS.

Rozeti olan kartta birincil aksiyon **Kartını Vitrine Taşı →** (`/career/vitrin`). Altında tek cümle: yayın ücreti ve aynı grupta en az 5 yayınlanmış profil. Tutar katalogdadır; ekrana sabit fiyat yazılmadı. Vitrin boş metni ve SSS "8 soruluk uygulamalı test" der. Filtre etiketi "Uzmanlık".

Sınav ve vitrin aynı beş kimliği ve aynı Türkçe etiketi kullanır: `ecommerce` E-Ticaret, `grant` Hibe & Proje Yönetimi, `marketing` Dijital Pazarlama, `office` Ofis & Operasyon, `software` Yazılım/AI. Eski sorgu kimlikleri (`eticaret`, `hibe`, `ofis`, `sosyal`, `chatbot`, `prompt`) aynı beşliğe çözülür. Köprü adresi `?dikey=grant`.

## 2. Tezgâh, iletişim, hibe, kurumsal (P0-7, P0-8, P1-2, P1-4, P1-5, P1-13, P1-14)

Çalışma odası teslimi dört görevi de kapatır. `readCareerDeskDelivery` artık `pazaryeri` ve `reklam` kabul eder. Pazaryeri ve reklam önizlemeleri `DeskDeliverButton` ile `POST /api/career/desk` atar. Dosya adları `pazaryeri-katalog.csv` ve `reklam-paketi.md`. Döngü `OPEN → IN_PROGRESS → DELIVERED`.

`/vize/[id]` iletişim kapısını basar.

- Aday `contactOptIn` vermediyse: "Aday iletişim izni vermemiş."
- Oturum yoksa: giriş, `next` bu karta döner.
- İzin ve oturum varsa form açılır.
- Yayınlı YetkinCV hash'i yoksa kart "Bu kartta yayınlı YetkinCV kaydı yok." der.

Hem hash kartı (vitrinin açtığı adres) hem damga kartı aynı kapıyı kullanır.

Tezgâh çıktısından sınava giden adres `/career?fromOutput=<id>#yetkincv`. Oturumlu adayda çıktı özeti CV alanına yazılır. AI koç aktarımı önce kayıtlı CV'yi okur; yalnız `summary` değişir. Ad, şehir ve listeler durur. Kayıtlı ad iki karakterden kısaysa aktarım durur.

Hibe açılış fazı (`APPLICATION_APPROVAL`) kendiliğinden rozet olmaz. `INTERIM_REPORT`, `INVOICE_SGK`, `AUDITOR_VISIT` ve `PAYOUT` listelenir. "Kariyer kanıtıma ekle" herhangi bir sahip olunan başvuruyu damgalar; damgalı açılış satırı listede kalır, böylece canlı pano onu düşürmez. Bu migrasyon eski açılış damgalarını silmez.

Kurumsal eşleşme kartı `verifiedEmployerAt` doluysa **Doğrulanmış İşveren** yazar. Karttaki tek cümle: serbest sınav puanı genel yetkinliği gösterir; ilan kartındaki sayı ilanın istediği becerilere göre yeniden hesaplanır. Serbest puan, ilan ağırlıklı puanın yerine konmadı.

## 3. KVKK, kamu gövdesi, sınav dili (P0-10, P0-11, P0-12, P1-6, P1-7)

`eraseCareerPersonalData` sırayla portföy, vize damgası, mühür, oturum, CV ve iletişim talebini siler; kurumsal başvurudaki adı anonimleştirir. Dönüş `stampsDeleted` içerir. Gizlilik paneli aynı kapsamı yazar. Çalışma odası görev satırı bu silmenin dışında kaldı.

Kamu kartı tezgâh satırında varsayılan olarak başlığı basar. Tam gövde `bodyPublic` ile açılır. Aday kendi listesinde gövdeyi görür ve "Tam metin herkese açık olsun" ile aynı portföy ucuna yazar.

`parseRailClientJson` okunamayan zarfı ekrana `İşlem tamamlanamadı, yeniden dene.` diye basar. Teknik iz `rail_envelope_unreadable` olarak konsola düşer. `readCitizenEnvelope` aynı ayrıştırıcıyı kullandığı için aynı cümleyi taşır. `apps/rail-is` sözleşmesindeki ayrı cümle duruyor.

Sınav formu, seçilen uzmanlıkta kalan denemeyi ve 45 dakikayı yazar. Oturum açılınca sayaç `expiresAt` ile akar. Ücretsiz başlangıç yanıtı `attemptsRemaining` taşır. Kurumsal eleme oturumu bu alanı boş bırakır; serbest kota uydurulmaz. İstasyon adımı "Doğrulanmış kart". Kart başlığı "Doğrulanmış puan kartın". Başvuru hakkı metni "Başvuru hakkı / Başvuru açık / 8 soruluk test, eşik 70". Freelancer odasındaki "Teklif Kapısı" metni aynı ürüne ait olmadığı için duruyor.

## 4. `/rehber` (P0-4, P0-5, P0-6)

- Açık misafir deneme yolları `/tezgah` ve `/tetkik`. `/career` bu listede yok.
- Davet: "Teste başlamak için ücretsiz giriş gerekir." CTA: "Giriş yap ve teste başla". Adım 1 ipucu 30 günde 3 denemeyi söyler.
- Adım 3 hedefi `/career#yetkincv`.
- İlerleme son 70+ YetkinCV mühründen okunur. Mühür varsa adım 1 ve 2 tamamdır. `sealedPublication` varsa adım 3 de tamamdır. Akademi veya hibe damgası bu adımları kapatmaz. Mühür yoksa rehber misafir görünümünde kalır.
