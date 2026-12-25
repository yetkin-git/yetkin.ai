# yetkin.ai — Faz 7: `/hibe` (YetkinHibe) Modülü Derin Tespit Raporu

**Tarih:** 2026-12-25  
**Kapsam:** `/hibe` kamu vitrini, ücretsiz ön uygunluk taraması, `/panel/hibe` proje/ajans/başvuru masası, `app/api/yetkinhibe/**`, `app/api/tezgah/grant/**`, ilgili checkout/cüzdan/defter hattı ve katalog bakım işi  
**Mod:** READ-ONLY audit — ürün/kaynak kodunda hiçbir değişiklik yapılmadı; yalnız bu rapor dosyası yazıldı.  
**Yöntem:** Tarayıcı kullanılmadı. Statik kod incelemesi, route/auth/rate-limit envanteri ve dosya-satır kanıtıyla analiz yapıldı. Canlı ödeme, LLM veya veritabanı yazımı tetiklenmedi.

**Öncelik tanımı:** `P0` canlı gelir/güvenlik/finans doğruluğunu doğrudan bozan kanıtlı sorun; `P1` yüksek ticari, güven, KVKK veya dönüşüm etkisi; `P2` orta düzey tutarlılık/performans/operasyon riski; `P3` düşük riskli iyileştirme.

---

## 1. Modül Sağlık Özeti

### Genel skor: **62/100**

| Alan | Skor | Kısa hüküm |
|---|---:|---|
| Kamu vitrini ve ön tarama UX/CRO | 70 | İlk değer önerisi, ücretsiz/tam dosya ayrımı ve dürüst ön-uygunluk dili güçlü. Ancak login/register köprüsü girilen firmografik bağlamı düşürüyor ve ücretli dosya beklentisi gerçek akışla uyuşmuyor. |
| Ücretli dosya ve para akışı | 42 | Fiyat tek kaynaktan okunuyor ve rezervasyon/idempotency tasarımı iyi; fakat ödeme dönüşü anahtar zinciri deterministik biçimde kırık, ajans hakkı API'de kapısız ve ledger yarışı ücretsiz dosya/veri tutarsızlığı riski üretiyor. |
| Katalog güncelliği ve güvenilirlik | 70 | Pencere hesabı, fail-closed katalog okuma, resmî link ve kısıt şeffaflığı iyi. Buna karşılık haftalık iş resmî kontrol yapmadan `sourceVerifiedAt` damgasını tazelediği için "doğrulanmış açık çağrı" garantisi zayıflıyor. |
| API güvenliği, KVKK ve performans | 68 | Auth, sahiplik, zod validasyonu, idempotency ve RLS envanteri genel olarak güçlü. GET'te profil yazımı, eksik dossier rate-limit'i, ağır panel/catalog yükleri ve AI aktarım şeffaflığı eksikleri var. |

### En kritik 5 bulgu

| # | Öncelik | Bulgu | Etki | Kısa kanıt |
|---|---------|-------|------|------------|
| 1 | **P0** | **Tam dosya ödeme tamamlama entegrasyonu iki yönden kırık.** Paneldeki iframe `merchantOid`'i yakalayıp üst bileşene verir ama `HibeGrantDossierBuy` bunu kullanmadan iframe'i kapatır; kullanıcı `odeme` taşımayan sayfada kalır. Cüzdan başarı kartından dönen kullanıcı ise `odeme=TZG…` alır ve dossier API'si bunu UUID olmadığı için reddeder. Ayrıca merchantOid orijinal checkout UUID'sinin geri döndürülemez özetidir. | Ödeyen kullanıcıya otomatik teslim algısı verilir ama dosya üretilmez; cüzdan köprüsünü izlerse deterministik 400 alır. Ödeme-dosya bağı ve idempotent replay kaybolur. | iframe merchantOid taşır: `components/kernel/paytr-checkout-iframe.tsx:15-21,102-110,168-180`; hibe bileşeni yok sayar: `components/hibe/grant-dossier-buy.tsx:101-115`; checkout UUID/merchantOid: `components/hibe/grant-dossier-buy.tsx:30-42`, `lib/tezgah/checkout.ts:43-47,124,192-196`; cüzdan linki: `components/kernel/cuzdan-return-signal.tsx:182-189`; panel/proje aktarımı: `app/(kernel)/panel/hibe/page.tsx:75`, `components/hibe/project-desk.tsx:162-170`; UUID zorunluluğu: `packages/kernel/src/http/idempotency-key.ts:24-32`, `app/api/tezgah/grant/dossier/route.ts:19-23`. |
| 2 | **P0** | **₺4.990 Ajans paketi fiilen entitlement kapısı değil: her oturumlu kullanıcı ajans sekmesini, müşteri kartı yazmayı ve portföy×çağrı matrisini kullanabiliyor.** | Ücretli çoklu müşteri masasının ana işlevi ödeme yapılmadan kullanılabilir; doğrudan gelir kontrolü bypass'ı. | paket hakkı: `prisma/schema/yetkinhibe.prisma:190-204`; ödeme fulfillment: `lib/tezgah/paid-lane.ts:591-625`; sekme herkese açık: `components/hibe/os-cockpit.tsx:251-266,574-580`; `agencyActive` yalnız metin/satın alma kartında: `components/hibe/agency-desk.tsx:97-139`; form ve tablo koşulsuz: `components/hibe/agency-desk.tsx:142-309`; API'de paket kontrolü yok: `app/api/yetkinhibe/clients/route.ts:62-131`. |
| 3 | **P0** | **Paid dossier ledger yazımı, kodun kendi uyarısına rağmen transaction dışı `createPrismaLedgerStore()` ile yapılıyor. Concurrent farklı command key'ler aynı bakiye snapshot'ını okuyabilir; kaybeden yazım hata üretirken ledger/defter tutarlılığı ve sonraki replay davranışı bozulabilir.** | Cüzdan DEBIT'i ile dosya teslimi ayrışabilir; en kötü senaryoda ödenmemiş ikinci dosya teslim edilebilir veya defterde bakiyeyle bağdaşmayan yetim kayıt kalabilir. LLM maliyeti de tahsilat öncesi oluşur. | uyarı: `lib/kernel/ledger/prisma-store.ts:162-168`; atomik yazım varsayımı: `lib/kernel/ledger/prisma-store.ts:123-158`; motor: `lib/kernel/ledger/engine.ts:52-65`; riskli kullanım: `lib/tezgah/grant/paid-dossier.ts:167-202`. |
| 4 | **P1** | **Haftalık katalog bakımı resmî kaynağı fiilen kontrol etmeden eski/doğrulanmamış satırlara `sourceVerifiedAt = now` yazıyor.** Süresi geçen çağrılar deadline sayesinde kapanıyor; fakat içerik/şart/ilan geçerliliği "doğrulanmış" gibi taze kalıyor. | Katalog trust modeli zayıflar: gerçek kurum kontrolü olmayan satırlar açık ve doğrulanmış eşleşmeye girer; ücretli dosyaya da taşınabilir. | bakım kodu ve itiraf eden yorum: `lib/yetkinhibe/grant-catalog-verify.ts:12-23,61-81`; freshness kapısı: `lib/yetkinhibe/grant-catalog-core.ts:225-239`; uygun listeye giriş: `lib/yetkinhibe/match-grant-programs-for-brief.ts:351-386`; cron: `lib/kernel/jobs/inngest.ts:743-760`. |
| 5 | **P1** | **Ücretsiz taramadan `/panel/hibe`'ye taşınan firma bağlamı login/register köprüsünde büyük ölçüde düşüyor.** Widget `il`, `nace`, `isletme`, `calisan`, `yas`, `grantId`, `hesap` ve `fikir` taşır; sanitizer yalnız `sekme`, `mod` ve `fikir` bırakır. | Yüksek niyetli anonim kullanıcı kayıt/giriş sonrası bilgileri tekrar girer; CRO ve köprü vaadi bozulur. | widget linki: `components/hibe/grant-eligibility-widget.tsx:52-82,406-424`; session redirect query taşır: `lib/kernel/auth/require-page-session.ts:21-24`; izinli anahtarlar: `lib/kernel/auth/redirects.ts:217-234,307-320`. |

