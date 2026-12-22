# Tezgâh — Detay Tespit Raporu #3

**Kapsam:** `/tezgah` (`components/tezgah/workbench.tsx`, 3.479 satır), misafir sahiplenme zinciri (`lib/tezgah/guest-local.ts`, `guest-claim.ts`, `guest-checkout.ts`, `claim-guest` API'si), ücretli barındırma hunisi (`/tezgah/sitelerim`, `hosted-sites-panel.tsx`, `lib/tezgah/hosting/*`, `/v/[slug]`).
**Yöntem:** Yalnız okuma. Kod değişikliği yapılmadı. Tüm bulgular dosya + satır kanıtlıdır. Paket/bundle ölçümü yapılmadı; chunk etkileri statik import zincirinden çıkarılmıştır (bkz. "Doğrulanamayanlar").

---

## 1. Yönetici Özeti

### Gerçeklik Tablosu

| Akış | Gerçeklik | Kanıt |
|---|---|---|
| Misafir çıktısı → kayıt → arşiv | **Bağlı, ama yalnız aynı tarayıcı oturumunda** — çıktı `sessionStorage`'da durur, login'de `/api/tezgah/claim-guest` ile arşive taşınır | `guest-local.ts:9-11,27`, `workbench.tsx:1395-1419`, `claim-guest/route.ts:20-67` |
| Misafir çıktısı sunucuda kayıtlı mı | **Hayır** — `guest:true` için `recordSignedTezgahOutput` `{id:null}` döner; misafir üretimi DB'ye hiç yazılmaz | `record-output.ts:50-52`, `dukkan/generate/route.ts:54-64` |
| Ücretli Pro sahiplenme (claim token + mail) | **Bağlı** — `createClaimToken` → SMTP → `/claim/[token]`; webhook + reconcile'dan tetiklenir | `guest-checkout.ts:248-252`, `register-paytr-valor-hooks.ts:20`, `webhook-settle.ts:190`, `reconcile.ts:151,183` |
| "İndirme hak/kredi ister" kapısı | **Yalnız görsel/UI katmanı** — ücretsiz önizleme yanıtı zaten tam HTML'i içerir; işaret tek bir `div`'dir ve istemci onu siliyor | `dukkan/engine.ts:81-84,146-158`, `template-preview.ts:16-29`, `dukkan-preview.tsx:96` |
| Barındırılan site hunisi | **Gerçek ve iki adımlı** — taslak publish ücretsiz (oturumlu), yayın `subscriptionEndsAt` olmadan `live` olmaz; fiyat katalogdan | `publish.ts`, `visibility.ts:86-94`, `owner-board.ts`, `plans.ts:157-178` |

### Huni Özeti

Misafir `/tezgah`'ta araç seçer → form doldurur → çıktı üretilir. Şablon araçlarında (dukkan/mobil) `delivery:"preview"` **her seviyede, kota düşmeden** çalışır ve yanıt `previewHtml` = tam sayfa + bir işaret `div`'i taşır (`engine.ts:81,147`). Çıktı `sessionStorage`'a yazılır (`guest-local.ts:87-113`). Kullanıcı "Sitelerime Ekle ve Yayına Hazırla"ya basarsa `/tezgah/sitelerim`'e gider — sayfa oturum ister (`sitelerim/page.tsx:22-26`), misafir login'e düşer. Girişte bekleyen misafir çıktıları claim edilir (`workbench.tsx:1395-1419`); dukkan taslağı ayrıca `localStorage`'daki `yetkin_dukkan_latest_draft`'tan Sitelerim'de diriltilir (`latest-draft.ts`, `hosted-sites-panel.tsx:851-916`). Yayın `publish` ücretsizdir; canlıya alınması paket aboneliği (30 gün) ister. "Aha moment" = ilk canlı `yetkin.ai/v/[slug]` sayfası; öncesinde en az bir kayıt + bir PayTR ödemesi gerekir.

### En Kritik 5 Bulgu

1. **[Kritik] Ücretsiz önizleme tam HTML'i zaten gönderiyor; "indirme hak/kredi ister" vaadi teknik olarak bypass edilebilir.** `delivery:"preview"` tüm seviyelerde ücretsizdir ve `previewHtml: markTemplatePreview(pack.html)` — yani **komple site HTML'i** — yanıt gövdesinde gelir (`lib/tezgah/dukkan/engine.ts:81-84,146-158`; aynı desen mobil için). İşaret, `<body>` sonrası eklenen tek bir `div`'dir (`template-preview.ts:16-29`); `DukkanPreview` bunu istemcide zaten siliyor (`dukkan-preview.tsx:96` `stripTemplatePreviewMark`), `MobilPreview` işaretli hâli gösteriyor (`mobil-preview.tsx:103`), Sitelerim taslak kartı da işaretliyi basıyor (`hosted-sites-panel.tsx:994`) — üç yüzeyde üç farklı davranış. `dukkanDraftPublishableHtml` fallback'i de filigranı silip preview'dan yayın HTML'i üretir (`latest-draft.ts:181-187`). Kodun kendisi itiraf eder: "tarayıcıda çizilen önizlemenin kopyalanmasını teknik olarak engellemez" (`template-preview.ts:5-7`).
2. **[Yüksek] Misafir çıktıları yalnız `sessionStorage`'da; sekme kapanması, 7. çıktı ve hiç-login senaryolarında sessizce yok olur.** `OUTPUTS_KEY` `sessionStorage`'dadır (`guest-local.ts:9,27`), en fazla 6 kayıt tutulur ve FIFO ile en eskisi düşer (`guest-local.ts:10,106`), içerik 80.000 karakterde kesilir (`guest-local.ts:11,94`). Claim yalnız workbench mount'unda ve `signedIn` iken denenir (`workbench.tsx:1395-1419`); kullanıcı hiç giriş yapmazsa veya sekmeyi kapatırsa çıktı kalıcı olarak gider. Karşılaştırma: dukkan taslağı `localStorage` + `sessionStorage` çiftine yazılır (`latest-draft.ts:35-51`) — yani mimaride daha dayanıklı bir desen zaten var, genel çıktılara uygulanmamış.
3. **[Yüksek] `workbench.tsx` 3.479 satırlık tek `"use client"` component; ağır PDF/DOCX/ZIP üreticileri başlangıç bundle'ına statik giriyor.** Altı önizleme yüzeyi `dynamic()` ile bölünmüş (`workbench.tsx:256-284`) — iyi — ama `output-portfolio.tsx` (767 satır) **tüm** ağır builder'ları statik import eder (`output-portfolio.tsx:18-54`: pazaryeri DOCX/PDF, proposal DOCX/PDF, reklam DOCX/PDF, tetkik PDF, studio ZIP, saas ZIP, teknik çizim PDF) ve workbench onu statik import eder (`workbench.tsx:37-42`). Workbench'in kendisi de `buildProStudio` (121), `buildProposalDocx/Pdf` (129), `buildEcommerceCsv` (127), tetkik arşiv kütüphanelerini (134-136) statik çeker. `dynamic()` kazancı, ilk yükte hâlâ büyük bir Tezgâh chunk'ı bırakır.
4. **[Orta] Ücretli claim zinciri (token + e-posta + `/claim/[token]`) bağlı ama SMTP sessiz başarısız olursa kullanıcı habersiz kalır.** `createClaimToken` 32 bayt base64url, 14 gün TTL (`guest-checkout.ts:248-252`); `retryGuestClaimMail` lease desenli (`LEASE_MS=60s`) ve `register-paytr-guest-claim-hook.ts` `register-paytr-valor-hooks.ts:20`'den, `webhook-settle.ts:190` ile `reconcile.ts:151,183`'ten çağrılır — zincir kopuk değil. Ancak mail gönderimi başarısız olursa tek iz `tezgah.guest.claim_mail_skipped` / `claim_mail_failed` log'udur (`guest-claim-delivery.ts:59-62`); kullanıcıya yeniden gönderme CTA'sı veya fallback yüzey görülmedi.
5. **[Orta] Hunide misafir için `/tezgah/sitelerim` bir login duvarı ve publish→subscribe iki ayrı adımdır; hata durumlarında "sonraki adım" netliği değişkendir.** CTA metni "Sitelerime Ekle ve Yayına Hazırla"dır (`dukkan-preview.tsx:160`, `mobil-preview.tsx:118`) ama sayfa oturum ister ve misafiri login'e atar (`sitelerim/page.tsx:22-26`). Publish ücretsizdir; canlılık abonelik ister (`visibility.ts:86-94`). Olumlu: kota dolu, slug çakışması, 80k claim sınırı ve revizyon hakkı bitimi durumlarının hepsinde net Türkçe mesaj + odaklanma CTA'sı var (`hosted-sites-panel.tsx:886-889,922-936,658-676`). Olumsuz: `CLAIM_OUTPUT_MAX` aşımında önerilen çözüm "tam indirme al"dır — ki o da ücretli/hak ister, yani çıkmaz bir tavsiye olabilir (`hosted-sites-panel.tsx:886-889`).

---

## 2. Kategori Bazlı Bulgular

### 2.1 Misafir Deneyimi → Kayıt → Sahiplenme

**Doğrulanan sağlıklı akış:** Her araç çıktısı `keepGuestOutput` → `rememberGuestOutput` ile `sessionStorage`'a yazılır (`workbench.tsx:1674-1696`, `guest-local.ts:87-113`); dukkan ayrıca `persistDukkanLatestDraft` ile `localStorage`'a da yazar (`workbench.tsx:1709`). Giriş yapan kullanıcıda `loadHistory` önce pending misafir çıktılarını `/api/tezgah/claim-guest`'e POST'lar, başarıda `clearGuestOutputs()` çalışır (`workbench.tsx:1395-1419`). API şeması 6 çıktı × 80k karakterle sınırlıdır ve her satırı `recordSignedTezgahOutput` ile arşive yazar (`claim-guest/route.ts:20-67`). Sitelerim tarafında `LatestDraftCard.ensureOutputId` aynı claim'i tekil olarak yapar ve `outputId`'yi taslakla birlikte geri yazar (`hosted-sites-panel.tsx:877-916`).

**[Öncelik: Yüksek] — Misafir çıktısının tek dayanağı sekmeye bağlı `sessionStorage`; sunucuda hiç kopyası yok**
- **Konum/Kanıt:** `guest-local.ts:9-11` (`OUTPUTS_KEY`, `MAX_OUTPUTS=6`, `CONTENT_CAP=80_000`), `guest-local.ts:27` (`window.sessionStorage`), `guest-local.ts:106` (`slice(0, MAX_OUTPUTS)` — en eski sessizce düşer), `record-output.ts:50-52` (guest için `{id:null, firstForUser:false}`).
- **Sorun:** Görevdeki soru "kayıt olduğunda hesabına geçiyor mu, yoksa kayboluyor mu?" — cevap koşullu: **aynı sekme oturumu içinde login olursa evet** (en fazla 6 çıktı, 80k cap); sekme kapanırsa, 7. çıktı üretilirse, localStorage'sız başka tarayıcıda devam ederse veya hiç login olmazsa **hayır, kalıcı kaybolur**. Misafir üretimi sunucuda hiç kaydedilmediği için telafi imkânı da yoktur.
- **Ticari Etki:** Günlük 3'lük misafir kotasıyla ürettiği çıktıyı kaybeden ziyaretçi, "ürünümü unuttum" deneyimi yaşar; kayıt motivasyonu tam da bu kayıp anında test edilir ve kaybedilir. Ayrıca `firstOutput` aktivasyon event'i misafir için hiç ateşlenmez → huninin en üstü analitikte görünmez.

**[Öncelik: Orta] — Claim idempotent değil; aynı içerik tekrar gelirse mükerrer arşiv satırı**
- **Konum/Kanıt:** `claim-guest/route.ts:14-16` — "Aynı içerik ikinci kez gelirse yeni satır açılır" yorumu; dedupe/hash kontrolü yok.
- **Sorun:** `clearGuestOutputs()` yalnız claim `ok` dönerse çalışır (`workbench.tsx:1413-1415`); iki sekmede aynı anda login veya claim fetch'i timeout sonrası retry senaryosunda aynı çıktılar iki kez arşive düşebilir. Etki küçük (kullanıcı kendi arşivinde mükerrer görür) ama "kayıt olunca her şey yerine oturdu" güvenini zedeler.
- **Ticari Etki:** Düşük-orta; destek ve "çift kayıt" şikâyetleri.

**[Öncelik: Orta] — Claim tetikleyicisi yalnız workbench mount'ına bağlı; sessionStorage→claim penceresi dar**
- **Konum/Kanıt:** `workbench.tsx:1378-1455` — effect `[signedIn, outputId]` bağımlı; claim yalnız `pending.length > 0` iken denenir (1395-1396). Başka hiçbir sayfada claim çağrısı yok (Sitelerim'deki claim yalnız dukkan taslağı içindir, `hosted-sites-panel.tsx:890`).
- **Sorun:** Kullanıcı çıktıyı üretip `/tezgah`'tan ayrılır, sonra başka sayfada login olursa claim ancak tekrar workbench'e döndüğünde çalışır — o zamana kadar sekme kapanırsa veri gider. Mantıklı bir fallback (ör. global claim interceptor) yok.
- **Ticari Etki:** Kayıt anındaki sahiplenme güvenilirliği "tek şans" düzeyinde.

**[Öncelik: Orta] — Ücretli sahiplenme maili sessiz başarısız olabilir**
- **Konum/Kanıt:** `guest-checkout.ts:248-252` (token + 14 gün), `guest-claim-delivery.ts:59-62` (`claim_mail_skipped`/`claim_mail_failed` log-only), `register-paytr-valor-hooks.ts:20`, `webhook-settle.ts:190`, `reconcile.ts:151,183`.
- **Sorun:** PayTR ödemesi CLEARED olduktan sonra mail gönderimi SMTP hatası verirse sistem yalnız loglar; kullanıcı "ödedim ama link gelmedi" durumunda kalır. Reconcile job'u tekrar dener (lease deseni) ama kalıcı SMTP kesintisinde claim token üretilmiş olsa bile kullanıcıya ulaşan bir şey yok.
- **Ticari Etki:** Ödeyip hizmet alamayan kullanıcı = iade talebi + güven kaybı; huni analizinde "checkout tamamlandı ama claim yok" metriği görünür olmalı.

### 2.2 Ticari Kapı ve Önizleme Güvenliği

**[Öncelik: Kritik] — `previewHtml` tam siteyi taşır; indirme kapısı yalnız UI'da**
- **Konum/Kanıt:** `lib/tezgah/dukkan/engine.ts:81-84` ("Her seviye + `delivery:\"preview\"`: ücretsiz, hak düşmez"), `engine.ts:146-158` (`previewHtml: markTemplatePreview(pack.html)`, `html:null`, `zipBase64:null`); `template-preview.ts:16-29` (işaret = `<body>` sonrası tek `div`); `template-preview.ts:5-7` ("kopyalanmayı teknik olarak engellemez" itirafı); `dukkan-preview.tsx:96-105` (`stripTemplatePreviewMark` + link rewrite ile iframe'e **temiz** HTML basılır); `mobil-preview.tsx:103` (işaretli `previewHtml` basılır — tutarsız); `latest-draft.ts:181-187` (`dukkanDraftPublishableHtml` fallback = işareti silinmiş preview); `hosted-sites-panel.tsx:881-899` (publish bu HTML'i claim edip arşive yazar — indirme ödemeden).
- **Sorun:** Basit seviyede "indirmek için üretim hakkı veya kredisi gerekir" (`TEZGAH_TEMPLATE_DOWNLOAD_NOTE`) vaadi, teknik olarak **tek `div` silme işlemi** kadar uzaktadır: `previewHtml` zaten tam sayfadır. Dahası `DukkanPreview` işareti zaten siliyor — yani ana önizlemede filigran görünmez bile; kullanıcı indirilen temiz HTML ile önizlemede gördüğü şeyin aynı olduğunu fark eder. Standart/Kurumsal "satın alma ister" kapısı (`TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE`, `catalog.ts:133`) da aynı şekilde preview üzerinden bypass edilir: ücretli seviye farkı (bölümler, kalite) olsa da HTML'in tamamı preview'da mevcut.
- **Ticari Etki:** Dosya indirme geliri ve Pro/standart seviye ayrımı, HTML içeriği için anlamını yitirir; "krediyle tam teslimat" satın alımının tek gerçek karşılığı ZIP + manifest + rehber paketidir. Barındırma hunisi bundan etkilenmez (yayın yine abonelik ister) — asıl zarar self-hosting/download gelir modelindedir. En azından metin dürüst olmalı: "önizleme tam siteyi gösterir; indirme paketi hak ister" gerçeği yansıtır; mevcut "HTML ve ZIP indirmek için üretim hakkı gerekir" (`template-preview.ts:10`) yanıltıcıdır çünkü HTML zaten eldedir.
- **Not:** Kötüye kullanım yaygınlığı doğrulanmadı; risk "bilinçli kullanıcı" segmentindedir.

**[Öncelik: Orta] — `stripTemplatePreviewMark` regex'i kırılgan**
- **Konum/Kanıt:** `template-preview.ts:36-38` — `/<div\s+data-tezgah-preview-mark=""[^>]*>[\s\S]*?<\/div>/i`.
- **Sorun:** İşaret `div`'inin kapanışı ilk `</div>` ile bulunur; sunucu render'ı işaret içine başka `div` eklerse regex erken keser ve kalan parça temiz HTML'e karışır. Şu an içerik düz metin olduğundan çalışır ama kırılgan bir sözleşmedir; ayrıca DukkanPreview'in `cleanPreviewHtml` zinciri (`dukkan-preview.tsx:96-105`) tel/mailto/hash rewrite'larını da yapar — bu rewrite'lar yalnız önizleme içindir ve `previewHtml`'i değiştirmez (iyi), ama iki ayrı "temizleme" yolu (sunucu `stripTemplatePreviewMark` publish'te, istemci `cleanPreviewHtml` görüntüde) zamanla ayrışabilir.
- **Ticari Etki:** Düşük; bakım riski.

**[Öncelik: Düşük] — Üç yüzeyde üç farklı filigran davranışı**
- **Konum/Kanıt:** `dukkan-preview.tsx:96` (mark silinir → görünmez), `mobil-preview.tsx:103` (mark görünür), `hosted-sites-panel.tsx:994` (mark görünür).
- **Sorun:** Aynı `previewHtml` üç yerde üç farklı sunuluyor; "önizleme" vaadi kullanıcıya tutarsız hissettirir ve yukarıdaki bypass'ı görece görünür kılar.
- **Ticari Etki:** Düşük; marka/profesyonellik.

### 2.3 Performans ve `workbench.tsx` Mimarisi

**[Öncelik: Yüksek] — 3.479 satırlık tek client component; state ve dispatch tek merkezde**
- **Konum/Kanıt:** `workbench.tsx` toplam 3.479 satır; ~30 `useState` (1172-1261 arası yoğun blok); `onSubmit` dispatch'i ~470 satır ve araç başına dallanır (1865-2335); `useLayoutEffect` DOM sorgusuyla focus yönetir (1329-1354); `createPortal` ile kota rozeti (2386); draft persist + history load + quota GET effect'leri (1270-1279, 1356-1455, 1535-1557).
- **Sorun:** Tek component olduğundan herhangi bir state değişimi (form tuşu, kota rozeti, history) tüm ağacı re-render eder; `React.memo`/`useMemo` kullanımı bu ölçekte sınırlı kalır. `onSubmit` içindeki araç dalları (dukkan, mobil, tetkik, reklam, pazaryeri, studio, teknik çizim, saas, ecommerce, proposal) bakım maliyetini büyütür; yeni araç eklemek bu dosyayı daha da şişirir. Olumlu taraf: altı ağır önizleme `dynamic()` ile bölünmüş (243-284) ve `TezgahSurfaceSkeleton` fallback var (241).
- **Ticari/Teknik Etki:** İlk etkileşim (INP) ve form yazım akıcılığı risk altında; SEO değil ama dönüşüm hunisinin en kritik ekranı. Bölme önerisi §3'te.

**[Öncelik: Yüksek] — `output-portfolio.tsx` ağır üreticileri statik import ediyor; `dynamic()` optimizasyonunu kısmen etkisiz kılıyor**
- **Konum/Kanıt:** `output-portfolio.tsx:18-54` — `buildPazaryeriDocxFromCsv/PdfFromCsv`, `buildProposalDocx/Pdf`, `buildReklamDocx/Pdf`, `buildTetkikPdf`, `buildStudioPhotoZip/buildStudioPhoto`, `archiveToSaasZip`, `archiveToTechnicalDrawingPack`, `buildTechnicalDrawingPdf` **statik** import; `workbench.tsx:37-42` bu modülü statik import eder.
- **Sorun:** Kullanıcı hiçbir arşiv indirmesi yapmasa bile bu kütüphaneler (docx/pdf/zip üretimi) Tezgâh chunk'ına girer. `ArchiveItemActions.load()` arşiv kaydını açmak için tüm `outputContent`'i çeker (189-217) ve indirme türüne göre ilgili builder'ı çağırır (241+); builder'lar `await import()` ile tembelleştirilebilirken modül seviyesinde statik bırakılmış.
- **Ticari/Teknik Etki:** Faz 1'de ölçülen ~933 KB'lık chunk sorununda Tezgâh payı büyük olasılıkla buradan; her ziyaretçi (misafir dahil) bu bedeli öder.

**[Öncelik: Orta] — Workbench'in kendisi de ağır lib'leri statik çekiyor**
- **Konum/Kanıt:** `workbench.tsx:121` (`buildProStudio`), `:127` (`buildEcommerceCsv`), `:129` (`buildProposalDocx/Pdf`), `:134-136` (tetkik arşiv + WhatsApp/handoff).
- **Sorun:** Proposal/ecommerce çıktıları `onSubmit` içinde senkron üretilip indirildiği için bu importlar kaçınılmaz görünüyor; ancak `dynamic()` yalnız component sınırında çalışır — `await import()` ile fonksiyon bazlı tembel yükleme de mümkün. `saas-builder.ts` (991 satır), `dukkan/render.ts` (605), `studio-photo.ts` (406), `mobil/render.ts` (374), `technical-drawing-export.ts` (328) gibi büyük lib'lerin hangilerinin ilk chunk'a girdiği build analizi olmadan kesin söylenemez (bkz. Doğrulanamayanlar).
- **Ticari/Teknik Etki:** Orta; ölçümle doğrulanmalı.

**[Öncelik: Orta] — Her tuşta `sessionStorage`'a tam form snapshot yazımı**
- **Konum/Kanıt:** `workbench.tsx:1356-1376` — `useEffect` `[toolId, values]` bağımlı; dolu alanların tamamını `snapshot`'a kopyalayıp `writeTezgahDraft(toolId, snapshot)` çağırır; `guest-local.ts:41-57` `clipFormSnapshot` + `setItem`.
- **Sorun:** `values` her değiştiğinde tüm form serileştirilip `sessionStorage`'a yazılır; `clipFormSnapshot` boyutu sınırlar ama stringify maliyeti her keystroke'ta ödenir. Etki küçük-orta; debounce yok.
- **Ticari/Teknik Etki:** Düşük-orta; düşük-orta segment cihazlarda hissedilir.

**[Öncelik: Düşük] — History effect'i her yeni `outputId`'de tam listeyi yeniden çekiyor**
- **Konum/Kanıt:** `workbench.tsx:1378-1455` — bağımlılık `[signedIn, outputId]`; her üretim sonrası `/api/tezgah/outputs` GET + pending claim kontrolü tekrarlar.
- **Sorun:** Üretim başına bir tam liste fetch'i; sayfalama (`nextCursor`) var ama ilk sayfa her seferinde yeniden alınır. İyi haber: claim yalnız pending varsa çalışır, boşa POST yok.
- **Ticari/Teknik Etki:** Düşük.

### 2.4 Dönüşüm Hunisi ve `/tezgah/sitelerim`

**[Öncelik: Orta] — CTA "yayına hazırla" vaadi veriyor ama misafir için ilk engel login; mesaj beklentiyi yönetmiyor**
- **Konum/Kanıt:** `dukkan-preview.tsx:159-162` ve `mobil-preview.tsx:117-120` — `<LinkButton href="/tezgah/sitelerim" variant="primary">Sitelerime Ekle ve Yayına Hazırla</LinkButton>`; `sitelerim/page.tsx:22-26` — oturum yoksa `buildCitizenLoginHref("/tezgah/sitelerim")` ile login'e redirect.
- **Sorun:** Misafir bu CTA'ya bastığında sitelerinin sihirli biçimde kaybolduğu/başka bir ekrana düştüğü izlenimi yaşayabilir; login sayfasının redirect sonrası ne olacağını (taslak duracak, Sitelerim'e dönecek) önceden söyleyen bir mikro metin CTA'nın yanında yok. Olumlu: `latest-draft.ts` taslağı `localStorage`'a yazdığı için login sonrası `LatestDraftCard` onu diriltir (`hosted-sites-panel.tsx:851-868`) — yani akış kırılmaz, sadece anlatılmamış.
- **Ticari Etki:** Huninin en değerli anında (ilk çıktı gözükmüşken) gereksiz "neredeyim?" anı; bir satırlık "Ücretsiz hesap aç — taslağın korunur" metni sürtünmeyi azaltır.

