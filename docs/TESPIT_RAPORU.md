# yetkin.ai — Uçtan Uca Tespit Raporu

| Alan | Değer |
|---|---|
| Kapsam | `D:\yetkin.ai` (Next.js 16.3, React 19, Supabase, Prisma 7, PayTR) |
| Tarih | 1 Aralık 2026 |
| Mod | Yalnızca tespit. Kaynak kodunda hiçbir dosya değiştirilmedi. |
| Kanıt | Bulgular dosya yolu ve satır aralığıyla verilmiştir. Kritik iddialar kaynak dosyada yeniden okunarak doğrulandı. Doğrulanamayanlar ve önceki okuma turundan gelen kanıtlar "Kapsam, Yöntem ve Sınırlar" bölümünde ayrıca listelendi. |

---

## Yönetici Özeti ve Lansman Hazırlık Skoru

**Lansman Hazırlık Skoru: 61 / 100. KOŞULLU.** Dört P0 maddesi kapanmadan pazarlama kampanyası başlatılmamalı.

Teknik temel sağlam. Ödeme bildirimi HMAC ile ve sabit zamanlı karşılaştırmayla doğrulanıyor. Kredi yalnızca bu bildirimden yazılıyor; tarayıcı dönüşü bakiye yazmıyor. Tezgâh kotası atomik çalışıyor. `tsc --noEmit` 0 hata döndürdü. Kaynak kodda `TODO`/`FIXME`, `any`, `@ts-ignore` yok. "Sahte veri üretme" ilkesi büyük ölçüde kod seviyesinde uygulanmış.

Sorunlar ağırlıklı olarak ürünün dış yüzeyinde ve ticari akışın kenarında: dönüşüm ölçümü, kanıt sayıları, abonelik onayı ve cüzdan modeli.

**Lansmanı engelleyen dört konu (P0):**

1. **P0-01:** Kasa dönüş sayfası, ödeme doğrulanmadan GA4 `purchase` olayı gönderiyor. Reklam dönüşüm verisi kirleniyor.
2. **P0-02:** Ana sayfa kanıt şeridi aynı sayıyı üç farklı iddiayla gösteriyor. "Herkese açık kart" sayısı, herkese açık olmayan mühürleri de sayıyor.
3. **P0-03:** Otomatik yenilemeli ücretli planlar için ayrı açık onay yok. Metin yenilemeyi anlatıyor, onay kutusu yok.
4. **P0-04:** Kullanıcı bakiyesi ve karta iade modeli, Manifesto Kural 3 ile hukuki ve anayasal sınır riski taşıyor.

**Doğrulanması gereken kritik madde:** RLS kapsamı (P1-10). Statik ön sayım, bazı tablolarda açık RLS etkinleştirmesi bulamadı. Canlı doğrulama açık çıkarsa bu madde P0'a yükselir.

### Skor dökümü

| Kategori | Ağırlık | Puan | Ana kesinti nedeni |
|---|---:|---:|---|
| 1. Ticari mantık ve gelir modeli | 25 | 12 | P0-01, P0-03, P0-04 |
| 2. Dürüst yüzey ve yasal uyum | 15 | 7 | P0-02, P0-03, P1-06 |
| 3. Teknik sağlamlık (tip, lint, test, hata yönetimi) | 15 | 12 | 1 lint hatası (P1-02), 379 sessiz `catch` (P1-12), ölü sayfalar (P2-10) |
| 4. Güvenlik ve veri koruma | 15 | 11 | RLS canlı doğrulanmadı (P1-10), hesap varlığı sızıntısı (P1-09), geniş CSP (P2-02) |
| 5. Performans | 10 | 6 | Dinamik kök ve her istekte 3 sayım (P1-01), ham `<img>` (P2-05) |
| 6. SEO ve pazarlama hazırlığı | 10 | 7 | Junior çelişkisi (P1-03), meta açıklama uzunluğu (P2-06). Metadata altyapısı güçlü |
| 7. Dil ve marka tutarlılığı | 5 | 3 | "Mühürle" CTA'sı (P1-07), yazım (P1-06), "desi" (P2-21) |
| 8. Arayüz durumları ve mobil | 5 | 3 | Sabit alt bilgi (P1-04), yanlış durum etiketi (P1-05) |
| **Toplam** | **100** | **61** | |

Puanlar, kanıtlanmış bulguların kategori ağırlığından düşülmesiyle hesaplandı. P0 ve P1 maddeleri giderildiğinde tahmini skor yaklaşık 85 olur.

### Önerilen uygulama sırası

1. **P0-01 ve P0-02:** Küçük kod ve metin değişikliği. En yüksek etki (ölçüm ve güven).
2. **P0-03:** Ödeme akışına ayrı bir yenileme onay kutusu ekle. Hukuk görüşü al.
3. **P0-04:** Hukuk ve ürün kararı ver. Karar verilene kadar kart ile yükleme ve bakiye iadesi açık tutulmamalı.
4. **P1-10:** Staging ortamında `npm run verify:rls-status -- --live` (salt okunur) çalıştır.
5. **P1-02, P1-01, P1-03:** Lint düzeltmesi, önbellekleme, Junior SEO kararı.
6. **P1-04 ile P1-12** ve ardından P2 maddeleri.

---

## Öncelikli Bulgular

### [P0 – Lansman Engelleyici / Kritik]

#### P0-01 · Kasa dönüşünde doğrulanmamış GA4 `purchase` olayı

- **Kanıt**
  - `app/(public)/kasa/donus/page.tsx:19-21`: `ok = outcome !== "fail"`. `sonuc` parametresi yoksa veya tanımsızsa sayfa başarı yolunu seçiyor.
  - `app/(public)/kasa/donus/page.tsx:33`: `KasaReturnPanel` bileşenine `merchantOid` geçilmiyor.
  - `components/kernel/kasa-return-panel.tsx:136-141`: `transactionId = merchantOid?.trim() || "kasa-<masa>"`, ardından `trackPurchase` çağrılıyor.
  - `components/kernel/kasa-return-panel.tsx:86-100`: tekilleştirme `sessionStorage` ile yapılıyor. Aynı masada oturum içindeki ikinci gerçek satın alma sessizce sayılmaz.
  - `components/kernel/kasa-return-panel.tsx:110-118`: belgelenmiş davranış: `merchantOid` yoksa oturum başına tek kez basılır. `ok=false` ise hiçbir dönüşüm gönderilmez.
  - `lib/kernel/telemetry/funnel.ts:303-311`: `trackPurchase` doğrudan `purchase` olayı yayınlıyor.
  - Karşılaştırma: `app/(kernel)/cuzdan/page.tsx:34-41` aynı dönüşü sunucu doğrulamasıyla (`loadVerifiedPurchase`) yapıyor. Doğru yaklaşım budur.
  - Sayfa herkese açık ve `noindex` (`app/(public)/kasa/donus/page.tsx:10`). Cüzdan ödeme akışının gerçek dönüş yolu: `lib/kernel/payments/wallet-checkout-passport.ts:11`.
  - `app/(public)/kasa/donus/page.tsx:30`: başlık "Ödeme" diyor. Ödeme henüz doğrulanmamış olabilir.
- **Etki:** (a) URL'yi bilen herkes sahte satın alma olayı üretebilir. (b) Gerçek satın almalar tekilleştirme yüzünden kaybolabilir. (c) Google ve Meta dönüşüm optimizasyonu bozulur. (d) Kullanıcıya doğrulama yapılmadan "ödemeniz onaylanıyor" mesajı gösterilip 3 saniye sonra yönlendiriliyor (`KASA_RETURN_REDIRECT_MS = 3_000`, `kasa-return-panel.tsx:12`).
- **Öneri:** `purchase` yalnızca sunucuda doğrulanmış işlemden sonra gönderilsin (`merchant_oid` ve pasaport kontrolü, `loadVerifiedPurchase` ile). `ok` varsayılanı `false` olsun ve durum "işleniyor" göstersin. `transactionId` her zaman gerçek `merchant_oid` olsun.

#### P0-02 · Ana sayfa kanıt şeridi yanıltıcı

