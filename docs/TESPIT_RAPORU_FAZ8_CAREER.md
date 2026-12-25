# TESPİT RAPORU — FAZ 8: `/career` + `/career/vitrin` Modülü

> **Kapsam:** `app/career/**`, `app/(public)/career/**`, `app/(public)/vize/**`, `app/(public)/ilan/**`, `components/career/**`, `lib/career/**`, `lib/sales/kurumsal-*`, `app/api/career/**`, `app/api/kurumsal/**`, ilgili Prisma şemaları ve ödeme/idempotency çekirdeği.
> **Yöntem:** READ-ONLY statik kod analizi. Hiçbir kaynak kod değiştirilmedi, tarayıcı kullanılmadı.
> **Tarih:** Faz 8 denetim oturumu.

---

## 1. Modül Sağlık Özeti

**Skor: 71 / 100**

Kariyer modülü, kod tabanındaki en disiplinli yüzeylerden biri: zod validasyonu her API rotasında mevcut, sahiplik kapıları (IDOR) sistematik olarak kapalı, HMAC mühür doğrulaması fail-closed çalışıyor, HTTP idempotency gerçek response-replay yapıyor, CSV export formül-enjeksiyonuna karşı zırhlı ve KVKK silme akışı büyük ölçüde düşünülmüş.

Skoru düşüren şey teknoloji değil, **ürün tutarlılığı**: ücretli YetkinCV yayınının değer önerisi, ücretsiz ve otomatik üretilen kamu kanıt kartı tarafından büyük ölçüde boşaltılıyor; kurumsal eleme sınavları sınırsız denemeyle soru bankasını hasat edilebilir kılıyor; ödeme akışı belirli bir sertifikaya bağlanmadığı için çift tahsilat yarışı açık; serbest sınavın varsayılan rolü (`corporate`) ise hiçbir kamu yüzeyinde görünmediği için kullanıcıya "kaybolan sınav" deneyimi yaşatıyor.

### En kritik 5 bulgu

| # | Bulgu | Öncelik |
|---|---|---|
| 1 | Ücretli yayın değeri, herkes için ücretsiz üretilen `/vize/[stampId]` kamu kanıt kartıyla boşaltılıyor; kurumsal eleme mühürleri bile genel kamu rozeti basıyor | **P1** |
| 2 | Kurumsal eleme sınavlarında deneme hakkı sınırı yok — aday aynı 12 soruluk statik bankayı tekrar tekrar açıp soru hasadı yapabilir | **P1** |
| 3 | Yayın satın alımı belirli bir sertifikaya bağlanmıyor; farklı Idempotency-Key ile paralel istekler çift PayTR tahsilatı açabilir ve ikinci ödeme "yetim" kalır (iade kapalı) | **P1** |
| 4 | Serbest sınavın varsayılan rolü `corporate`; bu rol tüm kamu/yayın yüzeylerinden dışlandığı için kullanıcının kartı yenileme sonrası kayboluyor ve yayınlanamıyor | **P1** |
| 5 | KVKK silme akışı eksik: `candidateUserId`, `certificateCode` ve kariyer masası görevleri silinmiyor; iletişim taleplerinin isteyen tarafındaki kopyalar kalıyor | **P1** |

**P0 bulgu yoktur.** Hiçbir doğrudan kimlik doğrulamasız veri sızıntısı, uzaktan yetki yükseltme veya tek istekle ödeme bypass'ı tespit edilmedi.

---

## 2. Önceliklendirilmiş Sorun Listesi

### P1 — Gelir, sınav bütünlüğü veya KVKK açısından sistemik

| Kod | Bulgu | Başlık |
|---|---|---|
| P1-01 | Ücretsiz kamu kanıt kartı ücretli yayının değerini boşaltıyor; kurumsal mühürler genel rozete sızıyor | §3.2-a |
| P1-02 | Kurumsal elemek sınavında sınırsız deneme + 12 soruluk statik banka = soru hasadı | §3.2-b |
| P1-03 | Ödeme sertifikaya bağlı değil; paralel istekle çift tahsilat yarışı | §3.2-c |
| P1-04 | Varsayılan `corporate` rolü kamu yüzeylerinde görünmez ve yayınlanamaz | §3.1-a |
| P1-05 | KVKK silme akışında kalan kişisel veri bağlantıları | §3.3-a |

### P2 — Ölçek, performans veya ikincil güvenlik