---

## 2. Önceliklendirilmiş Sorun Listesi

### P0 — Acil / doğrudan gelir ve finans doğruluğu

1. **Ödeme tamamlama ve dossier command-key zinciri iki ayrı noktada kırık; mevcut veri modeliyle orijinal anahtar kurtarılamıyor.**  
   Ana panel yolunda iframe `merchantOid`'i yakalamasına rağmen hibe bileşeni bunu kullanmıyor; kullanıcı `odeme` parametresiz sayfada kalıyor. Cüzdan başarı kartı kullanılırsa bu kez UUID olmayan `TZG…` değeri `Idempotency-Key` yapılıyor ve API 400 veriyor. Ek ürün-UX kırılması: başarılı iframe kapanışında "Dosyan hazır olunca hesabında görünür" deniyor (`components/hibe/grant-dossier-buy.tsx:106-115`), ancak fulfillment dosya üretmez; yalnız bedel cüzdana yazılır (`lib/tezgah/paid-lane.ts:586-589`). Dosya için ayrıca detail wizard zorunludur (`app/api/tezgah/grant/dossier/route.ts:24-26`).

2. **Ajans paketi entitlement'ı hem UI hem API seviyesinde uygulanmıyor.**  
   `agencyActive` paket satın alım kartını ve durum cümlesini değiştiriyor ama form, müşteri listesi ve matris için kapı olarak kullanılmıyor. `POST /api/yetkinhibe/clients` paket sahipliğini hiç sorgulamıyor. Kanıt: kritik bulgu 2.

3. **Dossier ledger DEBIT'i transaction güvencesi olmadan yazılıyor; concurrency'de finansal tutarsızlık ve ücretsiz teslim riski var.**  
   `createPrismaLedgerStore()` yorumu açıkça "nakit yazma yollarında `bindLedgerStore(tx)` + `prisma.$transaction`" derken paid dossier doğrudan çıplak store kullanıyor. PostgreSQL data-modifying CTE davranışı nedeniyle `UPDATE` eşleşmese bile `INSERT` yan etkisinin kalma riski vardır; en azından `FOR UPDATE` kilidi transaction dışında etkisizdir. Kanıt: kritik bulgu 3.

### P1 — Yüksek ticari, güven veya veri-bütünlüğü etkisi

4. **Katalog "yeniden doğrulama" işi gerçek doğrulama yapmıyor; damga kendini tazeliyor.**  
   Kanıt: `lib/yetkinhibe/grant-catalog-verify.ts:12-23,61-81`; taze damganın uygunluk kapısı: `lib/yetkinhibe/match-grant-programs-for-brief.ts:351-386`.  
   Not: Süresi geçmiş çağrıların açık görünme riski düşük; `computeGrantCallStatus` deadline geçince `CLOSED` üretiyor (`lib/yetkinhibe/grant-catalog-core.ts:241-250`). Asıl risk ilan/şart içeriğinin güncelliği.

5. **Login/register köprüsü ücretsiz tarama bağlamını düşürüyor.**  
   Kanıt: kritik bulgu 5. Ayrıca `hesap=1` düştüğü için panelde tamamlatma akışı da zayıflıyor.

6. **`GET /panel/hibe` render'i firma profilini sessizce yazıyor/üzerine yazıyor; aynı tasarım firma verisini URL query'sine taşıyor.**  
   Sayfa, URL/store/saved/bridge birleşimi tam analiz üretirse `saveHibeCompanyProfile(session.id, submitted)` çağırıyor: `app/(kernel)/panel/hibe/page.tsx:69-72`. Analiz formu `method="get"` ile firma adı, il, NACE, çalışan, şirket yaşı, Ar-Ge, ihracat ve patent beyanını query'ye basıyor: `components/hibe/os-cockpit.tsx:299-341,355-408`. Widget da proje fikrini `fikir` parametresiyle taşıyor: `components/hibe/grant-eligibility-widget.tsx:52-82`. Yazım hatası sessizce yutuluyor: `lib/yetkinhibe/company-profile.ts:50-60`. Aynı iş için zod + idempotency'li POST API varken (`app/api/yetkinhibe/profile/route.ts:25-52`) GET'in yan etki üretmesi CSRF/veri bütünlüğü, tarayıcı geçmişi/loglarda iş verisi birikmesi ve KVKK veri minimizasyonu açısından zayıf.

7. **Ödeme öncesi ürün beklentisi ile teslim mekanizması uyuşmuyor.**  
   "Tam Dosyayı Satın Al" ve "dosyan hazır olunca görünür" dili otomatik teslim algısı yaratıyor; gerçekte kullanıcı ödeme sonrası detail wizard'ı doldurup ayrı bir üretim isteği atmalı. Üstelik buy butonu formdan bağımsız üst bantta yer alıyor: `components/hibe/os-cockpit.tsx:217-234`. Bu hem destek yükü hem iade/tüketici memnuniyeti riski.

