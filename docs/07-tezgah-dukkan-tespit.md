# 3. Tezgâh — Web Site Oluşturucu (`dukkan`) — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** Tezgâh aracı `dukkan` (Web Site Oluşturucu): form ve AI doldurma, şablon motoru, ücret/filigran duvarı, `yetkin.ai/v/[slug]` yayın, özel alan adı, sohbet revizyonu.  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`, `tests/`, `scripts/`). Tedavi bu dosyada uygulanmaz.

---

## 0. Ürün kimliği (kanıt)

| Katman | Kanıt |
|---|---|
| Araç kimliği | `id: "dukkan"` — `lib/tezgah/catalog.ts` 451–553 |
| Kullanıcı adı | `"Web Site Oluşturucu"` — `lib/tezgah/dukkan/copy.ts` 10 |
| Blurb | Basit önizleme ücretsiz; HTML/ZIP hak/kredi; Standart/Kurumsal satın alma — katalog 453–454 |
| Havuz | `TEZGAH_TOOL_POOL.dukkan = "free_template"` — katalog 159 |
| Hub grup | Web & Görsel (`tetkik`, `dukkan`, `mobil`, `studio-photo`) — `lib/tezgah/desk-groups.ts` 12 |
| Ana sayfa | Birincil inşa CTA `/tezgah?tool=dukkan` — `lib/copy/sen-voice/public.ts` (`WEB_BUILDER_HREF`) |
| Üretim | `POST /api/tezgah/dukkan/generate` — **LLM yok**, şablon basımı (`engine.ts` 76–77) |
| AI doldurma | `POST /api/tezgah/dukkan/autofill` — `LITE_STREAM`, kota düşmez |
| Yayın | `POST /api/tezgah/dukkan/publish` → `HostedSite` `draft`; canlı abonelikle |
| Abonelik | `POST /api/tezgah/dukkan/subscribe` — PayTR, katalog `tezgah/hosted-{tier}` |
| Domain | `POST /api/tezgah/dukkan/domain` |
| Revize | `POST /api/tezgah/dukkan/revise` + `approve-revision` |
| Kamu URL | `/v/[slug]` — `app/(hosted)/v/[slug]/page.tsx` |

**Üç ayrı ticari katman aynı kelime ailesini kullanır** (`basit` / `standart` / `kurumsal`):

1. **Site seviyesi** (şablon zenginliği) — `DUKKAN_LEVELS` (`copy.ts` 25–29).
2. **Tezgâh Pro** (30 günlük araç erişimi) — kopya bilinçli olarak “Pro”yu seviye adı yapmaz (`copy.ts` 22–23).
3. **Yayın paketi** (hosting) — `HOSTED_SITE_PLANS` (`plans.ts` 37–69); tohum fiyat 199 / 399 / 799 TL (`scripts/ops-seed-tezgah-hosted-catalog.ts` 23–26).

KOBİ sahibinin bu üç kapıyı ayırt etmesi ürün kopyasından zor; huninin en büyük bilişsel yükü buradadır.

---

## 1. Form deneyimi, “AI ile Alanları Doldur” ve sürtünme

### 1.1 Katalogdaki alan envanteri (14 alan, ~13 iddiası)

`catalog.ts` 456–550 — `dukkan.fields` sırası:

| # | `name` | Etiket | Tür | Zorunlu mu? |
|---|---|---|---|---|
| 1 | `businessName` | İşletme adı | text | Evet (2–80) |
| 2 | `sector` | Sektör | select (15 sektör) | Evet |
| 3 | `level` | Site Seviyesi | select (3) | Evet (UI) |
| 4 | `place` | Şehir / ilçe | text | Evet (2–80) |
| 5 | `whatsapp` | WhatsApp | text | Evet (cep) |
| 6 | `services` | Hizmetler | textarea | Evet (3–5 satır) |
| 7 | `packages` | Vitrin paketleri | textarea | Hayır · yalnız Standart/Kurumsal |
| 8 | `hours` | Çalışma saatleri | text | Hayır |
| 9 | `faq` | Kısa SSS | textarea | Hayır · yalnız Standart/Kurumsal |
| 10 | `reviews` | Müşteri yorumları | textarea | Hayır · yalnız Standart/Kurumsal |
| 11 | `heroImage` | Vitrin görseli / logo | text + dosya | Hayır |
| 12 | `location` | Adres / Haritalar | text | Hayır |
| 13 | `email` | E-posta | text | Hayır |
| 14 | `tone` | Ton | select (5 palet) | Evet |