- **Kanıt**
  - `lib/pricing/home-social-proof.ts:116-119`: üç sayım yapılıyor. (1) Tüm mühürler: `yetkinCvSeal.count()`. (2) "Herkese açık kart" sayısı: `where: { certificateHash: { not: "" } }`. Bu alan şemada zorunlu ve benzersiz; pratikte tüm satırlarda dolu olduğu için filtre neredeyse tüm mühürleri sayar. (3) Üretilen belgeler: `tezgahOutput.count()`.
  - `lib/career/cv-store.ts:98-101`: gerçek kamu görünürlüğü yalnızca `sealedPublication = true` ile açılıyor. Sayım ile görünürlük kuralı aynı değil.
  - `prisma/schema/career.prisma` (model `YetkinCvSeal`): `sealedPublication` varsayılanı `false` ("Ücretsiz mühürde false"). `userId` benzersiz değil. Bir kişinin birden fazla mührü olabilir; dolayısıyla "uzman" sayısı kişi sayısı değil.
  - `lib/pricing/home-social-proof.ts:126`: `verifiedExperts: verifiedSeals`. "Uzman" etiketi aslında mühür sayısını gösteriyor.
  - `lib/pricing/home-social-proof.ts:69-76`: "Herkese açık `/vize` adresinde doğrulanan kartlar" satırı.
  - `components/public/home-social-proof-strip.tsx:30-40`: satırlar değiştirilmeden basılıyor.
  - `app/(public)/page.tsx:46`: her istekte okunuyor.
- **Etki:** Aynı 10 mühür ana sayfada üç ayrı iddia olarak görünebilir: rozet, kart, uzman. Bu, Anayasa A5 ve Manifesto Kural 4 (dürüst yüzey) ile çelişir ve yanıltıcı ticari iletişim riski doğurur. Güven noktası olması gereken şerit güveni zedeleyebilir.
- **Öneri:** Sayaçları anlamına göre yeniden tanımla. Kamu kartı sayısı `sealedPublication: true` filtresiyle yapılsın (cv-store kuralıyla aynı). Uzman sayısı için `DISTINCT userId` ve k-anonimlik eşiği. Ya da yalnızca tek ve doğru tanımlı satır ("N doğrulanmış rozet"). Düzeltilene kadar şerit kapatılmalı.

#### P0-03 · Otomatik yenileme için açık onay yok

- **Kanıt**
  - `lib/kernel/legal/checkout-consent.ts:13-16`: şema yalnızca iki onay içeriyor (`distanceContractAccepted`, `digitalImmediatePerformanceAccepted`; ikisi de literal `true`) ve `consentVersion`. Yenileme onayı yok.
  - `lib/copy/legal-launch.ts:487-494`: onay metinleri iki kutuyu tarif ediyor. Yenileme ifadesi yok.
  - `components/commerce/license-checkout.tsx:66-67` ve `:83`: ödeme butonu yalnızca bu iki kutuya bağlı.
  - `components/tezgah/guest-checkout-card.tsx:35-36` ve `:60`: Tezgâh Pro misafir aboneliği de aynı iki kutuyla çalışıyor. Pro planı aylık ödemeli (`lib/tezgah/catalog.ts:803`).
  - Yenileme metni var, onay yok. `lib/pricing/trial-copy.ts:65`: "… gün sonra … / Ay otomatik yenilenir". `lib/pricing/trial-copy.ts:90`: "Deneme bitince aylık yenileme güncel listeden başlar; dönem sonu iptali tek tıkla mağaza panelindedir."
  - Kart belirteci saklanıyor: `lib/commerce/subscription-card.ts:21-26` (`paytrUtoken`, `paytrCtoken`).
  - Vitrin güvence metni: `app/(public)/fiyatlandirma/page.tsx:27-30` ("Sürpriz ek ücret yok", "Fatura tahsilatta kesilir").
- **Etki:** Abonelik tahsilatlarında chargeback ve iade uyuşmazlığı riski. Yenileme açıkça onaylanmadığı için tüketici mevzuatı açısından savunulması zor. "Sürpriz ek ücret yok" iddiası onaysız yenilemeyle çelişebilir. Bu bir teknik tespittir; hukuki değerlendirme hukuk ekibinin işidir.
- **Öneri:** İşaretlenmemiş, ayrı bir "otomatik yenileme" onay kutusu ekle. Onay anında tutar, periyot, ilk yenileme tarihi ve iptal yolu görünsün. Onay `consentVersion` ile kayda geçsin.

#### P0-04 · Cüzdan bakiyesi ve karta iade: hukuki ve anayasal sınır

- **Kanıt**
  - `lib/copy/sen-voice/cuzdan.ts:4-5`: "Cüzdan bakiyesi Tezgâh üretim kredileri, tek seferlik dosyalar ve platform içi hizmetler için kullanılır."
  - `lib/copy/sen-voice/cuzdan.ts:17-18`: "Kart ile yükle", "Kart yüklemesi oturum ister. Bakiye, banka bildirimi geldikten sonra görünür."
  - `lib/copy/sen-voice/cuzdan.ts:26-27`: "Kullanılmayan bakiye, yüklendiği karta iade edilir."
  - `.system_docs/MANIFESTO.md` Kural 3 (satır 81): "Platform lisanssız olarak üçüncü şahısların parasını kendi havuzunda tutamaz veya banka çekim rotası sunamaz."
  - `.system_docs/ANAYASA.md` A1 (satır 29-30): `Wallet` platform içi tek bakiye defteri olarak tanımlanıyor. Tasarım niyeti belli, ancak karta iade mekanizması bu sınırı zorlayabilir.
  - Olumlu örnek: `lib/copy/sen-voice/cuzdan.ts:21` kart tahsilatı kapalıyken bunu dürüstçe söylüyor. `app/(kernel)/cuzdan/page.tsx:93` `paymentsReady` kapısını kullanıyor.
- **Etki:** Kullanıcı parasının platformda tutulması ve karta iadesi, ödeme hizmetleri mevzuatı kapsamında (ör. 6493 sayılı Kanun) değerlendirilmeli. Olumsuz sınıflandırma operasyonu durdurabilir.
- **Öneri:** Hukuki görüş alınana kadar kart ile yükleme ve iade açık tutulmamalı. Alternatif bir model değerlendirilebilir: tek kullanımlık, iadesiz kredi paketi. Bu bir ürün ve hukuk kararıdır.

> P0-03 ve P0-04 aynı ödeme akışını etkiler. Birlikte ele alınmalı.

---

### [P1 – Yüksek Öncelik]

#### P1-01 · Ana sayfa TTFB: dinamik kök ve her istekte 3 sayım

- `app/layout.tsx:75-85`: `RequestBoundCsp` içinde `await connection()` ve `cookies()` çağrılıyor. Tüm site dinamik render edilir; HTML CDN'de önbelleklenmez. Kod yorumu bu bedeli bilerek kabul ediyor (`:75`).
- `app/(public)/page.tsx:46`: `await loadHomeSocialProof()` render'ı bekletiyor.
- `lib/pricing/home-social-proof.ts:116-119`: üç `count()` sorgusu önbelleksiz çalışıyor.
- **Etki:** Ana sayfada LCP büyük ölçüde metne ve dolayısıyla TTFB'ye bağlı. Her ziyarette veritabanına üç sayım gidiyor.
- **Öneri:** Sayımları `unstable_cache` veya `cacheLife` ile 5–15 dakika önbelleğe al. Şeridi `Suspense` sınırına taşı. Nonce tabanlı CSP dinamik render gerektiriyorsa (`app/layout.tsx:75-80`), landing sayfası için hash tabanlı CSP veya statik kabuk değerlendirilsin.

#### P1-02 · Lint hatası (CI kırmızı) ve ikinci susturulmuş link kuralı

- `app/(public)/rehber/page.tsx:135`: düz `<a href="/legal/mesafeli-satis">` kullanılmış. `@next/next/no-html-link-for-pages` kuralı hata veriyor. Düzeltme: `next/link` `<Link>` bileşeni. Tek satır.
- `app/global-error.tsx:124`: aynı kural `eslint-disable-next-line` ile susturulmuş. Hata sınırı sayfasında tam sayfa yenilemesi gerekebilir; gerekçe belgelenmeli veya `<a>` kullanımı yeniden değerlendirilmeli.
- `eslint .` (proje yapılandırması, `archived/` ve `yetkin_muze/` ignore listesinde: `eslint.config.mjs:285`, `:289`): 1 hata, 0 uyarı.

#### P1-03 · Junior: SEO ile robots ve noindex çelişkisi

- `lib/copy/seo.ts:220-228`: `PAGE_SEO.junior` başlık, anahtar kelimeler ve OG görseli (`/junior/opengraph-image`; dosya `app/junior/opengraph-image.tsx`) tanımlıyor.
- `lib/copy/seo.ts:328-329`: `ROBOTS_DISALLOW_PATHS` içinde `/junior` ve `/junior/checkout` var.
- `app/junior/layout.tsx:52`, `app/junior/page.tsx:34`, `app/junior/checkout/page.tsx:26`: `robots: { index: false, follow: false }`.
- `lib/copy/seo.ts:432`: `/junior/ders/` için sitemap önceliği tanımlı. Ancak Junior yolları `SITEMAP_STATIC_PATHS` içinde yok (`lib/copy/seo.ts:283-302`) ve layout noindex uyguluyor. Politika ölü kod olabilir.
- **Etki:** `Disallow` nedeniyle Google sayfayı tarayamaz ve `noindex` sinyalini de göremez. Junior için hazırlanan SEO alanları işe yaramıyor.
- **Öneri (iş kararı):** Junior pazarlama sayfası (`/junior`) indexlenecekse `Disallow` ve `noindex` kaldırılsın. İndexlenmeyecekse `PAGE_SEO.junior` ve `/junior/ders/` politikası sadeleştirilsin. Checkout ve veli paneli kapalı kalmalı.

