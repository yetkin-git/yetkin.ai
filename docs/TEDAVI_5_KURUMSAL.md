# Tedavi 5 — `/kurumsal` beşinci MRP halkası

- **Tarih:** 2 Aralık 2026
- **Kaynak:** `docs/TESHIS_5_KURUMSAL.md` içindeki P0 ve P1 bulguları ve aynı ekranlarda duran sözlük temizliği.
- **Veritabanı:** `prisma/migrations/20261202220000_kurumsal_verification_request`
  - `kurumsal_job_postings.verification_requested_at` eklendi.
  - `kurumsal_job_postings_verification_requested_at_idx` eklendi.
  - `verified_employer_at` bu migrasyonla yazılmaz. Rozeti yalnız mevcut süper yönetici ucu basar.

Şema değişince `npx prisma generate` çalıştı. Yeni alan v1 sözleşmesine girmediği için OpenAPI üretimi tekrarlanmadı.

## Doğrulama

| Komut | Sonuç |
|---|---|
| `npx prisma generate` | Prisma Client 7.9.1 üretildi (`generated/prisma`) |
| `npx tsc --noEmit` | 0 hata |
| `npx eslint .` | 0 hata |
| `npx vitest run` | İkinci tur: 445 dosya, 2778 test, 0 hata. İlk turda tek kırık, "stok planı" tam ifadesinin tek kelimeden öne geçmesiydi; beklenti `stok, siparis, iade` ve `50/30/20` olarak düzeltildi. |
| `npm run verify:api-auth` | Harita yazıldı. 191 rota. `session` 115. |
| `npm run verify:api-auth -- --check` | 0 sapma. Yeni uçlar: `POST /api/kurumsal/ilanlar/[id]/davet` ve `POST /api/kurumsal/ilanlar/[id]/dogrulama`, ikisi `session`. |

Katalog birim anahtarı `job-screening-pack` ve sipariş amacı `kurumsal-license:job-screening-pack` duruyor. Ekrana çıkan ad `Kurumsal İlan ve Aday Eleme Paketi`.

Oturumsuz tarayıcıda `/kurumsal` üç adımlı şeridi, "Rozetli uzmanlara bak →" bağını, "Adım 1 · İlanı kur" / "Adım 2 · Adaylar" kaşlarını ve ürün adını gösterdi. `/rehber?modul=kurumsal` beşli zinciri ve beş kurumsal adımı açtı; ilerleme `0 / 5`. `/kurumsal/ilanlar?uzmanlik=GRANT` girişe döndü ve `next` içinde `uzmanlik=GRANT` duruyor. Kota, satın alma, davet ve doğrulama kuyruğu oturum istediği için bu turda tıklanmadı.

## 1. Rehberde beşinci halka (P0-1)

`WorkflowModuleId` artık `kurumsal` taşır. Zincir: Tezgâh → E-Ticaret → Hibe → Kariyer → Kurumsal.

Kurumsal modülün beş adımı:

1. İlan paketini aç
2. İlanı ve yetkinlik ağırlıklarını kur
3. Başvuru bağlantısını paylaş
4. Adayları değerlendir ve görüşmeye çağır
5. Doğrulanmış işveren rozetini tamamla

Akış haritası ve `/rehber` kahramanı "Beş aktif modül" ve `Üret → Sat → Finanse et → Kanıtla → Ekibini Kur` der. Sekme ızgarası beş sütundur. Rehber SEO açıklaması kurumsal ilanı da söyler.

İlerleme ilan tablosundan okunur. İlan varsa adım 1 ve 2 kapanır. Başvuru varsa, başvuru yokken aynı e-postadan görüşme daveti varsa adım 3 ve 4 kapanır. Herhangi bir ilanda `verifiedEmployerAt` doluysa adım 5 kapanır. İlan yoksa rozet misafir kalır. Okuma en fazla 40 ilan alır.

## 2. Modüller arası köprü (P0-2, P1-1, P1-2)

Köprü sorgu anahtarlarına `uzmanlik` eklendi. İzinli değerler: `ECOMMERCE`, `GRANT`, `MARKETING`, `OFFICE`, `SOFTWARE`. Tanınmayan veya işaret içeren değer düşer; küçük harf büyük harfe katlanır.

YetkinHibe köprüsü `uzmanlik=GRANT`, e-ticaret köprüsü `uzmanlik=ECOMMERCE` taşır. Kokpit açılış uzmanlığını bu değerden alır ve o uzmanlığın becerilerini yükler.

Tezgâh teklifindeki pozisyon metni `lib/sales/kurumsal-criteria-suggest.ts` ile üç yetkinliğe ve `50/30/20` ağırlığa bağlanır. Eşleşme yoksa katalog sırasının ilk üçü gelir. Ön doldurma yalnız `kaynak=tezgah` iken olur ve formda "Önerilen" görünür. Düğme metni "Bu kapsam için eleme kriteri öner". Öneri soru bankasını import etmez.

Kurumsal köprü şeridi üç hedef gösterir: Tezgâh, Hibe ve **Rozetli uzmanlara bak →** (`/career/vitrin`).

## 3. Kota, 402 ve ödeme dönüşü (P0-3, P0-4, P0-5, P1-9)

Kokpit, oturum açıkken ve kota okunabildiğinde `N ilan hakkından N kullanıldı · M kaldı` yazar. Hazır veya tükenmiş durumda "Kapalı ilanlar kotadan düşmez." notu durur. Kapalı ilan hâlâ kotadan düşer; not bunu gizlemez.