### P2 — Orta düzey tutarlılık, operasyon ve performans riski

8. **Hibe dossier endpoint'inde route-level HTTP rate-limit yok; kenar `llmIp` de bu yolu kapsamıyor.**  
   Route session + UUID idempotency uygular ama `applyHttpRateLimit` çağırmaz: `app/api/tezgah/grant/dossier/route.ts:16-32`. Kenar LLM kuralı yalnız exact listedeki yollar ve `/generate` ile bitenlerdir: `lib/kernel/security/http-rate-limit.ts:154-160,198-201,251-253`. İç LLM gateway aktör başına 8/dk sınırı koyar (`lib/tezgah/grant/engine.ts:344-373`), fakat rezervasyon satırı LLM'den önce açılır (`lib/tezgah/grant/paid-dossier.ts:111-145`) ve benzersiz UUID'lerle tablo şişebilir. TTL süpürgesi iyi bir azaltıcıdır (`lib/tezgah/grant/reservation-ttl.ts:19-50`) ama ilk kapı değildir.

9. **Kullanılmamış hibe bedelinin karta koşullu iadesi fiilen ölü kod; fulfillment-catalog kenarında çıkış yolu yok.**  
   Tasarım `grantProduced === false` ise iadeye izin verir: `lib/kernel/payments/wallet-card-refund.ts:106-126`. Ancak SQL yalnız `merchant_oid, amount_minor, purpose` seçer ve `grantProduced` hiç doldurulmaz: `lib/kernel/payments/prisma-wallet-card-refund.ts:52-100`. Sonuçta hibe satırları durum ne olursa olsun fail-closed elenir; hiç üretilmemiş dosya bedeli de karta dönemez. Akış: `lib/kernel/payments/wallet-card-refund.ts:238-240`.  
   Bu, operasyonel kenarla birleşince ağırlaşır: fulfillment güncel katalog tutarını yeniden okur ve satır yoksa/ödenen tutarla farklıysa `applied:false, reason:"catalog"` döner (`lib/tezgah/paid-lane.ts:582-585,595-598`). Ajansda clearing aynı tx'te CREDIT+DEBIT yazdığı için kullanıcının net bakiyesi artmaz (`lib/kernel/payments/clearing.ts:169-186`); paket açılmazsa ödenmiş ama teslim edilmemiş durum oluşur. Hook sonucu loglar (`lib/tezgah/register-paytr-license-hook.ts:44-61`); statik incelemede otomatik refund/reconciliation bağlantısı doğrulanamadı. `grantProduced` hiç dolmadığı için conditional refund bu kenarı da kurtarmaz.

10. **Ajans müşteri kartında patent/faydalı model beyanı hiç kalıcı olamıyor.**  
    API şeması alanı opsiyonel kabul eder (`app/api/yetkinhibe/clients/route.ts:30-43`), fakat Prisma modelinde kolon yoktur (`prisma/schema/yetkinhibe.prisma:168-188`), form göndermez (`components/hibe/agency-desk.tsx:153-169`) ve `createHibeClient` alanı yazmaz (`lib/yetkinhibe/application-service.ts:406-436`). Matris ise patent şartını okur: `lib/yetkinhibe/agency-match.ts:79-91,102-107`. Patent şartlı çağrılar sonsuza kadar "eksik" kalır.

11. **Ücretsiz taramadaki varsayılan/çıkarılan eksenler kullanıcıya yeterince gösterilmiyor.**  
    `publicGrantBrief` fikir metninden Ar-Ge/ihracat/yazılım odağı çıkarır, patenti `false` yazar ve boş çalışan/yaş için varsayılan kullanır: `lib/yetkinhibe/public-eligibility.ts:130-160`. UI sadece "ölçek varsayılanı kullanılır" der (`components/hibe/grant-eligibility-widget.tsx:299-301`). Skor/uygunluk kuralı dürüst olsa da varsayımların listelenmemesi sonuç yorumunu zorlaştırır.

12. **Panel sunucu yükü sekmeden bağımsız ve gereksiz ağır.**  
    Her `/panel/hibe` yüklemesinde fiyat, arşiv, katalog, başvurular, müşteriler ve ajans matrisi birlikte hesaplanır: `lib/yetkinhibe/os-load.ts:371-456`. Arşivde 20 dosyanın tam `markdown` gövdesi seçilir: `lib/yetkinhibe/os-load.ts:297-318`. 200 müşteri × katalog matrisi teorik olarak pahalıdır; kaplar: `lib/yetkinhibe/application-service.ts:24-26`.

13. **Public katalog API'si büyük olabilecek tam katalog gövdesini önbelleksiz döndürüyor.**  
    `GET /api/yetkinhibe/grant/catalog` rate-limitli ama `loadYetkinhibeGrantCatalog()` çıktısını doğrudan basar: `app/api/yetkinhibe/grant/catalog/route.ts:22-29`. Canlı okuma `specificationText` ve `rulesJson` dahil tüm alanları seçer (`lib/yetkinhibe/grant-catalog-live.ts:39-60`); tek şartname 200.000 karaktere kadar doğrulanabilir (`lib/yetkinhibe/grant-catalog-core.ts:319-334`). Public tüketim için daraltılmış DTO ve kısa cache daha güvenli.

14. **AI işlemesinde aktarım şeffaflığı modül bazında zayıf.**  
    Prompt'a firma adı, il, işletme türü, NACE, proje metni, ekip özeti ve beklenen çıktı gönderilir: `lib/tezgah/grant/prompts.ts:38-68`; LLM çağrısı: `lib/tezgah/grant/engine.ts:344-373`. KVKK metni YetkinHibe firma/proje verilerinin işlendiğini söyler ama aktarım bölümünde AI/model sağlayıcı kategorisi açıkça anılmaz (`lib/copy/legal-launch.ts:239-262`). Bu, mutlak ihlal tespiti değil; aydınlatma netliği açısından riskli boşluktur.

### P3 — Düşük riskli UX/kalite iyileştirmeleri

15. **PDF çıktısı özel 5×7 piksel glif renderer ile üretiliyor; ücretli müşteri çıktısı için görsel kalite düşük.**  
    Harfler büyük/küçük normalize edilip sınırlı glif haritasıyla çiziliyor, bilinmeyen karakter kutuya düşüyor: `lib/yetkinhibe/plain-pdf.ts:3-72,102-120`. Endpoint güvenli ama PDF kalitesi DOCX'e göre zayıf: `app/api/yetkinhibe/dossier/[id]/export/route.ts:83-86`.