#### P1-04 · Mobilde sabit alt bilgi ve küçük dokunma hedefleri

- `components/legal/legal-site-footer.tsx:18`: `fixed inset-x-0 bottom-0 z-40`. `:13`: linkler `text-[11px] px-2 py-1`.
- `app/(public)/layout.tsx:21`: içerik `pb-32` ile telafi ediliyor. Sabit alt bilgi sayfanın altındaki içeriği ve birincil CTA'yı örtebilir.
- **Öneri:** Alt bilgi akışa alınsın (fixed değil). Mobilde yapışkan birincil CTA eklensin. Link metni en az 14 px, dokunma hedefi en az 44 px olsun.

#### P1-05 · Cüzdan durum etiketleri yanlış

- `lib/copy/sen-voice/cuzdan.ts:9`: `balanceGuestValue: "Oturum yok"`. `app/(kernel)/cuzdan/page.tsx:58` ve `:71`: `board == null` olduğunda, yani oturum açık ama defter okunamadığında bu etiket gösteriliyor. Oturumu açık kullanıcıya "Oturum yok" demek yanlış ve güveni düşürür.
- `lib/copy/sen-voice/cuzdan.ts:52`: "Liste henüz yüklenemedi — örnek düzen". `app/(kernel)/cuzdan/page.tsx:108-110`: bu rozetle birlikte örnek düzen gösteriliyor.
- **Öneri:** Durum farkındalıklı metin: "Bakiyen şu an gösterilemiyor, sayfayı yenile." Örnek düzen yerine açık boş durum.

#### P1-06 · Güven metni teknik gerçeği tam yansıtmıyor, yazım hatası var

- `lib/copy/sen-voice/public.ts:61`: "Kart bilgin bizde tutulmaz." Kart numarası saklanmıyor, bu doğru. Ancak `lib/commerce/subscription-card.ts:21-26` yenileme için PayTR belirteçlerini (`paytrUtoken`, `paytrCtoken`) saklıyor ve metin bunu açıklamıyor.
- `lib/copy/sen-voice/public.ts:62`: "her belge bağla doğrulanır". Yazım: "her belge bağlantıyla doğrulanır".
- **Öneri:** "Kart numaran bizde saklanmaz; ödemeler PayTR'de işlenir. Yenileme için ödeme sağlayıcısı belirteci saklanır." Yazım düzeltmesi.

#### P1-07 · Ürün sözlüğü ihlali: "Mühürle" CTA'sı aktif üretim yüzeyinde

- `lib/tezgah/catalog.ts:876`: `TEZGAH_SEAL_LABEL = "Bu Yetkinliği YetkinCV ile Mühürle →"`.
- `components/tezgah/output-portfolio.tsx:173`: etiket, üye çıktı yüzeyinde basılıyor.
- `.system_docs/URUN_VITRINI.md:44`: "Satış cümlesinde şu kelimeler durmaz: OS, kokpit, mühür, sicil, basılmaz, uydurma, SHA-256, fixture."
- **Öneri:** "YetkinCV ile doğrula →".

#### P1-08 · Ana sayfa 5 saniye testi: hedef kitle yalnızca meta açıklamada

- `lib/copy/sen-voice/public.ts:42`: H1 "İşini Hızlandıran Akıllı İş Araçları". Kime ve ne işe yaradığını söylemiyor.
- `app/(public)/page.tsx:60-63`: H1 ve hero açıklaması (`lib/copy/sen-voice/public.ts:44`): "Teklif ve ürün metnini dakikalar içinde hazırla, pazaryeri stoklarını tek panelden yönet, hibe fırsatlarını gör ve yetkinliğini belgele." Dört ürün tek cümlede sayılıyor.
- Hedef kitle ("KOBİ'ler", "e-ticaret satıcıları") ana sayfanın kendi metinlerinde (`app/(public)/page.tsx`, `lib/copy/sen-voice/public.ts`) geçmiyor; yalnızca meta açıklamada var (`lib/copy/seo.ts:97`). Ana sayfa SSS metni (`HOME_LANDING_FAQ`) bu denetimde kontrol edilmedi.
- **Öneri:** H1 veya alt başlıkta "kim, ne, ne kadar" üçlüsü. Bkz. CRO-1.

#### P1-09 · Hesap varlığı sızıntısı (e-posta numaralandırma)

- `app/api/(kernel)/auth/claim-order/route.ts:140-141`: "Bu e-posta zaten kayıtlı…" mesajı 409 ile dönüyor.
- `lib/tezgah/guest-checkout.ts:59-60` ve `:129`: `GUEST_EMAIL_REGISTERED` mesajı 409 ile dönüyor.
- Kısmi koruma: `lib/kernel/security/http-rate-limit.ts:65` `guestCheckoutIp` sınırı 5 istek / 10 dakika. Her deneme yine de e-posta varlığını doğrulayabilir.
- **Öneri:** Genel mesaj ("Bu e-postayla devam edemiyoruz; giriş yap veya şifreni sıfırla") ve hız sınırına ek olarak bot koruması.

#### P1-10 · RLS kapsamı statik olarak kanıtlanamadı (doğrulama bekliyor)

- `supabase/migrations/20260814020000_enforce_rls_all_tables.sql`: `pg_tables` üzerinde döngü ile RLS etkinleştirme uygular.
- Statik ön sayımda bazı tablolar için açık RLS etkinleştirme ifadesi bulunamadı (yaklaşık 34 tablo). Bu sayım kesin değildir; Prisma migrasyonları ile Supabase migrasyonlarının sırası ve döngünün kapsadığı tablolar ayrıca doğrulanmalı.
- Doğrulayıcı mevcut: `package.json` `verify:rls-status` (`scripts/verify-rls-status.ts`). Kayıt dosyası: `lib/kernel/security/rls-policy-registry.ts`. Bu denetimde kayıt ile tablo listesinin eşleşmesi çalıştırılmadı.
- **Öneri:** Staging'de `npm run verify:rls-status -- --live` (salt okunur) çalıştır. Açık çıkarsa P0'a yükselt; özellikle billing ve cüzdan tablolarına öncelik ver.

#### P1-11 · Junior: çocuk verisi ve ses işleme belgelenmemiş

- `components/junior/listen-and-tell.tsx`: mikrofonla konuşma kaydı.
- `components/junior/profile-switcher.tsx:326-330`: "Eski profilde ders açılmazsa yürürlükteki aydınlatmayı yeniden onayla." ve "Aydınlatmayı bu profile işle." Aydınlatma akışı var; bu olumlu.
- Ses verisinin saklama süresi, üçüncü taraf AI işleyicisine aktarımı ve silme hakkı bu denetimde kodda doğrulanamadı.
- **Öneri:** Aydınlatma metninde ses verisi, saklama süresi ve işleyici listesi açıkça yazılsın. Veli onayı kaydı denetlenebilir olsun.

#### P1-12 · Sessiz hata yutma (gözlemlenebilirlik)

- `app/` ve `lib/` içinde 379 `catch {` bloğu var. Birçoğu hatayı yutup yedek değer döndürüyor. Örnekler: `app/dashboard/load-command.ts:36-47`, `lib/kernel/identity/load.ts:32-68`.
- **Etki:** Veritabanı veya harici servis arızası kullanıcıya "boş" ekran olarak yansıyor ve izlenmiyor.
- **Öneri:** Yedek dönüşlerde `logEvent` (`lib/kernel/observability/log.ts:68`) çağrısı. Ödeme ve kota gibi kritik yollarda hata kodu ile yükseltme.

---

### [P2 – İyileştirme / Cilalama]

