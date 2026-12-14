# 15. V2 Halka 2 — Tezgâh 9 Üretim Aracı & Canlı Site Barındırma (`/tezgah/sitelerim`) — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok) — **İkinci Dövme / V2 Muhkemleştirme · Halka 2**  
**Tarih:** 2026-12-14  
**Rol:** Baş Mimarı + Ürün Yöneticisi + KOBİ UX Uzmanı  
**Kapsam:** Web Site Oluşturucu (`dukkan`) → Sitelerim yayın/hosting; `pazaryeri` / `reklam`; `studio-photo` / `mobil` / `technical-drawing` / `saas-builder`.  
**Önceki zincir:** `docs/14-v2-halka1-*` (Halka 1 giriş/dönüşüm). Bu belge yeni halkayı açar; önceki tedavileri kopyalamaz.  
**Sınır:** Canlı env / prod DB / gerçek DNS / gerçek pazaryeri CSV yükleme denemesi yok. Bulgular yalnız kaynak kod + mevcut test sözleşmelerine dayanır. Satır numaraları denetim anındaki dosya hâline göredir.

---

## 0. Yöntem

| Terim | Anlam |
|---|---|
| **Kırık** | Kullanıcı niyetinin (yayın, alan adı, SEO, dışa aktarım) bozulduğu veya yanlış vaat edildiği nokta |
| **Soğuk** | Teknik çalışır ama KOBİ’nin beklediği “tek tık / hazır şablon” standardının altında |
| **P0** | Gelir/güven kırığı veya “Yayına Al” sonrası canlı site açılmama / SEO vaadi boşluğu |
| **P1** | Sık KOBİ yolunda sürtünme; destek çağrısı üretir |
| **P2** | İyileştirme; Halka 2 sonrası veya vitrin parlatma |

Beklenen yol `app/(kernel)/tezgah/sitelerim/**` → **yok**. Canlı yüzey:

| Beklenen | Gerçek |
|---|---|
| `app/(kernel)/tezgah/sitelerim/**` | `app/tezgah/sitelerim/page.tsx` → URL `/tezgah/sitelerim` |
| Hosting çekirdeği | `lib/tezgah/hosting/**` + `components/tezgah/hosted-sites-panel.tsx` |
| Kamu vitrin | `app/(hosted)/v/[slug]/page.tsx` → `/v/[slug]` |

---

## 1. Web Site Oluşturucu (`dukkan`) & Canlı Site Yönetimi (`/tezgah/sitelerim`)

### 1.1 Gerçek KOBİ yolculuğu — «Yayına Al» sonrası adımlar

Kanıt zinciri (mutlu yol):

1. **Üretim:** Tezgâh `tool=dukkan` → HTML önizleme (`dukkan-preview.tsx`).
2. **CTA:** «Bu Siteyi Yayına Al» → çıplak `href="/tezgah/sitelerim"` (`dukkan-preview.tsx` L160–162; tam ekran L278–279). Aynı CTA `mobil-preview.tsx` L108–110.
3. **Sitelerim girişi:** Oturum yoksa login `next=/tezgah/sitelerim` (`sitelerim/page.tsx` L23–26). Board `loadHostedOwnerBoard` (`owner-board.ts` L68–136).
4. **Site kaydı (henüz canlı değil):**
   - Yerel taslak kartı: «Tek tıkla siteye ekle» → gerekirse `claim-guest` + `POST /api/tezgah/dukkan/publish` (`hosted-sites-panel.tsx` L684–754, L824–835).
   - Veya «Yeni site ekle» arşiv seçici + slug → aynı publish (`PublishForm` L530–574, L617–618).
5. **Publish semantiği:** `publishHostedSite` yeni satırı **`draft` + `basit`** doğurur; **`active` ve abonelik bu rotada yazılmaz** (`publish.ts` L66–67, L167–176). Dönüş `live: isHostedSiteLive(row)` — ilk eklemede genelde `false`.
6. **Ödeme:** Site kartında paket (basit/standart/kurumsal) → fatura künyesi + yasal onay → `POST /api/tezgah/dukkan/subscribe` → PayTR (`hosted-sites-panel.tsx` L353–412, L917–979; `subscription.ts` L58–104).
7. **Teslim:** CLEARED → `fulfillHostedSiteOrder` → `status=active`, `subscriptionEndsAt=+30g`, revizyon hakkı (`subscription.ts` L141–194; `plans.ts` L13–15, L157–177).
8. **Canlı:** `/v/{slug}` yalnız `isHostedSiteLive` iken HTML basar (`site-gate.ts` L71–78; `v/[slug]/page.tsx` L13–16, L64–80).