16. **Detail wizard "isteğe bağlı" diyor; ücretli dosya için fiilen zorunlu.**  
    Başlık: `components/tezgah/grant-detail-wizard.tsx:138-140`. API `details` yoksa 400 döner: `app/api/tezgah/grant/dossier/route.ts:24-26`. Kullanıcıda yanlış beklenti oluşur.

17. **Fatura künyesi eksikse checkout hatası eyleme dönüşmüyor.**  
    Checkout `Fatura künyesi gerekli` döner (`lib/tezgah/checkout.ts:125-128`); buy bileşeni yalnız ham hata metnini basar (`components/hibe/grant-dossier-buy.tsx:49-52`). Künye formuna bağlantı veya açıklayıcı yönlendirme CRO'yu iyileştirir.

---

## 3. Detaylı Bulgular

### 3.1 `/hibe` kamu vitrini ve ön uygunluk taraması UX/CRO

#### 3.1.1 İlk 5 saniye değer önerisi büyük ölçüde net

Sayfa başlığı doğrudan "İşletmen için açık hibe çağrılarını tara" der ve açıklamada ön taramanın ücretsiz, nihai kararın kurumda olduğu yazılır: `app/(public)/hibe/page.tsx:100-105`. Widget da hesap gerektirmediğini, kural tabanlı eşleme kullandığını ve kurum kararını açıklar: `components/hibe/grant-eligibility-widget.tsx:85-96,172-176`.

Ücretli tam dosya ayrımı ayrı bölümde açıklanır; fiyat canlı katalogdan gelir ve yoksa uydurulmaz: `app/(public)/hibe/page.tsx:106-132`. Ajans paketi de çoklu müşteri masası olarak ayrı anlatılır: `app/(public)/hibe/page.tsx:134-160`.

Bu yapı ilk değer iletişimi açısından güçlüdür. İyileştirme alanı, üç ürünü yan yana karşılaştıran kısa bir tablo: ücretsiz tarama / tam dosya / ajans.

#### 3.1.2 Ön uygunluk sonucu dürüst ve açıklanabilir tasarlanmış

Skor "%100 uygunluk" vaadi yerine `Geçen Kısıt: X / Y` biçiminde basılır: `components/hibe/grant-eligibility-widget.tsx:312-340`. Sonuç altında açıkça "ön değerlendirme" ve kurum kararı notu vardır: `components/hibe/grant-eligibility-widget.tsx:341-343`.

Deterministik eşleme yalnız açık pencere + taze damga + tüm kriterleri geçen çağrıları uygun listeye alır: `lib/yetkinhibe/match-grant-programs-for-brief.ts:21-26,327-393`. Bu, yanıltıcı kesin-onay algısını azaltan güçlü bir tasarımdır.

#### 3.1.3 Ancak giriş/kayıt sonrası bağlam korunmuyor

Widget panel linkine şunları yazar:

- `sekme=proje`, `hesap=1`
- `il`, `nace`, `isletme`
- varsa `calisan`, `yas`, `fikir`, `grantId`

Kanıt: `components/hibe/grant-eligibility-widget.tsx:52-82`. CTA metni de "Panel bağlantısı girdiğin bilgileri forma taşır" vaadindedir: `components/hibe/grant-eligibility-widget.tsx:406-424`.

Oturumsuz kullanıcı için `requirePageSession` kenardan gelen query'yi login `next` değerine taşır: `lib/kernel/auth/require-page-session.ts:21-24`. Fakat sanitizer yalnız:

- allowlist `sekme`,
- `mod=agency`,
- güvenli `fikir`

bırakır: `lib/kernel/auth/redirects.ts:217-234`. `il`, `nace`, `isletme`, `calisan`, `yas`, `grantId`, `hesap` düşer. Bu nedenle anonim tarama → kayıt/giriş → panel akışında kullanıcı bilgileri önemli ölçüde baştan girer.

#### 3.1.4 Lead capture ve ücretli geçiş doğru yerde

Sonuç sonrası lead formu yalnız sayısal özet context taşır: `components/hibe/grant-eligibility-widget.tsx:389-400`. Ücretli seçenek vitrin içi `#dossier` bağlantısına, panel devamı ise ayrı outline CTA'ya gider: `components/hibe/grant-eligibility-widget.tsx:402-420`. Bu ayrım iyi; temel sorun bağlamın auth köprüsünde kaybolmasıdır.

---

### 3.2 `/panel/hibe` proje masası ve ücretli dosya akışı

#### 3.2.1 Ücretsiz taslak hattı Faz 6'daki ana bypass'a karşı kapatılmış görünüyor

Public `/api/tezgah/grant/generate` artık `details` taşıyan isteği 402 ile reddediyor: `app/api/tezgah/grant/generate/route.ts:23-32`. İdempotency anahtarını zorunlu tutuyor ve aktör bazlı üretim rate guard uyguluyor: `app/api/tezgah/grant/generate/route.ts:37-49`. Bu olumlu bir düzeltmedir.

#### 3.2.2 Paid dossier rezervasyon/idempotency tasarımı kağıt üzerinde güçlü

`generatePaidGrantDossier` şunları yapar:

- `(userId, scope, commandKey)` rezervasyonu,
- aynı key + farklı request hash için 409,
- `SETTLED` replay'de tahsilatsız stored result,
- katalog satırı yoksa 422,
- ledger DEBIT idempotency key,
- `hibe_dossiers` için `(userId, commandKey)` upsert.

Kanıt: `lib/tezgah/grant/paid-dossier.ts:44-64,69-103,111-145,167-229`. TTL süpürgesi `RESERVED` satırları 15 dakikada `FAILED` yapar: `lib/tezgah/grant/reservation-ttl.ts:19-50`; cron kaydı `lib/kernel/jobs/inngest.ts:781-790`.

Bunlar iyi kontroller; fakat ödeme bağlama ve ledger transaction hataları bu güçlü iskeletin altını oyuyor.

#### 3.2.3 P0 — Ödeme sonrası command-key zinciri iki yoldan da bozuk

Zincirin teknik parçaları şöyle:

1. Kullanıcı checkout'u rastgele UUID `Idempotency-Key` ile başlatır: `components/hibe/grant-dossier-buy.tsx:30-42`.
2. Server merchantOid'i `TZ` + ürün harfi + sha256 özetinden üretir; UUID'nin kendisi değildir: `lib/tezgah/checkout.ts:43-47,124`.
3. merchantOid PayTR browser return URL'sine yazılır: `lib/tezgah/checkout.ts:192-196`; URL kurucusu `merchant_oid` parametresini ekler: `lib/kernel/payments/paytr/checkout.ts:433-449`.
4. `PaytrCheckoutIframe` dönüşte bu merchantOid'i parent callback'e verir: `components/kernel/paytr-checkout-iframe.tsx:15-21,102-110,168-180`.
5. Ancak `HibeGrantDossierBuy` callback'te yalnız `event.ok` kontrol eder; `event.merchantOid`'i state'e, URL'ye veya sunucu doğrulamasına taşımaz. iframe'i kapatıp `router.refresh()` yapar: `components/hibe/grant-dossier-buy.tsx:101-115`. Dolayısıyla ana panel başarı yolunda `/panel/hibe` URL'sine `odeme` hiç yazılmaz; dosya otomatik üretilmez ve ödeme-komut bağı kurulmaz.
6. Kullanıcı cüzdandaki başarı kartını izlerse ikinci yol devreye girer. Kart `/panel/hibe?sekme=proje&odeme=<merchantOid>` üretir: `components/kernel/cuzdan-return-signal.tsx:182-189`.
7. Panel `odeme` değerini `paymentCommandKey` yapar (`app/(kernel)/panel/hibe/page.tsx:75`); proje masası bunu doğrudan `Idempotency-Key` header'ına basar: `components/hibe/project-desk.tsx:162-170`.
8. API ise yalnız UUID kabul eder: `packages/kernel/src/http/idempotency-key.ts:9-33`; route bunu zorunlu kılar: `app/api/tezgah/grant/dossier/route.ts:19-23`.

Sonuç iki yönlüdür:

- **Ana iframe yolu:** merchantOid yakalanır ama kullanılmaz; kullanıcı parametresiz panelde kalır. Rastgele UUID ile dosya üretilebilir, fakat ödeme ile komut arasında bağ yoktur ve "dosyan hazır olunca görünür" vaadi gerçekleşmez.
- **Cüzdan köprüsü:** `TZG…` merchantOid UUID regex'inden geçemez; kullanıcı bu linki izleyip dosya üretmeyi denediğinde deterministik 400 alır. Parametre silinirse hata kalkar ama ödeme bağı yine kurulamaz.

Daha derin tasarım sorunu: merchantOid, checkout idempotency key'in hash'idir; orijinal UUID geri çıkarılamaz. Dolayısıyla yalnız merchantOid taşıyarak "ödeme başlatılırken üretilen commandKey ile dosya üretimi aynı anahtara bağlanır" hedefi (`lib/tezgah/grant/paid-dossier.ts:48-51`) gerçekleşemez. Doğru çözüm merchantOid'i client idempotency key sanmak değil, server tarafında ödeme/entitlement kaydından güvenli bir üretim komutu çözümlemektir.

#### 3.2.4 P0 — Cüzdan ledger yazımı kendi transaction kuralını ihlal ediyor

`createPrismaLedgerStore()` üzerindeki yorum nettir:

> `FOR UPDATE` kilidi sorgu bitince düşer. Nakit yazma yollarında `bindLedgerStore(tx)` + `prisma.$transaction` kullanın.

Kanıt: `lib/kernel/ledger/prisma-store.ts:162-168`.

Paid dossier buna rağmen `appendLedgerEntry(createPrismaLedgerStore(), …)` çağırır: `lib/tezgah/grant/paid-dossier.ts:182-191`. Motor önce wallet snapshot alır, sonra idempotency kontrolü ve koşullu balance update içeren CTE çalıştırır: `lib/kernel/ledger/engine.ts:52-65`, `lib/kernel/ledger/prisma-store.ts:123-158`. Transaction yoksa iki concurrent farklı command key aynı başlangıç bakiyesini görebilir. Kazanan günceller; kaybeden maliyetli LLM üretiminden sonra hata alır. PostgreSQL data-modifying CTE semantiği nedeniyle `UPDATE` boş olsa bile `INSERT` yan etkisinin kalma riski ayrıca değerlendirilmelidir; aynı key sonradan replay edilirse mevcut ledger kaydı "ödeme yapılmış" gibi görülebilir.

Bu hata sınıfı yalnız teorik race değildir; istemci zaten aynı anda birden çok bağımsız UUID üretebilir. İç LLM limiti (8/dk) patlamayı azaltır ama finansal kilidi sağlamaz.

#### 3.2.5 Bakiye ön-kontrolü var ama rezerv/hold yok

İyi nokta: kod artık generation'dan önce cüzdan bakiyesini kontrol ediyor; yetersizse LLM başlamadan 402 dönüyor: `lib/tezgah/grant/paid-dossier.ts:104-110`. Bu önceki "bakiyesiz kullanıcı LLM yaktırır" riskini azaltır.

Kalan sorun: bu yalnız okuma kontrolüdür, tutar rezerve edilmez. Aynı bakiyeye dayanan paralel komutlar LLM'e girebilir; debit sırasında yalnız biri başarılı olur. Çözüm ledger transaction'ı + hold/commit veya generation öncesi rezerv borç tasarımıdır.

#### 3.2.6 Ürün beklentisi otomatik teslim gibi; akış manuel

Checkout başarıyla kapandığında kullanıcıya "Dosyan hazır olunca hesabında görünür" denir: `components/hibe/grant-dossier-buy.tsx:106-115`. Ancak grant-dossier fulfillment dosya üretmez; bedel cüzdana yazılmıştır ve üretim ayrı komuttur: `lib/tezgah/paid-lane.ts:586-589`. Tam dosya için `details` zorunludur: `app/api/tezgah/grant/dossier/route.ts:24-26`.

Ayrıca buy butonu üst fiyat bandında, proje formundan bağımsızdır: `components/hibe/os-cockpit.tsx:217-234`. Ödeme öncesi girilmemiş detail bilgileri doğal olarak yoktur; ödeme dönüşü de firma/proje form state'ini taşımaz. Bu copy ve akış destek talebi yaratır.

---

### 3.3 Ajans paketi, müşteri kartları ve başvuru yaşam döngüsü

#### 3.3.1 P0 — Paket hakkı açılıyor ama hiçbir kritik işlev ona bağlı değil

