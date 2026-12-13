# 4. Tezgâh — E-Ticaret Ürün Kartı (`ecommerce`) — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** `/tezgah?tool=ecommerce` (E-Ticaret Ürün Kartı): form/UX, örnek veri, AI motoru, prompt ve çıktı yapısı, fiyat/garanti kalkanı, CSV ve E-Ticaret paneli aktarımı, komşu araç köprüleri.  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`, `tests/`). Tedavi bu dosyada uygulanmaz.

---

## 0. Ürün kimliği (kanıt)

| Katman | Kanıt |
|---|---|
| Araç kimliği | `id: "ecommerce"` — `lib/tezgah/catalog.ts` 249–275 |
| Etiket | `"E-Ticaret Ürün Kartı"` |
| Blurb | `"Trendyol, Hepsiburada, Amazon ve N11 uyumlu başlık, madde işaretli açıklama, arama kelimeleri ve soru yanıtı."` — katalog 251 |
| Dosya gövdesi | `fileStem: "urun-karti"` → indirmeler `urun-karti.md` / `urun-karti.txt` / `urun-karti-eticaret.csv` |
| Havuz | `TEZGAH_TOOL_POOL.ecommerce = "lite"` — katalog 158 |
| Masa sırası | `TEZGAH_DESK_TOOL_IDS` **ilk** araç — katalog 187–198 |
| Hub grup | Satış & Teklif’in **ikinci** aracı (`proposal`, `ecommerce`) — `lib/tezgah/desk-groups.ts` 13 |
| Varsayılan masa | **Değil.** `TEZGAH_DESK_DEFAULT = "tetkik"` — katalog 202 |
| CTA | `cta: null` — katalog 274; panel duvarına yönlendirme bilinçli kaldırılmış (katalog 178–185, 864–869) |
| Üretim ucu | `POST /api/tezgah/generate` — `app/api/tezgah/generate/route.ts`; `auth = "public"` (satır 18) |
| Motor | `generateTezgahOutput` — `lib/tezgah/engine.ts` |
| Prompt | `tezgahSystemPrompt` / `tezgahUserPrompt` — `lib/tezgah/prompts.ts` |
| Şema | `tezgahGenerateRequestSchema` `tool: "ecommerce"` — `lib/tezgah/schema.ts` 24–29 |
| İkinci yüzey | Panel kokpiti `ProductCardStudio` — `components/commerce/product-card-studio.tsx`; **aynı** generate ucunu çağırır |

`ecommerce` ayrı bir `app/api/tezgah/ecommerce/**` rotası **yoktur**. Teklif yazıcı ile aynı genel generate hattını paylaşır; ayrımcılık yalnız şema ve prompt’tadır.

Ana sayfa vitrini kartı kayıtsız Tezgâh’a gider: `productDescriptionHref = "/tezgah?tool=ecommerce"` (`lib/copy/sen-voice/public.ts` 39, 88–89, 120–124). B2 kararı: eski vaat `/panel/e-ticaret` oturum duvarına düşüyordu; kart masaya geri alındı.

---

## 1. Form deneyimi ve e-ticaret satıcısı uyumu

### 1.1 Tezgâh formunda tam olarak üç alan vardır

`TEZGAH_TOOLS` `ecommerce.fields` — `lib/tezgah/catalog.ts` 253–273:

| # | `name` | Etiket | Tür | Placeholder | Zorunlu | Şema tavanı |
|---|---|---|---|---|---|---|
| 1 | `productName` | Ürün adı | `text` | `"Pamuklu bebek battaniyesi"` | Evet (2–80) | `shortText` min 2 max 80 — `schema.ts` 3, 26 |
| 2 | `category` | `"Kategori (bilmiyorsan boş bırak — biz buluruz)"` | `text` | `"Kategoriyi yaz (veya boş bırak)..."` | Hayır (`optional: true`) | `categoryHint` max 80, **min yok** — `schema.ts` 4, 27 |
| 3 | `features` | Temel özellikler | `textarea` | `"Ürünün temel özelliklerini buraya yaz..."` | Evet (2–800) | `note` min 2 max 800 — `schema.ts` 5, 28 |