UI’nin kendi adım metni bunu kısmen söyler (`hosted-sites-panel.tsx` L621–622, L837–839): «1) Siteye ekle → 2) listede görünür → 3) /v yayını, alan adı, sohbet…». Ama dukkan CTA metni **«Yayına Al»** iken butonlar **«Siteyi ekle»** / abonelik **«Başlat»** — dil kayması KOBİ’de “tıklayınca canlı oldu” beklentisi üretir.

| Adım | Kullanıcı ne sanır | Kod ne yapar | Verdict |
|---|---|---|---|
| «Bu Siteyi Yayına Al» | Site şimdi açık | Yalnız Sitelerim’e link | **P0 dil/niyet** |
| «Tek tıkla siteye ekle» / busy «Yayına alınıyor» | Canlı yayın | `draft` kayıt; `live` false | **P0 dil** (`L831–832`) |
| Paket «Başlat» | Site açılır | PayTR + 30 gün | Doğru (ödeme sonrası) |
| «Canlı siteyi aç» | — | Yalnız `live` iken | Doğru (`L276–279`) |

### 1.2 Özel alan adı & DNS

**Kapı:** Yalnız `active` + süresi dolmamış + `standart|kurumsal` (`plans.ts` L89–93, L186–210; `attach-domain.ts` L48–92). Basit pakette yükseltme metni UI’da var (`hosted-sites-panel.tsx` L446–450).

**Akış:** Alan adı gir → «Bağla ve doğrula» → `attachCustomDomain`: Vercel Domains (anahtar varsa) + DNS CNAME/A doğrulama (`domain.ts` L49–64, L79–121; `attach-domain.ts` L101–143).

**DNS talimatı ne zaman görünür?**

- **Başarısız doğrulama sonrası** kısa satır: «DNS’e CNAME … veya A … ekle; yayılınca yeniden doğrula» (`hosted-sites-panel.tsx` L438–442).
- **İlk bağlamadan önce** adım adım rehber (apex vs `www`, TTL, registrar ekranı, TXT, e-posta) **yok**.
- Apex için A (`76.76.21.21`) / CNAME (`cname.vercel-dns.com`) varsayılanları kodda (`domain.ts` L9–21); KOBİ’ye «kök alan mı alt alan mı?» ayrımı UI’da yok.
- `provider: "none"` (Vercel anahtarı yok) başarılı kayıt + `verified:false` bırakabilir; kullanıcıya «barındırma sağlayıcısına eklenemedi» ayrıntısı yalnız `providerError` ile gelir — panel `provider`/`providerError`’ı **göstermez**, yalnız `verified` ve targets (`L98–103`, `L438–442`).

Kenar eşleme: doğrulanmış `custom_domain` → slug (`edge-domain.ts` L15–32); yayın kapısı yine `/v` sayfasında.

**Verdict:** Teknik iskelet sağlam; KOBİ DNS deneyimi **soğuk / kırılgan** → **P1**.

### 1.3 SEO başlık / açıklama güncelleme

| Katman | Kanıt | Durum |
|---|---|---|
| `site_meta` şeması | `site-meta.ts` L8–14: `title`≤120, `description`≤300 | Var |
| Publish API | `publish/route.ts` `siteMeta` optional | API kabul eder |
| Sitelerim UI | `PublishForm` / `SiteCard` title-description alanı **yok**; body yalnız `outputId`+`slug` (`hosted-sites-panel.tsx` L549–554) | **Yok** |
| Otomatik doldurma | HTML `<title>` / meta description çıkarımı (`site-meta.ts` L38–55); onayda taslaktan yeniden (`revise.ts` L282–290) | Yalnız türetim |
| Kurumsal paket vaadi | `plans.ts` L66–70 «SEO ve Schema desteği»; `tierAllowsSeoSchema` yalnız kurumsal | Schema sohbet revizyonunda izin (`revise-guard.ts` L38–41, L56–59) |
| Dukkan üretim seviyesi | Dukkan `kurumsal` HTML’de JSON-LD (`dukkan/render.ts` L31–32, L82) — **hosting `tier` ile karıştırılmamalı** | İsim çakışması |