Sunucu şeması `dukkanGenerateRequestSchema` (`schema.ts` 30–83) aynı çekirdeği doğrular. `delivery` istemci ekler (`preview` / `download`).

### 1.2 UI aslında 14 alanı bir anda basmaz

Workbench `dukkan` dalı (`workbench.tsx` 2520–2811):

- **Birincil şerit:** `DUKKAN_ADVANCED_FIELD_NAMES` dışında kalanlar — `businessName`, `sector`, `level`, `place`, `whatsapp`, `services`, `tone` (7 alan).
- **Akordeon:** “Gelişmiş Vitrin Detayları (İsteğe Bağlı)” — görsel, konum, e-posta, paket, saat, SSS, yorum (`530–538`, `2770–2810`).
- **Seviye gizleme:** `packages` / `faq` / `reviews` yalnız `standart` | `kurumsal` (`543–551`). Basit seviyede 7 birincil + 4 gelişmiş (görsel, saat, konum, e-posta).

**Olumlu:** 14 alanın hepsi ilk boyamada açık değil.  
**Olumsuz:** İlk boyamada 7 zorunlu alanda amber **«Seçim gerekli»** rozeti basılır (`2551–2583`). Boş zorunlu = `isValid` false → `needsSelectionBadge`. Esnaf ekranı “form dolu hatalı” hissiyle açılır.

### 1.3 Validasyon kuralları (KOBİ diline göre sert)

| Alan | Kural | Kaynak |
|---|---|---|
| WhatsApp | Yalnız TR cep: `5XXXXXXXXX` (0/90 önekleri). Sabit hat ve 7xxx reddedilir | `schema.ts` 129–152, `workbench.tsx` 485–492 |
| Hizmetler | Tam 3–5 satır, her satır 2–80 karakter; virgülle liste kabul edilmez | `schema.ts` 155–168, `workbench.tsx` 470–483 |
| Paket | Satır: `Ad \| Açıklama \| Fiyat` — tam 3 boru bölümü, en çok 6 | `schema.ts` 170–233 |
| SSS | `Soru \| Cevap`, en çok 5 | `schema.ts` 189–258 |
| Yorum | `İsim \| Yorum`, en çok 4; araç yorum uydurmaz | `schema.ts` 261–292 |
| Görsel | `https://` veya sıkıştırılmış data-URL; SVG yok; çıktı ≤ 80 KB WebP | `schema.ts` 304–337, `workbench.tsx` 559–606 |
| Konum | 2–300 karakter düz adres veya Google Maps host listesi | `schema.ts` 296–375 |
| E-posta | TLD ≥ 2, `..` yok | `schema.ts` 377–391 |
| Saat | Doluysa 2–120 | `schema.ts` 65–67 |

Boru (`|`) sözdizimi geliştirici formatıdır. Placeholder örnek verir (`catalog.ts` 497–520) ama autofill dışında KOBİ’nin bunu ilk denemede doğru yazması düşük olasılıktır.

Sunucu 400 metni geneldir: **«Alanları kısa ve net doldur.»** (`engine.ts` 115–121). İstemci alan bazlı Türkçe mesaj verir; ağ turu bu inceliği yitirir.

### 1.4 “AI ile Alanları Doldur”

**Görünürlük:** `place` alanının hemen altında kutu `data-dukkan-autofill-box` (`workbench.tsx` 2709–2765). Başlık “Sektöre Özel Hızlı Doldurma”; düğme **«✨ AI ile Alanları Doldur»**.

**Aktif olma koşulu** (`1731–1735`): işletme adı ≥ 2, sektör seçili, şehir ≥ 2. WhatsApp, seviye ve ton gerekmez.

**API** (`app/api/tezgah/dukkan/autofill/route.ts`): `auth = "public"`; misafir `guest:<ip>`; kota/cüzdan düşmez; IP 20 / kullanıcı 15 istek / 10 dk (`http-rate-limit.ts` 76–77).

**Motor** (`lib/tezgah/dukkan/autofill.ts`):

- Girdi yalnız `businessName` + `sector` + `place` (30–34).
- Çıktı: `services`, `packages`, `hours`, `faq` — **yorum, ton, WhatsApp, görsel, e-posta, konum yok**.
- Prompt fiyat yazdırmaz; `priceLabel` = «Teklif al» / «Fiyat için yaz» (61–62).
- JSON bozulursa 503: «AI önerisi beklenen biçimde alınamadı…» (285–291).
- İstemci: Basit seviyede paket/SSS uygulanmaz (`1776–1784`); saat yine yazılır ve akordeon açılır (`1793–1795`).