- **P2-01** `next.config.ts:41` `typedRoutes: true` açık, ama kodda 109 adet `as Route` dönüşümü var. Bu dönüşümler rota tip güvenliğini atlıyor.
- **P2-02** `lib/kernel/security/edge-guard.ts:98`: `frame-src https://www.paytr.com https://*.paytr.com https://*.bkm.com.tr https:` çok geniş; son `https:` ifadesi her HTTPS kaynağına çerçeve izni veriyor. `:131`: `style-src 'self' 'unsafe-inline'`. Stil için bilinçli takas olup olmadığı belgelenmeli.
- **P2-03** `suppressHydrationWarning` 24 satırda, 10 dosyada kullanılmış (örnek: `components/legal/legal-site-footer.tsx:56`, `app/(public)/kasa/donus/page.tsx:30`). Gerçek hydration uyuşmazlıkları gizlenebilir.
- **P2-04** `react-hooks/exhaustive-deps` susturulmuş, 5 satır: `components/kernel/admin-social-desk.tsx:245` ve `:346`, `components/commerce/fulfillment-desk.tsx:101`, `components/junior/animated-simulations.tsx:194` ve `:575`. Eski kapanış (stale closure) riski. `animated-simulations.tsx` satırlarında gerekçe yorumu var (`completionKey SSOT`, `pairKey / remainder SSOT`); diğer üç satırda gerekçe yazılmamış. Bağımlılık listeleri incelenmeli.
- **P2-05** Ham `<img>` 6 bileşende, `@next/next/no-img-element` kuralı susturulmuş: `components/tezgah/pro-studio-preview.tsx:189-190`, `components/commerce/shipping-label-sheet.tsx:37-38`, `components/junior/player/scene-plate.tsx:76-77`, `components/legal/secure-payment-marks.tsx:57-58`, `components/junior/lesson-covers.tsx:2` (dosya genelinde kapatılmış) ve `:181`, `components/academy/course-cover-image.tsx:34-35`. `next/image` yalnızca `components/academy/course-cover-image.tsx:1` içinde içe aktarılmış.
- **P2-06** Ana sayfa meta açıklaması 165 karakter (`lib/copy/seo.ts:96-97`). Aynı dosyadaki yorum (`:94-95`) SERP kesme sınırının ~155 karakter olduğunu belirtiyor; açıklama bu sınırı aşıyor. Öneri (129 karakter): "KOBİ'ler ve e-ticaret satıcıları için teklif ve ürün metni, e-ticaret yönetimi, hibe bulucu ve YetkinCV. Tek hesap, pratik sonuç."
- **P2-07** `app/manifest.ts:36-45`: yalnızca `icon.svg` ve 180×180 `apple-icon.png`. 192 ve 512 piksel PNG yok. Android ana ekran kalitesi düşük.
- **P2-08** `app/(public)/page.tsx:78`: "Nasıl Çalışır? (Süreç Şeması)". Sabit metin, jargon içeriyor. Sözlük dosyasına taşınmalı.
- **P2-09** `app/junior/checkout/page.tsx:36` ve `:96`: ücretli sayfada "Yakında" etiketi. Bu, yarım ürün izlenimi veriyor.
- **P2-10** Erişilemez ve ölü kod:
  - `app/(public)/p/page.tsx` ve `app/(public)/p/[id]/page.tsx`: `next.config.ts:218-226` (`/p`, `/p/:id`) kalıcı 301 ile `/vize`'ye yönlendiriyor. Sayfa kodu erişilemez.
  - `app/verify/page.tsx` ve `app/verify/[hash]/page.tsx`: `next.config.ts:203-212` (`/verify`, `/verify/:hash`) kalıcı 301 ile `/vize`'ye yönlendiriyor. Sayfa kodu erişilemez.
  - `components/dashboard/freelancer-pulse-widget.tsx`: hiçbir yerde içe aktarılmıyor. `:23` ile kapalı `/freelancer` odasına bağlanıyor.
  - `components/freelancer/cancel-job-button.tsx:38`: yalnızca kapalı odada kullanılır.
- **P2-11** Kapalı oda API'leri kenarda değil, işleyicide korunuyor. `lib/kernel/security/edge-api-auth.ts` içindeki `isFrozenRoomApi` akademi API yollarını (`/api/academy`) içermiyor. Satın alma ise doğru biçimde kapalı: `lib/academy/engine.ts:161-163` `GoneError` fırlatıyor. Savunma derinliği için kenar kuralı eklenmeli. Kenar tarafında kapalı sayfalar `frozen-410` ile kesiliyor (`lib/kernel/security/edge-guard.ts:324-325`).
- **P2-12** Misafir kotası, cihaz çerezi silinerek sıfırlanabiliyor (`lib/tezgah/quota.ts:35-39`, `:345-349`). Maliyet tavanı mevcut (`lib/kernel/ai/budget-shield.ts`; `llmIp` 60 / 10 dk, `lib/kernel/security/http-rate-limit.ts:35`). Ticari vaad ("günde 3 hak") yumuşak.
- **P2-13** Redis yokken hız sınırı süreç içi pencereye iniyor (`lib/kernel/security/http-rate-limit.ts:79-80`). Serverless ortamda her örnek kendi sayacını tutar; saldırıya karşı zayıf.
- **P2-14** Mutlak host yönlendirmeleri (`next.config.ts:126`, `:155-156`, `:163-164`): `https://yetkin.ai/...` hedefleri. Preview ve staging ortamları production'a yönlenir.
- **P2-15** `package.json` `build` zinciri: `prisma generate`, `generate:v1-client`, `verify:prebuild`, `verify:junior-audio-cdn`, `generate:production-seal-manifest`, `next build`. `verify:junior-audio-cdn` `--cdn-openers` bayrağıyla çalışıyor (`package.json:111`), yani build sırasında ağ erişimi gerektirebilir. CI'da kırılganlık riski.
- **P2-16** `package.json`: `@yetkin/junior-content`, `@yetkin/junior-graphic`, `@yetkin/kernel` sürümü `"*"`. Workspace protokolü veya sabit sürüm kullanılmalı.
- **P2-17** Test stratejisi: `readFileSync` kullanan en az 254 test dosyası, kaynak metnini okuyup `toContain` ile doğruluyor (ör. `tests/copy/seo-surface.test.ts`, `tests/kernel/legal-launch-surface.test.ts`). Bu "yüzey" testleri metin ve yapı korumasında değerli, ancak davranış testlerinin yerini tutmaz. Refactor'da kırılgan ve davranışı doğrulamaz.
- **P2-18** Kapalı Akademi metinleri: `lib/copy/sen-voice/academy.ts:15` ("… SHA-256 rozet"), `:41` ("Resmî Sınav Hakkı & SHA-256 Rozet Mührü"), `:44` (satış metni: "Rozet sunucuda 70 ve üzeri puanla mühürlenir"). `URUN_VITRINI.md:44` bu kelimeleri satış cümlelerinde yasaklıyor. Akademi kapalı (`/academy` 410, `ANAYASA.md:76`), yani etki düşük. Ancak metinlerin canlı bir yüzeyde basılmadığı doğrulanmalı.
- **P2-19** "Sen / siz" kuralı yazılı değil. B2C tarafında tutarlı: `app/` içinde "siz" kelimesi geçmiyor. `components/kurumsal/screening-cockpit.tsx` (B2B) bilinçli olarak "siz" kullanıyor. `lib/copy/sen-voice/public.ts:37` yorumu "siz" aksından geçişi belgeliyor. Kural stil rehberine yazılsın.
- **P2-20** `lib/copy/sen-voice/public.ts:65`: "Yedi araç, bugün teslim". Belirsiz; "Bugün kullanıma hazır" önerilir.
- **P2-21** `lib/tezgah/catalog.ts:588`: "Ölçek, tolerans, desi." "Desi" bir kargo hacim birimi; teknik çizim bağlamında yanlış kullanılmış.
- **P2-22** `@digabi/noto-sans` kök bağımlılığı. `app/`, `components/`, `lib/` içinde kullanımı bulunamadı. Kullanılmıyorsa kaldırılmalı.
- **P2-23** `next/font` hiçbir yerde kullanılmıyor (`app/`, `components/`, `lib/` taraması). Yazı tipi yükleme kontrolü tamamen tarayıcıya bırakılmış. `next/font` ile tek kaynaklı yükleme düşünülmeli.
- **P2-24** `"use client"` işaretli 185 modül var. Route bazlı JS boyutu bu denetimde ölçülmedi.

---

## 1. Ticari Mantık ve Gelir Modeli Denetimi

### 1.1 Değer önerisi: ilk 5 saniye

**Yanıt: Hayır, tam olarak değil.**

- H1 "İşini Hızlandıran Akıllı İş Araçları" (`lib/copy/sen-voice/public.ts:42`) ne sunduğunu ve kime sunduğunu söylemiyor.
- Hero açıklaması (`lib/copy/sen-voice/public.ts:44`, `app/(public)/page.tsx:63`) dört ürünü tek cümlede sayıyor. Hedef kitle ana sayfanın kendi metinlerinde geçmiyor; yalnızca meta açıklamada var (`lib/copy/seo.ts:97`).
- **Olumlu:** Birincil CTA net ve düşük sürtünmeli: "Ücretsiz Hemen Dene (Kayıt Gerekmez)" (`lib/copy/sen-voice/public.ts:50`), `app/(public)/page.tsx:65` ile doğrudan `/tezgah` sayfasına gider.
- **Olumlu:** Kanıt şeridi eşik altında gizleniyor (`lib/pricing/home-social-proof.ts`, `HOME_PROOF_MIN_COUNT`). Ancak P0-02 nedeniyle içerik düzeltilmeli.