`missing`, `exhausted` ve `unsold` durumda ilan formu kapanır. Satışta değilse ön talep bağlantısı çıkar. Kota okunamazsa form açık kalır; okuma hatası "hakkın bitti" diye gösterilmez. Kalan hakkı olan kullanıcı yeni paket alabilsin diye satın alma bloğu `ready` durumunda da durur.

402 yanıtının gövdesi v1 zarfında kalır (`data: null`). Satın alma yolu `x-yetkin-purchase-path` başlığındadır. Kokpit HTTP 402 görünce "Kurumsal İlan ve Aday Eleme Paketi satın al" bağlantısını `#kurumsal-paket` hedefine basar. Lisans ve kota cümleleri katalog anahtarını söylemez.

Cüzdan dönüş masası `kurumsal` için `/kurumsal/ilanlar` ve "İlanlar ve Kısa Listeye Geç" der. Amaç `kurumsal-license:` veya `kurumsal` ile başlıyorsa masa kurumsaldır. Metin "Paketin hesabına işlendi." olur. GA4 `itemId` bu masa adıdır, yani kurumsal pakette `kurumsal`. Kokpitteki PayTR çerçevesi dönüşte kapanır ve `router.refresh()` panoyu yeniler.

## 4. Davet, doğrulama kuyruğu, bant ve CSV (P0-6, P0-7, P0-8, P1-3, P1-4, P1-5, P1-8)

Aday satırındaki **Görüşmeye çağır**, `POST /api/kurumsal/ilanlar/[id]/davet` ile `CareerContactRequest` yazar. Aday bunu mevcut `/career` görüşme davetleri listesinde görür. Yeni tablo yok. Yayınlı YetkinCV ve `contactOptIn` bu yolda aranmaz; başvuru zaten ilana yapılmıştır. Aynı ilan bağlantısı mesajda varsa ikinci satır açılmaz. Düğme "Görüşmeye çağrıldı" olur.

Yeni başvuruda işverene mektup, oluşturma başarılı olduktan sonra gider. Mektup düşerse başvuru kaydı durur. Kokpit ilan satırında toplam başvuru sayısını gösterir. Görülmemiş sayacı yok; `seenAt` sütunu eklenmedi.

**Doğrulama talep et**, `POST /api/kurumsal/ilanlar/[id]/dogrulama` ile `verificationRequestedAt` yazar. Rozet basmaz. Aynı vergi numarası bozuksa veya ilan zaten doğrulanmışsa talep reddedilir. `/admin/ops` bekleyen ilanları `şirket — unvan` listesinden seçer. Elle cuid alanı kalktı. Vergi numarası operatör yüklemesinde durur, seçenek etiketine yazılmaz.

Kokpit bandı, sunucunun yazdığı `status` alanından gelir. `SHORTLISTED` yalnız kalıcı durumdan okunur. 80 satırlık pencere kısa liste uydurmaz. Sıra ağırlıklı puana göredir. Toplam 80'i aşarsa "İlk N başvuru gösteriliyor. Toplam M." yazılır.

**Doğrulama bağı** `/ilan/[slug]/aday/[başvuru id]` açar. Sayfa ilan sahibine kapalıdır; başkası 404 görür. 290 TL vitrin satışı bu sayfada yok. Cümle: bu puan bu ilanın sınavına aittir; serbest YetkinCV genel vaka testinden gelir.

CSV varsayılanı kısa listedir (`SHORTLISTED`). İkinci düğme `kapsam=tumu` ile tüm başvuruları indirir. Sütun başlığı "Durum". Kısa liste dosya adı `kisa-liste-…` olarak kaldı.

## 5. İlk bakış ve sözlük (P1-6, P1-7)

`/kurumsal` kahramanının altında üç adım durur: İlanı ve kriterleri kur · Adayları değerlendir · 70+ puanlı adaylarla görüş.

Kokpit kaşları "Adım 1 · İlanı kur" ve "Adım 2 · Adaylar". Bant "Mülakata uygun (ilk N)"; N ilanın görüşme sayısıdır. Tablo başlığı "Beceri puanları". VKN hatası "10 haneli geçerli VKN giriniz." On haneye gelince istemci aynı cümleyi basar ve geçersiz numarada gönderimi keser. "Kendin başlat", "Bu yetkinlik seçtiğin uzmanlıkta yok." ve "Görüşmeye çağıracağın aday sayısı" aynı yüzeyde durur. Kısa liste boşsa başvuru bağlantısı kopyalanır. Pano okunamazsa "Yeniden dene" sayfayı yeniler.

E-posta onayı eksik başvuruda "Doğrulama e-postasını tekrar gönder" mevcut `/api/auth/resend-confirmation` ucunu kullanır. Başarı yalnız `mail === "sent"` iken yazılır.

## 6. Bu turda bilinçli olarak duranlar

Teşhisin P2 listesinden paket maddelerinde olmayanlar duruyor: teklif formundaki sen/siz karışımı, e-ticaret ajans paketi seçeneği, `/ilan/[slug]` üzerindeki üst üste kriter anlatımı, `/ilan` boş durum cümlesi ve kamu ilan sayfasındaki "sunucudaki vaka testi" ifadesi.

## Testler

- `tests/ui/rehber-workflow-surface.test.ts` beş modül, zincir ve Kurumsal davet adresini kilitler.
- `tests/kernel/contextual-bridge-params.test.ts` `uzmanlik` allowlist'ini ve kurumsal şeritte üç bağı kilitler.
- `tests/kernel/ga4-funnel.test.ts` kurumsal masayı ve `deskForPurpose("kurumsal-license:job-screening-pack") === "kurumsal"` iddiasını kilitler.
- `tests/kurumsal/mrp-ring.test.ts` GRANT çıkarımını, 50/30/20 öneriyi ve kalıcı bant eşlemesini kilitler.
