# Tedavi 2 — YetkinHibe masası ve `/rehber` uyumu

- **Tarih:** 2 Aralık 2026
- **Kaynak:** `docs/TESHIS_2_HIBE.md`
- **Kapsam:** Rapordaki P0 ve P1 maddeleri, paket 5'teki dil temizliği (P2-1, P2-4 ve süre tutarlılığı). P2-2, P2-3, P2-5…P2-8 ve P2-10…P2-13 bu turda yok.

## 1. Köprü veri bütünlüğü

| ID | Ne değişti |
|---|---|
| P0-1 | Sayfa, URL, mağaza sinyali, kayıtlı profil ve köprü varsayılanını tek brifte birleştirir (`mergeHibeAnalysisParams`). Dolu brief kaydedilir, analiz o briften yürür. `hesap=1` ile gelen ama eksik brief kırmızı cümle yerine **Şu alanları tamamla** kartını basar. Kırmızı “Firma alanlarını listeden seç…” yalnız hiç alan yokken kalır. Kayıtlı profili olan boş açılış eskisi gibi analizi profilden okur. |
| P1-1 | `store-prefill-live` sahibin mağazasındaki siparişleri okur. Ciro, iptal hariç sipariş tutarlarının toplamıdır ve “hibe tutarı değildir” diye yazılır. Her ön-dolu alanın kaynağı analiz formunun üstünde listelenir. Çalışan sayısı ve şirket yaşı uydurulmaz: “E-Ticaret'ten gelmedi — sen yaz”. |
| P0-3 | E-Ticaret köprü varsayılanı yalnız perakende faaliyet grubudur (`nace: "47"`). Sabit `ihracat: "evet"` ve `yatirim: "ihracat"` kalktı. İhracat, iptal edilmemiş siparişin teslimat adresinde yurt dışı izi varsa dolar; yoksa alan boş kalır, form **Beyan gerekli** gösterir. Kanal adı (Amazon vb.) ihracat sayılmaz. |
| P1-3 | Tezgâh → Hibe proje fikrini `fikir` ile taşır; firma adı (`ad`) yazılmaz. Hibe → Tezgâh, seçili (yoksa ilk uyan) çağrının adını, program üst limitini ve bütçe özetini teklif tohumuna koyar. |

Mağaza kartından gelen `yatirim=ihracat` yalnız çağıran `exportActive: true` dediğinde durur (`grantDossierHrefForStore`). Bu, sipariş adresinden okunan sinyalden ayrıdır ve mevcut kilit testi bunu korur.

## 2. Ücretli dosya hattı ve ödeme dönüşü

| ID | Ne değişti |
|---|---|
| P0-2 | Tam dosya sihirbazı Proje Dosyası sekmesinde her zaman durur. Ücretsiz taslak 429 alınca metin şudur: “Ücretsiz taslak hakkın doldu; tam dosyayı doğrudan oluşturabilirsin.” Sihirbaz katalogdaki açık çağrılarla (veya seçili çağrıyla) açılır. |
| P0-4 | Cüzdan dönüş adresi `/panel/hibe?sekme=proje&odeme=…` oldu. Sekme geçişi `odeme`, `kaynak`, `grantId`, `fikir`, `store` ve `acik` değerlerini korur. `hesap=1` sekme linkine taşınmaz; profil yalnız analiz gönderiminde yazılır. |

## 3. Karar netliği, son tarihler, ilk açılış

| ID | Ne değişti |
|---|---|
| P0-7 | Her analiz satırında “Son başvuru: 15 Ocak 2027 · 44 gün” biçimi ve “Son katalog kontrolü” satırı vardır. |
| P0-8 | Yüzdenin yanında **ön uyum** yazar. Alt satır şart adlarını söyler: “2 şart eksik: Ar-Ge faaliyeti, patent”, “6 şartın tamamı uyuyor” veya “Özel şart yok”. “Ön uyum resmî onay oranı değildir.” |
| P1-8 | Kayıtlı firma profili yoksa fiyat bandının üstünde kart vardır: ① İşletmeni tanıt → ② Sana uyan açık çağrıyı seç → ③ Proje dosyasını üret. |
| P1-2 | Program kartında **Bu çağrıyla proje hazırla →**. “Sadece açık çağrılar” filtresi `?acik=1` ile çalışır. Açık çağrılar son tarihe göre önde sıralanır. |

