# 5. Tezgâh — Diğer Aktif Araçlar — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** Sekme şeridindeki `proposal`, `tetkik` ve `ecommerce` **dışındaki** canlı araçlar: `mobil`, `studio-photo`, `pazaryeri`, `reklam`, `technical-drawing`, `saas-builder`. `dukkan` yalnız Mobil Vitrin fark tablosunda referans. `grant` masada değildir.  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`, `tests/`). Tedavi bu dosyada uygulanmaz.

---

## 0. Ürün kimliği ve masa sınırı

| Sabit | Kanıt |
|---|---|
| Katalog kimlikleri | `TEZGAH_NEXT_TOOL_IDS` — `lib/kernel/auth/tezgah-tool-next.ts` 8–20; `catalog.ts` `TEZGAH_TOOL_IDS` 149 |
| Sekme şeridi | `TEZGAH_DESK_TOOL_IDS` — `lib/tezgah/catalog.ts` 188–199 |
| İş grupları | `TEZGAH_DESK_GROUPS` — `lib/tezgah/desk-groups.ts` 7–18 |
| Varsayılan masa | `TEZGAH_DESK_DEFAULT = "tetkik"` — katalog 202 |
| Hibe | `grant` katalogda vardır (248–454) ama `tezgahRelocatedOsHref` ile `/panel/hibe?sekme=proje` — katalog 893–900. Masada **yoktur**. |

`dukkan` masadadır (Web & Görsel grubu) fakat bu raporun derin analizi dışındadır; önceki tespit `docs/07-tezgah-dukkan-tespit.md`.

---

## 1. Canlı araç envanteri ve kota/havuz haritası

### 1.1 Havuz sözlüğü (katalog)

`TEZGAH_TOOL_POOL` — `lib/tezgah/catalog.ts` 153–165:

| Havuz | Anlam | Kota |
|---|---|---|
| `lite` | Ortak üretim hakkı | Misafir günlük 3 (`TEZGAH_GUEST_DAILY_LIMIT` 41); üye aylık 30 (`TEZGAH_FREE_MONTHLY_CREDITS` 50); Pro 30 gün 500 (`TEZGAH_PRO_MONTHLY_CREDITS` 58) |
| `free_template` | Şablon önizleme | Önizleme düşmez; indirme **`lite` kapısından** geçer (`template-gate.ts` 16–21, 51–62) |
| `local` | Tarayıcı-içi | Hak düşmez (`isTezgahQuotaExemptPool` 171–173; rozet `TEZGAH_UNLIMITED_QUOTA_LINE` 144) |
| `tetkik` | (bu rapor dışı) | Ömür boyu 1 |

Şablon satırı: `"Önizleme ücretsiz · indirme 1 hak/kredi"` — katalog 131. Workbench aynı metni `dukkan` Basit ve `mobil` için basar (`workbench.tsx` 2984–2985).

### 1.2 Envanter tablosu (`proposal` / `tetkik` / `ecommerce` hariç)

| ID | Etiket | Masa grubu | Havuz (katalog) | Üretim ucu | `auth` | Motor | Kota gerçekliği |
|---|---|---|---|---|---|---|---|
| `mobil` | Mobil Vitrin (PWA) Oluşturucu | Web & Görsel | `free_template` | `POST /api/tezgah/mobil/generate` | `public` (route 20) | `generateMobilPage` — `mobil/engine.ts` | Önizleme ücretsiz; `delivery: "download"` `openTemplateGate(..., "lite")` |
| `studio-photo` | Görsel & Ürün Stüdyosu | Web & Görsel | `lite` | `POST /api/tezgah/studio-photo` | **`session`** (route 18) | `generateStudioPhotoPack` — `pro/studio-photo-engine.ts` | 1 `lite` hak + `generateImage`; **misafir kapalı** |
| `pazaryeri` | Pazaryeri Ürün Listesi | Liste ve web aracı | `lite` | `POST /api/tezgah/pazaryeri/generate` | `public` | `generatePazaryeriCatalog` | 1 `lite` hak; LLM `LITE_STREAM` / `textEasy` |
| `reklam` | Reklam Metni Paketi | Liste ve web aracı | `lite` | `POST /api/tezgah/reklam/generate` | `public` | `generateReklamPackage` | 1 `lite` hak; LLM `LITE_STREAM` / `textEasy` |
| `technical-drawing` | Ölçülü Ürün Şeması | Liste ve web aracı | `local` | **API yok**; `buildProStudio` istemcide (`pro/build.ts` 61–110) | Arşiv `POST /api/tezgah/outputs` oturum ister | Yerel SVG/DXF/PDF/ZIP | Kota yok |
| `saas-builder` | Web Widget'ı (Site Eklentisi) | Liste ve web aracı | `local` | **API yok**; `buildProStudio` (`pro/build.ts` 112–160) | Aynı arşiv ucu | Yerel HTML/JS/JSX/ZIP | Kota yok |