### 1.2 Fiyatlandırma, paketleme ve dönüşüm akışı

Akış (kanıtlı):

1. **Kayıtsız ziyaretçi:** `/tezgah` üzerinde günde 3 üretim hakkı (`lib/tezgah/catalog.ts:38`, `TEZGAH_GUEST_DAILY_LIMIT = 3`).
2. **Ürün çıktısı alındıktan sonra:** Hesap bağlama (`app/api/(kernel)/auth/claim-order/route.ts`, `app/(public)/claim/[token]/page.tsx`).
3. **Kayıtlı kullanıcı:** Dashboard'da "Sıradaki en iyi adım" kartı, ilk değer için `tezgah_first` (`components/dashboard/next-best-action-card.tsx:26-27`). Aktivasyon yönlendirmesi var; bu olumlu.
4. **Ücretli dönüşüm:** Fiyatlandırma (`app/(public)/fiyatlandirma/page.tsx`) → plan kartı → checkout (`components/commerce/license-checkout.tsx`). Fatura bilgisi tamamlanmadan ödeme butonu açılmıyor (`:277`).

Sürtünme noktaları:

- **Fatura formu ödeme öncesi zorunlu** (`components/commerce/license-checkout.tsx:277`). Yasal gereklilik olabilir. Ancak formun ödeme butonundan önce tamamlanması yerine profil bilgisiyle ön doldurma değerlendirilmeli.
- **1 TL doğrulama ve "iade taahhüdü değildir"** (`lib/pricing/trial-copy.ts:77-78`). Dürüst, ama güveni düşürür. Sağlayıcı destekli 0 TL ön provizyon seçeneği değerlendirilmeli.
- **Kayıtlı kullanıcının misafir yoluna düşmesi:** "Bu e-posta bir hesaba bağlı" (P1-09). Mevcut bir üye ödeme sayfasında tıkanıyor.
- **Dürüst kapanma örneği (olumlu):** Kart tahsilatı kapalıyken cüzdan sayfası bunu açıkça söylüyor (`lib/copy/sen-voice/cuzdan.ts:21`).

### 1.3 Ticari mantık açıkları

| Alan | Kontrol ve kanıt | Durum | Not |
|---|---|---|---|
| Kota tüketimi | `lib/tezgah/quota.ts:225-262`: `$transaction` ve koşullu `updateMany` (`usedCount < limit`) | Güçlü | Eşzamanlı isteklerde çift harcama yok |
| Kota iadesi | `lib/tezgah/quota.ts:292-296`: yalnızca `usedCount > 0` ise düşülür | Güçlü | Negatif kota oluşmaz |
| Misafir kota kimliği | `lib/tezgah/quota.ts:35-39`, `:345-349`: IP ve cihaz çerezi karması | Zayıf | Çerez silinerek sıfırlanır (P2-12) |
| Ödeme bildirimi imzası | `lib/kernel/payments/paytr/webhook.ts`: HMAC ve sabit zamanlı karşılaştırma | Güçlü | |
| Kredi yalnızca bildirimden | `lib/kernel/payments/paytr/callback-guard.ts:3-4`: "Tarayıcı dönüşü CREDIT yazmaz" | Güçlü | Analitik tarafı ayrı sorun (P0-01) |
| Anomali sonucu | `app/api/(kernel)/payments/webhooks/paytr/route.ts:223-225`: `disposition === "anomaly"` ayrı bir dal olarak `paytrOk` ile kabul ediliyor | Güçlü | Anomalinin kayıt mekanizması (`webhook-settle.ts`) bu denetimde satır düzeyinde doğrulanmadı |
| Webhook hata yolu | `route.ts:220-222` (`persist_failed` → `paytrRetry`). `:259-262` Inngest yapılandırılmamışsa 503. `:280-281` gönderim hatasında 500 | İyi | Mutabakat cron'u `vercel.json` 03:00 |
| Lisans kontrolü cron'u | `vercel.json`: `license-gap` 03:15 | İyi | |
| Abonelik yenileme rızası | P0-03 | Açık | |
| Cüzdan bakiyesi ve iade | P0-04 | Açık | |
| Yönetici yetkisi | `app/api/(kernel)/admin/ops/grant/route.ts:15`: `requireSuperAdmin`; `:22`: `ForbiddenError` | İyi | Yetki kontrolü açık |
| Oda kayıt defteri ve kapalı odalar | `lib/dronlar/kayit.ts` (oda kaydı), `lib/kernel/security/edge-guard.ts:314` yorumu, `:324-325` `frozen-410` | İyi | Kapalı odalar kenarda 410 |
| Deneme kötüye kullanımı | `lib/pricing/trial-copy.ts:78` ve `:90`: "her kimlikte bir deneme hakkı" / "vergi kimliği başına bir kez" | Doğrulanmadı | Kuralın kodda (VKN/TCKN tekilliği) nasıl uygulandığı bu denetimde izlenmedi |

### 1.4 CRO önerileri (5)

**CRO-1: Hero'yu "kim, ne, ne kadar" üçlüsüne çevir.** H1 örneği: "KOBİ'ler ve e-ticaret satıcıları için: ürün metni ve teklifi dakikalar içinde hazırla." Altına tek satır: "Kayıt yok · İlk üretim ücretsiz · Ödeme PayTR'de". A/B testiyle ölç. Kanıt: P1-08.

**CRO-2: Değeri önce ver, kaydı sonra iste.** Misafir üretiminden sonra "Çıktını kaydet ve paylaş" teklifi sun. Mevcut `claim-order` ve `claim/[token]` altyapısı bu akışı destekliyor. Kayıt sürtünmesi değerden sonraya kaysın.

**CRO-3: Fiyat sayfasında tek ödeme ve yenileme özeti ve tek onay kutusu.** "İlk ödeme: 1 TL doğrulama. 30 gün sonra: X TL / ay, [tarih] tarihinde otomatik yenilenir." Bu, P0-03 düzeltmesiyle birlikte hem hukuki riski azaltır hem iade ve chargeback'i düşürür. Güven dönüşümü artırır.

**CRO-4: Mobilde yapışkan CTA ve akışa alınmış alt bilgi.** Sabit alt bilgiyi kaldır (P1-04). Mobilde birincil CTA'yı alt kenara yapıştır. "Ücretsiz Hemen Dene" çağrısının görünürlüğü artar.

**CRO-5: Doğrulanabilir sayaçlar ve sürtünme azaltma.** P0-02 düzeltildikten sonra "son 30 günde N belge üretildi" gibi tanımı net sayaçlar kullan. Sayaç anlamlı olmalı. 1 TL doğrulama sürtünmesi için sağlayıcı destekli 0 TL ön provizyon değerlendirilmeli.

### 1.5 Segmentasyon

Ürün birden fazla kitleye hizmet ediyor: KOBİ ve e-ticaret satıcıları (Tezgâh, e-ticaret), hibe arayan KOBİ'ler (YetkinHibe), profesyoneller (YetkinCV), işverenler (kurumsal) ve veliler (Junior). Ana sayfa tek bir mesaj veriyor. Her kitle için ayrı giriş mesajı ve gerekirse ayrı açılış sayfası dönüşümü artırabilir. Mevcut yollar (`/kurumsal`, `/junior`, `/hibe`, `/e-ticaret`) bu ayrımı zaten taşıyor.

---

## 2. Modüller Arası Ahenk, Senkronizasyon ve "Taş Yerinde Ağırdır" Analizi

### 2.1 Bütünlük ve akış

| Modül çifti | Durum | Kanıt |
|---|---|---|
| Tezgâh üretimi ↔ kota ↔ ödeme | Senkron | `lib/tezgah/quota.ts` atomik. Ödeme ve üretim API'lerinde idempotency anahtarı kullanılıyor (ör. `app/api/tezgah/checkout/route.ts`) |
| Ödeme ↔ kredi ve cüzdan | Senkron (sunucu tarafı) | Tek yazım yolu: webhook. Tarayıcı tarafı analitik ile senkron değil (P0-01) |
| Ödeme ↔ abonelik ↔ lisans | Kısmi | Yenileme onayı eksik (P0-03). Lisans cron'u (`license-gap`) var |
| Kanıt şeridi ↔ veritabanı anlamı | Senkron değil | P0-02 |
| Dashboard ↔ pulse ↔ aktivasyon kartı | Senkron | SSR ile `initialPulse` (`components/dashboard/dashboard-pulse-provider.tsx:17-29`), `app/dashboard/page.tsx:25-47` |
| Junior SEO ↔ robots ↔ noindex | Çelişkili | P1-03 |
| Hukuki ve fiyat metinleri ↔ onay şeması | Kısmi | `lib/pricing/trial-copy.ts` tek kaynak, ancak onay şeması yenilemeyi kapsamıyor (P0-03) |
| Üst menü ↔ kapalı odalar | Senkron | `components/public/public-top-bar.tsx:24-30`: Akademi ve Freelancer yok |