**Kamu render mimarisi (SEO kritik):** Canlı site **kum havuzlu `iframe` + `srcDoc`** (`v/[slug]/page.tsx` L18–21, L71–79). Sayfa düzeyinde `generateMetadata` title/description basar (L28–43); gövde içeriği ve JSON-LD iframe içinde. Arama motorları `srcDoc` içeriğini güvenilir indekslemez → «SEO / Schema paketi» vaadi KOBİ beklentisiyle **çelişir**.

**Verdict:** Sitelerim’de SEO başlık/açıklama düzenleme **yok** (**P1**). iframe tabanlı barındırma SEO vaadini **zayıflatır** (**P0 ürün/gerçeklik**).

### 1.4 Sohbetle canlı site güncelleme

Akış: «Sitemi Güncelle → Önizle → Onayla ve Yayınla» (`hosted-sites-panel.tsx` L454–508; `revise.ts` L18–27).

Güçlü yanlar:

- Hak atomik düşer; LLM/kapı fail’de iade (`revise.ts` L112–160, L193–201).
- Taslak `draft_html`; canlı yalnız onayda değişir (`L24–25`, `approveHostedRevision` L251–301).
- Önizleme sandbox iframe (`hosted-sites-panel.tsx` L38, L497–503).

Kırık / soğuk noktalar:

| Bulgu | Kanıt | Öncelik |
|---|---|---|
| Abonelik yokken bölüm görünür ama kapalı metin | L489–492 | P2 (dürüst) |
| Hak bitince yalnız metin; yenile CTA bağlanmaz | L483–486 | **P1** |
| Talimat serbest metin; «başlık değiştir / SEO» için yapılandırılmış alan yok | L460–466 | P1 (SEO ile birleşik) |
| Büyük sayfa sohbet dışı (`HOSTED_REVISE_INPUT_MAX_BYTES` 120KB) | `revise-guard.ts` L14; `revise.ts` L104–109 | P2 |
| Bekleyen taslak varken yeni talimat taslağın üstüne yazar (üzerine yazar) | `revise.ts` L99–100 | P2 — «eski taslağı sil» yok |

### 1.5 30 günlük yayın süresi — yenileme / uyarı

| Kural | Kanıt |
|---|---|
| 30 gün, otomatik yenileme yok | `plans.ts` L8–9, L13–15; UI L354–355 |
| Uzatma mevcut bitişe +30 | `computeHostedSiteGrant` L157–177 |
| Bitiş anı yayında değil | `site-gate.ts` L68–69 |
| UI bitiş tarihi | `formatHostedSubscriptionEndsAt` — uzun tarih veya «—» / «Süresiz» (`site-display.ts` L31–42) |
| Proaktif uyarı (7/3/1 gün e-posta, rozet, banner) | **Kodda yok** |
| Cron / hatırlatma job | Hosting altında **yok** (tarama: yalnız tarih gösterimi + «Yenile» butonu) |
| Süre dolunca kamu | Aynı «Bu site şu anda yayında değil» (`v/[slug]/page.tsx` L46–60) — sahip için yenile linki yok |

Site kartı süresi dolmuşken `live=false` → «Yayında Değil»; paket butonu «Başlat» (L389). **Erken uyarı ve «X gün kaldı» rozeti yok** → KOBİ sitesi sessizce kapanır → **P0 iş sürekliliği / güven**.

`status` süresi dolunca otomatik `draft` olmaz; `isHostedSiteLive` zaman kapısı kullanır (`plans.ts` L192–194 yorumu). Sahip paneli bunu «Yayında Değil» ile gösterir — teknik OK, iletişim zayıf.

---

## 2. Pazaryeri (`pazaryeri`) & Reklam (`reklam`)

### 2.1 Pazaryeri — boru sözdizimi mi, satır UI mı?

**Hâlâ boru (`|`) + textarea.**