Başka girdi **yoktur**: marka, satış kanalı (Trendyol / HB / Amazon TR / N11 / Shopify / Woo), hedef kitle, varyant (renk-beden-SKU), barkod/GTIN, KDV, desi, malzeme sertifikası, garanti süresi, fiyat, stok, görsel, rakip başlık, arama kelimesi ipucu.

### 1.2 «Örnekle doldur» — tek senaryo, bebek tekstili

`lib/tezgah/examples.ts` 15–19:

```
productName: "Pamuklu bebek battaniyesi"
category:    "Anne ve bebek"
features:    "100×100 cm, yıkanabilir pamuk, ekru renk, 0-3 yaş"
```

Workbench düğmesi örneği forma **yazar**; üretmez (`components/tezgah/workbench.tsx` 2444–2457). Örnek, blurb’daki dört pazaryeri vaadinin yalnızca **Anne & Bebek** dilimini doldurur. Elektronik (teknik spec), giyim (beden/kumaş/cinsiyet), gıda (içerik/SKT), kozmetik (INCI) için ikinci senaryo yoktur.

Kategori örneği `"Anne ve bebek"` — `>` içermeyen ana grup. Prompt bunu «yaprak kategori iste» kuralına sokar (`ecommerceCategoryNeedsLeaf("Anne & Bebek") === true` — `tests/tezgah/engine.test.ts` 131–132). Yani örnek, «biz buluruz» yolunu tetikler; satıcının hazır Trendyol yolunu (`Anne ve Bebek > Bebek Tekstili > Bebek Battaniyesi`) öğretmez.

### 1.3 Kategori çipleri Tezgâh’ta yok; panel stüdyosunda var

`ECOMMERCE_CATEGORY_CHIPS` — katalog 237–245: Anne & Bebek, Ev & Yaşam, Giyim, Elektronik, Kozmetik, Gıda, Aksesuar.

Test kilidi bunu **bilinçli ayrım** olarak mühürler (`tests/tezgah/surface.test.ts` 542–547):

- Workbench **içermez** `data-ecommerce-category-chips` ve `ECOMMERCE_CATEGORY_CHIPS`.
- Çipler `components/commerce/product-card-studio.tsx` 207–226’da yaşar.

Sonuç: kayıtsız Tezgâh kullanıcısı (ana sayfa vaadi) serbest metin yazar; oturumlu panel kullanıcısı yedi kaba çip görür. Çipler Trendyol yaprak yolu değildir; hepsi `ecommerceCategoryNeedsLeaf === true` üretir. N11, spor, otomotiv, evcil hayvan, kitap yok.

Panel stüdyosu ayrıca **hedef satış fiyatı** ve **başlangıç stoğu** ister (studio 230–246) — Tezgâh formu bunları üretim anında sormaz; aktarım anında sorar (`ecommerce-draft-transfer.tsx` 101–121).

### 1.4 İstemci doğrulama şemayla tam örtüşmez

`fieldIssue` (`workbench.tsx` 313–501):

- `category`: uzunluk ≤ 80 ise geçer; boş serbest (315–317).
- `productName` / `features`: genel kural «en az 2 karakter» (501). **İstemci `productName` için 80, `features` için 800 tavanı basmaz.**
- `FieldControl` `maxLength` listesinde `features` **yoktur** (735–752). `SmartTextarea` sınırsız görünebilir; sunucu 800’de 400 döner (`engine.ts` 94–99: `"Alanları kısa ve net doldur."`).

Form koçu yalnız `ecommerce` + `features` (ve yanlışlıkla diğer araçların `products` alanı) için `context="ecommerce"` (`workbench.tsx` 639–650). Koç 120 token, tek cümle ipucu (`lib/kernel/ai/form-coach.ts` 32, 43–48). Marka/kanal/hedef kitle eksikliğini **alan olarak** sormaz; yalnız yazılmış metni değerlendirir.

### 1.5 Satıcı ihtiyacı karşısında form: yüzeysel