**Hata yönetimi:** kutu içinde `role="alert"` (`2756–2763`); ağ hatası ayrı cümle (`1800–1801`). Düğme pending iken «Alanlar dolduruluyor…». Başarı yeşil onay; kullanıcı düzenleyebilir.

**CRO notu:** Autofill, asıl sürtünmeyi (WhatsApp + ton + seviye + 3 hizmet satırı) tam kapatmaz. Hizmetleri kapatır; borulu paket/SSS’yi gizler. Düğme `place` sonrasında — kullanıcı WhatsApp’ı önce doldurursa yine çalışır, ama keşif sırası “önce üç alan, sonra sihir” varsayar.

### 1.5 Örnekle doldur ve varsayılan seviye tuzakları

- Form başlangıcı boş; `level` varsayılanı UI’da yok (`workbench.tsx` 1133–1164).
- Şema varsayılanı **`standart`** (`copy.ts` 52–53) — “eski istekler paket taşıyordu” gerekçesi. İstemci her zaman `level` gönderir; boş seçim gönderimi olmaz.
- **«Örnekle doldur»** `level: "standart"` yazar (`examples.ts` 23–31) → hemen `data-dukkan-paid-gate` bandı (`workbench.tsx` 1611–1612, 2947–2957): «Standart ve Kurumsal web sitesi satın almayla açılır…» + `/fiyatlandirma`.
- Ücretsiz “aha” anı **Basit** seviyededir; örnek ve şema varsayılanı ücretli seviyeye iter.

### 1.6 tetkik → dukkan handoff

**Üretim (Tezgâh içi):** `TetkikReportView.onRebuild` (`workbench.tsx` 2968–2991):

1. `tetkikDukkanBrief(report)` → `handoff.detail` (ölçülen URL, skor, H1, CTA’lar, WhatsApp boşluğu, eksik etiketleri, fırsatlar; max 1200 karakter) — `lib/tezgah/tetkik/handoff.ts` 4–21.
2. Forma **yalnız** `businessName` ve `services` yazılır.
3. `services` = geçmeyen kontrol **etiketleri**, satır satır, en çok 8 (`2974–2978`). Bu, “hizmet adı” değil analiz maddesidir («Mobil Uyumlu», «WhatsApp veya telefon» vb.).
4. Seviye, sektör, şehir, WhatsApp, ton **taşınmaz**.
5. Bant `data-tetkik-handoff` (`2479–2495`): «Web Site Analizi bulguların otomatik aktarıldı…» + brief.

**Kırılma riski (yüksek):** `parseDukkanServices` 3–5 satır ister. Karnede 0–2 başarısız madde varsa `services` geçersiz kalır; 6+ madde 8’e kesilir ama 5 üstü yine reddedilir (`workbench.tsx` 478–479). Handoff “otomatik kur” vaadi (`tetkik-report.tsx` 448–460: **«Yeni Vitrinimi Otomatik Kur»**) formu üretilebilir hale getirmez.

**Kamu karnesi:** `/tetkik/[hash]` birincil CTA `/tezgah?tool=dukkan` — **query prefill yok** (`app/(public)/tetkik/[hash]/page.tsx` 115–116). Kullanıcı boş forma düşer.

**Özet:** Brief bilgi bandıdır, form doldurucu değildir. tetkik’te ölçülen telefon/WhatsApp numarası dukkan WhatsApp alanına hiç yazılmaz.

### 1.7 Esnaf bunalır mı?

**Kısmen evet, ama “13 alan bir anda” değil.**

- İlk ekran: 7 zorunlu alan + amber rozetler + örnek düğmesi + AI kutusu + kapalı akordeon + (seviye ücretliyse) satın alma bandı.
- Asıl bunaltı: boru sözdizimi, 3 satır hizmet kuralı, seviye/Pro/yayın isim çakışması, tetkik handoff’unun formu kirletmesi.
- AI kutusu doğru yerde ve görünür; sihir vaadi hizmet/saat/SSS ile sınırlı.

---

## 2. Site üretim motoru, tasarım kalitesi, şablon mimarisi

### 2.1 Motor: AI değil, mühürlü şablon