**[Öncelik: Orta] — Publish ücretsiz, canlılık aboneliğe bağlı: iki adımlı model iyi ama "sonraki adım" her durumda eşit netlikte değil**
- **Konum/Kanıt:** `hosted-sites-panel.tsx:918-968` (`publishDraft`: slug dedupe + kota + claim + publish), `visibility.ts:86-94` (abonelik bitmişse "Tekrar Yayına Al" 403 + net mesaj), `hosted-sites-panel.tsx:298-345` (kalan gün + 7 gün uyarı rozeti), `:658-676` (revizyon hakkı bitince "30 Gün Daha Uzat" CTA'sı), `:922-936` (slug çakışması/kota dolu net mesajları).
- **Sorun:** Olumlu taraf güçlü: sahiplik IDOR-güvenli (`publish.ts` userId kapsamı), HTML `inspectHostedHtml` kapısından geçer (script/iframe yasağı), abonelik uzatması `computeHostedSiteGrant` ile mevcut bitişten devam eder (`plans.ts:157-178`), revizyon hakkı atomik düşer + başarısızlıkta iade edilir (`revise.ts:125-152,194-224`). Zayıf nokta: `CLAIM_OUTPUT_MAX` (80k) aşan büyük taslak için öneri "tam indirme al; arşivden «Siteyi ekle» ile yayınla"dır (`hosted-sites-panel.tsx:886-889`) — tam indirme de hak/Pro ister; üye olmayan veya kredisiz kullanıcı için bu bir çıkmaz tavsiyedir, alternatif (ör. parça parça claim veya boyut uyarısı) sunulmaz.
- **Ticari Etki:** Büyük sitelerde huninin son adımında sessiz düşüş.

**[Öncelik: Düşük] — Site kotası ve fiyatlandırma şeffaf; "Satın alma kapalı" durumu dürüst**
- **Konum/Kanıt:** `owner-board.ts` — `HOSTED_SITE_MAX_PER_USER=10`, arşiv son 20 dukkan/mobil çıktısı; fiyat `null` → "Satın alma kapalı"; `hosted-sites-panel.tsx:930-936` kota dolu mesajı.
- **Sorun:** Fiyatlar katalogdan gelir (`tezgah/hosted-{tier}`), belirsizlik yok; bu huni için güçlü yön. Özel alan adı yalnız standart/kurumsal ve UI bunu paket yükseltme önerisiyle açıklar (`hosted-sites-panel.tsx:620-626`).
- **Ticari Etki:** Olumlu; korunmalı.

**[Öncelik: Düşük] — Abonelik yenileme UI'ı iyi kurgulanmış**
- **Konum/Kanıt:** `hosted-sites-panel.tsx:427-521` (30 gün, otomatik yenileme yok itirafı, acil bitiş kartı), `:298-342` (kalan gün + "7 gün veya daha az" rozeti).
- **Sorun:** Otomatik yenileme olmaması bilinçli ve dürüstçe yazılmış; churn riski ürün kararı. Yenileme CTA'sı revizyon hakkı bitiminde de devreye girer (`:670`) — iyi çapraz bağlantı.

---

## 3. Somut İyileştirme Önerileri (Efor × Etki)

| # | Öneri | Efor | Etki |
|---|---|---|---|
| 1 | **Önizleme kapısını gerçeğe uydur:** Ya `previewHtml`'e tam HTML yerine kırpılmış/placeholder'lı sürüm gönder (en temiz çözüm), ya da `TEZGAH_TEMPLATE_DOWNLOAD_NOTE` + `TEMPLATE_PREVIEW_MARK_TEXT` metnini "önizleme tam siteyi gösterir; indirme paketi (ZIP+rehber) hak ister" olarak düzelt ve `DukkanPreview`'deki `stripTemplatePreviewMark`'ı kaldırıp üç yüzeyi tutarlı hâle getir. | Küçük-Orta | **Kritik** — mevcut hâliyle ücretli indirme vaadi teknik olarak kırılgan |
| 2 | **Misafir çıktısını `localStorage`'a taşı** (dukan taslağındaki `boxes()` deseni `guest-local.ts`'e genelleştir) ve/veya claim'i login CTA'sına bağla: "Hesabına kaydet — son N çıktın arşive taşınır". 7+ çıktıda sessiz FIFO yerine "eskiler düşecek, kaydet" uyarısı. | Küçük-Orta | **Yüksek** — kayıt dönüşümünün ana kayıp noktası |
| 3 | **`output-portfolio` ağır builder importlarını `await import()`'a çevir** — `downloadArchive` zaten async; her dal kendi kütüphanesini tembel yükleyebilir. Workbench'in `buildProposalDocx/Pdf`, `buildEcommerceCsv`, `buildProStudio` statik importlarını da aynı desenle fonksiyon bazlı tembelleştir. | Orta | **Yüksek** — ilk chunk'tan docx/pdf/zip yükünü atar |
| 4 | **`workbench.tsx`'i araç başına alt component'lere böl** — form alanları, `onSubmit` dispatch'ini `toolId → handler` map'ine çevir, her aracın preview/state bloğunu ayrı dosyaya taşı. `dynamic()` zaten var; eksik olan üst bileşenin kendisi. | Büyük | **Orta-Yüksek** — INP ve bakım maliyeti |
| 5 | **Claim mail başarısızlığında kullanıcıya görünür kurtarma ekle:** `/claim/[token]` yeniden gönderme endpoint'i + guest checkout tamamlandığında "mail gelmezse destek" yüzeyi; `claim_mail_failed` log'una metrik/alert bağla. | Küçük-Orta | **Orta** — ödeyip hizmet alamama riskini kapatır |
| 6 | **`claim-guest`'e idempotency ekle** — `outputContent` hash'i veya client request-id ile dedupe; `recordSignedTezgahOutput` tarafında unique constraint. | Küçük | **Orta** — mükerrer arşiv satırlarını önler |
| 7 | **Sitelerim CTA'sına beklenti metni ekle:** "Ücretsiz hesap aç — taslağın korunur, yayın paketini sonra seçersin." Ayrıca `CLAIM_OUTPUT_MAX` aşımında "tam indirme" yerine "parça parça arşivle" veya "HTML'i bölerek claim et" gibi üyeliksiz de çalışan bir yol öner. | Küçük | **Orta** — huni son adımındaki çıkmazı kapatır |
| 8 | **`values`→draft persist'e debounce ekle** (ör. 400-800 ms) — her keystroke'ta `sessionStorage` yazımı yerine yazımı geciktir. | Küçük | **Düşük-Orta** — düşük segment cihazlarda akıcılık |