## 4. Modüller arası köprüler ve başvuru takibi

| ID | Ne değişti |
|---|---|
| P1-4 | Yetenek vitrinine `{ id: "hibe", label: "Hibe & Proje Yönetimi", slugs: ["grant"] }` eklendi. Hibe şeridi `/career/vitrin?dikey=hibe` adresini açar. |
| P1-5 | Hibe → Kurumsal: **Teşvik ve proje uzmanı ilanı aç** → `/kurumsal/ilanlar?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe`. Şerit üç hedefi birden gösterir (Tezgâh, vitrin, ilan). K-min altındayken vitrini gizleyip yalnız ilana düşüren ayrı bir anahtar yok; vitrin kendi yayın eşiğini kullanır. |
| P1-6 | Başvuru formunda çağrı seçilince katalog son tarihi gelir, kullanıcı değiştirebilir. Kayıt, tarihi boşsa katalog tarihini yazar ve `requiredDocuments` satırlarını `missing` / `DIGER` evrak olarak açar. |
| P1-7 | Belge bağlantısı boş bırakılabilir veya `http` / `https` olur. Yer tutucu: “Belge bağlantısı veya sonra ekle”. Düğme: “Belgeyi listeye ekle”. Dosya yükleme (multipart) bu turda yok. Müşteri kartı yalnız müşteri kaydı varken görünür. |

## 5. `/rehber` ve dil

| ID | Ne değişti |
|---|---|
| P0-5 / P1-10 | Rehber dört adımdır: profil (`/panel/hibe`), açık çağrılar (`?sekme=programlar`), dosya (`?sekme=proje`), başvuru takibi (`?sekme=basvuru`). NACE listeden seçilir; “ölçek” yok. Süreler 4 + 2 + 15 + 5 = **26 dk**; davet metni de 26 der. |
| P0-6 | Rozet dört adımdır. 1 profil, 2 açık ve doğrulanmış eşleşme, 3 `dossiers > 0`, 4 başvuru kaydı. Dosyası olan kullanıcı 1–3'ü kapatır; eski “hep 2/3” kilidi kalktı. |
| P1-9 / P2-4 | “Hibe İşletim Sistemi” → **Hibe Masası**. “Destek ve Kredi Rehberi” → **Açık Destek Programları**. Cron damgası durur; kullanıcı metni “Son katalog kontrolü” / “katalog kaydı, son katalog kontrolü yok”. “Resmî kaynak doğrulandı” iddiası yok. |
| P2-1 | “Master Plan” → **90 Günlük Hazırlık Planı**. Ajans ekranında kova/matris → liste/tablo. Fiyat: “Fiyat katalogdan gelir, sabit değildir.” Boş fiyat: “Fiyat şu an yayınlanmadı. Ücretsiz taslak çalışmaya devam eder.” Tavan: “Program üst limiti (senin alacağın tutar değil)”. Ar-Ge yerleşik etiketi: “Düzenli Ar-Ge yapıyoruz (ekip + bütçe var)”. Sihirbaz: “Programa özel bilgileri ekle (isteğe bağlı)”. “Hazırlayan” → “Dosyayı hazırlayan kişi”. Oturum nesnesinde ad olmadığı için bu alan ön-dolmaz. |

Kapalı çağrı notu hâlâ “katalog kaydı, başvuru penceresi kapalı” cümlesindedir. Ajans sekmesinin başlığı “Ajans portföyü” olarak durur.

## 6. Doğrulama

Komutlar 0 hata ile geçti:

- `npx tsc --noEmit`
- `npx eslint .`
- `npx vitest run` — 444 dosya, 2773 test
- `npm run verify:api-auth -- --check` — 188 rota

Son satır düzeltmesi (program kartından ihracatı `hayır` diye yazmama) tam süitten sonra geldi. Bu dosyayı okuyan kilit testler yeniden çalıştı: 4 dosya, 57 test, 0 hata. `components/hibe/os-cockpit.tsx` eslint'den de temiz geçti.

Tarayıcıda tıklama turu bu turda yok. Doğrulama tip, lint, test ve rota–auth haritasıdır.