`generateDukkanPage` (`engine.ts` 88–200):

1. Zod + `readDukkanDraft`.
2. `buildDukkanPack` → `renderDukkanHtml` (saf HTML+CSS, çalışan `<script>` yok).
3. `inspectDukkanDelivery`: boyut (`TETKIK_HTML_BUDGET_BYTES`) + dört yapısal mühür.
4. Ticari kapı (aşağı §2.4).

Sektör metinleri (`copy.ts` 81–247) **kullanıcı cümlesinden gelmez**; başlık/açıklama `fitPlainWindow` ile işletme adı + mühürlü dolgu (`render.ts` 40–54, 358–359). Renk yalnız 5 tondan (`copy.ts` 252–298).

### 2.2 Seviyeler arası gerçek fark

| Boyut | Basit | Standart | Kurumsal |
|---|---|---|---|
| İskelet | Tek `main`, hizmet listesi, sektör gövdesi, iletişim formu, alt dock | + paket, yorum, SSS bölümleri | + yapışkan üst menü, Hakkımızda, 3 adımlı «Nasıl çalışırız?», daha geniş `main.wide` |
| Paket/SSS | Yok (`rich = level !== "basit"`, `render.ts` 355–367) | Kullanıcı boşsa **hizmetlerden türetilir** (`resolvePackages` 141–151, `resolveFaq` 153–163) | Aynı türetim + kart ızgarası (`packs cards`) |
| Yorum | Yok | Doluysa alıntı; boşsa «WhatsApp’tan yorum yaz» CTA (`382–394`) | Aynı |
| SEO `title`/`description` | Tüm seviyelerde var (`496–506`) | Aynı | + `robots`, `theme-color`, OG, Twitter, JSON-LD (`421–437`) |
| ZIP ekleri | `index.html` + rehber | Aynı | + `robots.txt`, `schema.jsonld` (`273–284`) |
| Marka | `yetkin.ai ile hazırlandı` (`485–489`) | White-label (imza yok) | White-label |
| CSS | `BASE_CSS` (~40rem kolon, 960px’de 2 kolon) | Aynı | + `PRO_CSS` sticky nav (`323–334`) |
| Dönüşüm | `wa.me`, `tel:+90…`, `#iletisim`, sabit alt dock (mobil), WhatsApp GET formu | Aynı | Aynı + süreç adımları |

**WhatsApp/telefon:** Tüm seviyelerde zorunlu mühür (`inspectDukkanSeals` conversion: `parsed.whatsapp && parsed.phone`, `render.ts` 104). CTA etiketleri sektöre göre Sipariş / Randevu / Teklif (`copy.ts` 63–67).

**Mobil:** `viewport` meta; `@media (min-width:40rem)` dock gizlenir (`314`); 960px kahraman 2 kolon. Modern breakpoint sistemi (container query, clamp tipografi, fluid type) yok. Font: `"Segoe UI", system-ui`.

**Görsel:** İsteğe bağlı tek kahraman `img`; yoksa 64×64 jenerik SVG “mark” (`446–450`). Logo yükleme 640px / WebP 0.72 / 80 KB (`workbench.tsx` 559–563).

### 2.3 “Kurumsal web sitem” iddiası — kalite hükmü

**Hayır: bugünün TR KOBİ müşterisine “benim kurumsal sitem” diye gururla gösterilecek modernlikte değil.** Kanıt:

1. **İçerik jenerik.** Lead/body/hours sektör stoğundan; işletmeye özel hikâye, ekip, galeri, harita gömme, çok sayfa yok.
2. **Görsel dil 2014 tek sayfa vitrin.** Yuvarlak CTA, ince çerçeveli `li` kartları, Segoe UI, 40rem sütun, tek accent rengi. Kurumsal seviye yalnızca nav + 3 adımlı süreç ekler; görsel sistem değişmez.
3. **Canlı yayın iframe içinde.** `/v/[slug]` `srcDoc` + sandbox (`page.tsx` 72–79). Ziyaretçi tam ekran iframe görür; adres çubuğu `yetkin.ai/v/...` kalır. JSON-LD sayfa kaynağında değil iframe belgesindedir — `generateMetadata` yalnız `siteMeta` title/description basar (`28–43`). Google’ın iframe `srcDoc` Schema’sını indekslemesi güvenilir değildir; “Kurumsal SEO paketi” vaadi (`copy.ts` 28, `plans.ts` 61–68) teknik olarak zayıf.
4. **Önizlemede `tel:` ve `#` hash’leri bozulur** (sandbox XFO) — `dukkan-preview.tsx` 93–105. Canlıda `tel:` iframe içinden cihazı arayabilir; deneyim tutarsız.
5. **Yapısal mühürler pazarlama skoru değil.** Viewport / XSS yok / WA+tel / H1-H2. Hız, Core Web Vitals, Lighthouse 100 yok (`copy.ts` 71–77, `engine.ts` 85–86) — dürüst, ama “kurumsal kalite” algısı üretmez.