`PRO_STUDIO_TOOL_IDS = ["technical-drawing", "saas-builder"]` — katalog 209–210. Yorum açıkça `studio-photo` sunucu `generateImage` hattındadır.

### 1.3 Kota sapmaları (katalog vaadi ≠ runtime)

1. **`free_template` “sınırsız” değildir.** `tezgahPoolQuotaLine` şablon için `TEZGAH_TEMPLATE_QUOTA_LINE` basar (katalog 975–977). İndirme `consumeTezgahQuota(..., "lite")` — `template-gate.ts` 62. Katalog yorumu 126–129 ile uyumlu; “havuz anahtarı `free_template`” yanıltıcıdır: sayaç `lite`’tan düşer.
2. **`studio-photo` `lite` + oturum duvarı.** Misafir günlük 3 hakkı bu araçta **kullanamaz**. Workbench `studioLocked = active.id === "studio-photo" && !signedIn` (`workbench.tsx` 2336, 2932–2938).
3. **`studio-photo` kota çağrısında kimlik yok.** `generateStudioPhotoPack` `consumeTezgahQuota`’ya `email` / `emailConfirmedAt` geçirmez (`studio-photo-engine.ts` 103–109). `reklam` ve `pazaryeri` geçer (`reklam/engine.ts` 91–97; `pazaryeri/engine.ts` 195–201). Üye/Pro/kredi hattı sapması riski.
4. **Yerel araçlar ücretsiz sonsuz üretim** + oturumlu arşiv (`outputs/route.ts` 18–23). Ticari tavan yok; kötüye kullanım maliyeti sıfır.

---

## 2. Derin analiz — form + motor + çıktı + handoff

### 2.1 Mobil Vitrin (PWA) Oluşturucu (`mobil`)

#### Form

Katalog 576–629: `businessName`, `sector` (`DUKKAN_SECTORS`), `place`, `whatsapp`, `services`, isteğe bağlı `hours`, `tone`. **Yok:** seviye, paket, SSS, yorum, vitrin görseli, adres, e-posta, konum. CTA `null`.

Şema `mobilGenerateRequestSchema` — `mobil/schema.ts` 26–48: sektör/ton/numara/hizmet kuralları dükkan ile ortak. `delivery` varsayılan `"preview"` (36).

Örnek `TEZGAH_EXAMPLES.mobil` — `examples.ts` 36–43: Karaoğlu Fırın; `hours` dolu değil.

#### `dukkan` ile fark (kanıt)

| Boyut | `dukkan` | `mobil` |
|---|---|---|
| Motor | LLM + HTML şablon (`dukkan/engine.ts`) | **Şablon; AI maliyeti yok** (`mobil/engine.ts` 75–76) |
| Seviye | Basit / Standart / Kurumsal | Yok (tek iskelet) |
| Önizleme | Masaüstü + mobil çerçeve | Yalnız telefon çerçevesi (`mobil-preview.tsx` 86–95) |
| Yayın UI | «Bu Siteyi Yayına Al» → `/tezgah/sitelerim` (`dukkan-preview.tsx` 160–161) | **Yok.** Backend `HOSTED_SITE_TOOL_KEYS = ["dukkan", "mobil"]` (`hosting/site-gate.ts` 14) ve `publish.ts` 62 `mobil` arşivini kabul eder; önizleme köprüsü yayın CTA’sı basmaz |
| Paket | HTML + ZIP | HTML + `manifest.json` + PNG ikonlar + `sw.js` + rehber ZIP (`mobil/render.ts` 345–355) |
| Betik | Dükkan da XSS mührü | HTML’de `<script>` yok; SW kayıt satırı rehbere bırakılmış (287–335) |

#### PWA üretimi gerçek mi?

**Evet, statik PWA iskeleti gerçektir; “uygulama fabrikası” değildir.**

- `buildMobilManifest` — `render.ts` 60–86: `name`, `short_name` (≤12, `mobilShortName` 41–48), `start_url: "./index.html"`, `display: "standalone"`, `theme_color`, 192/512 `any` + `maskable` ikonlar.
- PNG ikonlar kütüphanesiz üretilir (`mobil/icon.ts` 1–5, 52–53): iki renkli halka+sap glifi; kullanıcı logosu yok.
- `MOBIL_SERVICE_WORKER` — `render.ts` 288–304: cache-first GET. **Sayfaya gömülmez.** Rehber 327–335: `</body>` öncesi `navigator.serviceWorker.register` satırını yayıncı ekler; eklersen «Sıfır Script» mührü düşer.
- Mühürler `inspectMobilSeals` 130–148: viewport, xss, conversion (WhatsApp+tel), tabbar ≥4 `<a>`, manifest link + apple-touch, semantik SEO. Sahte Lighthouse yok (`copy.ts` 17–25).
- Teslimat 500 KB tavanı `TETKIK_HTML_BUDGET_BYTES` (`inspectMobilDelivery` 151–163).