| Kanıt | Sonuç |
|---|---|
| Katalog alanı `kind: "textarea"`, placeholder `Ad \| Marka \| Fiyat \| Stok` | `catalog.ts` L693–698 |
| Blurb: «isteğe bağlı `Ad \| Marka \| Fiyat \| Stok`» | L682–683 |
| Parser ilk satır `split("\|")` | `parse.ts` L143–197, L168–171 |
| Workbench products alanı 8 satırlık `SmartTextarea` | `workbench.tsx` L514–521, L832 |
| Satır ekle / tablo editörü bileşeni | **Yok** |

Köprüler `formatPazaryeriProductBlock` ile boru üretir (`parse.ts` L120–140) — otomasyon boruya kilitli.

**Verdict:** KOBİ «kolay satır ekleme» arayüzü **yok**; sözdizimi öğrenmek zorunda → **P1**.

### 2.2 Pazaryeri CSV — Trendyol / Hepsiburada

| Konu | Kanıt | Risk |
|---|---|---|
| Sütunlar | `PAZARYERI_LEAD` + taksonomi + dinamik özellik + `Barkod/Fiyat/Stok` (`copy.ts` L26–28; `csv.ts` L85–91) | Resmî TY/HB şablonundan **çok eksik** (görsel URL, KDV, kargo firması, marka kodu, kategori ID, varyant… yok) |
| Barkod | Her zaman boş (`csv.ts` L78, L106) | Bilinçli; yüklemede zorunlu alan kırılması riski |
| Fiyat/stok | Yalnız kullanıcı girdiyse (`csv.ts` L78–79) | Boş bırakılırsa pazaryeri red |
| Kodlama | UTF-8 BOM (`csv.ts` L76, L116) | Excel TR için **iyi** |
| Formül enjeksiyonu | `=`/`+`/`-`/`@` kaçışı (`csv.ts` L48–56) | İyi |
| Taksonomi | Anahtar kelime sözlüğü (`taxonomy.ts` L18+) | Eşleşmezse boş yol; resmî kategori ID değil |
| Market seçimi | trendyol / hepsiburada / amazon (`copy.ts` L18–22) | CSV’de «Pazaryeri» etiketi var; format market-özel değil — **tek şablon** |

**Verdict:** «Trendyol/HB’ye doğrudan yükle» vaadi ürün metninde yumuşak; teknik çıktı **iç katalog CSV**. Karakter kodlama riski düşük (BOM var); **eksik sütun / doğrudan import** riski yüksek → **P1** (vaat yönetimi) / **P2** (tam şablon).

### 2.3 Reklam — Google / Meta uygunluk

| Konu | Kanıt | Verdict |
|---|---|---|
| Karakter tavanları | Google başlık 30, açıklama 90; Meta başlık 40, primary 125 (`reklam/copy.ts` L13–16) | Sunucu mühürü güçlü |
| Prompt + guard kırpma | `prompts.ts` L34–35; `guard.ts` `clipReklamUnits` L49–59, L156+ | Model aşarsa kesilir |
| UI karakter sayacı / uyarı | `reklam-preview.tsx` — **yok** (yalnız markdown + indirme) | KOBİ limiti **görmez** → **P1** |
| Google CSV sütunları | Campaign, Ad Group, H1–3, D1–2, Keywords (`csv.ts` L33–42) | Final URL, Path, Status, RSA ek başlıklar **yok** — Editor’e kısmi uyum → **P1** |
| Meta CSV | Campaign/Ad Set/Ad, Primary, Headline, CTA enum, Creative Brief (`csv.ts` L44–80) | Resmî Ads Manager bulk şablonu değil; CTA enum map iyi (`copy.ts` L39–45) → **P1 soğuk** |
| BOM | `toCsv` `\uFEFF` (`csv.ts` L21–23) | İyi |
| Metrik / fiyat uydurma yasağı | `guard.ts` METRIC + `inventsMoney` | Güven güçlü |

---

## 3. Görsel Stüdyo, Mobil Vitrin, Ölçülü Şema, Web Widget

### 3.1 `studio-photo` — oran, çözünürlük, fallback

Sahne listesi (`pro/options.ts` L3–41):