**Güçlü yanlar (korunmalı):** XSS’siz teslimat, zorunlu WhatsApp+telefon, dürüst filigran metni, 15 sektör + 5 palet, sandboxed önizleme.

### 2.4 Ücretsiz önizleme vs ücretli indirme / yayın

**Üretim kapısı** (`engine.ts` 139–184, `template-gate.ts` 16–21):

| Seviye | `delivery` | Sonuç |
|---|---|---|
| `basit` | `preview` (form submit) | Filigranlı `previewHtml`; `html`/`zip` null; hak düşmez |
| `basit` | `download` (indirme düğmesi) | `openTemplateGate("download")` — lite hak/kredi |
| `standart` / `kurumsal` | istemci `download` gönderir (`workbench.tsx` 2018–2022) | `openTemplateGate("paid")` — Pro penceresi veya tekil kredi; ücretsiz hak **yetmez** |

Filigran (`template-preview.ts` 10–28): sabit üst şerit, `z-index:2147483647`, metin «ÖNİZLEME — HTML ve ZIP indirmek için üretim hakkı veya kredisi gerekir». Yorum satır 4–7 açıkça söyler: **kopyalamayı teknik olarak engellemez**.

İstemci şeridi `stripTemplatePreviewMark` ile önizleme iframe’inden çıkarır (`dukkan-preview.tsx` 96) — kullanıcı tam ekranda temiz site görür; indirilebilir temiz HTML sunucuda kapılıdır.

**Arşiv:** `generate` yalnız `delivery === "full"` iken `recordSignedTezgahOutput` (`generate/route.ts` 54–64). Basit önizleme arşive yazılmaz.

**Kaçak / niyet belirsizliği:** `dukkanDraftPublishableHtml` filigranı soyar (`latest-draft.ts` 180–187). Sitelerim `LatestDraftCard.ensureOutputId` bu HTML’i `/api/tezgah/claim-guest` ile arşive yazar (`hosted-sites-panel.tsx` 684–722, tavan 80_000 karakter). Yani **ücretsiz Basit önizleme, indirme ödemeden yayın kuyruğuna girebilir**. Yayın **canlı** olmak için ayrı hosting ödemesi ister (`publish.ts` 66–67: kayıt `draft` doğar). Ticari olarak “indirme kredisi” ile “barındırma aboneliği” ayrılmıştır; kullanıcıya bu ayrım “tek tıkla yayına al” dilinde net değildir.

Önizleme kartındaki birincil CTA’lar: HTML/ZIP indir, reklam paketi, e-ticaret mağazası (`dukkan-preview.tsx` 158–198). **«Sitelerim / Yayına Al» yalnız tam ekran çubuğunda** (`275–277`). Ana önizlemede yayın hunisi görünmez.

---

## 3. Yayınlama, özel domain, revize döngüsü

### 3.1 Uçtan uca “beğendim → yayında”

Kod yolu **tek tık değildir**. En az dört adım:

1. **Üret** (Tezgâh, oturum şart değil — `generate` `auth = "public"`).
2. **Sitelerim** (`/tezgah/sitelerim`) — **oturum zorunlu** (`sitelerim/page.tsx` 22–26). Misafir login’e gider; `localStorage` taslağı (`DUKKAN_LATEST_DRAFT_KEY`) tarayıcıda kalırsa dönüşte kart görünür.
3. **Siteyi ekle** (`publishHostedSite`): slug seç, arşiv `outputId` yaz. Yeni satır **`draft` + `tier: basit`** (`publish.ts` 66–67, 167–176). `active` ve `subscriptionEndsAt` bu rotada yazılmaz (admin bypass hariç).
4. **Yayın aboneliği** (`subscribe` → PayTR → lisans kancası `computeHostedSiteGrant`). 30 gün, otomatik yenileme yok (`plans.ts` 8–15, 38–45).
5. Ancak o zaman `isHostedSiteLive` true (`site-gate.ts` 71–78) ve `/v/[slug]` HTML basar.