#### Önizleme / indirme / yayın

1. Workbench ilk POST `delivery: "preview"` (`workbench.tsx` 2131–2132). Motor filigranlı `previewHtml` döner; `html`/`manifest`/`zipBase64` `null` (`engine.ts` 133–150).
2. «indir» `onRequestDownload` ikinci POST `delivery: "download"` (`workbench.tsx` 1705–1747; `mobil-preview.tsx` 130–140). Kapı geçince ZIP + tek HTML + manifest iner.
3. Tek `mobil-vitrin.html` indirmesi **PWA değildir** (manifest ve `icons/` yok). Gerçek paket ZIP’tir.
4. Hosting: tam teslimat arşive yazılır (`mobil/generate/route.ts` 53–62, yalnız `delivery === "full"`). Yayın UI dükkandadır; mobil çıktı «Yayındaki Sitelerim» listesine **el ile** girebilir (`owner-board.ts` 92 `toolKey in dukkan|mobil`) ama masadan tek tık yok.

#### Handoff

`mobilWebsiteHandoffHref` → `dukkan` (`mobil/bridges.ts` 8–24). `dukkanReklamHandoffHref` — `mobil-preview.tsx` 74, 151–152.

#### Sürtünme

- 3–5 hizmet satırı zorunlu (`parseDukkanServices` `dukkan/schema.ts` 167–179; `workbench.tsx` 489–502).
- WhatsApp `905XXXXXXXXX` penceresi (`renderMobilHtml` 180–181).
- Filigranlı önizleme; indirme hak yer. Misafir 3 günlük hakkını ZIP için yakabilir.
- AI kopya yok: sektör `lead`/`body` sözlük cümleleri (`render.ts` 247, 261).
- `cta: null` — dükkanın «E-Ticaret Mağazası Aç» köprüsü yok.

---

### 2.2 Görsel & Ürün Stüdyosu (`studio-photo`)

#### Form

Katalog 703–736: `productName`, `features`, `scene` (`STUDIO_SCENES`), `galleryCount` 3–8. CTA `null`.

Şema `studio-photo-schema.ts` 12–23: features **max 400**. Ecommerce features **800** (`schema.ts` 19–22). Workbench `features` textarea `maxLength` **her araçta** ecommerce 800 (`workbench.tsx` 779–780) → stüdyo formunda 401–800 karakter istemci geçer, sunucu 400 ile düşer.

Örnek: bebek battaniyesi + `trendyol-white` + 4 kare (`examples.ts` 55–60).

#### Gerçek görsel mi, prompt mu?

**İkisi birden; piksel üretimi gerçektir, galeri vaadi yarımdır.**

1. `buildStudioPrompt` İngilizce katalog fotoğraf promptu (`studio-photo.ts` 151–170): yazısız fon, marka/logo yasağı.
2. Motor `generateImage` rol `IMAGE_GEN` (`studio-photo-engine.ts` 148–168). Model mühürü `ACADEMY_SEALED_MEDIA_MODEL.IMAGE_GEN = "gemini-3.1-flash-image"` (`model-roles.ts` 60, 72; gümrük `llm-gateway.ts` 404–425). Sağlayıcı Gemini adapter.
3. **Tek kare.** `galleryCount` 3–8 seçilir; `generate` bir kez çağrılır. Kılavuz açık: «Bu paket tek ana görsel üretir. Galeri sırası sonraki kareler için çekim/düzenleme planıdır.» (`studio-photo.ts` 290–291).
4. Çıktı: PNG (`urun-gorseli.png`) + `galeri-kilavuzu.md` + `seo-alt-metinleri.md` + prompt’lu `gorsel-studyo.md` ZIP (`buildStudioPhotoZip` 320–329).
5. «Kural denetimi» satırları kısmen **önceden `pass: true`** (beyaz fon, yazısız kare 192–229). Oran/çözünürlük yalnız PNG IHDR ölçülürse gerçek (`readPngDimensions` 117–148). Hedef 1200×1800 (Trendyol) sağlayıcı çıktısından büyük olabilir; kural «hedefe yakın ölçeklenir» der (221) — **yeniden örnekleme kodu yok**.

#### Kota / oturum

Route `auth = "session"` (18). Kota `lite` düşer; boş görselde iade (`engine.ts` 121–136, 171–174). Cüzdan yazılmaz. Rate limit 4/dk (`scope: "tezgah-studio-photo"` 156–160). Timeout 90s.

#### `ecommerce` handoff

`ecommerceStudioPhotoHref` — `ecommerce/bridges.ts` 4–13: `productName` + `features` (slice 800). **`scene` ve `galleryCount` yok.** Workbench stüdyo açılışında varsayılan sahne/galeri doldurulur (`workbench.tsx` 1165–1171) — kanıt: `if (id === "studio-photo" && !seeded.scene)`. Prefill `readTezgahPrefill` select’i yalnız katalog option eşleşirse yazar (katalog 930–934); boş scene → istemci default.