| Sahne | Oran | px |
|---|---|---|
| Trendyol beyaz | **2:3** | 1200×1800 |
| Amazon beyaz | **1:1** | 1600×1600 |
| Yaşam tarzı | **4:5** | 1080×1350 |
| Reklam karesi | **1:1** | 1080×1080 |

**Eksik (KOBİ reklam beklentisi):** **9:16** (Reels/Story), **16:9** (banner/YouTube) — katalogda yok (`catalog.ts` L721–726 sahne select = `STUDIO_SCENES`).

Diğer:

- Tek gerçek görsel; galeri «çekim planı» metni (`studio-photo.ts` L291: «Bu paket tek ana görsel üretir»).
- Sağlayıcı boş/hata → kota iade + genel `TEZGAH_FAIL_MESSAGE` (`studio-photo-engine.ts` L125–139, L175–177); **ikinci sağlayıcı / stub görsel fallback yok**.
- Oran sapması kural satırında «kaldı» olabilir (`studio-photo.ts` L201–211); UI ölçüm satırı (`pro-studio-preview.tsx` L118–121) — yeniden üretim otomatiği yok.

**Verdict:** Pazaryeri 1:1 / 2:3 için makul; Instagram Reels/Story ve banner oranı **karşılanmıyor** → **P1**. Fallback deneyimi soğuk → **P1**.

### 3.2 `mobil` (PWA) — yayın, QR, paylaşım

| Yetenek | Kanıt | Verdict |
|---|---|---|
| Sitelerim’e yayın CTA | `mobil-preview.tsx` L108–110 | dukkan ile aynı dil tuzağı |
| Hosting toolKey | `HOSTED_SITE_TOOL_KEYS = dukkan\|mobil` (`site-gate.ts` L14–15) | Barındırma destekler |
| Self-host rehberi | `mobilPublishGuide` — Netlify/CF/GitHub, https, Ana ekrana ekle (`render.ts` L306–325) | İyi metin |
| QR kod üretimi | Tezgâh mobil yüzeyinde **yok** (QR yalnız Akademi sertifika vb.) | **P1 eksik** |
| Tek satır paylaşım / kısa link UI | Canlıysa `/v/slug`; önizlemede kopyala-link yok | P2 |
| Service worker | İsteğe bağlı; varsayılan pakette script yok (`render.ts` L327–335) | Dürüst |

### 3.3 `saas-builder` (Web Widget) — embed

| Yetenek | Kanıt | Verdict |
|---|---|---|
| Çıktılar | `index.html`, `widget.js`, `App.jsx`, zip + kurulum rehberi (`saas-builder.ts` L152–176, L839+) | Var |
| Platform adımları | WordPress / React / genel HTML yapıştırma (`installSteps` L130–149) | Kopyala-yapıştır |
| Hosted CDN `<script src="https://yetkin.ai/...">` | **Yok** — gövde içine yapıştır | **P1** KOBİ «embed script» beklentisi |
| UI sekmeleri | HTML / widget.js / React kopyala-indir (`pro-studio-preview.tsx` L406–468) | İyi |
| QR / vitrin linki | Yok | P2 |

### 3.4 `technical-drawing` (ölçülü şema)

- SVG/DXF/PDF zip; önizleme iframe (`pro-studio-preview.tsx` L382–389).
- Köprüler: saas `cargo`, pazaryeri ölçü satırı (`technical-drawing-bridges.ts`).
- KOBİ riski: mm alanları + imalatçı dili; Halka 2’de kritik kırık değil — **P2** (birim yardımı / örnek şablon).

---

## 4. V2 Halka 2 — Önceliklendirilmiş Muhkemleştirme Matrisi

### P0 — önce dövülecek

| ID | Zayıf halka | Kanıt (özet) | KOBİ etkisi |
|---|---|---|---|
| H2-P0-1 | «Yayına Al» ≠ canlı yayın | `dukkan-preview` L160; `publish.ts` L66–67; busy «Yayına alınıyor» L831 | Yanlış güven; destek/iade |
| H2-P0-2 | 30 gün bitişinde proaktif uyarı yok | Yalnız tarih L267; e-posta/cron yok | Site sessiz kapanır; müşteri kaybı |
| H2-P0-3 | Canlı site iframe/`srcDoc` vs SEO/Schema vaadi | `v/[slug]/page.tsx` L71–79; `plans.ts` L66–70 | Google’da «SEO paketi» beklentisi boşa |