**Slug:** 3–48, `[a-z0-9]+(-[a-z0-9]+)*`, rezerv liste (`site-gate.ts` 23–47). Taslak kartı işletme adını slugify eder (`latest-draft.ts` 194–210).

**Kota:** hesap başı en çok 10 site (`HOSTED_SITE_MAX_PER_USER`). Aynı `businessName` ikinci kopya 409 (`publish.ts` 122–135).

**Boş arşiv:** `PublishForm` «Yayınlanacak arşiv kaydı yok…» (`hosted-sites-panel.tsx` 576–581). Taslak kartı bu boşluğu kapatır; misafir önizleme → claim → publish zinciri olmazsa kullanıcı “ürettim ama Sitelerim boş” görür (Basit önizleme `outputId` null).

### 3.2 Özel alan adı

- Kapı: aktif abonelik + `standart` | `kurumsal` yayın paketi (`plans.ts` 183–207). **Basit Yayın’da domain yok.**
- UI: canlı + `domainAllowedByTier` iken input + «Bağla ve doğrula» (`hosted-sites-panel.tsx` 415–450). Değilse yükselt / paket başlat cümlesi.
- Sunucu: Vercel proje ekleme (token varsa) + DNS CNAME/A doğrulama (`attach-domain.ts` 45–107).
- Kenar: `resolveVerifiedCustomDomainSlug` → `/v/[slug]` rewrite (`edge-domain.ts` 15–32). Yayın kapısı yine sayfada.
- Kullanıcı DNS’i elle ekler; doğrulanmazsa kayıt durur, tekrar dener. Bu, esnaf için yüksek operasyon eşiği; ürün “tek tık SSL” sunmaz.

### 3.3 Sohbetle güncelle (`revise`)

Akış: canlı site + kalan hak → talimat (3–1000 karakter) → `reviseHostedSite` hak **önce atomik düşer** → LLM `DEEP_RESEARCH` tam HTML → `sealRevisedHtml` (betik/iframe yasağı, basit/standart’ta JSON-LD silinir) → `draft_html` → kullanıcı «Onayla ve Yayınla» (`revise.ts` 18–27, `revise-guard.ts` 43–54, panel `163–194`).

- Taslak onaysız canlıyı değiştirmez. İyi.
- Hak 0 ise LLM çağrılmaz; paket yenileme istenir (`revise.ts` 134–139).
- Kota: Basit 5 / Standart 15 / Kurumsal 40 / dönem (`plans.ts` 42–60).
- LLM 16k token; sayfa > 120 KB ise «yeniden oluştur» (`revise.ts` 104–108).
- **UI `canEdit = live && quota > 0`** (`hosted-sites-panel.tsx` 152, 458). Draft sitede revize kutusu «aboneliğin aktif olmalı» der — doğru.

### 3.4 Ücretsiz vs Pro vs Hosted — kırık/ortada bırakan adımlar

| Geçiş | Ne olur | Ortada bırakma? |
|---|---|---|
| Basit üret → indir | İkinci generate `download`; 402/429 kredi mesajı | İndirme notu var (`TEZGAH_TEMPLATE_DOWNLOAD_NOTE`) |
| Standart üret, kredisiz | 402 + form altı `/fiyatlandirma` | Önizleme **hiç oluşmaz**; “siteyi gör, sonra öde” yok |
| Önizleme → yayına al | Ana kartta CTA yok; tam ekran veya Sitelerim | **Evet:** beğeni anı indirme/reklam/e-ticarete kaçar |
| Sitelerim, taslaksız, Basit preview | Arşiv boş, «kayıt yok» | Taslak kartı kurtarır; farklı cihaz/gizli pencere kaybeder |
| Site eklendi (`draft`) | `/v/slug` «yayında değil» | Kart «Yayında Değil» + 3 paket fiyatı; adım 3 açıklaması var (`621–623`) ama “şimdi öde yoksa müşteri görmez” vurgusu zayıf |
| Katalog satırı yok | `offer.open === false` → «Satın alma kapalı» (`owner-board.ts` 118–127, panel 391–392) | **Evet:** fiyat tohumlanmamış ortamda huninin sonu kapalı |
| Fatura künyesi yok | `billingReady` false → PayTR açılmaz (`panel` 917–919) | Profil’e gönderir; Tezgâh’tan kopuk |
| Yasal onay kutuları | Mesafe + dijital hizmet (`917–924`) | Paket düğmesi basılır, sonra uyarı — sıra ters |
| Basit Yayın + domain isteği | 403 yükselt mesajı | Metin doğru |
| Hosted `basit` vs site seviyesi `kurumsal` | Yayın kaydı her zaman `tier: basit` doğar | Kullanıcı kurumsal şablon üretmiş olabilir; hosting `basit` (SEO Schema kapalı, `stripJsonLdForTier`) |
| Kamu tetkik → dukkan | Prefill yok | Boş form |
| Katalog CTA | `cta: { href: "/panel/e-ticaret", label: "E-Ticaret Mağazası Aç" }` (katalog 552) | Vitrin aracı e-ticaret paneline çeker; yayın hunisi değil |