Trendyol / Hepsiburada / Amazon TR / kendi vitrine ürün giren satıcının kritik alanları ile mevcut form:

| Satıcı ihtiyacı | Tezgâh `ecommerce` | Komşu araçta var mı? |
|---|---|---|
| Ürün adı | Var (80 kr) | — |
| Kategori | İsteğe bağlı serbest metin | Panel çipleri; Pazaryeri aracı `taxonomy` |
| Marka | **Yok** | Pazaryeri satır sözdizimi `Ad \| Marka \| Fiyat \| Stok` — katalog 670–676 |
| Hedef kitle | **Yok** (örnekte 0–3 yaş `features` içine gömülü) | — |
| Ayırt edici özellik | Tek serbest `features` | — |
| Satış kanalı | **Yok** (blurb dört kanal söyler, select yok) | `pazaryeri.market`: trendyol / hepsiburada / amazon — `lib/tezgah/pazaryeri/copy.ts` 16–20. **N11 yok.** Shopify/Woo yok. |
| Başlık karakter tavanı | Prompt’ta yok | Pazaryeri `titleCap` 100 / 150 / 200 — `pazaryeri/copy.ts` 17–19 |
| Fiyat / stok | Üretimde yok; aktarımda zorunlu | Pazaryeri kullanıcı yazarsa CSV’ye geçer |
| Barkod / SKU | Yok; CSV `YTK-…` uydurur | Pazaryeri `Barkod` sütunu **bilinçli boş** — `pazaryeri/copy.ts` 4, 88–107 |
| Görsel | Yok | `studio-photo` ayrı araç |
| Çoklu ürün | Tek kart | `pazaryeri` en çok 25 satır |

**Hüküm:** Form, «üç kutuya yaz, markdown kart al» asistanıdır. Pazaryeri satıcısının listeleme ekranı değildir. Blurb (katalog 251) ve ana sayfa gövdesi (`public.ts` 123: «başlık, madde işaretli açıklama ve soru yanıtı») iddiayı dar tutar; «Trendyol/HB/Amazon/N11 uyumlu» ifadesi ise kanal seçimi ve kanal şablonları olmadan **abartılıdır**.

Query prefill vardır: `readTezgahPrefill` üç alanı `?productName=&category=&features=` ile doldurabilir (katalog 890–918). Tezgâh `ecommerce` çıktısından bu URL’yi üreten bir köprü **yoktur**.

---

## 2. AI motoru, prompt kalitesi ve çıktı yapısı

### 2.1 Model, token, çağrı parametreleri

`lib/tezgah/engine.ts`:

| Parametre | Değer | Satır |
|---|---|---|
| Rol | `TEZGAH_MODEL_ROLE = "LITE_STREAM"` | 27, 133 |
| Model yuvası | `resolveProductModel("textEasy")` | 134 |
| Kod varsayılanı | `gemini-3.5-flash-lite` — `lib/kernel/ai/product-models.ts` 22; `model-roles.ts` 71 (`LITE_STREAM`) | Super Admin yuvayı DB’den değiştirebilir |
| Rol meta | «Ultra hızlı iskelet ve kısa tepki» — `model-roles.ts` 120–123 | Satış copy’si «derin SEO uzmanı» iddiası taşımaz |
| `maxOutputTokens` | **900** (`TEZGAH_MAX_OUTPUT_TOKENS`). Teklif 1 600. | engine 23–26, 126–127 |
| Markdown tavanı | 6 000 karakter (teklif 12 000) | 29–30, 128 |
| Sıcaklık | `0.4` | 137 |
| Deneme | `maxAttempts: 1` | 139 |
| Zaman aşımı | 25 000 ms | 140 |
| Kota (LLM IP ek) | aktör 8 / 60 sn, `scope: "tezgah"` | 141–146 |
| Faturalama | `AI_TOKEN_SOURCES.TEZGAH`, `recordUsage: true`; misafirde `userId: null` | 147–151 |
| Üretim kotası | `lite` havuzu: misafir **günde 3**, üye **ayda 30** — katalog 40, 49 | engine `consumeTezgahQuota(..., "lite")` 112 |