Ödeme CLEARED olduğunda `HibeAgencyPackage` ACTIVE yazılır: `lib/tezgah/paid-lane.ts:591-625`; model bunun "ajans paketi hakkı" olduğunu söyler: `prisma/schema/yetkinhibe.prisma:190-204`.

Panelde `agencyActive` doğru okunur: `lib/yetkinhibe/os-load.ts:221-234`. Fakat:

- ajans sekmesi navigasyonda her zaman vardır: `components/hibe/os-cockpit.tsx:251-266`,
- desk her zaman render edilir: `components/hibe/os-cockpit.tsx:574-580`,
- `agencyActive` yalnız durum cümlesi ve satın alma kartını koşullar: `components/hibe/agency-desk.tsx:97-139`,
- müşteri ekleme formu ve matris paket durumundan bağımsızdır: `components/hibe/agency-desk.tsx:142-309`,
- API POST/GET paket kontrolü yapmaz: `app/api/yetkinhibe/clients/route.ts:62-131`.

Bu, ürün metnindeki "çoklu müşteri hibe masası" değerinin ödeme olmadan kullanılabilmesidir. Eğer bazı müşteri kartlarının ücretsiz olması isteniyorsa bile paketli/paketsiz sınırın açıkça modele ve API'ye yazılması gerekir; mevcut kodda böyle bir sınır yok.

#### 3.3.2 Patent bayrağı veri modeli zincirinde kayıp

`AgencyClientCard` patent alanını destekler ve eşleşme bunu kullanır: `lib/yetkinhibe/agency-match.ts:31-44,79-91`. Ancak database modelinde kolon yok, create service yazmıyor, UI da göndermiyor. Sonuçta patent şartlı çağrılar pratikte hiçbir ajans müşterisi için uygun hale gelemez.

#### 3.3.3 Başvuru/evrak API'leri sahiplik açısından güçlü

`POST /api/yetkinhibe/applications` session + rate-limit + zod + idempotency uygular: `app/api/yetkinhibe/applications/route.ts:43-75`. Servis, uygulama sayısını, çağrı varlığını, client/dossier sahipliğini kontrol eder: `lib/yetkinhibe/application-service.ts:196-275` ve ilgili sahiplik sorguları `lib/yetkinhibe/application-service.ts:216-256`.

Faz ve evrak route'ları da aynı güvenlik kalıbını taşır: `app/api/yetkinhibe/applications/[id]/phase/route.ts:22-55`, `app/api/yetkinhibe/applications/[id]/documents/route.ts:37-78`. Dosya URL'si yalnız http/https ve referans kodu kapalı regex'ten geçer: `lib/yetkinhibe/application-service.ts:101-121`.

---

### 3.4 Hibe verisi, çağrı güncelliği ve güvenilirlik

#### 3.4.1 Güçlü taraflar

- Canlı katalog okuması salt-okunur; GET bozuk satırı kalıcı yazmaz/karantinaya almaz: `lib/yetkinhibe/grant-catalog-live.ts:11-21,61-66`.
- DB hatası veya servis edilebilir satır kalmaması 503 üretir; sabit/uydurma fallback yoktur: `lib/yetkinhibe/grant-catalog-live.ts:20-21,31-37`.
- Satır doğrulama fail-closed'dur; https resmi link, tutar ve tarih tutarlılığı zorunludur: `lib/yetkinhibe/grant-catalog-core.ts:253-316`.
- Süresi geçmiş çağrı `CLOSED` hesaplanır; açık eşleşmeye girmez: `lib/yetkinhibe/grant-catalog-core.ts:241-250`, `lib/yetkinhibe/match-grant-programs-for-brief.ts:385-390`.
- Haftalık cron gerçekten kayıtlı: `lib/kernel/jobs/inngest.ts:743-760,1260-1262`; hook bağlantısı `app/api/(kernel)/jobs/register-grant-hooks.ts:10-13`.
- Admin grant-call yazma uçları Super Admin + UUID idempotency + strict schema kullanır: `app/api/(kernel)/admin/grant-calls/route.ts:15-49`, `app/api/(kernel)/admin/grant-calls/[id]/route.ts:13-49`.

#### 3.4.2 P1 — Tazelik damgası gerçek doğrulama değil

Haftalık iş, 25 günden eski veya damgasız açık satırları `verifyGrantCall(row.id, null, now)` ile taze damgalıyor: `lib/yetkinhibe/grant-catalog-verify.ts:61-81`. Yorum bunun resmî kurum kontrolü olmadığını kabul ediyor: `lib/yetkinhibe/grant-catalog-verify.ts:16-19`.

Ancak eşleşme motoru bu damgayı "doğrulanmış kaynak" kapısı olarak kullanıyor: `lib/yetkinhibe/match-grant-programs-for-brief.ts:351-386`. Dolayısıyla damga anlamı ile tüketildiği anlam ayrışıyor. UI metni "Liste güncelleme tarihi" diyerek dürüst davranmaya çalışsa da (`lib/yetkinhibe/program-fit.ts:85-93`), uygun listeye girme kriteri hâlâ aynı damgadır.

Bu tasarım 30 günlük boşluğu kapatmak için bilinçli yazılmış görünüyor; fakat trust açısından doğru model iki zamanı ayırmaktır:

- `catalogCheckedAt`: sistem satırı kontrol etti/güncelledi,
- `sourceVerifiedAt`: resmî kaynak fiilen doğrulandı.

#### 3.4.3 Skor ve uygunluk dili yanıltıcı değil; varsayımlar görünür olmalı

`program-fit` açıkça "resmî onay oranı değildir" der: `lib/yetkinhibe/program-fit.ts:15-18`. Kısıtsız çağrı için yüzde uydurulmaz: `lib/yetkinhibe/program-fit.ts:128-132`. Public widget tek kısıt için `%100` basmaz: `components/hibe/grant-eligibility-widget.tsx:312-340`.

Buna karşılık free scan input'larından çıkarılan odak/Ar-Ge/ihracat ve boş bırakılan ölçek varsayımları kullanıcıya tek tek gösterilmiyor. Bu skorun kendisinden çok input şeffaflığı sorunudur.

---

### 3.5 Teknik sağlık, API güvenliği, KVKK ve performans

#### 3.5.1 API güvenlik envanteri — genel durum iyi