Risk: features 400–800 karakter → stüdyo 400 şema reddi.

Pazaryeri → stüdyo `pazaryeriStudioPhotoHandoffHref` (`pazaryeri/bridges.ts` 5–22): `scene` market’ten (`studioSceneFromMarket`), `galleryCount: "4"`. Features kategori · marka; ürün fiziksel özellikleri kaybolabilir.

Reklam → stüdyo `reklamStudioPhotoHandoffHref`: `scene: "ad-square"` (`reklam/bridges.ts` 23–37).

#### İndirme / kullanım

`StudioPhotoCard` (`pro-studio-preview.tsx` 181–255): PNG, ZIP, kılavuz MD, kopyala. Köprüler: «Pazaryeri Kataloğuna Ekle», «Bu Görselle Reklam Paketi». **Görsel pazaryeri/reklam formuna gömülmez** — yalnız metin query. Stüdyo görseli reklam motoruna piksel olarak gitmez (reklam LLM metin; «görsel brif» metindir).

Stüdyo → pazaryeri `studioPhotoPazaryeriHandoffHref` 5–20:

```
products = features.includes(productName) ? features : `${productName} | ${features}`
```

`parsePazaryeriProducts` her blokta **`Kategori:` satırı zorunlu** (`parse.ts` 237–239) ve blok en az 2 satır (167). Handoff tek satır, kategori yok → parse `null` → «Alanları kısa ve net doldur.» **Kırık köprü.**

---

### 2.3 Pazaryeri Ürün Listesi (`pazaryeri`)

#### Form

Katalog 679–701: `market` (Trendyol / Hepsiburada / Amazon — `pazaryeri/copy.ts` 16–20), `products` textarea. Placeholder boru formatı. **N11 yok** (ecommerce blurb dört kanal vaat eder). CTA `null`.

Şema: `products` 2–`PAZARYERI_MAX_INPUT` (14_000) (`schema.ts` 12–15; `copy.ts` 14). İstemci `maxLength` **4000** ve `fieldIssue` 4000 (`workbench.tsx` 513–514, 785–786). 25 ürün × ~500 karakter sunucuya sığar, UI keser.

#### Satır formatı (geliştirici sözdizimi)

`parse.ts` 114–157, 159–252:

```
Ad | Marka | Fiyat | Stok
Kategori: ...
Renk: ...
```

Kurallar:

- Bloklar **boş satırla** ayrılır (`splitBlocks` 54–59).
- İlk satır düz ad **veya** en çok 4 boru parçası. 5+ boru → `null`.
- Sonraki satırlar `Anahtar: Değer`. Kategori yoksa ürün düşer.
- Canonical kolonlar: Renk, Beden, Malzeme, Olcu, Agirlik, Desen, Cinsiyet, Yas (7–16). Diğerleri `Diger`.
- Barkod anahtarları yutulur, CSV’ye yazılmaz (`BARCODE_KEYS` 19; CSV kuyruk `Barkod` her zaman boş — `csv.ts` 106).
- Fiyat/stok yalnız kullanıcıdan; LLM user prompt’unda fiyat yok (`prompts.ts` 20–32).

Örnek (`examples.ts` 51–53) **tek ürün**, doğru format. 25 ürün örneği yok. Coach `tezgahCoachEnabled` yalnız proposal/ecommerce/grant (`workbench.tsx` 690–692) — pazaryeri alanında akıllı yardım kapalı; `products` context’i yine `"ecommerce"` (684–686).

#### Motor

`LITE_STREAM` + `textEasy`, 3200 token, 45s (`engine.ts` 21–23, 233–256). Model yalnız `## 1` / `Başlık:` / `- madde`. `sealRows` sıra numarası, para uydurma, barkod/stok sızıntısı süzgeci (98–148). Taksonomi kodda (`taxonomy.ts` 163–186): katlanmış anahtar skoru; eşleşmezse boş yol. Sözlük kaba (anne-bebek, giyim, ev, elektronik…); yaprak kategori / Trendyol kategori ID yok.

Başlık tavanı bizim sınır: TY 100, HB 150, Amazon 200 (`copy.ts` 16–20) — «pazaryerinin resmi limiti» diye yazılmaz.

#### Çıktı

CSV UTF-8 BOM + formül kaçışı (`csv.ts` 76–117). Word/PDF (`pazaryeri-preview.tsx` 123–145). Misafir «Master SKU Havuzuna Aktar» kayıt duvarı (159–169); üye `MasterSkuTransfer`.

#### `ecommerce` ile çakışma / tamamlama