**«Tek tıkla yayına al» ürün iddiası kodda yok.** En kısa mutlu yol: oturumlu üye + Basit üretim + Sitelerim taslak kartı + slug + ekle + fatura künyesi + onay kutuları + PayTR + 30 gün. Tahmini 8–12 etkileşim, 60 saniye değil.

---

## 4. İyileştirme önerileri (öncelik sırası)

Hedef: TR KOBİ’nin **60 saniyede hayran kalıp yayına alması ve ücretli pakete geçmesi**. Aşağıdakiler tespit; tedavi bu dosyada uygulanmaz.

### P0 — Huniyi “gör → aşık ol → yayına al” eksenine çek

1. **Varsayılan seviye `basit`.** Örnekle doldur `basit` olsun. Ücretli seviyeler “daha zengin vitrin” olarak önizleme **sonrası** yükseltme. Şema `DUKKAN_DEFAULT_LEVEL = "standart"` ile UI çelişkisini kapat.
2. **Standart/Kurumsal için filigranlı ücretsiz önizleme.** Bugün paid gate üretimi tamamen keser (`engine.ts` 160–173 + istemci `delivery: "download"`). Aşk anı ödemeden önce gelmeli; indirme/yayın kapılı kalsın.
3. **Önizleme kartının birincil CTA’sı «Yayına al»** (`/tezgah/sitelerim` veya aynı sayfada slug + ödeme). İndirme, reklam, e-ticaret ikincil olsun. Tam ekran gizlisini ana karta çıkar.
4. **tetkik handoff’u formu kırma.** `services`’e kontrol etiketi yazma. Brief’i yalnız bantta tut; hizmetleri autofill veya 3 sektör stoğu ile doldur; WhatsApp ölçülmüşse numarayı taşı; seviyeyi `basit` seç.

### P1 — 60 saniye form

5. **İlk boyamada amber «Seçim gerekli» rozetlerini kaldırma;** yalnız blur/submit sonrası.
6. **Zorunlu çekirdek: ad, sektör, şehir, WhatsApp.** Ton varsayılan `dogal`; hizmetler autofill veya «AI ile doldur» otomatik (ad+sektör+şehir dolunca). Seviye sonradan.
7. **Boru sözdizimini KOBİ’den gizle:** paket/SSS/yorum için satır ekle UI (ad, açıklama, fiyat ayrı input). Şema boruyu içeride tutabilir.
8. Autofill’i «sihirli 1 tık üretim»e yaklaştır: 3 çekirdek + WA → generate. Form asistanı arka planda kalsın.

### P1 — Tasarımın “gösterilebilir” olması

9. **Görsel sistem v2 (kurumsal iddia için zorunlu):** çağdaş tipografi (değişken font), daha geniş hero, gerçek foto/gradient yoksa kaliteli geometrik arka plan, daha büyük tip, daha az kutu kenarlığı, sticky WhatsApp FAB (dock’u modernleştir).
10. **Sektör stoğu yerine 2–3 cümlelik işletmeye özel lead** (autofill modeli zaten var; `render.ts` mühürlü `sector.lead`’i ezmesin veya kontrollü şablona oturtsun).
11. **Canlı sitede iframe `srcDoc` yerine doğrudan HTML stream** (XSS kapısı korunarak). Aksi halde Schema/OG/hız vaadi teknik olarak boş; özel domain’de de “gerçek site” hissi kırılır.
12. Kahraman görseli olmadan da “tasarlanmış” dursun (şu an SVG mark + stoğu metin).

### P2 — Paket dili ve yayın sürtünmesi