| Kod | Bulgu | Başlık |
|---|---|---|
| P2-01 | SSR okuma yollarında senkron yazı (proof healing) + per-proof N+1 yeniden okuma | §3.4-a |
| P2-02 | Yetenek dizini 200 kayıt tavanı + bellek-içi filtre/sayfalama + çift dizin sorgusu | §3.4-b |
| P2-03 | Kurumsal kokpit sıralaması ve CSV export tüm başvuruları belleğe alıyor; `persistBands` O(n²) | §3.4-c |
| P2-04 | İletişim talebinde isteyen e-postası oturumla bağlanmıyor; `/api/career/interview` bu e-postayı geri sızdırıyor | §3.3-b |
| P2-05 | Kurumsal ilan açma idempotency'siz — çift tık iki kota tüketir | §3.2-d |
| P2-06 | İşveren, adayın serbest YetkinCV puanını başvuru paketinde görür ama aday başvuru formunda bundan haberdar edilmiyor | §3.3-c |

### P3 — UX, kopya ve operasyon notları

| Kod | Bulgu | Başlık |
|---|---|---|
| P3-01 | `/career/vitrin` B2B dönüşüm kapısı yok — kurumsal paket satın alma akışına bağlantısız | §3.1-b |
| P3-02 | Rate-limit store üretimde paylaşımsızsa süreç-içi belleğe düşer (çok örnekli deploy'da limit örnek sayısıyla çarpılır) | §3.4-d |
| P3-03 | Oturumsuz kullanıcıya sınav CTA'sı `/login`, ödeme CTA'sı `/register` — tutarsız giriş duvarı kopyası | §3.1-c |
| P3-04 | Sayfa düzeyi soru bankası 5 dikey × 12 soru; cevap anahtarı istemciye gitmese de banka açık kaynak repoda duruyor | §3.2-b notu |

---

## 3. Detaylı Bulgular

### 3.1 `/career`, `/career/vitrin` Giriş, UX ve Dönüşüm Akışı

#### a) P1-04 — Varsayılan sınav rolü `corporate`: kaybolan kart ve ödenemeyen yayın

**Kanıt zinciri:**

1. Serbest sınav istemcisi varsayılan rolü `corporate` açar — `components/career/yetkincv-station.tsx:53` `useState<YetkinCvRoleId>("corporate")`. Rol listesinde de ilk sıradadır — `lib/career/yetkincv-options.ts:3-7`.

2. Ama `corporate` rolü **tüm kamu/yayın yüzeylerinden kasıtlı olarak dışlanmıştır** — `lib/career/yetkincv.ts:31-38`:
   ```ts
   // Kurumsal başvuru sınavı `corporate` mührü basar; serbest listeye girmediği için kamu/yayın yüzeylerine sızamaz.
   export const YETKINCV_PUBLIC_ROLE_KEYS = YETKINCV_ROLES.map((row) => row.id).filter(
     (id) => id !== "corporate",
   )
   ```

3. `/career` sayfası son kartı yalnız public roller arasından okur — `lib/career/yetkincv-store.ts:406-415` (`where: { userId, roleKey: { in: YETKINCV_PUBLIC_ROLE_KEYS } }`).

4. Yayın satın alma ve fulfillment da aynı filtreyle çalışır — `lib/career/yetkincv-publication.ts:89` ve `:161`.

**Etki:** Sınavı `corporate` rolüyle (varsayılan!) geçen kullanıcı submit yanıtında kartını görür, ama `router.refresh()` sonrası kart tamamen kaybolur. Yayın satın alma CTA'sı görünse bile API `no_seal` ile reddeder. Kullanıcı deneme hakkını yakmış, puanını almış ve ürün ona hiçbir şey sunmamış olur. Bu, tek yanlış varsayılanla üretilen sistemik bir dönüşüm kaybıdır.

**Tedavi:** Serbest sınav rol seçiminden `corporate` çıkarılmalı (ya da varsayılan `specialist` yapılmalı); kurumsal eleme için ayrı bir `corporate_screening` roleKey'i kullanılmalı. Ayrıntı §4.

#### b) P3-01 — `/career/vitrin` B2B dönüşüm kapısından yoksun

**Kanıt:** `app/(public)/career/vitrin/page.tsx:101-105` — hero metni yalnız "Sınavı geçen yeteneklerin doğrulanmış profilleri. İletişim doğrudan kart sahibiyle." der. Sayfadaki tek CTA'lar aday odaklıdır: boş durumda "sınava gir" (`:167-170`) ve "açık ilanları incele" (`:171-176`); kartlarda ise yalnız "Kamu kanıt kartı" linki (`:197-203`). `/kurumsal`, kurumsal paket, eleme ilanı açma veya teklif formuna **hiçbir bağlantı yoktur** (sayfa içinde `kurumsal` kelimesi geçmez).

**Etki:** Vitrin asıl müşterisine (işveren) ne satıldığını söylemez. Yetenek arayan bir kurumsal ziyaretçi ilk 5 saniyede fiyatı, eleme paketini veya ilan açma yolunu göremez; sayfa bir B2B satış yüzeyi değil salt dizin olarak çalışır. Boş dizin durumunda dahi kurumsal tarafa yönlendiren tek link yoktur.

#### c) P3-03 — Giriş duvarı kopyası tutarsız

**Kanıt:** Oturumsuz kullanıcıya sınav başlatma `/login?next=/career` (`components/career/yetkincv-station.tsx:226-228`), yayın satın alma ise `/register` üzerinden gösterilir. Aynı oturumsuz kullanıcı iki farklı giriş noktasına yönlendirilir; ücretsiz ürün için "giriş", ücretli ürün için "kayıt" kopukluğu küçük ama ölçülebilir bir huni sürtünmesidir.

#### d) Olumlu — Sayfa düzeyi güçlü yönler

- `/career` kişisel masa deneyimi zengin ve tutarlı: YetkinCvStation, MeritSealBand, davetler, CV editörü, KVKK paneli tek akışta (`app/career/page.tsx`).
- Vitrin k-anonimlik ve şehir doğrulaması uygular (`lib/career/talent-directory.ts`); displayName kamu kartında `publicDisplayName()` ile kısaltılır, userKey hiçbir çıkışta yoktur.
- İlan başvuru kapısında e-posta oturumdan okunur ve doğrulanmış e-posta zorunludur (`job-apply-gate.tsx`; `lib/sales/kurumsal-screening-load.ts:606` `parsed.value.candidateEmail !== sessionEmail` reddi).

---

### 3.2 B2B / Bireysel Entitlement, Ödeme ve Gelir Güvenliği

#### a) P1-01 — Ücretsiz kamu kanıt kartı, ücretli yayının değer önerisini boşaltıyor

**Kanıt zinciri:**

1. 70+ puan alan herkes için otomatik olarak genel bir "kariyer vizesi" damgası üretilir — `lib/career/yetkincv-store.ts` `issueYetkinCvBadge` (`score >= 70` koşulu, **rol filtresi yok**).

2. Bu damgalar proof kayıtlarına rol filtresiz yazılır — `lib/kernel/proof/prisma-read.ts` `listYetkinCvSealProofRows` (tüm roller dahil).

3. Her damga, tahmin edilemez id ile **kamuya açık bir kanıt kartı** alır — `lib/career/stamp-surface.ts:42-46` (`careerStampPublicHref` → `/vize/[id]`).

4. Kamu kartı başlığı, puanı içeren unvanı ("YetkinCV 82/100" formatında damga başlığı), hash'i, paylaşım çubuğunu ve QR'ı gösterir — `components/career/public-talent-board.tsx:35-51` (SealRow), `:94-96` (ProofShareBar), `lib/career/public-talent-load.ts:18-103` (oturum gerektirmez, açıkça "Oturum yok" yorumu).

5. Aynı anda ücretli yayın CTA'sı kullanıcıya "Tam doğrulanabilir kariyer kartı — işveren oturumsuz açar" vaadiyle 290 TL satar — `components/career/yetkincv-publication-cta.tsx` (~:106-113).

6. Üstelik kurumsal eleme sınavları da `corporate` roleKey ile mühür basar (`lib/sales/kurumsal-screening-load.ts:663-669` civarı `skillIds` geçişi) ve `issueYetkinCvBadge` rol ayırmadığı için **kurumsal iş başvurusu sınavını geçen aday bile hiç ödeme yapmadan genel kamu rozeti ve paylaşılabilir doğrulama linki alır**.

**Etki:** Ücretli ürünün geriye kalan farkı yalnızca detaylı kart görünümü, dizin listelenmesi ve iletişim kapısıdır. "İşveren oturumsuz doğrular" vaadi zaten ücretsizdir. Bu bir teknik zafiyet değil, **entitlement mimarisi çelişkisidir**: iki paralel kanıt sistemi (`/vize/[hash]` ücretli, `/vize/[stampId]` ücretsiz) aynı puanı kanıtlar ve ucuz olanı ötekinin satış argümanını geçersiz kılar. Gelir güvenliği açısından modülün en önemli bulgusudur.

**Tedavi:** Ya damga kamu kartı yayın satın alınana kadar gizlenmeli/paylaşımı kapatılmalı ya da ücretli ürün yeniden konumlandırılmalı (dizin + iletişim + detay); kurumsal eleme mühürleri genel rozete hiç girmemeli. §4'te sıralı öneri.

#### b) P1-02 — Kurumsal eleme sınavı: sınırsız deneme + statik 12 soruluk banka

**Kanıt zinciri:**

1. `startYetkinCvSitting` deneme bütçesini (30 günde 3 hak) yalnız `skillIds` **yoksa** uygular — `lib/career/yetkincv-store.ts` (~:153-160, önceki oturum kanıtı). Kurumsal eleme akışı `skillIds` geçtiği için bu kapı tamamen atlanır.

2. Kurumsal sınav başlatma her zaman `skillIds` ile çağırır — `lib/sales/kurumsal-screening-load.ts:663-669`.

3. Süresi dolmamış aktif oturum yeniden kullanılır, ama süresi dolan veya hiç gönderilmemiş oturumlar için yeni oturum açılması serbesttir; hiçbir per-(jobId, candidate) deneme sayacı yoktur. `(jobId, candidateUserId)` unique kısıtı yalnız **teslim edilmiş** sınavı tekleştirir (P2002), başlatma denemelerini değil.

4. Soru bankası dikey başına **yalnız 12 sorudur** (oturum 8 soru çeker — `YETKINCV_SESSION_SIZE = 8`, `lib/career/yetkincv.ts:55`); doğrulanmış sayım: ecommerce/grant/marketing/office/software dikeylerinin her biri 12 soru içerir (`lib/career/yetkincv-bank.ts`). Banka açık kaynak repoda durduğu için soruların kendisi de kamu malıdır; `correctIndex` istemciye gitmese bile soru metinleri ve şıklar herkese açıktır.

**Etki:** Motive bir aday aynı ilana defalarca sınav başlatarak 12 soruluk bankanın tamamını birkaç oturumda görebilir, cevapları dışarıda hazırlayıp son denemede yüksek puan alabilir. İşverenin satın aldığı "eleme güvenilirliği" bu haliyle zayıftır; üstelik işveren adayın kaç deneme yaptığını hiçbir yerde görmez. (Serbest sınav için 3-hak sınırı varken, paranın ödendiği kurumsal tarafta sınırın olmaması mimari bir tutarsızlıktır.)

**Olumlu not:** Teslim edilmiş sınav sunucuda sha256 + HMAC ile mühürlenir, `consumedAt` oturumu tek kullanımlık yapar ve `gradeAcademyExam` motor uyuşması zorlanır — **teslim sonrası** bütünlük sağlamdır. Risk, teslim öncesi sınırsız keşif aşamasındadır.

#### c) P1-03 — Yayın satın alımı sertifikaya bağlı değil; çift tahsilat yarışı

**Kanıt zinciri:**

1. İstemci `certificateHash`'i data-attribute olarak taşır ama ödeme isteği gövdesine **yazmaz** — `components/career/yetkincv-publication-cta.tsx` (~:25-38, 53-62, 96; POST body yalnız onay alanları).

2. Sunucu da hangi sertifikanın yayınlanacağını sorgulamaz; `POST /api/career/yetkincv/purchase` "en son public-role mührü" bulur ve `published` kontrolü yapar, sonra `placeSingleCatalogPurchase` çağırır — `app/api/career/yetkincv/purchase/route.ts` (~:47-89). **Bu kontrol ile sipariş yazımı tek transaction değildir, advisory lock yoktur.**

3. `merchantOid`, `sha256(prefix:moduleKey:unitKey:userId:idempotencyKey)`'den türer — `lib/kernel/payments/single-purchase.ts` (~:68-75). HTTP idempotency aynı anahtarla replay'i korur (olumlu, aşağıda), ama **farklı Idempotency-Key = farklı merchantOid = ayrı PayTR tahsilatı**.

4. `fulfillYetkinCvPublication` CLEARED sipariş geldiğinde o anki en son mührü bulur ve `publicationPaidMerchantOid ?? order.merchantOid` yazar — `lib/career/yetkincv-publication.ts` (~:155-200). İlk ödeme yayını açtıktan sonra CLEARED olan ikinci sipariş "already_published" döner; ledger DEBIT'i `clearing.ts` (~:172-185) hook'tan önce koşulsuz yazıldığı için **kullanıcı iki kez ödemiş, ikinci ödeme hiçbir şey satın almamış olur**.

5. İade kapısı kapalıdır: `prisma-wallet-card-refund.ts` içinde CAREER_PUBLICATION ürün bedeli aktif ürün olarak karta iade kapsamı dışındadır (önceki oturum kanıtı).

6. Karşı örnek: kurumsal ilan açma akışında `pg_advisory_xact_lock` ile kota yarışı kapatılmıştır (`lockKurumsalQuotaForOwner`, `lockKurumsalTaxNumber`, `lib/sales/kurumsal-screening-load.ts` ~:151-235). Aynı koruma yayın akışında yoktur.

**Etki senaryosu:** Kullanıcı ödeme sayfasında iki sekme açar veya ağ hatası sonrası yeni anahtarla tekrar dener → iki PayTR tahsilatı → ilki yayını açar, ikincisi "already_published" → iade mekanizması kapalı → destek yükü ve chargeback riski. Ayrıca ödeme belirli hash'e bağlı olmadığı için, kullanıcı ödeme ile fulfillment arasında yeni bir sınav geçerse **satın aldığı yayın yeni sertifikaya** uygulanır; eski kart yayınlanmaz.

**Tedavi:** purchase'a `certificateHash` zorunlu alanı, hash+user üzerinde kısmi unique/open-order kilidi, fulfillment'ın siparişe yazılmış hash'i kullanması. §4.

#### d) P2-05 — Kurumsal ilan açma idempotency'siz

**Kanıt:** `POST /api/kurumsal/ilanlar` route'u Idempotency-Key altyapısından geçmez (route dosyası ~:25-39; `withIdempotency` sarmalayıcısı yok). Advisory lock yarışı kapatır ama aynı kullanıcının çift tıklaması iki ayrı ilan kaydı ve iki kota tüketimi üretebilir. Paket başına sınırlı ilan hakkı satılan bir üründe bu doğrudan gelir/güven etkisidir.

#### e) Olumlu — Ödeme ve idempotency tarafında sağlam bulgular

- **HTTP idempotency gerçek response-replay yapıyor:** `lib/kernel/http/idempotency.ts:89-164` `settleHttpIdempotency` başarılı yanıtı persist eder, replay'de saklı yanıt döner, in_progress 409, conflict 409. Kalıcı tablo `kernel.prisma:441`. Çift tık korunur.
- Fiyat kataloğu sunucu tarafında; tutar istemciden gelmez (290 TL / 2.900 TL migration'lar ve `docs/TESPIT_RAPORU_FAZ1.md:116` ile uyumlu).
- Kurumsal kota/tax-number yarışları advisory lock ile kapatılmış.
- Sınav mühürleme fail-closed HMAC kullanır: `CAREER_SEAL_HMAC_SECRET` üretimde zorunlu, fallback yok, `timingSafeEqual` — `lib/career/seal-hmac.ts`.
- Doğrulama sözleşmesi dürüst: `verifyYetkinCvSealByHash` tamper/legacy satırlar için `valid:false` + ayrıştırılmış `signatureState` döner; `/api/career/verify/[hash]` public ama `careerVerifyIp` 60/10dk rate-limitli.

---

### 3.3 KVKK, Veri Sızıntısı (PII) ve Yetkilendirme (IDOR)

#### a) P1-05 — KVKK silme akışı eksik bağlantılar bırakıyor

**Kanıt:** `lib/career/cv-privacy.ts` `eraseCareerPersonalData` CV, mühür, oturum, portföy, vize damgası ve iletişim taleplerini siler; kurumsal başvuruları anonimleştirir (sıralama korunur). Ancak:

1. `KurumsalApplication.candidateUserId` alanı **silinmez/anonimleştirilmez** — şema alanı korunur (şema ~:187); güncelleme yalnız ad/özet alanlarını boşaltır. Başvuru kaydı kullanıcıya hâlâ doğrudan bağlıdır.
2. `certificateCode` (sınav mühür hash'i) başvuruda kalır → silinmiş kullanıcının sınav kanıtı hâlâ `/vize/[hash]` üzerinden çözülebilir durumda kalabilir (mühür satırı silinmişse çözülemez, ama hash başvuruda PII-bağlantılı bir işaretçi olarak durur).
3. Kariyer masası görevleri/inbox kayıtları (`commitCareerDeskCommand` ile yazılan task+inbox) silme kapsamında değildir — kullanıcı metinleri içerebilir.
4. `contactRequest` silme yalnız yetenek tarafındaki satırları kapsar; **isteyen tarafın (işveren) hesabındaki kopyalar** — ki bunlar silinen kullanıcının iletişim bilgisini değilse bile talep bağlamını içerir — kalır.

**Etki:** "Hesabımı sil" sonrası platform, kullanıcının hangi işlere başvurduğunu ve kurumsal sınav kanıtlarını içsel olarak hâlâ bağlayabilir. KVKK "unutulma" beklentisiyle uyumsuz; aydınlatma metni kapsamı geniş yazsa da uygulama daralır.

**Tedavi:** `candidateUserId` null/hashlenmiş tombstone, `certificateCode` scrub, desk task+inbox silme, contact request her iki taraf için anonimleştirme. Yasal saklama gereken alanlar varsa aydınlatma metnine süreyle birlikte açıkça yazılmalı.

#### b) P2-04 — İletişim talebinde isteyen e-postası oturumla bağlanmıyor

**Kanıt:** `app/api/career/contact/route.ts` oturum zorunlu kılar (`:31` `requireSession`) ama talep gövdesindeki `requesterEmail`'i **oturum e-postasıyla karşılaştırmaz** (`:41-45` — body'den serbestçe okunur, yalnız format kontrolü `:56`). Bu adres doğrudan bildirim altyapısına gider: `lib/career/interview-notify.ts:119-125` `to = input.requesterEmail`. Etki: oturumlu bir kullanıcı formu keyfî bir adresle doldurarak (a) yeteneğin yanıtının platform dışı bir adrese yönelmesini, (b) platformun mail altyapısının üçüncü şahıs adreslere bildirim taşıyan sınırlı bir relay gibi kullanılmasını sağlayabilir. Sınırlayıcılar: oturum zorunlu, `careerContactIp` 8/10dk rate-limit. Düzeltme ucuzdur: e-posta oturumdan türetilmeli ya da oturum e-postasıyla eşleşme zorunlu olmalı.

#### c) P2-06 — İşveren adayın serbest YetkinCV puanını görür; aday bundan formda haberdar edilmez

**Kanıt:** Kurumsal kokpit yükleyicisi adayın serbest mühürlerini başvuru paketine ekler — `lib/sales/kurumsal-screening-load.ts` (~:1221-1239). Başvuru formu kopyası ise yalnız CV metninin şirkete gideceğini söyler (`job-apply-gate.tsx` ~:280-282). Aydınlatma metni genel veri kategorilerini kapsar (`legal-launch.ts:241-250, 277-281`) ama **başvuru anında** "mevcut YetkinCV puanın da işverenle paylaşılacak" şeffaflığı yoktur. Yasal dayanak tartışmalı olmasa da KVKK şeffaflık ilkesi açısından zayıf nokta.

#### d) Olumlu — IDOR ve PII tarafında sağlam bulgular

- **`/ilan/[slug]/aday/[token]` IDOR şüphesi çürütüldü:** `requirePageSession()` + `loadOwnerApplicationProof({ownerUserId: session.id, ...})` — sorgu `job.ownerUserId` şartlı; sahiplik kapısı tam, `noindex` metadata var. Bu bulgu listeye girmedi.
- Davet (invite) akışı: owner doğrulaması, marker-bazlı duplicate kontrolü; aday e-postası yanıta yazılmaz.
- Hibe-proof ekleme sahiplik kapılı: `proof.userId !== userId` → ForbiddenError.
- Desk komutları `userId` filtreli, state machine ile, task+inbox tek `$transaction`.
- Vitrin k-anonimlik k=5 (il×dikey), ilçe/mahalle regex reddi, displayName kısaltma.
- CSV export formül-enjeksiyonu zırhlı: NFKC + kontrol/boşluk strip + `=+-@\t\r` kaçışı + BOM + ASCII/RFC5987 filename — `lib/sales/kurumsal-shortlist-csv.ts`. CV özeti CSV'ye yazılmaz.
- Tüm `app/api/career/**` rotaları (verify hariç) `auth="session"`; `app/api/career/verify/[hash]` bilinçli public.

---

### 3.4 Teknik Sağlık, API Güvenliği ve Performans

#### a) P2-01 — SSR okuma yollarında senkron yazı + N+1

**Kanıt:** `lib/career/load.ts` (~:18-23) sayfa yüklenirken proof-healing yazımı tetikler; engine her proof'u tek tek yeniden okur (~:141, 158-166). `/career` sayfası `Promise.all` ile geniş bir paralel blok açar ama ardından `loadSignedInActionLive` ve `loadCareerEvidence` sıralı ikinci dalga olarak bekler (`app/career/page.tsx:193-194`). Etki: soğuk önbellekte `/career` TTFB'si hem yazı işlemi hem iki seri dalga ile şişer; proof sayısı arttıkça N+1 büyür. Düzeltme: healing'i arka plan işine taşı, proof okumalarını batch'le, evidence yüklemesini ilk paralel bloğa kat.

#### b) P2-02 — Yetenek dizini ölçeklenme sınırı

**Kanıt:** `lib/career/talent-directory.ts` `TALENT_DIRECTORY_TAKE_MAX = 200` tavanıyla çeker, filtre ve k-anonimlik bellekte uygulanır (~:344-355), sayfalama bellek dilimidir (~:385-394). 200 kayıt sonrası dizin eksik/yanıltıcı boş durum gösterebilir. Ayrıca `generateMetadata` ile sayfa render'ı dizin sorgusunu iki kez çalıştırır (`app/(public)/career/vitrin/page.tsx:38-72`). Düzeltme: SQL tarafında group-by/keyset pagination, React `cache()` ile metadata-render dedupe.

#### c) P2-03 — Kurumsal kokpit ve export bellek tüketimi

**Kanıt:** Aday durum hesabı tüm başvuruları çeker ve sıralar (`kurumsal-screening-load.ts` ~:41-63); `persistBands` her aday için ayrı update ile O(n²) davranır (~:535-555); CSV export tüm başvuruları tek seferde belleğe alır (~:965-974). Bugünkü hacimde sorun değil; viral bir ilan için operasyonel risk. Düzeltme: aggregate/keyset/streaming.

#### d) P3-02 — Rate-limit store üretim notu

**Kanıt/olumlu zırh:** `HTTP_RATE_LIMITS`: `careerCoachUser` 20/gün, `careerUser` 40/10dk, `careerContactIp` 8/10dk, `careerVerifyIp` 60/10dk, `llmIp`/`llmUser` 60/12 per 10dk. `/api/career/coach` LLM_EXACT_PATHS içinde edge-rate-limitli. **Ancak** üretimde Redis/KV yoksa store süreç-içi belleğe düşer; çok örnekli deploy'da efektif limit örnek sayısıyla çarpılır — kod bunu `ops.rate_limit.store_not_shared` uyarısıyla kendisi de bildiriyor. AI maliyet zırhının gerçekten çalışması paylaşımlı store'a bağlıdır. Operasyon doğrulaması önerilir.

#### e) API yüzeyi haritası (doğrulandı)

| Rota | Auth | Rate-limit | Validasyon | Not |
|---|---|---|---|---|
| `POST /api/career/yetkincv` | session | careerUser | zod | start/submit; correctIndex istemciye hiç gitmiyor (shuffle sunucuda remap) |
| `POST /api/career/yetkincv/purchase` | session + idempotency | careerUser | zod | P1-03: hash bağlı değil |
| `GET /api/career/verify/[hash]` | public | careerVerifyIp | — | tamper-dürüst sözleşme |
| `POST /api/career/contact` | session | careerContactIp+user | zod | P2-04: e-posta oturuma bağlı değil |
| `GET/POST /api/career/cv` | session | careerUser | zod | contactOptIn ayrı onay |
| `/api/career/coach` | session | llmIp+llmUser+careerCoachUser | zod | edge rate-limitli; bütçe zırhı var |
| `/api/career/desk, portfolio, privacy, pulse, swot, visas, interview, hibe-proof, cv/export` | session | careerUser ailesi | zod | sahiplik filtreli |
| `/api/kurumsal/ilanlar` GET/POST | session (kurumsal) | edge isKurumsalMutationPath IP tavanı | zod | P2-05: POST idempotency'siz |
| `/api/ilan/[slug]/basvuru` + `/teslim` | session | IP 8/10dk + userId içsel | zod | P2002 unique; e-posta oturum eşleşmesi zorunlu |
| `/api/kurumsal/ilanlar/[id]/export` | session+sahiplik | — | — | CSV zırhlı |

**N+1/ağır sorgu adayları:** `talent-directory.ts` (bounded, in-sorgulu — düşük risk), `kurumsal-screening-load.ts` kokpit (P2-03), `load.ts` proof healing (P2-01).

---

## 4. Faz 8 Tedavi Önerileri (düşük riskli → yüksek etkili sırasıyla)

1. **Rol ayrımını düzelt (P1-04, ~yarım gün):** Serbest sınav rol listesinden `corporate`'u çıkar veya varsayılanı `specialist` yap; kurumsal elemeye özel ayrı roleKey tanımla. Geriye dönük `corporate` mühürü olan serbest kullanıcılar için bir kerelik bilgi bandı. Etki: kaybolan kart ve ödenemeyen yayın şikâyetlerinin tamamen bitmesi.
2. **Ödemeyi sertifikaya bağla (P1-03, ~1 gün):** purchase isteğine `certificateHash` zorunlu alanı; `SinglePurchaseOrder` üzerinde `(userId, unitKey, status=OPEN)` kısmi unique index veya mevcut açık siparişi döndüren yeniden-kullanım; fulfillment siparişteki hash'i kullansın. İade kapalı ürün için çift tahsilatı yapısal olarak imkânsızlaştırır.
3. **Kurumsal sınav denemesini sınırla (P1-02, ~1 gün):** `(jobId, candidateUserId)` başına başlatma sayacı + cooldown (ör. 3 deneme/ilan); deneme sayısını işveren kokpitinde göster. Orta vadede banka genişletme ve per-oturum soru rotasyonu.
4. **Kanıt mimarisi kararı (P1-01, ürün kararı + ~1-2 gün):** İki seçenekten biri: (a) damga kamu kartı `/vize/[stampId]` yayın satın alınmadan paylaşılamaz olsun; (b) ücretsiz doğrulama bilinçli bir huni olarak kabul edilsin ama ücretli ürün kopyası "işveren oturumsuz açar" yerine gerçek farkı (dizin görünürlüğü + iletişim kapısı + detaylı kart) satsın. Kurumsal eleme mühürleri her iki durumda da genel rozete girmesin.
5. **KVKK silme kapsamını tamamla (P1-05, ~1 gün):** `candidateUserId` tombstone, `certificateCode` scrub, desk task+inbox silme, contact request çift taraf anonimleştirme; saklama zorunluluğu olan alanlar aydınlatma metnine süreli yazılsın.
6. **Vitrine B2B kapı ekle (P3-01, ~2 saat):** Hero altına "Eleme ilanı aç — 2.900 TL'den başlayan paketler" CTA'sı + boş duruma kurumsal link. En ucuz dönüşüm kazancı.
7. **İletişim e-postasını oturuma bağla (P2-04, ~1 saat):** requesterEmail = session e-postası; body alanını kaldır ya da eşleşme zorla.
8. **İlan açmaya idempotency (P2-05, ~2 saat):** Mevcut `withIdempotency` altyapısını `/api/kurumsal/ilanlar` POST'a bağla.
9. **Performans paketi (P2-01/02/03, ~2-3 gün):** proof healing'i background job'a taşı; dizin sorgusunu SQL aggregation + keyset'e indir; metadata-render dedupe için React `cache()`; kokpit sıralamasında aggregate/streaming.
10. **Rate-limit store doğrulaması (P3-02, ~1 saat, operasyon):** Üretimde paylaşımlı store yapılandırıldığını doğrula; değilse `ops.rate_limit.store_not_shared` uyarısını alarm kabul et.
11. **Başvuru formuna şeffaflık cümlesi (P2-06, ~15 dk):** "Mevcut YetkinCV puanların da bu başvuruyla şirketle paylaşılır." — tek satır, hukuki riski ve güveni dengeler.

---

## Ek — Doğrulanmış güçlü yönler (rapor dengesi için)

- Zod validasyonu incelenen tüm rotalarda mevcut; `correctIndex` hiçbir istemci yanıtında yok.
- HMAC fail-closed; doğrulama API'si tamper/legacy satırları dürüstçe raporluyor.
- HTTP idempotency gerçek response-replay (örnek kalite).
- Kurumsal advisory-lock'lu kota yönetimi örnek alınacak desen.
- Sahiplik kapıları (aday detayı, davet, hibe-proof, desk, export) sistematik ve tutarlı.
- KVKK aydınlatma metni kariyer veri kategorilerini kapsıyor; silme akışı vardı (kapsam dar — P1-05).
- CSV export, bu denetimde görülen en iyi formül-enjeksiyonu savunması.

*Rapor sonu — READ-ONLY denetim, hiçbir kaynak dosya değiştirilmedi.*