| | `ecommerce` | `pazaryeri` |
|---|---|---|
| Adet | 1 ürün kartı | En çok 25 satır |
| Kanallar | TY, HB, Amazon, **N11** | TY, HB, Amazon |
| Çıktı | Markdown kart + eticaret CSV + panel aktarım | Katalog CSV/DOCX/PDF + SKU havuzu |
| AI | Tam kart (başlık, madde, Q&A, kelimeler) | Yalnız başlık + satış maddesi |
| Fiyat/stok | Formda yok (aktarımda) | Kullanıcı boru/satır ile |

Tamamlar: toplu liste vs tek kart. Çakışır: aynı satıcı iki araca da «ürün yaz» diye bakıyor; köprü **ecommerce → pazaryeri yok**. ecommerce → stüdyo/reklam var (`workbench.tsx` 3314–3333).

#### Handoff kırıkları

- Stüdyo → pazaryeri: kategori satırı yok (yukarı).
- Teknik şema → pazaryeri `technicalDrawingPazaryeriHandoffHref` 25–44:  
  `` `${productName} | Ölçü: ${dims} | ${material}` ``  
  Parser bunu `Ad | Marka | Fiyat` okur. Malzeme fiyat değildir → `parseTlToMinor` `undefined` → `parseProductHead` `null` (`parse.ts` 143–146). Kategori yok. **Kırık.**
- Pazaryeri → reklam: `sector: "eticaret"`, `place: "Türkiye"`, `aim` query’de yok (`pazaryeri/bridges.ts` 41–47). Kullanıcı amaç seçmeden üretirse select boş kalır (`fieldIssue` 484–487).

---

### 2.4 Reklam Metni Paketi (`reklam`)

#### Form

Katalog 631–677: `businessName`, `sector` (dükkan sektörleri), `place`, `aim` (WhatsApp / ara / ziyaret — `reklam/copy.ts` 23–27), `offer`, isteğe bağlı `budgetTl`. Blurb: «Metin karakter sınırına sığar.» CTA `null`.

Örnek: Karaoğlu Fırın, `aim: whatsapp`, «İkinci poğaça bedava» (`examples.ts` 44–50). **Bütçe örneği yok.**

#### Motor ve kalkan

`generateReklamPackage` — `reklam/engine.ts`. LLM `LITE_STREAM` / `textEasy`, 2400 token (`26–27`, 127–150).

**`applyPriceShield` fonksiyonu bu motorda çağrılmaz.** `proposal`/`ecommerce` `engine.ts` 167–174’te çağırır. Reklam `inventsMoney`’yi `sealReklamPackage` / `lineKept` üzerinden kullanır (`reklam/guard.ts` 1, 42–47). Aynı kalkanın satır süzgeci; tam markdown `applyPriceShield` değil.

Ek kalkanlar: sahte metrik regex (CPC/CTR/ROAS…) `METRIC` 18–19; yabancı amaç CTA `foreignCta` 32–39; Google 30 / 90, Meta başlık 40 / birincil 125 birim kırpma (`copy.ts` 13–16; `clipReklamUnits` 49–59). Bütçe yüzdeleri kod sabiti 60/25/15 (`copy.ts` 19–21, 88–114); model bütçe yazmaz (`prompts.ts` 37).

Zorunlu mühür: 3 varyant × (3 Google başlık, 2 açıklama, Meta başlık+metin, ≥3 kelime, ≥2 negatif, kadraj/üst yazı/gizlenecek). Eksik → kota iadesi (`guard.ts` 172–184, 294–302).

#### Google / Meta format uygunluğu

**Kısmen. Editör’e yapıştırılabilir taslak; resmi şablon değil.**

Google CSV (`reklam/csv.ts` 26–35, 47–59): Campaign, Ad Group, Headline 1–3, Description 1–2, Keywords. **Yok:** Final URL, Path1/Path2, RSA 15 başlık / 4 açıklama, kampanya türü, eşleme türü, negatif ayrı sütun. 30/90 karakter **RSA tavanına** uyar; adet Google’ın 15/4 stoğunun alt kümesi.

Meta CSV (`37–45`, 62–73): Campaign Name, Ad Set Name, Ad Name, Primary Text, Headline, Call To Action, Creative Brief. CTA Türkçe «WhatsApp’tan yaz» vb. (`REKLAM_AIM_CTA`) — Ads Manager enum (`WHATSAPP_MESSAGE`, `CALL_NOW`, `LEARN_MORE`) değil. Instagram/Facebook birincil metin 125 bazı yerleşimlerde dar; feed primary daha uzun olabilir — ürün 125’te kilitli. Description (27) yok.

Son satır `# Yetkin teslim imzası` (`csv.ts` 23) — bazı içe aktarıcılar yorum satırını reddedebilir.

#### Handoff alımı