### 2.2 Yerinde durmayan, eksik ve fazla öğeler

| Öğe | Konum | Tür | Not |
|---|---|---|---|
| "Oturum yok" durum etiketi | `lib/copy/sen-voice/cuzdan.ts:9` | Yanlış durum | P1-05 |
| Örnek düzen tablo | `app/(kernel)/cuzdan/page.tsx:108-110` | Sahte görünüm | P1-05 |
| "Yakında" etiketli dersler | `app/junior/checkout/page.tsx:36`, `:96` | Yarım ürün izlenimi | P2-09 |
| Ölü widget | `components/dashboard/freelancer-pulse-widget.tsx` | Fazla kod | P2-10 |
| Yönlendirilmiş ölü sayfalar | `app/(public)/p/*`, `app/verify/*` | Fazla rota | P2-10 |
| Kapalı oda bileşenleri | `components/freelancer/*` | Kapalı (410) | Temizlik adayı |
| Sözlük dışı sabit metin | `app/(public)/page.tsx:78` | Yerinde değil | P2-08 |
| Kanıt şeridi | `lib/pricing/home-social-proof.ts` | Yanlış değer | P0-02 |

Kapalı odalar (`/academy`, `/freelancer`) kenarda 410 döner (`ANAYASA.md:76`; `lib/kernel/security/edge-guard.ts:324-325`), ama sayfa dosyaları hâlâ kodda duruyor (`app/freelancer/*`). Bu bir güvenlik sorunu değil; kod tabanını büyütüyor.

### 2.3 Stub ve mock taraması