| Route | Auth | Rate-limit | Validasyon / sahiplik | Kısa hüküm |
|---|---|---|---|---|
| `POST /api/tezgah/grant/match` | public | `llmIp` 60/10dk | strict zod + il/NACE + body boyut kontrolü | iyi |
| `POST /api/tezgah/grant/generate` | public/session hybrid | edge `/generate` + `guardTezgahGenerateRate` | schema, zorunlu idempotency, `details` reddi | iyi |
| `POST /api/tezgah/grant/dossier` | session | **yok** | UUID idempotency + schema + details zorunlu | rate-limit eksik |
| `GET /api/yetkinhibe/grant/catalog` | public | IP 60/10dk | fail-closed katalog | güvenli ama ağır payload |
| `POST /api/yetkinhibe/grant/match` | session | user 30/10dk | strict body + boyut kontrolü | iyi |
| `POST /api/yetkinhibe/profile` | session | yok ama mutation idempotent | strict zod + idempotency | iyi; GET yan etkisi sorunlu |
| `GET/POST /api/yetkinhibe/clients` | session | user 30/10dk | strict zod + cap | **paket entitlement yok** |
| `GET/POST /api/yetkinhibe/applications` | session | user 30/10dk | zod + ownership + cap | iyi |
| `PATCH /api/yetkinhibe/applications/[id]/phase` | session | user 30/10dk | zod + ownership | iyi |
| `POST/PATCH /api/yetkinhibe/applications/[id]/documents` | session | user 30/10dk | zod + ownership + URL/reference kontrolü | iyi |
| `GET/POST /api/yetkinhibe/dossier/[id]/export` | session | user 30/10dk | format allowlist + `{id,userId}` + 404 + no-store | iyi |
| `POST /api/career/hibe-proof` | session | career user | idempotency + userId sahiplik | iyi |
| `POST/PATCH /api/admin/grant-calls*` | superadmin | route'ta yok | UUID idempotency + strict schema | admin-only, kabul edilebilir |

#### 3.5.2 Veri sızıntısı / KVKK açısından güçlü kontroller

- Dossier export sahiplik filtresi `{ id, userId }` kullanır ve bulunamazsa 404 döner: `app/api/yetkinhibe/dossier/[id]/export/route.ts:53-69`.
- Export cevabı `cache-control: no-store` taşır: `app/api/yetkinhibe/dossier/[id]/export/route.ts:38-47`.
- Hibe tabloları RLS registry'de yer alır: `lib/kernel/security/rls-policy-registry.ts:84-90,138-139`.
- `/panel/hibe` korumalı kernel yoludur; `/hibe` kamu vitrini açık kalır: `lib/kernel/security/edge-guard.ts:59-73`.
- Admin çağrı yazma şeması https URL, datetime, kapalı id biçimi ve alan sınırları uygular: `lib/yetkinhibe/grant-call-write-schema.ts:3-33`.

#### 3.5.3 GET yan etkisi, URL verisi ve KVKK

`/panel/hibe` GET render'i tam profil çıkarsa yazıyor. Bu, kullanıcı formu GET ile gönderdiği için kısmen bilinçli tasarım gibi görünse de aynı URL'nin refresh edilmesi, paylaşılması veya kullanıcıya tıklatılması profili overwrite edebilir. POST API'nin varlığı doğru sınırın zaten bilindiğini gösteriyor. En düşük riskli çözüm GET'i salt-okunur ön-doldurma yapmak ve kayıt/submit işini mevcut POST API'ye taşımak.

Aynı tasarım veri minimizasyonunu da zorluyor. Panel analiz formu firma adı ve ticari beyanları query string'e koyuyor (`components/hibe/os-cockpit.tsx:299-341,355-408`); ücretsiz widget proje fikrini panel URL'sine `fikir` olarak yazıyor (`components/hibe/grant-eligibility-widget.tsx:52-82`) ve auth sanitizer bu alanı özellikle koruyor (`lib/kernel/auth/redirects.ts:217-234`). Bu veriler tarayıcı geçmişi, yerel otomatik tamamlama, paylaşılan bağlantı, reverse-proxy/access log ve ölçüm sistemlerinde hassas iş/proje bilgisi olarak kalabilir. Statik incelemede üçüncü tarafa kasıtlı sızıntı kanıtı bulunmadı; risk taşıma biçiminin kendisidir.

AI aktarımı konusunda metin netliği iyileştirilmeli. Kullanıcı proje metni ve ekip bilgisi modele gönderiliyor; KVKK aktarım bölümünde model/AI servis sağlayıcı kategorisi açıkça yazmıyor.

#### 3.5.4 Performans

Olumlu: fiyat vitrini `unstable_cache` ile 180 saniye ve tag invalidation arkasında: `lib/pricing/public-vitrine.ts:155-163,490-500`. `/hibe` vitrini fiyatı bu ortak cached yoldan okur: `app/(public)/hibe/page.tsx:58-95`.

Riskler:

1. `readArchive` panel açılışında 20 tam markdown gövdesi çekiyor: `lib/yetkinhibe/os-load.ts:297-318`. Liste görünümünde tam gövde yalnız `<details>` açıldığında gerekli; burada lazy-load daha uygun.
2. `loadHibeCockpit` aktif sekmeyi bilmeden applications, clients ve agency matrix hesaplıyor: `lib/yetkinhibe/os-load.ts:444-456`.
3. Public catalog endpoint tam şartname metinleriyle büyük payload üretebilir ve cache kullanmıyor: `app/api/yetkinhibe/grant/catalog/route.ts:22-29`.
4. 200 müşteri cap'i tek başına makul bir üst sınır; fakat matris her panel yüklemesinde hesaplanırsa küçük veri bile gereksiz CPU/DB yükü olur.

---

## 4. Faz 7 Tedavi Önerileri

Aşağıdaki liste düşük riskli / yüksek etkili sıraya göre düzenlenmiştir.

### 4.1 İlk 48 saat — P0 kapatma

1. **Ödeme → dosya komut bağını yeniden kur.**
   - Kısa vadeli UX band-aidsi: iframe `event.merchantOid` değerini yok sayma; kullanıcıyı sunucu doğrulamalı bir ödeme-durum ekranına/taşıyıcı state'e al. `odeme` merchantOid ise bunu doğrudan `Idempotency-Key` olarak kullanma.
   - Doğru çözüm: `payment_orders` veya ayrı entitlement tablosunda checkout idempotency key / dossier command key ilişkisini sakla. Cüzdan dönüşü merchantOid taşıyabilir; server bu merchantOid'den entitlement'ı çözümleyip dosya üretim command key'ini kendisi belirlesin. İstemci merchantOid'i UUIDymiş gibi header'a basmamalı.
   - Test: `TZG…` dönüşüyle dosya üretim akışı 400 vermemeli; aynı ödeme replay'de ikinci DEBIT oluşmamalı; iframe dönüşünde kullanıcı detail wizard'a yönlendirilmeli.