- Tetkik → reklam: workbench banner `handoff?.kind === "reklam"` (`workbench.tsx` 2557–2566). Amaç kullanıcıda kalır.
- Ecommerce → reklam: `businessName=ürün`, `sector=eticaret`, `place=Türkiye`, `offer=features` (`ecommerce/bridges.ts` 16–26). **aim yok.**
- Dükkan/mobil → reklam: hizmet listesi offer (`dukkan/bridges.ts` 5–26).
- Stüdyo → reklam: `offer = "Görsel konsept: …"` (`studio-photo-bridges.ts` 24–39); piksel gitmez.
- Çıkış: reklam → dükkan (whatsapp **yok**, services=offer); reklam → stüdyo `ad-square`.

---

### 2.5 Ölçülü Ürün Şeması (`technical-drawing`)

#### Form ve motor

Katalog 738–790: mm cinsinden W/H/D, isteğe bağlı malzeme, tolerans, montaj adımları. Örnek Meşe raf 120×80×40 (`examples.ts` 61–67) — **adımlar/tolerans boş**; varsayılan tolerans `±0.5 mm` (`technical-drawing.ts` 13, 50–55).

Yerel SVG üç görünüş + ölçek + desi (`computeVolumeAndDesi` 58–69). `buildProStudio` ölçü 1–10000 tam sayı (`build.ts` 68–73). ZIP: SVG, DXF, PDF, `URETIM_NOTU.md`. Kota yok.

Ticari değer: imalatçıya kaba ortografik şema; CAD/CAM değil. Desi kargo için işe yarar.

#### Handoff

Saas cargo köprüsü query ile düzgün (`technical-drawing-bridges.ts` 4–22). Pazaryeri köprüsü kırık (2.3).

Eksik: ecommerce / stüdyo köprüsü yok (ölçü görsele veya ürüne gitmez).

---

### 2.6 Web Widget'ı / Mini SaaS (`saas-builder`)

#### Form ve motor

Katalog 792–832: `platform` (HTML / WordPress / React), serbest `feature`, `widget` (8 araç — `options.ts` 72–81), `title`, `detail`.

`guessSaasWidgetFromFeature` anahtar kelime skoru (`saas-builder.ts` 75–115); workbench kullanıcı widget seçtiyse kilitlemez (`workbench.tsx` 1156–1177).

`buildSaasWidget` **çalışır HTML + widget.js + App.jsx** basar; ağ yok (dosya başı 1–4). Sayaç `detail` `YYYY-AA-GG` ister; API widget `https` URL (`build.ts` 120–125). ZIP + 3 adımlı kurulum rehberi (`saas-builder.ts` 130–176).

Sekiz widget gerçek hesap/form iskeleti (kargo desi, marj, fiyat, WhatsApp sipariş, randevu, sayaç, SSS, JSON kart). WordPress «HTML bloğuna yapıştır» rehberi; plugin/shortcode yok. React tek `App.jsx`.

Kota `local` — sınırsız. Arşiv oturumla.

#### Ticari değer / yarım kalan

- Değer: siteye gömülebilir mikro araç; Tezgâh’ın «kod indir» vaadi.
- Zayıf: görsel olarak 2004 form estetiği (`PAGE_STYLE` 179–194); kargo ücreti tarifesi yok (yalnız desi bandı); marj komisyonları sabit varsayım (kaynakta widget gövdesi); WhatsApp `api.whatsapp.com` form.
- `saasBuilderEcommerceHref` → **`/panel/e-ticaret`** oturum duvarı (`saas-builder-bridges.ts` 30–34), Tezgâh `ecommerce` aracı değil. Buton metni «E-Ticaret Mağaza Kokpitini Aç» (`pro-studio-preview.tsx` 558–564) — kayıtsız kullanıcı kayıt hunisine düşer; ürün kartı üretmez.
- Dükkan handoff `sector: eticaret`, `place: Türkiye`, WhatsApp yok — dükkan formu WhatsApp zorunlu (`dukkan/schema.ts` 44, 56–57) → kullanıcı yine numara girer.

Örnek `examples.ts` 68–74: kargo desi; `detail: "Desi ve ücret hesabı"` — counter/api değil, geçer.

---

## 3. Çapraz ahenk, dil/ton ve dönüşüm boşlukları

### 3.1 Geliştirici sözdizimleri

| Yer | Sözdizim | Kullanıcıya öğretilişi |
|---|---|---|
| Pazaryeri ürünleri | `Ad \| Marka \| Fiyat \| Stok` + `Anahtar: Değer` + boş satır | Blurb + placeholder; canlı doğrulama yok (yalnız uzunluk) |
| Dükkan paket/SSS/yorum | `A \| B \| C` | Mobilde yok; dükkan ileri alan |
| Stüdyo→pazaryeri / şema→pazaryeri | Boru tek satır | Parser reddeder; hata genel |
| SaaS sayaç/API | ISO tarih / https URL | Hata üretim anında (`build.ts` 120–125), form ipucu zayıf (`detail` placeholder katalog 828) |