### P1 — Halka 2 muhkemleştirme gövdesi

| ID | Zayıf halka | Kanıt | Öneri yönü (tespit) |
|---|---|---|---|
| H2-P1-1 | DNS talimatı geç ve sığ; provider hata gizli | panel L438–442; `attach-domain` provider | Bağlamadan önce adım adım + apex/`www` |
| H2-P1-2 | SEO title/description Sitelerim’de yok | panel publish body; `site-meta` | Form + publish/patch API kullanımı |
| H2-P1-3 | Revizyon hakkı bitince yenile CTA yok | panel L483–486 | Paket kartına scroll / «Yenile» |
| H2-P1-4 | Pazaryeri hâlâ `\|` textarea | `catalog.ts` L693–698 | Satır ekle/düzenle tablo UI |
| H2-P1-5 | Pazaryeri CSV resmî şablon değil | `csv.ts` sütun seti | Vaat metni veya market şablonları |
| H2-P1-6 | Reklam UI’da karakter sayacı yok | `reklam-preview.tsx` | H1/D1 sayaç + kırpma rozeti |
| H2-P1-7 | Google/Meta CSV kısmi | `reklam/csv.ts` L33–52 | Final URL alanı; Meta şablon notu |
| H2-P1-8 | studio-photo’da 9:16 / 16:9 yok | `options.ts` L3–41 | Reels/Story + banner sahne |
| H2-P1-9 | Görsel sağlayıcı fallback yok | `studio-photo-engine.ts` L175–177 | İkinci deneme / açıklayıcı hata |
| H2-P1-10 | mobil QR / tek tık paylaşım yok | `mobil-preview.tsx` | QR + `/v/slug` kopyala |
| H2-P1-11 | saas embed CDN script yok | `saas-builder.ts` installSteps | Hosted embed snippet veya dürüst «yapıştır» vaadi |

### P2 — sonraki tur / parlatma

| ID | Zayıf halka | Not |
|---|---|---|
| H2-P2-1 | Bekleyen taslağı sil / sıfırla | Üstüne yazma sürtünmesi |
| H2-P2-2 | Dukkan seviye adı vs hosting tier adı | ikisi de basit/standart/kurumsal |
| H2-P2-3 | technical-drawing birim/örnek UX | İmalatçı eşiği |
| H2-P2-4 | Galeri «tek görsel» beklenti yönetimi | guide’da var; form blurb güçlendirilebilir |
| H2-P2-5 | Domain verified öncesi kopyalanabilir DNS kartı | registrar’a göre |

---

## 5. Güçlü çekirdek (bozulmamalı)

Bu halkada «düzelt» demeden korunacaklar:

- Abonelik süresi + hak hesabı saf ve testli (`plans.ts`, `hosted-sites-subscription.test.ts`).
- Publish IDOR / slug rezerv / site kotası / aynı işletme tek site (`publish.ts` L100–136).
- Revizyon hak iadesi ve HTML güvenlik kapısı (`revise.ts`, `revise-guard.ts`, `html-guard`).
- Özel alan adı abonelik kilidi (`checkHostedSiteDomainGate`).
- Reklam metrik/fiyat uydurma yasağı; CSV formül kaçışı; Pazaryeri BOM.
- Kamu vitrinde betik çalışmama (sandbox) — güvenlik doğru; SEO ayrı konu.

---

## 6. Sonuç (tek cümle)

Halka 2’nin en sert üç mührü: **(1)** «Yayına Al» dilinin draft+ödeme gerçeğiyle hizalanması, **(2)** 30 gün bitiş uyarı/yenileme yaşam döngüsü, **(3)** iframe barındırma ile SEO vaadinin dürüstleştirilmesi veya gerçek SEO yüzeyine taşınması; üretim araçlarında ise pazaryeri boru UI’si, reklam karakter görünürlüğü ve studio/mobil/saas paylaşım-embed boşlukları P1 gövdesidir.

**Sonraki belge (tedavi):** `docs/15-v2-halka2-tezgah-sitelerim-tedavi.md` — bu matriste P0→P1 sırasıyla yama planı.
)