| Kalıp | Sonuç |
|---|---|
| `TODO`, `FIXME` (kaynak kod) | 0 |
| `mock`, `stub`, `dummy`, `fixture` (`app/`, `components/`) | 0. Tek eşleşme bir yorum: `app/api/(kernel)/wallet/top-up/route.ts:417` |
| `any`, `as any` | 0 |
| `@ts-ignore`, `@ts-expect-error` | 0 |
| `console.log` | 3 yer: `components/auth/google-continue-button.tsx:23` ve `components/auth/login-form.tsx:31` (ortam korumalı debug yardımcıları, `NODE_ENV !== "production"`) ve `lib/kernel/observability/log.ts:80` (yapılandırılmış logger). `app/` içinde yok |
| `eslint-disable` | 13 satır, 11 dosya (P2-04, P2-05, P1-02) |
| `dangerouslySetInnerHTML` | 4 dosya, hepsi sabit veya üretilmiş girdi: `components/commerce/shipping-label-sheet.tsx:50` (barkod SVG), `components/legal/obfuscated-email.tsx:17` (sabit `&#64;`), `components/seo/json-ld.tsx:8` (`serializeJsonLd`, aşağıya bkz.), `components/academy/certificate-verify-qr.tsx:17` (QR, hash'ten üretiliyor) |

---

## 3. Hata, Kusur ve Kırılma Noktası Taraması

### 3.1 Derleme ve statik analiz

- **`tsc --noEmit` (proje `tsconfig.json`):** 0 hata. Çıktı geçici dosyaya yazıldı, depo değişmedi.
- **`eslint .` (proje yapılandırması):** 1 hata, 0 uyarı (P1-02). `archived/` ve `yetkin_muze/` ignore listesinde (`eslint.config.mjs:285`, `:289`).
- `npm run build` ve `npm test` çalıştırılmadı (bkz. Kapsam).

### 3.2 Hata sınırları ve yükleme durumları

- `error.tsx` 11 adet, `global-error.tsx` 1, `not-found.tsx` 2. Hata yönetimi katmanı mevcut.
- `loading.tsx` 11 adet, 67 `page.tsx` dosyasına karşı. Uzun işlemler (ödeme dönüşü, tezgâh üretimi) için yükleme durumu gözden geçirilmeli.
- Dashboard veri yükleyicileri içeride hata yakalıyor (`app/dashboard/load-command.ts:36-47`, `lib/yetkinhibe/os-load.ts:329-334`, `lib/kernel/identity/load.ts:32-68`). Kısmi arıza tüm sayfayı düşürmüyor.
- Kanıt şeridi veri yoksa veya hata varsa tamamen gizleniyor (`lib/pricing/home-social-proof.ts:110-130`). Yanlış boş durum yok.
- Boş durum sorunu: cüzdan (P1-05).

### 3.3 Kırık akış, buton ve bağlantı

- `app/(public)/rehber/page.tsx:135`: düz `<a>` (lint hatası, P1-02). Çalışır, ama tam sayfa yenilemesi yapar.
- `/legal/mesafeli-satis`: geçerli slug (`lib/copy/legal-launch.ts:341`). Kırık değil. Onay kutusundaki `#on-bilgilendirme` ve `#dijital-ifa-istisnasi` çıpaları da tanımlı (`lib/copy/legal-launch.ts:346`, `:367`).
- Kapalı oda bağlantıları (`/freelancer`, `/freelancer/new`) yalnızca kapalı veya ölü bileşenlerde. Canlı yolda kırık bağlantı bulunmadı.
- Yönlendirmeler (`next.config.ts`): `/giris` → `/login` (`app/(auth)/login/page.tsx` mevcut), `/kayit` → `/register` (`app/(auth)/register/page.tsx` mevcut), `/uzmanlar` → `/career/vitrin`. Hedef sayfalar tek tek doğrulanmadı; yalnızca iki hedef doğrulandı.

### 3.4 API ile frontend arasındaki tip ve veri uyumu

- Dashboard pulse verisi `parseRailClientJson` ile çalışma zamanında doğrulanıyor (`components/dashboard/dashboard-pulse-provider.tsx:33-35`). İyi bir uygulama.
- Kasa dönüşü parametreleri `string | string[]` olarak normalize ediliyor (`app/(public)/kasa/donus/page.tsx:19-20`). Ancak `sonuc` değerinin sözleşmesi tanımlı değil (P0-01).
- 109 `as Route` dönüşümü (P2-01): tip uyumsuzlukları derleyici dışına çıkıyor.

### 3.5 Çalışma zamanı patlama potansiyeli

- 379 sessiz `catch` (P1-12).
- Misafir cihaz çerezi yazımı `try/catch` ile korunuyor; çerez yazılamazsa istek taze kimlikle devam ediyor (`lib/tezgah/guest-device.ts:74-90`). İyi.
- Kasa dönüşündeki 3 saniyelik yönlendirme zamanlayıcısı bileşen kaldırılınca temizleniyor (`components/kernel/kasa-return-panel.tsx:143-146`). İyi.

---

## 4. Dil, Üslup ve Marka Tutarlılığı

### 4.1 Genel bulgular

- **Sen / siz:** B2C kopyada "sen" tutarlı. `app/` içinde "siz" kelimesi yok. B2B istisnası bilinçli: `components/kurumsal/screening-cockpit.tsx` (P2-19). Geçiş yorumu: `lib/copy/sen-voice/public.ts:37`.
- **İngilizce UI kalıntısı:** `app/` ve `components/` içinde "Something went wrong", "Try again", "Loading...", "Go back", "Read more", "Sign in", "Log in", "Click here" ifadeleri bulunmadı. Kod adlarındaki İngilizce (`Forbidden` bileşeni, `parseYetkinCvSubmit`) UI metni değildir.
- **ASCII Türkçe kalıntısı:** UI kopyasında yok. Yalnızca URL yollarında ve kimliklerde var: `lib/copy/seo.ts:320` (`/sifre-yenile`), `lib/copy/seo.ts:347` (`/academy/*/cikis-paketi`), `lib/copy/legal-launch.ts:284` (`odeme-cerez` kimliği).
- **Yazım tutarlılığı:** `lib/copy` içinde düz "Tezgah" yazımı geçmiyor; "Tezgâh" tutarlı.
- **Ürün sözlüğü:** "mühür" satış metninde P1-07 (`URUN_VITRINI.md:44`). Kapalı Akademi metinlerinde P2-18.
- **Dürüst dil (olumlu):** "Resmî onay değildir" (`components/hibe/grant-eligibility-widget.tsx:103`, `:255`), "Rakamlar canlı kullanımdan gelir" (`components/public/home-social-proof-strip.tsx:45-47`).

### 4.2 Dosya bazlı liste

| Dosya ve satır | Mevcut metin | Sorun | Öneri |
|---|---|---|---|
| `lib/copy/sen-voice/public.ts:62` | "her belge bağla doğrulanır" | Yazım hatası | "her belge bağlantıyla doğrulanır" |
| `lib/copy/sen-voice/public.ts:61` | "Kart bilgin bizde tutulmaz" | Yenileme belirteci gizli | "Kart numaran bizde saklanmaz; ödemeler PayTR'de işlenir." |
| `lib/copy/sen-voice/public.ts:65` | "Yedi araç, bugün teslim" | Belirsiz | "Yedi araç, bugün kullanıma hazır" |
| `app/(public)/page.tsx:78` | "Nasıl Çalışır? (Süreç Şeması)" | Jargon, sözlük dışı | "Nasıl çalışır?" (sözlük dosyasına taşınsın) |
| `lib/tezgah/catalog.ts:876` | "Bu Yetkinliği YetkinCV ile Mühürle →" | Yasaklı kelime (`URUN_VITRINI.md:44`) | "YetkinCV ile doğrula →" |
| `lib/tezgah/catalog.ts:588` | "Ölçek, tolerans, desi." | "desi" yanlış bağlam | "Ölçek, tolerans ve ölçü notları." |
| `lib/copy/sen-voice/cuzdan.ts:9` | "Oturum yok" (oturum açıkken) | Yanlış durum | "Bakiye şu an gösterilemiyor" |
| `lib/copy/sen-voice/cuzdan.ts:52` | "Liste henüz yüklenemedi — örnek düzen" | Sahte görünüm | "Hareket listesi şu an yüklenemedi. Sayfayı yenile." |
| `app/(public)/kasa/donus/page.tsx:30` | "Ödeme" (başlık) | Durum belirsiz | Doğrulanmış duruma göre "Ödemen işleniyor" veya "Ödeme tamamlandı" |
| `lib/copy/seo.ts:96-97` | 165 karakterlik meta açıklama | Sınırı aşıyor | 129 karakterlik öneri (P2-06) |
| `app/junior/checkout/page.tsx:36`, `:96` | "Yakında" | Yarım ürün izlenimi | "Paket dışında, yakında açılacak" |
| `lib/copy/sen-voice/academy.ts:15` | "Dersler ücretsiz · Baraj 70 · SHA-256 rozet" | Yasaklı kelime (kapalı yüzey) | "Dersler ücretsiz · Geçme notu 70 · Doğrulanabilir rozet" |
| `lib/copy/sen-voice/academy.ts:41` | "Resmî Sınav Hakkı & SHA-256 Rozet Mührü" | Yasaklı kelime (kapalı yüzey) | "Resmî sınav hakkı ve doğrulanabilir rozet" |

### 4.3 Hedef kitle uyumu

- **B2C (sen):** Dil sıcak ve doğrudan. Güven cümleleri var. P1-06 teknik doğruluk açısından düzeltilmeli.
- **Veli (Junior):** Veliye yönelik dil ayrı bir ton gerektirir. Junior arayüzünün çocuk diline uygunluğu bu denetimde ayrıntılı incelenmedi.
- **Hukuki metinler:** Sürüm tanımlı (`CHECKOUT_LEGAL_CONSENT_VERSION = "2026-09-08"`, `lib/kernel/legal/checkout-consent.ts:8`). Metinlerin hukuki uygunluğu hukuk ekibinin işi.

---

## 5. Teknik Hız ve Performans

| Konu | Kanıt | Etki | Öneri |
|---|---|---|---|
| Dinamik kök render | `app/layout.tsx:75-85` (`connection()`, `cookies()`) | TTFB yükselir. HTML CDN'de önbelleklenmez | P1-01: nonce CSP'nin zorunlu olup olmadığını değerlendir |
| Ana sayfada her istekte 3 sayım | `lib/pricing/home-social-proof.ts:116-119`, `app/(public)/page.tsx:46` | TTFB ve veritabanı yükü | 5–15 dk önbellek, `Suspense` |
| Dashboard veri çekimi | `app/dashboard/page.tsx:25-47` (`Promise.all`), `dashboard-pulse-provider.tsx:17-29` | Tek veri çekimi, istemci tarafında ikinci fetch yok | Olumlu, değişiklik gerekmez |
| Bağımlılık hafifliği | `package.json`: 18 çalışma zamanı paketi; grafik, PDF veya editör kütüphanesi yok | Olumlu | P2-22: kullanılmayan `@digabi/noto-sans` kaldırılsın |
| İstemci bileşenleri | 185 `"use client"` modülü (`app`, `components`, `lib`) | Paket boyutu ölçülmedi | `next build` çıktısındaki route tablosu ve analiz |
| Görseller | 6 bileşen ham `<img>` kullanıyor; `next/image` yalnızca `components/academy/course-cover-image.tsx:1` içinde | LCP ve CLS riski (boyut ve tembel yükleme) | `next/image` ve sabit `width`/`height` |
| Görsel formatları | `next.config.ts:89`: AVIF ve WebP | Olumlu | Değişiklik gerekmez |
| Yazı tipleri | `next/font` hiçbir yerde kullanılmıyor (P2-23) | Yazı tipi yükleme optimizasyonu yok | `next/font` ile tek kaynak |
| Sabit alt bilgi | `components/legal/legal-site-footer.tsx:18` | Mobilde dokunma ve düzen sorunu (P1-04) | Akışa al |
| Sitemap dinamik | `app/sitemap.ts:80` (`force-dynamic`) | Her tarama veritabanı sorgusu | Kısa süreli önbellek |
| Lazy veri çekimi | `components/hibe/grant-eligibility-widget.tsx:59`: veri yalnızca kullanıcı eylemiyle çekiliyor | Olumlu | Değişiklik gerekmez |
| Sıkıştırma ve güvenlik başlıkları | `next.config.ts:49` (`compress`), `:50` (`poweredByHeader: false`), `:256` (HSTS) | Olumlu | |
| Bölge | `vercel.json:3`: `fra1` | Türkiye'ye yakın, olumlu | |
| Cron yükü | `vercel.json:4-11`: `paytr-reconcile` 03:00, `license-gap` 03:15 | Gece işleri ayrıştırılmış | |

**Ölçüm önerisi:** Lighthouse CI ile `/`, `/fiyatlandirma` ve `/tezgah` sayfaları. Web Vitals olaylarının GA4'e gönderilmesi (mevcut GA4 altyapısı var).

---

## 6. SEO ve Pazarlama Hazırlık Durumu

| Madde | Durum | Kanıt | Not |
|---|---|---|---|
| `title` | Var | `lib/copy/seo.ts:18` (`TITLE_TEMPLATE = \`%s · ${YETKIN_BRAND}\``) | |
| `description` | Kısmi | Ana sayfa 165 karakter (`lib/copy/seo.ts:96-97`) | P2-06 |
| Canonical | Var | `lib/copy/seo.ts:472` (`alternates.canonical`) | |
| `metadataBase` | Var | `app/layout.tsx:27` | |
| `<html lang>` | Var | `app/layout.tsx:87`: `lang="tr"` | |
| OG yerel ayarı ve boyutu | Var | `lib/copy/seo.ts:42` (`tr_TR`), `:47` (1200×630) | |
| OG görseli | Var | `app/opengraph-image.tsx`, `app/junior/opengraph-image.tsx`, `app/(public)/vize/[id]/opengraph-image.tsx` | |
| Twitter kartı | Var | `app/twitter-image.tsx`, `app/junior/twitter-image.tsx`, `app/(public)/vize/[id]/twitter-image.tsx` | |
| `robots.txt` | Var, çelişkili | `app/robots.ts`; `lib/copy/seo.ts:324-346` (`ROBOTS_DISALLOW_PATHS`). Junior çelişkisi (P1-03) | |
| `sitemap.xml` | Var | `app/sitemap.ts`: statik sayfalar, sözlük, rehber ve mağaza vitrinleri (`lib/copy/seo.ts` içindeki `sitemapRoutePolicy`'de `/magaza/`). Hata durumunda statik yedek (`:114-115`) | `force-dynamic` (P2) |
| JSON-LD | Var, güvenli | `lib/copy/json-ld.ts:53-55`: `serializeJsonLd` `<` karakterini `\u003c` olarak kaçırıyor (`</script>` kırılması engelleniyor). Ana sayfada SSS (`faqPageJsonLd`), fiyatlandırmada `productsJsonLd` (yalnızca canlı tutarı olan satırlar, `app/(public)/fiyatlandirma/page.tsx:259`) ve `breadcrumbListJsonLd` | |
| H1 | Var, tekil | `app/(public)/page.tsx:60`, `app/(public)/fiyatlandirma/page.tsx:314` | |
| H2 ve H3 hiyerarşisi | Var | Ana sayfa H2: `page.tsx:94, 131, 163, 193`. H3: `:107, 141, 173, 204` | |
| `alt` metinleri | Kısmi | 2 örnek doğrulandı: `components/commerce/shipping-label-sheet.tsx:38` dekoratif `alt=""`; `components/legal/secure-payment-marks.tsx:58` sabit `PAYTR_MARK_ALT`. Kalan ham `<img>` bileşenleri (P2-05) tek tek denetlenmedi | Kalan 4 bileşen kontrol edilsin |
| Hreflang | Gerekmez | Yalnızca Türkçe | |
| `llms.txt` | Var | `app/llms.txt/route.ts:42`: ürün durumu "Açık" veya "Hazırlanıyor" olarak dürüstçe işaretleniyor | |
| 404 | Var | `not-found.tsx` (2 adet) | |
| PWA ikonları | Kısmi | `app/manifest.ts:36-45`: 192 ve 512 PNG yok (P2-07) | |
| Çekirdek Web Vitals | Riskli | Dinamik kök ve sayımlar (P1-01) | |
| Özel yolların indekslenmesi | Büyük ölçüde doğru | `ROBOTS_DISALLOW_PATHS` (`lib/copy/seo.ts:324-346`) `/api/`, `/junior` ve `/junior/checkout` dahil | Junior çelişkisi (P1-03) |

**Pazarlama kampanyası için eksikler:**

1. Ana sayfa açıklamasının kısaltılması (P2-06).
2. Junior kararı (P1-03). Kampanya kitlesi veliyse öncelikli.
3. Canlı Web Vitals ölçümü olmadan kampanya başlatmak riskli (P1-01).

---

## Güçlü Yanlar (korunmalı)

- **Ödeme güvenliği:** Ödeme bildirimi HMAC ile doğrulanıyor ve sabit zamanlı karşılaştırma kullanılıyor (`lib/kernel/payments/paytr/webhook.ts`). Kredi yalnızca bildirimden yazılıyor (`callback-guard.ts:3-4`). Anomali sonucu ayrı bir dal olarak işleniyor (`route.ts:223-225`). IP izin listesi isteğe bağlı olarak uygulanıyor (`route.ts:143-145`).
- **Atomik kota:** `$transaction` ve koşullu `updateMany` (`lib/tezgah/quota.ts:225-262`). İade yalnızca pozitif kullanımda (`:292-296`).
- **Dürüst yüzey ilkesi:** Kanıt şeridinde eşik (`HOME_PROOF_MIN_COUNT`) ve veri yoksa gizleme. Cüzdanda kart tahsilatı kapalıyken dürüst açıklama (`lib/copy/sen-voice/cuzdan.ts:21`). Grant widget'ta "Resmî onay değildir".
- **Deneme metinleri:** Tek kaynak (`lib/pricing/trial-copy.ts`). Doğrulama bedelinin bakiye olmadığı ve iade taahhüdü olmadığı açıkça yazılmış (`:78`, `:90`).
- **Kapalı odalar:** Kenarda `frozen-410` (`lib/kernel/security/edge-guard.ts:324-325`). Üst menüde kapalı oda bağlantısı yok (`components/public/public-top-bar.tsx:24-30`).
- **Yönetici yetkisi:** `requireSuperAdmin` ve `ForbiddenError` (`app/api/(kernel)/admin/ops/grant/route.ts:15`, `:22`).
- **SSRF koruması:** Tetkik modülünde hedef doğrulama ve sabitlenmiş bağlantı (`lib/tezgah/tetkik/guard.ts`, `lib/tezgah/tetkik/pinned-dispatcher.ts`, `lib/tezgah/tetkik/fetch-html.ts`).
- **JSON-LD güvenliği:** `serializeJsonLd` `<` karakterini kaçırıyor (`lib/copy/json-ld.ts:53-55`). `dangerouslySetInnerHTML` kullanımının XSS yüzeyi kapatılmış.
- **Dashboard dayanıklılığı:** Sunucu tarafında paralel veri çekimi ve hata yakalama. İstemci tarafında ikinci fetch yok.
- **Test kapsamı:** 475 test dosyası, üç Vitest konfigürasyonu (genel, frozen, pg) ve Playwright. Kaynak-metin testleri yaygın (P2-17).
- **Kod hijyeni:** `TODO`/`FIXME` yok. `any` ve `@ts-ignore` yok. Üretim `console.log` çağrıları ortam korumalı veya yapılandırılmış logger içinde.
- **Hata sınırları:** 11 `error.tsx`, `global-error.tsx`, 2 `not-found.tsx`.
- **SEO altyapısı:** Metadata yardımcıları, canonical, `lang`, OG ve Twitter görselleri, sitemap yedeği, `llms.txt`, JSON-LD.
- **Ağ ve başlıklar:** HSTS, `poweredByHeader: false`, sıkıştırma, AVIF/WebP, Frankfurt bölgesi.
- **Dil tutarlılığı:** "Sen" B2C'de tutarlı. İngilizce UI kalıntısı yok. ASCII Türkçe UI kalıntısı yok.

---

## Kapsam, Yöntem ve Sınırlar

**Çalıştırılan komutlar (salt okunur):**

- `tsc --noEmit` (proje `tsconfig.json`): 0 hata.
- `eslint .` (proje yapılandırması): 1 hata, 0 uyarı (P1-02).
- Çıktılar işletim sistemi geçici klasörüne yazıldı. Depoya yazılan dosya yok.

**Çalıştırılmayan (bilinçli kararlar):**

- `npm test` (Vitest): 475 test dosyası sayıldı, çalıştırılmadı.
- `npm run build`: `prisma generate` üretilen dosyaları yeniden yazıyor. Bu denetimde kaçınıldı.
- `npm run verify:rls-status -- --live`: canlı veritabanına bağlanır. Staging'de çalıştırılması önerilir (P1-10).
- Lighthouse ve gerçek kullanıcı Web Vitals ölçümü: canlı URL gerektirir.
- Bundle analizi: build çıktısı gerektirir.

**Tarama yöntemi:**

- Kalıp taraması: `app`, `components`, `lib` altında 1 888 TS ve TSX dosyası. Kalıplar: `TODO`, `mock`, `any`, `ts-ignore`, `console`, `dangerouslySetInnerHTML`, `img`, `suppressHydrationWarning`, `eslint-disable`, `catch`, "siz", ASCII Türkçe, İngilizce UI metni, `next/font`.
- Satır okuması: ödeme, kota, kayıt, fiyatlandırma, kanıt şeridi, dashboard, cüzdan, kasa dönüşü, SEO metadata, sitemap ve robots, yönlendirmeler, kenar koruma.
- Tüm 1 888 dosya tek tek okunmadı. Kapsam, kritik ticari ve güvenlik yollarına odaklandı.

**Dışlanan yollar (`.cursorrules` §1):** `node_modules`, `.env*`, `public/media`, `archived`, `yetkin_muze`, `.git`, `.next`, `supabase/.temp`. Önceki bir RLS sayımında `supabase/.temp` yanlışlıkla taranmıştı; bu çıktı rapora alınmadı.

**Hukuki yorumlar:** P0-03, P0-04 ve P1-11 teknik tespittir. Hukuki görüş yerine geçmez.

**Doğrulanamayanlar:**

- P1-10: RLS kapsamının kesin tablo listesi ve Prisma ile Supabase migrasyon sırası.
- P1-11: Ses verisinin saklama süresi ve üçüncü taraf işleyici zinciri.
- P2-15: Build zincirinin CI'daki gerçek davranışı (`verify:junior-audio-cdn` ağ erişimi).
- Deneme kötüye kullanımına karşı VKN/TCKN tekilliğinin kodda uygulanışı (P1-09 ve Ticari tablo).
- P2-18: Kapalı Akademi metinlerinin canlı bir yüzeyde basılmadığının tam kanıtı.
- Yönlendirme hedeflerinin çoğu (`/uzmanlar`, `/academy` ve diğerleri) tek tek doğrulanmadı; yalnızca `/login` ve `/register` hedefleri doğrulandı.

**Önceki okuma turundan gelen, bu son turda satır düzeyinde yeniden okunmayan kanıtlar:** HMAC ve sabit zamanlı karşılaştırma (`lib/kernel/payments/paytr/webhook.ts`), kota işlemi (`lib/tezgah/quota.ts` transaction ayrıntısı), tetkik SSRF katmanının davranışı, dashboard yükleyicilerinin hata yakalaması ve Junior ses akışının ayrıntıları. Bu kanıtlar dosya düzeyinde doğrulanmıştır ancak satır aralıkları yeniden okunmadı.

---

## Değişiklik Beyanı

Bu denetim sırasında hiçbir kaynak dosyası değiştirilmedi, silinmedi veya taşınmadı. Oluşturulan tek dosya `docs/TESPIT_RAPORU.md`'dir.