### 3.2 Karakter limit uyumsuzlukları

| Alan | UI | Sunucu | Etki |
|---|---|---|---|
| `pazaryeri.products` | 4000 | 14_000 | 25 ürün UI’da kesilir |
| `studio-photo.features` | 800 (ecommerce sabiti) | 400 | Ecommerce/stüdyo köprüsü 400+ başarısız |
| Reklam Google/Meta | Kod mühürü 30/90/40/125 | Aynı | RSA 15/4 ve Meta description yok — «sığar» vaadi dar |
| Prefill | 2000 (`readTezgahPrefill` katalog 926) | Araç şeması | Handoff kesilir |

### 3.3 Zayıf / tek örnek

Tüm masa araçları **tek** `TEZGAH_EXAMPLES` senaryosu. Mobil/reklam = fırın; pazaryeri/stüdyo/ecommerce = bebek battaniyesi. Elektronik, giyim beden, gıda SKT yok. Reklam bütçesiz; pazaryeri tek SKU.

### 3.4 Ölü veya sürtünmeli CTA

| CTA | Neden zayıf |
|---|---|
| Tüm araçlarda `TEZGAH_SEAL_PATHS` → `/career#yetkincv` (katalog 1057–1069) | Esnaf çıktısını CV portföyüne iter; ticaret hunisi değil |
| Stüdyo «Pazaryeri Kataloğuna Ekle» | Query parse edilmez |
| Şema «Pazaryeri Kataloğuna Ekle» | Aynı |
| «Bu Görselle Reklam Paketi» | Görsel taşınmaz; yalnız metin konsept |
| SaaS «E-Ticaret Mağaza Kokpitini Aç» | Panel duvarı; `ecommerce` aracı değil |
| Mobil yayın | Backend hazır, masada düğme yok |
| Stüdyo galeri 3–8 kare | 1 PNG; kılavuz itiraf eder |
| Pazaryeri misafir SKU aktar | Kayıt; değer üretimden sonra askıda |
| Reklam CSV «Google/Meta uyumlu» | Eksik zorunlu sütunlar + Türkçe CTA enum |

### 3.5 Dil / ton

- Workbench üretim etiketi genel «Üretiliyor…» (mobil/reklam/pazaryeri/stüdyo) vs tetkik/dükkan özel (`workbench.tsx` 2952–2978).
- Pazaryeri hata her zaman «Alanları kısa ve net doldur.» — boru/kategori/25 tavan ayrışmaz (`pazaryeri/engine.ts` 183–191).
- Reklam amaçları yerel işletme (WhatsApp/ara/ziyaret); ecommerce/stüdyo handoff `eticaret` + «Türkiye» — performans e-ticaret kampanyası (satın alma, katalog) yok.
- YetkinCV mühür dili ticaret aracının altında durur (`output-portfolio.tsx` 176).

### 3.6 Dönüşüm boşluğu (özet)

Ücretsiz önizleme (`mobil`) ve ücretsiz yerel araçlar (`technical-drawing`, `saas-builder`) giriş maliyeti düşük. Para basan hat `lite` LLM (reklam, pazaryeri) + pahalı `IMAGE_GEN` (stüdyo, oturum). Köprüler **metin query** ile bağlanır; parse sözleşmesi korunmaz → kullanıcı «ürettim, sonraki araç boş/hata» yaşar. Bu, Tezgâh’ın «masa üstünde iş bitir» vaadini kırar.

---

## 4. Önceliklendirilmiş iyileştirme matrisi (tespit özeti)

Tedavi bu dosyada uygulanmaz. Maddeler ticari ağırlığa göre.

### P0 — kırık köprü ve vaat sapması (hemen)

| # | Araç | Tedavi maddesi |
|---|---|---|
| P0-1 | `studio-photo` → `pazaryeri` | Handoff’u `Ad \| Marka \| …` + `Kategori:` + boş satır sözleşmesine çevir; veya pazaryeri formunu tek satır ada izin verecek şekilde gevşet **ve** kategori varsay. |
| P0-2 | `technical-drawing` → `pazaryeri` | Ölçüyü `Olcu:` satırına yaz; boruyu marka/fiyat sanma. |
| P0-3 | `studio-photo` galeri | UI’da «N kare» seçimini «1 ana görsel + N’lik çekim planı» diye adlandır **veya** N kadar `generateImage` (kota çarpanı açık). Bugünkü «8 kare» yanıltıcı. |
| P0-4 | `studio-photo` features tavan | Workbench `maxLength` / `fieldIssue` 400; ecommerce köprüsü 400’e kırp veya stüdyo 800’e çek. |
| P0-5 | Pazaryeri canlı doğrulama | `parsePazaryeriProducts` istemcide; hata «Kategori satırı yok», «Fiyat sayısı değil», «En çok 25 ürün» desin. Genel 400 cümlesi kalksın. |