2. **Ajans entitlement kapısını API'de uygula.**
   - `POST /api/yetkinhibe/clients` ve matris dönen GET tarafında `HibeAgencyPackage.status === "ACTIVE"` şartı ekle.
   - UI'da paket yoksa form ve matrisi salt-okunur/pasif göster; satın alma kartı kalsın.
   - Test: paketsiz kullanıcı 403/402 almalı; paketli kullanıcı mevcut akışa devam etmeli.

3. **Ledger yazımını transaction içine al.**
   - `appendLedgerEntry` için `prisma.$transaction(async tx => bindLedgerStore(tx))` kullan.
   - Daha sağlam model: generation öncesi amount hold/reserve, başarıda commit, LLM hata/timeout'ta release. En azından mevcut DEBIT atomikliği transaction altına alınmalı.
   - Test: aynı kullanıcıdan iki paralel farklı command key; yalnız bir DEBIT ve bir SETTLED dossier oluşmalı, ikinci key net 402/409 dönmeli.

### 4.2 Birinci hafta — güven ve dönüşüm

4. **Katalog zamanlarını ayır: `catalogCheckedAt` ≠ `sourceVerifiedAt`.**
   - Haftalık otomatik iş yalnız `catalogCheckedAt` güncellesin.
   - `sourceVerifiedAt` yalnız admin onayı veya gerçek resmî kaynak kontrolü ile yazılsın.
   - Geçici düşük riskli tedavi: UI ve dokümanda bu damgayı hiçbir yerde "doğrulama" gibi sunma; match motorunun güven semantiğini açıkça yeniden adlandır.

5. **Auth bridge allowlist'ine hibe analiz parametrelerini güvenli biçimde ekle.**
   - `il`, `nace`, `isletme`, `calisan`, `yas`, `grantId`, `hesap` için kapalı regex/enum doğrulaması uygula.
   - Alternatif daha iyi çözüm: scan sonucunu 15-30 dakikalık imzalı/anonymous token veya localStorage draft olarak taşı; login sonrası server-side restore et.

6. **`GET /panel/hibe` yan etkisini kaldır.**
   - GET yalnız prefill yapsın; profil yazımı mevcut `POST /api/yetkinhibe/profile` üzerinden, kullanıcının açık submit'iyle ve idempotency ile yapılsın.
   - Test: aynı URL refresh'i DB write üretmemeli.

7. **Ödeme copy'sini gerçek akışa çek.**
   - Otomatik üretim yoksa "Dosyan hazır olunca görünür" yerine "Ödemen cüzdana işlendi; şimdi program bilgilerini tamamlayıp dosyanı üret" yaz.
   - Daha iyi ürün: ödeme dönüşünde detail wizard'ı otomatik aç ve seçili grantId/context'i koru.

### 4.3 İkinci hafta — operasyon ve ürün doğruluğu

8. **İade kararını gerçek teslimat verisine bağla.**
   - `grantProduced` alanını dossier/ledger/agency kullanımından türet; SQL rows'a ekle.
   - Hiç üretilmemiş hibe bedeli için tasarlanan conditional refund testlerini yaz.

9. **Ajans patent alanını uçtan uca ekle.**
   - Prisma migration + form alanı + API zod + create service + matrix.
   - Test: patent şartlı çağrı patentli kartta eligible, patentsiz kartta incomplete olmalı.

10. **`/api/tezgah/grant/dossier` için kullanıcı başına düşük tavan ekle.**
    - Örnek: 10 dakikada 6-10 deneme; LLM iç limitinden önce rezervasyon şişmesini kes.
    - TTL sweeper metrik/log alarmı ekle.

11. **Panel ve catalog yükünü azalt.**
    - Arşiv listesinde `markdown` seçme; export/detail endpoint'ten lazy oku.
    - `loadHibeCockpit`'e aktif sekme geçir; ajans verisi yalnız ajans/başvuru sekmesinde yüklensin.
    - Public catalog için dar DTO (`id,title,source,deadline,amount,eligibility`) ve kısa cache.

12. **AI aktarım şeffaflığını güçlendir.**
    - KVKK aktarım maddesine "AI/model sağlayıcı" kategorisini, amaç ve veri türleriyle ekle.
    - Proje dosyası ekranında kısa bir veri işleme notu göster.

### 4.4 Düşük öncelikli kalite

13. **PDF üretimini gerçek font/gömme veya hazır PDF kütüphanesiyle iyileştir.** DOCX indirme zaten daha kullanışlı; PDF kalitesi ücretli ürün algısını etkiliyor.
14. **Detail wizard copy'sini düzelt.** "İsteğe bağlı" yerine "Tam dosya için gerekli" yaz veya ücretsiz taslak akışından açıkça ayır.
15. **Fatura künyesi hatasını eyleme bağla.** Hata yanında künye formuna link/anchor göster.

---

## 5. Doğrulama Notu

Bu rapor canlı ödeme/DB yazımı tetiklemeden hazırlandı. Rapor yazımı sonrası mevcut repo doğrulamaları çalıştırıldı:

- `npx tsc --noEmit` — exit 0
- `npm run verify:api-auth -- --check` — exit 0; 227 route için sapma yok (`session:140`, `public:37`, `closed:11`, `cron:2`, `admin:25`, `webhook:12`)
- `npx vitest run` — exit 0

Bu sonuçlar mevcut test/tip tabanının yeşil olduğunu gösterir; yukarıdaki akış/entitlement/ledger bulguları canlı kullanıcı yolculuğu ve concurrency senaryoları için ayrıca hedefli regression testi gerektirir.

---

## 6. Sonuç

`/hibe` modülünün ürün anlatısı, deterministik uygunluk motoru, fail-closed katalog okuma ve API validation/ownership kalıbı güçlü bir temel veriyor. Ancak canlı gelir hattında üç ayrı P0 vardır: ödeme dönüşü command-key zinciri kırıktır, ajans paketinin ana işlevi ücretsiz kullanılabilir ve paid dossier ledger yazımı transaction güvencesi dışındadır. Bu üçü kapatılmadan modülün para akışı güvenilir sayılmamalıdır.

Skorun yükselmesi için en hızlı kazanımlar: agency entitlement kapısı, ledger transaction düzeltmesi, auth bridge parametrelerinin korunması ve katalog doğrulama semantiğinin ayrıştırılmasıdır.