13. **İsim ayrımı:** Site seviyesi “Vitrin / Plus / SEO” veya benzeri; yayın “Barındırma 199/399/799”. Aynı `basit/standart/kurumsal` üçlüsü bırakılmasın.
14. **Publish + ilk Basit Yayın’ı tek onayda birleştir** (slug önerisi otomatik, draft’ı kullanıcıya gösterme). “Ekle sonra öde sonra canlı” üçlüsü 60 saniyeyi öldürür.
15. Fatura künyesi ve yasal onayları ödeme modalında **satın alma tıklanınca** iste; paket kartını uyarıya çevirme.
16. Katalog `hosted-*` satırı yoksa ürün “Satın alma kapalı” ile ölmesin — ops tohumunu kırmızı alarm say; UI’da ops mesajı.
17. Hosting `tier` şablon seviyesiyle hizalansın veya yükseltme önerilsin (kurumsal HTML + basit yayın → JSON-LD revizede silinir, `revise-guard.ts` 38–40).

### P2 — Güven ve dönüşüm

18. Önizleme URL çubuğu `yetkin.ai/v/{slug}` vaat eder (`dukkan-preview.tsx` 237) — slug henüz tutulmamış olabilir. Ya rezerve et ya “örnek adres” de.
19. Filigranın kopyalanabilir olduğunu ürün cümlesinde “önizleme su işaretlidir; canlı yayın barındırmadır” diye tek cümlede bağla; indirme kredisini isteğe bağlı arşiv/ZIP yap.
20. Misafir için: üret → kayıt duvarı **yayın tıklanınca**, üretimden önce değil. Taslağı hesaba bağlama (`claim-guest`) zaten var; CTA sırasını ona bağla.

---

## 5. Tespit özeti (tek bakış)

| ID | Bulgu | Şiddet | Kanıt |
|---|---|---|---|
| D1 | 14 alan katalogda; UI 7+akordeon. İlk ekranda 7 amber rozet | Orta UX | `catalog.ts` 456–550, `workbench.tsx` 2551–2583 |
| D2 | Autofill görünür ve kotasız; WA/ton/seviye/yorum doldurmaz | Orta | `autofill.ts` 38–44, `workbench.tsx` 1776–1784 |
| D3 | tetkik `services`’e check etiketi basar; 3–5 satır kuralını kırabilir | Yüksek | `workbench.tsx` 2974–2990, `schema.ts` 155–168 |
| D4 | Kamu tetkik → boş dukkan formu | Yüksek CRO | `tetkik/[hash]/page.tsx` 115–116 |
| D5 | Örnek + şema varsayılanı ücretli `standart`; ücretsiz aha yok | Yüksek CRO | `examples.ts` 26, `copy.ts` 53, `engine.ts` 160–173 |
| D6 | Şablon modern/kurumsal değil; sektör stoğu + Segoe + iframe yayın | Yüksek ürün | `render.ts` 287–583, `v/[slug]/page.tsx` 72–79 |
| D7 | Filigran görsel; yayın taslağı filigransız HTML claim edebilir | Orta ticari | `template-preview.ts` 4–7, `latest-draft.ts` 180–187, panel 684–704 |
| D8 | Ana önizlemede «Yayına al» yok | Yüksek CRO | `dukkan-preview.tsx` 158–198 vs 275–277 |
| D9 | Yayın 4+ adım; `draft` canlı değildir; PayTR+künye+onay | Yüksek CRO | `publish.ts` 66–67, `sitelerim/page.tsx`, panel 917–952 |
| D10 | Site seviyesi / Tezgâh Pro / Hosted paket aynı üç isim | Yüksek bilişsel | `copy.ts` 22–36, `plans.ts` 37–69 |
| D11 | Domain yalnız Standart+Kurumsal Yayın + elle DNS | Orta | `plans.ts` 86–90, `attach-domain.ts` |
| D12 | Revize mimarisi sağlam (taslak, hak iadesi, XSS kapısı) | Güçlü (koru) | `revise.ts`, `revise-guard.ts` |

**Tek cümle:** `dukkan` güvenli, dönüşüm butonlu, dürüst kapılı bir **şablon vitrin basıcısıdır**; Türkiye KOBİ’sinin 60 saniyede hayran kalıp kart çıkardığı **modern site stüdyosu değildir** — çünkü ücretli seviye önizlemeyi keser, form/handoff sürtünmesi yüksektir, tasarım mühürlü stoğa kilitlidir ve yayın hunisi önizleme anından kopuktur.