### P1 — ticari ağırlık (haftalık)

| # | Araç | Tedavi maddesi |
|---|---|---|
| P1-1 | `reklam` CSV | Google: Final URL + Path; Meta: CTA enum eşlemesi (`whatsapp`→`WHATSAPP_MESSAGE`). İmza satırını CSV dışı tut. RSA stoğunu 15/4’e doldurma opsiyonu. |
| P1-2 | `reklam` kalkan | `applyPriceShield` ile `inventsMoney` tek giriş; dokümantasyon/vaat hizası. Amaç (`aim`) tüm handoff query’lerinde. |
| P1-3 | `pazaryeri` UX | Boru yerine satır editörü (ad, marka, fiyat, stok, kategori). N11 veya bilinçli «üç kanal» blurb. UI 14_000 / 25 ürün. |
| P1-4 | `ecommerce` ↔ `pazaryeri` | Tek kartı katalog satırına, katalog satırını tek karta taşı. Çift araç kafa karışıklığını kapat. |
| P1-5 | `mobil` yayın | Dükkan ile aynı «Yayına Al» → `/tezgah/sitelerim`; ZIP’siz HTTPS PWA. |
| P1-6 | `studio-photo` kota kimliği | `email`/`emailConfirmedAt` diğer `lite` motorlarla aynı; misafir duvarı bilinçli kalacaksa katalog/blurb «üye» desin. |
| P1-7 | Reklam e-ticaret amacı | «Satın alma / katalog» aim; `place=Türkiye` + `eticaret` varsayılanını ürün/pazar ile değiştir. |

### P2 — cilâ ve ikincil değer

| # | Araç | Tedavi maddesi |
|---|---|---|
| P2-1 | `mobil` | İkon/logo yükleme; SW’yi bilinçli (mühür düşer uyarısı ile) açma; tek HTML indirmesini «eksik PWA» diye etiketleme. |
| P2-2 | `saas-builder` | Kokpit CTA → `/tezgah?tool=ecommerce`; dükkan handoff’a WhatsApp; widget görsel dilini dükkan/mobil ile hizala. |
| P2-3 | `technical-drawing` | Stüdyo/ecommerce köprüsü (ölçü features’a). |
| P2-4 | Örnekler | İkinci senaryo: giyim / elektronik; reklam bütçeli örnek; pazaryeri 3 SKU. |
| P2-5 | YetkinCV mühür | Ticaret araçlarında mühürü gizle veya «mağaza paneline aktar» ile değiştir. |
| P2-6 | `local` kötüye kullanım | İsteğe bağlı yumuşak hız tavanı (widget spam). |
| P2-7 | Stüdyo çözünürlük | Hedef px’e sunucu ölçeklemesi veya «üretilen 1024², Trendyol 1200×1800 değil» dürüst rozet. |

---

## 5. Kanıt dizini (dosyalar)

| Konu | Dosya |
|---|---|
| Katalog / havuz / masa | `lib/tezgah/catalog.ts`, `lib/tezgah/desk-groups.ts`, `lib/kernel/auth/tezgah-tool-next.ts` |
| Kota / şablon kapısı | `lib/tezgah/quota.ts`, `lib/tezgah/template-gate.ts` |
| Mobil | `lib/tezgah/mobil/*`, `app/api/tezgah/mobil/generate/route.ts`, `components/tezgah/mobil-preview.tsx` |
| Yayın | `lib/tezgah/hosting/site-gate.ts`, `lib/tezgah/hosting/publish.ts`, `components/tezgah/dukkan-preview.tsx` |
| Stüdyo | `lib/tezgah/pro/studio-photo.ts`, `studio-photo-engine.ts`, `studio-photo-schema.ts`, `studio-photo-bridges.ts`, `app/api/tezgah/studio-photo/route.ts` |
| Görsel model | `lib/kernel/ai/model-roles.ts`, `lib/kernel/ai/llm-gateway.ts` `generateImage` |
| Pazaryeri | `lib/tezgah/pazaryeri/*`, `app/api/tezgah/pazaryeri/generate/route.ts`, `components/tezgah/pazaryeri-preview.tsx` |
| Reklam | `lib/tezgah/reklam/*`, `lib/tezgah/guard/price-shield.ts`, `app/api/tezgah/reklam/generate/route.ts` |
| Pro stüdyo yerel | `lib/tezgah/pro/build.ts`, `saas-builder.ts`, `technical-drawing.ts`, `options.ts` |
| Workbench | `components/tezgah/workbench.tsx`, `components/tezgah/pro-studio-preview.tsx` |
| Örnekler | `lib/tezgah/examples.ts` |
| Ecommerce köprü | `lib/tezgah/ecommerce/bridges.ts` |

---

*Son: Kod değişikliği yapılmadı. Tedavi ayrı dosyada (`docs/09-tezgah-diger-araclar-tedavi.md`) uygulanmalıdır.*