---

## Doğrulanamayanlar

- **Gerçek bundle/chunk boyutları ölçülmedi.** "~933 KB" rakamı Faz 1 bulgusundan alıntıdır; bu raporda Tezgâh payı statik import zincirinden çıkarılmıştır, `next build` analizi yapılmamıştır.
- **`previewHtml` bypass'ının kötüye kullanımda gerçekleşip gerçekleşmediği** log/analitik üzerinden doğrulanmadı; bulgu teknik kapasiteyi gösterir, istismar oranını değil.
- **PayTR webhook ve claim mail teslimatı** canlı ortamda test edilmedi; yalnız kod yolu okundu (webhook-settle → register-paytr-guest-claim-hook → retryGuestClaimMail → SMTP).
- **Misafir kota bucket'ının gerçek dağılımı** (IP+device hash çakışmaları, VPN senaryoları) ölçülmedi; `quota.ts:355-358`'deki `guest:<sha256(salt:ip:device)>` tasarımı koddan doğrulandı.
- **`revise` LLM çağrısının maliyet/kota etkileşimi** (kullanıcı başına revizyon hakkı 5/15/40) yalnız kota mekaniği üzerinden doğrulandı; model çağrısı `revise.ts:191-196`'da görülüyor ama gerçek token maliyeti ölçülmedi.
- **`sessionStorage` claim penceresinin gerçek kayıp oranı** (kullanıcıların kaçının sekmeyi kapatıp login olduğu) analitik veri olmadan bilinemez; bulgu kapasite + tasarım riskini gösterir.