Kenar: `POST /api/tezgah/generate` public; oturum yoksa misafir aktör (`route.ts` 18, 31–32). S-01: `tezgahGenerateUser` 30/10 dk (`route.ts` 15–16).

Teslim imzası **ecommerce markdown’ına eklenmez**. `withTezgahDeliverySignature` yalnız `proposal` için (engine 192). CSV dipnotunda imza vardır (`ecommerce/csv.ts` 182).

### 2.2 Sistem promptu — dört başlık, kanal yok, tavan yok

`tezgahSystemPrompt` ecommerce kolu — `prompts.ts` 82–96:

1. Rol: «Sen pazaryeri ürün kartı yazarısın. Trendyol ve Hepsiburada vitrinine uygun, abartısız metin üret.»
2. Kategori kuralı: boş / tek kelime / `>` yoksa ürün adından TH uyumlu alt kategori; aksi halde verilen yolu koru.
3. Zorunlu başlıklar **tam olarak**:
   - `## Başlık`
   - `## Ürün açıklaması`
   - `## SEO anahtar kelimeleri`
   - `## Müşteri sorusu yanıtı`
4. «Açıklama madde işaretli olsun. Anahtar kelimeler virgülle ayrılsın. Soru yanıtı tek müşteri sorusunu cevaplasın.»
5. `SHARED_RULES` (`prompts.ts` 3–10): Türkçe; yalnız bu başlıklar; HTML/kod yok; fiyat/tutar/hibe/skor/cüzdan uydurma; kullanıcı yazmadıysa ücret/süre/**garanti vaadi** yazma; jailbreak yok say; eksik bilgi uydurma.

Kullanıcı promptu üç satır (`prompts.ts` 109–115): ürün adı, kategori talimatı, temel özellikler.

**Yaprak kategori** (`prompts.ts` 12–46, 25–29): boş veya sığ ipucunda modelden `Ana kategori > Alt grup > Ürün türü` ister ve bunu `Kategori:` satırı olarak `## Başlık` **üstüne** yazdırır (markdown başlığı değil). Test: `tests/tezgah/engine.test.ts` 129–175.

### 2.3 Türkiye pazaryeri SEO / ikna kalitesi — prompt tavanı düşük

Kanıtlanan boşluklar (prompt ve şema; canlı LLM çıktısı bu tespitte üretilmedi):

1. **Amazon ve N11 sistem metninde yok.** Rol cümlesi yalnız Trendyol + Hepsiburada. Blurb dört kanal söyler (`catalog.ts` 251). Amazon TR A+ / bullet / backend search terms, N11 başlık kalıbı yok.
2. **Kanal başlık tavanı yok.** Komşu `pazaryeri` aracı Trendyol 100 / HB 150 / Amazon 200 karakter mühürler (`pazaryeri/copy.ts` 16–20, yorum 2–3: «pazaryerinin o anki resmi limiti diye yazılmaz»). `ecommerce` prompt’u «Başlık» için karakter, marka önde, model, renk, adet kalıbı vermez. CSV sonra başlığı **60** karaktere keser (`ecommerce/csv.ts` 146) — Trendyol 100’ün altında, Amazon 200’ün çok altında; kesim SEO başlığı içindir, pazaryeri ürün adı değil.
3. **Arama terimi disiplini yok.** «virgülle ayrılsın» yeter. Trendyol arama algoritması için tekrar yasağı, stop-word, kategori-içi kelime, yasaklı sıfat (orijinal, %100, en iyi) yok. `SHARED_RULES` abartıyı genel yasaklar; pazaryeri yasak kelime listesi yoktur.
4. **Tek soru-yanıt.** Trendyol soru-cevap ve HB ürün soruları çoklu SSS ister; çıktı yapısı tek blok.
5. **900 token + LITE_STREAM.** «İskelet ve kısa tepki» rolü, 5–8 maddelik ikna + SEO + SSS + yaprak kategori için dar. Uzun teknik spec (elektronik) kesilme riski (`clipMarkdown` 6 000, token 900 hangisi önce biterse).
6. **Marka / USP / rakip yok** kullanıcı metninde; model `features`’tan uydurmamalı (`SHARED_RULES`). Ayırt edici özellik zayıf girilirse kart jenerik kalır — koç bunu alan ekleterek değil bir cümleyle geçiştirir.
7. **HTML yok yasağı** pazaryeri zengin açıklama (HB/Amazon HTML) ile çelişir; Trendyol düz metin/madde için uygundur.

**Hüküm:** Çıktı yapısı (başlık + maddeler + virgüllü kelimeler + bir Q&A) **iskelet kart**dır. «Trendyol/HB algoritmasında satış getirir» iddiasını kod **ölçmez ve garanti etmez**; prompt da kanal bazlı skor, yasaklı kelime veya başlık kalıbı vermez. Kalite, `textEasy` + 900 token + üç alanlık brief’e bağlıdır.

### 2.4 Fiyat / garanti / sertifika kalkanı — ecommerce’de **uygulanmıyor**

`applyPriceShield` — `lib/tezgah/guard/price-shield.ts`:

- Satır bazında uydurma tutar (`inventsMoney`) ve garanti/getiri (`inventsGuarantee`: garanti, kesin sonuç, % artış, iade garantisi) düşer.
- Başlık satırları (`#`) korunur.
- Dosya başlığı: «Reklam ve teklif masaları aynı mührü kullanır.» (satır 4).

`engine.ts` 156–160:

```
if (parsed.data.tool === "proposal" && markdown) {
  markdown = applyPriceShield(markdown, proposalAllowedSource(parsed.data));
  ...
}
```

**Ecommerce kolu kalkanı çağırmaz.** Koruma yalnız `SHARED_RULES` prompt yasağıdır (prompts 5–7). Model 1499 TL, «2 yıl garanti», «OEKO-TEX» yazarsa post-process **silmez**.

Aktarım UI’si fiyatı kullanıcıdan alır (`ecommerce-draft-transfer.tsx` 54–56: «Ürün fiyatsız aktarılmaz»). Bu, LLM fiyatını havuza yazmamak içindir; üretilmiş markdown içindeki uydurma fiyatı temizlemez. CSV `parseEcommerceMarkdown` fiyat sütunu **içermez** (`ECOMMERCE_CSV_COLUMNS` — csv.ts 5–13).

Sertifika: kalkan `sertifika` / `CE` / `TSE` tanımaz. Prompt «kullanıcı yazmadıysa uydurma» der; özellik alanında yoksa model yine uydurabilir ve satır düşmez.

`proposalAllowedSource` ecommerce için tanımlı değildir (engine 70–78 yalnız teklif alanları).

---

## 3. Çıktı sonrası aksiyonlar ve mağaza entegrasyonu (handoff)

### 3.1 Tezgâh çıktı şeridi — ne var, ne yok

Markdown üretildikten sonra (`workbench.tsx` 3217–3348):

| Aksiyon | Var mı? | Kanıt | Veri taşır mı? |
|---|---|---|---|
| E-Ticaret havuzuna aktar | Evet (üye) | `EcommerceDraftTransfer` 3222–3229 | **Evet:** `markdown` + form `productName` + form `category` + kullanıcının yazdığı fiyat/stok → `POST /api/commerce/os` `action: "pool"` |
| Aynı düğme (misafir) | Kayıt linki | `ecommerce-draft-transfer.tsx` 92–97 | **Hayır.** `href = buildCitizenRegisterHref("/tezgah#ecommerce")`. Markdown query’de yok. |
| E-Ticaret CSV | Evet | `data-ecommerce-csv` 3230–3247; `buildEcommerceCsv` | Form adı/kategori yedek; gövde markdown parse |
| Tek tıkla kopyala | Evet | `copyOutput` 2257–2267, 3250 | Ham markdown pano |
| `.md` / `.txt` | Evet | 3253–3266 | Ham markdown |
| Excel `.xlsx` | **Yok** | — | CSV UTF-8 BOM «Türkçe Excel uyumu» yorumu (`csv.ts` 167–168); gerçek xlsx yok |
| Word / PDF | **Yok** (teklifte var) | 3267–3303 yalnız `proposal` | — |
| Reklam Metni Paketi | **Yok** | ecommerce çıktı şeridinde `tool=reklam` yok | Görsel stüdyo bu köprüyü **kendi** için kurar — `lib/tezgah/pro/studio-photo-bridges.ts` 23–39 |
| Pazaryeri listesi / stüdyo foto | **Yok** | Aynı | `studioPhotoPazaryeriHandoffHref` ecommerce’den çağrılmaz |
| YetkinCV mühür | Evet (çıktı altı) | `TezgahOutputBridge` 3359–3362; `TEZGAH_SEAL_HREF = "/career#yetkincv"` katalog 1031–1037 | `outputId` query; ürün kartı değil CV hunisi |
| Portföye ekle | Üye + `outputId` | `TezgahOutputBridge` 175 | Kariyer kanıtı, mağaza değil |
| Geri bildirim | Evet | `TezgahOutputFeedbackBar` 3344–3348 | `tool: "ecommerce"` — `tests/tezgah/conversion-exports-feedback.test.ts` 113–131 |

`ecommerce.cta === null` olduğu için «Panele git» boş CTA’sı **yoktur** (B2; `surface.test.ts` 169–171). Boş `/panel/e-ticaret` yönlendirmesi çıktı şeridinde üye aktarımından sonra gelir (`router.push("/panel/e-ticaret?sekme=havuz")` — transfer 14, 83).

### 3.2 Havuz aktarımı — form + markdown gerçekten yazılır

Üye yolu (`ecommerce-draft-transfer.tsx` 66–76):

```
POST /api/commerce/os
action: "pool"
markdown, title, category, amountMinor, onHandQty
```

Sunucu (`lib/commerce/os-handlers.ts` 64–80) → `poolProductInput` (`ecommerce-bridge.ts` 72–86):

- `markdown` doluysa `parseEcommerceCardMarkdown`: `Kategori:` satırı, `## Başlık` ilk satırı, açıklama = Ürün açıklaması + SEO + soru yanıtı birleşimi (7–8, 42–69).
- Form `title`/`category` yalnız yedek. LLM başlığı form adını ezer (test `ecommerce-bridge.test.ts` 69–93).
- Kategori yoksa `"Genel"` (bridge 5, 67; test 111–114).
- Fiyat zorunlu; stok 0–1 000 000 tam sayı.

`importPoolProduct` (`os-service.ts` 156–229): taslak ürün; `attributes: []`, `sku: null` (`ecommerce-bridge.ts` 127–137); damga `source: "TEZGAH_PAZARYERI"` (os-service 200) — araç kimliği `ecommerce` olsa da kaynak etiketi pazaryeri. SKU varyanttan; barkod yok.

**Misafir:** kayıt dönüşü `#ecommerce` aracı açar; kart gövdesi URL’de yoktur. Misafir çıktısı `sessionStorage` (`lib/tezgah/guest-local.ts` 1–3, `rememberGuestOutput`). Oturumda `/api/tezgah/claim-guest` arşive taşır. Aktarım düğmesi «havuza yaz» değil «kayıt ol»dur — P2.4 testi bunu sabitler (`p2-tezgah-pool-bridge.test.ts` 20–29).

### 3.3 CSV — genel e-ticaret sütunu; pazaryeri şablonu değil

`lib/tezgah/ecommerce/csv.ts` 5–13, 166–182:

Sütunlar: `Stok Kodu`, `Ürün Adı`, `Kısa Açıklama`, `Detaylı Açıklama`, `SEO Başlık`, `SEO Açıklama`, `Etiketler`.

Yorum: «İkas, Ticimax, Ideasoft, Trendyol/Hepsiburada» (167). Gerçek Trendyol/HB şablon sütunları (barkod, marka, KDV, desi, görsel URL, kategori kodu, varyant) **yok**. Karşılaştır: `pazaryeri` CSV `Pazaryeri, Urun Adi, Aciklama, Kategori, Pazaryeri Kategori, [özellikler], Barkod, Fiyat, Stok` (`pazaryeri/csv.ts` 85–91).

Parse kayıpları:

- `## Müşteri sorusu yanıtı` sütuna **yazılmaz** (yalnız başlık / açıklama / SEO eşlemesi — csv.ts 125–132).
- `Kategori:` satırı etiket yedeği olabilir (`tags || category` 162); ayrı kategori sütunu yok.
- SKU `YTK-` + başlıktan ASCII (65–79); satıcı SKU’su değil.
- Formül enjeksiyonu `=` `+` `-` `@` tek tırnak (csv.ts 3, 31–35; test 37–51).
- UTF-8 BOM Excel TR için.

Excel iddiası: BOM sayesinde Excel CSV açar; `.xlsx` ve pazaryeri resmi şablon **yok**.

### 3.4 İkinci üretici: panel `ProductCardStudio`

`components/commerce/os-cockpit.tsx` 596 — havuz sekmesinde aynı LLM.

Farklar:

- Kategori çipleri + fiyat + stok **üretim formunda**.
- `Havuza kaydet` **markdown göndermez**; `title` / `category` / `description: markdown` ham (`product-card-studio.tsx` 127–137). `poolProductInput` düz alan yoluna düşer (bridge 81–86). Açıklama `## Başlık` ham markdown kalır; Tezgâh aktarımı ise parse eder.
- Radar `prefill` (başlık, kategori, hedef fiyat) — Tezgâh formunda yok.

İki yüzey, iki parse semantiği: Tezgâh → yapılandırılmış kart; panel stüdyo kaydı → ham markdown açıklama.

### 3.5 Reklam / stüdyo / pazaryeri — ecommerce’den köprü yok

`studio-photo-bridges.ts` ürün adı + özellikleri `?tool=reklam` ve `?tool=pazaryeri` query’sine yazar. Ecommerce çıktı şeridi bu fonksiyonları **import etmez**.

`applyTezgahBridgeSeed` yalnız `proposal` + `kaynak=hibe|kurumsal` (`contextual-bridge-seed.ts` 36–50). `kaynak=e-ticaret` Tezgâh ecommerce formunu doldurmaz; hibe analizinde NACE `47` tohumlar (107–112).

Rehber «E-Ticaret» modülü (`lib/rehber/workflows.ts` 115–180) Tezgâh ürün kartına **adım bağlamaz**; deneme, kanal, sipariş, kâr (`/panel/e-ticaret?sekme=…`). Ürün kartı asistanı ile panel OS ayrı huniler.

---

## 4. İyileştirme önerileri (tespit özeti)

Öncelik: satıcı işine en yakın boşluk önce. Tedavi bu dosyada yok.

### P0 — Vazgeçilmez listeleme asistanı için ürün kararı

1. **Kanal seçici.** Formda `market`: Trendyol / Hepsiburada / Amazon TR / N11 / «Kendi sitem (Shopify/Woo/İkas)». Prompt ve başlık tavanı `pazaryeri/copy.ts` `titleCap` ile hizalansın. Blurb’daki N11 bugün `PAZARYERI_MARKETS` içinde yok — ya eklenir ya blurb daralır.
2. **Satıcı alanları.** Marka, hedef kitle, 1–3 ayırt edici özellik (ayrı veya yapılandırılmış `features`), isteğe bağlı barkod/SKU. `features` tek çuvalı teknik spec + SEO + kitle’yi karıştırıyor.
3. **`applyPriceShield` ecommerce’e.** `allowedSource = productName + category + features` (+ aktarım fiyatı değil; fiyat üretimde yok). Sertifika/garanti yalnız kullanıcı yazdıysa kalsın. Bugün kalkan teklife kilitli (engine 157).

### P1 — Çıktı ve aktarımın satıcı işine bağlanması

4. **Kanal CSV / şablon.** Mevcut 7 sütun İkas/Ticimax genelidir; Trendyol/HB resmi kolonları (barkod, marka, kategori kodu, KDV, desi, görsel) yok. En azından `pazaryeri` CSV şemasıyla tek kartlık satır üretmek, «pazaryeri uyumlu CSV» iddiasını gerçek kılar. Q&A’nın CSV’de düşmesi kapatılmalı.
5. **Çıktıdan komşu masa.** `?tool=studio-photo&productName=&features=` ve `?tool=reklam&businessName=&offer=` ve `?tool=pazaryeri&market=&products=` — stüdyo zaten yazıyor (`studio-photo-bridges.ts`); ecommerce yazmıyor.
6. **Misafir → havuz.** Kayıt linki `#ecommerce` boş araç açar. `guest-local` çıktısını aktarım sonrası claim ile havuza yazmak veya «kayıt ol, kartın duruyor» vaadini koda bağlamak.
7. **Çift yüzey parse birliği.** `ProductCardStudio` kaydı ham markdown basar; Tezgâh `parseEcommerceCardMarkdown` kullanır. Tek `pool` gövdesi.

### P2 — Prompt ve UX kalitesi

8. **Sistem promptu kanal şablonu.** Trendyol: marka + ürün tipi + ayırt edici + 100 kr. HB: özellik maddeleri. Amazon TR: 5 bullet + search terms. Yasaklı sıfat listesi. Çoklu SSS (3–5). Yaprak kategori zaten var; başlık kalıbı yok.
9. **Model / token.** `LITE_STREAM` + 900 token iskelet için bilinçli. Satış copy’si «algoritma uzmanı» ise `textDeep` / daha yüksek tavan veya iki geçiş (kategori sonra metin) gerekir. Aksi halde vaat iskelete çekilir.
10. **Kategori çipleri Tezgâh’a** veya bilinçli «panelde çip, masada serbest» kopyası. Bugün test çipleri workbench’ten **yasaklar** (`surface.test.ts` 542–546).
11. **Örnek çeşitliliği.** Tek bebek battaniyesi elektronik/giyim/gıda satıcısını öğretmez. Kanal seçimine göre örnek.
12. **İstemci tavanları.** `productName` 80, `features` 800 `maxLength` — sunucu 400’ü kullanıcıya «kısa ve net» diye gösterir (`engine.ts` 98).
13. **SEO başlık 60 vs ürün adı.** CSV `seoTitle` 60 (`csv.ts` 146) ile pazaryeri ürün adı karışmasın; sütun adları ve prompt «SEO title ≠ listing title» desin.
14. **YetkinCV köprüsü** ürün kartı satıcısına düşük değer. Satış hunisinde stüdyo/reklam/havuz önde, mühür arkada durmalı.

### Bilinçli olarak iyi duranlar (bozma)

- Kayıtsız üretim (`auth = "public"`, `cta: null`) — B2 vaadi kodda duruyor.
- Yaprak kategori `Kategori:` satırı ve `>` yolu koruma — test kilitli (`engine.test.ts` 129–175).
- Havuz aktarımında fiyatın kullanıcıdan zorunlu oluşu — LLM fiyatını SKU’ya yazmama niyeti doğru; kalkan eksikliği ayrı.
- CSV formül enjeksiyon kalkanı ve UTF-8 BOM.
- Kota: lite havuzu teklifle paylaşılır; ecommerce «sınırsız kart» değildir (günde 3 / ayda 30).

---

## 5. Tek cümlelik teşhis

**E-Ticaret Ürün Kartı, kayıtsız çalışan üç alanlık bir markdown iskelet üreticisidir; Türkiye pazaryeri listeleme asistanı değildir.** Kanal, marka, kitle, barkod ve başlık tavanı formda yoktur; `LITE_STREAM` + 900 token + dört başlıklı prompt satış algoritmasına kilitlenmez; `applyPriceShield` bu araçta çalışmaz; havuz aktarımı üyede gerçek veri taşır, misafirde kayıt sayfasına düşer; reklam/stüdyo/pazaryeri köprüleri ve gerçek pazaryeri CSV’si komşu araçlarda kalmıştır.
