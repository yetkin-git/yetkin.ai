# 2. Tezgâh — Web Site Analizi (`tetkik`) — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** Tezgâh aracı `tetkik` (Web Site Analizi): tarama motoru, skor, LLM anlatımı, sonuç ekranı, kota/kredi, çapraz satış.  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`, `tests/`). Tedavi bu dosyada uygulanmaz.

---

## 0. Ürün kimliği (kanıt)

| Katman | Kanıt |
|---|---|
| Araç kimliği | `id: "tetkik"` — `lib/tezgah/catalog.ts` 435–449 |
| Etiket | `"Web Site Analizi"` |
| Blurb | `"Sitenin SEO uyumunu, ikna gücünü ve dönüşüm performansını analiz eder; eksikleri hazır çözümlerle sunar."` |
| Form | Tek alan: `url` (`Site adresi`). Katalogda `businessName` yok; şema isteğe bağlı tutar (`schema.ts` 3–6) |
| Dosya gövdesi | `fileStem: "site-tetkik"` |
| Havuz | `TEZGAH_TOOL_POOL.tetkik = "tetkik"` — katalog 153 |
| Kota | Ömür boyu 1 (`TEZGAH_TETKIK_LIFETIME_LIMIT = 1`, `TEZGAH_TETKIK_DATE_KEY = "lifetime"`) — katalog 69–72, `quota.ts` 56 / 445–446 |
| Varsayılan masa | `TEZGAH_DESK_DEFAULT = "tetkik"` — katalog 201–202 |
| Hub grup | Web & Görsel grubunun başı — `lib/tezgah/desk-groups.ts` 12 |
| Ana sayfa | Birincil CTA `/tezgah?tool=tetkik` — `lib/copy/sen-voice/public.ts` 76–77 |
| Üretim ucu (Tezgâh) | `POST /api/tezgah/tetkik/generate` — LLM + skor |
| Kamu ucu | `POST /api/tezgah/tetkik/publish` → `/tetkik/{hash}` — **LLM yok**, deterministik skor |
| Önizleme | `GET /api/tezgah/tetkik/preview?url=` — kota düşmez |

İki ayrı ürün yüzeyi vardır. Ana sayfa amiral gemisi **Tezgâh hattına** gider; kaynaklar listesi ve `/tetkik` kamu formu **paylaşılabilir karnedir**. Kota ve alan adı kilidi ortaktır (`public-gate.ts` 23–28).

---

## 1. Analiz motoru ve teknik doğruluk

### 1.1 Kullanıcı URL yazınca arka planda ne olur (Tezgâh hattı)

Sıra `generateTetkikReport` içindedir (`lib/tezgah/tetkik/engine.ts`):

1. **Şema** — `url` (4–300 karakter), isteğe bağlı `businessName` (`schema.ts`).
2. **Adres normalizasyonu** — `http://` → `https://`; yalın alan adı `https://` ile tamamlanır (`site-address.ts` 67–96).
3. **SSRF kapısı** — yalnız `https`, 443, kimlik bilgisi yok, özel ağ / localhost / metadata host yasak (`guard.ts` 132–158). DNS bir kez çözülür, IP pinlenir (`fetch-html.ts` 91–97, 124–145).
4. **Çift kota kilidi (peek, sonra consume)**  
   - Hesap/cihaz başına ömür boyu 1 ücretsiz analiz (`quota.ts` 56).  
   - Ücretsiz hatta alan adı başına 1 kez (`domain-claim.ts` 5–8, `engine.ts` 155–165).  
   Pro paketi tetkike **ek hak vermez** (`quota.ts` 456–460; katalog 102–105).
5. **HTML GET** — en fazla 3 yönlendirme; gövde 1,5 MB tavan; betik çalıştırılmaz (`rubric.ts` 7–10, `fetch-html.ts` 91–93). User-Agent: `yetkin-tetkik/1 (+https://yetkin.ai/tezgah)` (`rubric.ts` 15). Zaman aşımı **8 sn** (`TETKIK_TIMEOUT_MS`).
6. **HTML parse** — title, meta description, viewport, `lang`, robots meta, Open Graph var/yok, canonical, H1–H6 sırası, `tel:` / `mailto:` / WhatsApp href, `<form>`, CTA sözlük eşleşmesi, `img[alt]` (`parse-html.ts` 118–229).
7. **Kök teknik SEO** — paralel `GET /robots.txt` ve `GET /sitemap.xml` (256 KB tavan, 4 sn alt zaman aşımı). Hata **ana skoru bozmaz**; durum `found | missing | unchecked` (`tech-seo.ts` 48–51, 141–161).
8. **Kod skoru** — 13 madde, toplam 100 (`score.ts` 142–191, `rubric.ts` 23–37). Model bu tabloyu **değiştirmez**.
9. **LLM (Hydrogen / `textDeep`)** — JSON yönetici karnesi; 45 sn, 1 deneme, 2400 token (`engine.ts` 29–34, 231–270). Skor dondurulmuş olarak prompt’a yazılır (`prompts.ts` 13–16).
10. **Mühür** — `copyRewrites.current` yalnız taranan snippet’ten alıntı olabilir; uydurma H1/CTA `"Sayfada tanımlı değil"` olur (`analysis.ts` 69–90, `prompts.ts` 21). Trafik adedi, ₺, fiyat satırları atılır (`narrative.ts` 9–24).
11. **Başarı** — ücretsiz hatta domain claim; kota settle; arşive tam zarf (`encodeTetkikArchive`).

Kamu hattı (`measureDeterministicTetkik`, `public-report.ts` 85–108) **adım 1–8’i** yapar; adım 9–10 yoktur.

### 1.2 Gerçek ölçüm vs yapay zekâ

| Sinyal | Kaynak | Skora girer mi? | Not |
|---|---|---|---|
| HTTPS | Final URL şeması `https:` | Evet, 8 puan | Sertifika, HSTS, mixed content **yok** |
| TTFB | Sunucu `Date.now()` farkı (DNS+TLS+ilk bayt) | Evet, 6 puan; eşik 800 ms | Kullanıcı cihazı / PageSpeed / LCP **değil**; Vercel bölgesine bağlı |
| HTML boyutu | İndirilen bayt | Evet, 6 puan; 500 KB tavan | CSS/JS/görsel ağı yok; yalnız HTML |
| `<title>` uzunluğu | 10–60 karakter | 8 | |
| Meta description | 50–160 karakter | 8 | |
| Tek H1 | Tam bir `h1` etiketi | 8 | |
| Başlık sırası | H1’den atlamadan H2… | 6 | |
| Mobil | `meta viewport` içinde `width` | 10 | Gerçek mobil render / CLS **yok** |
| `lang=tr` | `html[lang]` | 4 | Görünür dil değil, işaret |
| WhatsApp veya `tel:` | href / düğme metni | 14 | JS widget, sabit numara metni kaçabilir |
| E-posta veya form | `mailto:` veya `<form>` | 6 | Bülten formu da “kapı açık” sayılır |
| CTA sözlüğü | “teklif al”, “whatsapp”, “buy now”… | 10 | `parse-html.ts` 3–25 |
| Görsel alt | `img` alt oranı; görsel yoksa tam puan | 6 | `score.ts` 75–83 |
| robots.txt / sitemap.xml | Ayrı GET | **Hayır** (yan sinyal) | |
| canonical, OG, robots meta | Parse edilir | **Hayır** | `ParsedHomepage` alanları skora bağlanmamış |
| Kategori puanları (SEO / ikna / dönüşüm / güven) | LLM | Hayır (100’lük koda kilitli değil) | 0–100 serbest yorum |
| Bulgular, özet, metin önerisi | LLM | Hayır | Snippet mühürü var |

Açık ürün cümlesi: *“Ölçüm ana sayfanın ilk HTML’idir; sonradan çizilen vitrin bu skora girmez.”* (`TETKIK_DISCLAIMER`, `rubric.ts` 17–18). SPA / Next.js istemci vitrinleri sistematik düşük skor alır; bu hem dürüstlük hem de “vay be gerçek sorun” algısı için çift uçludur.

Parse edilen ama puanlanmayan sinyaller (canonical, Open Graph, robots meta — `types.ts` 81–83, `parse-html.ts` 124–154) raporda KOBİ’ye “kaçırılan SEO” olarak da gösterilmez.

### 1.3 Halüsinasyon, timeout, bot engeli

**Halüsinasyon kalkanı (güçlü, dar):**

- Genel skor modele yazdırılır; parse sonrası `overallScore` koda ezilir (`analysis.ts` 129).
- Farklı `N/100` veya “skor N” satırları anlatımdan silinir (`narrative.ts` 16–23).
- `copyRewrites.current` allowlist dışıysa reddedilir (`sealRewriteCurrent`).
- JSON şema dışı veya findings &lt; 4 ise kart `null` (`analysis.ts` 107–121). Kart yoksa UI **eski düz rapor**a düşer (`tetkik-report.tsx` 358).

**Kalkanın dışı (risk):**

- Kategori yorum puanları (`categories.*.score`) kod skoruyla denk olmak zorunda değildir; prompt yalnız “makul yakın” der (`prompts.ts` 42). Dönüşüm maddesi kırmızı iken LLM “dönüşüm 82” diyebilir.
- `suggested` metinler serbest üretimdir (uzunluk/fiyat filtresi hariç).
- Findings başlıkları sitenin gerçek cümlelerine bağlı olmak zorunda değildir; yalnız `current` mühürlüdür.

**Hata yönetimi (dar, genel):**

| Olay | Davranış |
|---|---|
| Özel ağ / http / port | `TETKIK_REJECTED_MESSAGE` (400); kota iade (`engine.ts` 208–212) |
| DNS yok, 4xx/5xx, HTML değil, 8 sn timeout, yönlendirme döngüsü | `TetkikAccessError("unreadable")` → `TEZGAH_FAIL_MESSAGE` (503) + iade (`engine.ts` 212, katalog 140–141) |
| Cloudflare / WAF challenge, bot 403 | Ayrı tanı yok; 2xx + HTML değilse aynı 503 |
| Custom UA `yetkin-tetkik/1` | Bot imzası; birçok WAF tarayıcı UA bekler |
| Teknik SEO probe hata | `unchecked`; ana skor durur |
| LLM boş / anlatım &lt; 12 karakter | 503 + iade (`engine.ts` 280–282) |
| Domain yarışı (ikinci ücretsiz) | 402 + iade (`engine.ts` 284–288) |

Kullanıcıya “Cloudflare engelledi”, “JS vitrin okunamadı”, “zaman aşımı” **ayrılmaz**. Patron “site açılamıyor / sizin servis bozuk” diye yorumlar. Kota iadesi doğru (hak yanmaz).

Önizleme rotası daha naziktir: erişilemezse 200 + `reachable: false` (`preview/route.ts` 51–60). Analiz rotası bu inceliği paylaşmaz.

---

## 2. Sonuç ekranı UX ve ikna

### 2.1 Tezgâh’ta tasarlanan rapor (hedef deneyim)

`TetkikReportView` iki gövde seçer (`tetkik-report.tsx` 358):

**A) `report.analysis` varsa — yönetici karnesi** (`AnalysisCardView`, 153–230)

- Marka, URL, İstanbul saati, iki cümlelik özet.
- `TetkikHealthOverview`: animasyonlu 0–100 halka; Geçti / İyileştirme / Kritik yığılmış + dikey çubuk; 4 mini kategori (SEO & Yapı, Hız & Boyut, Dönüşüm & İletişim, Güvenlik) — `tetkik-visuals.tsx` 252–445.
- Google SERP masaüstü/mobil kuklası + karakter sayacı (10–60 / 50–160) — 478–656.
- HTML KB, TTFB ms, başlık yapısı %, alt metin % — 675–821.
- Teknik SEO kartları (Var / Yok / Ölçülemedi).
- Bulgular: Kritik / Geliştirilmeli / Güçlü + “Çözüm:” satırı.
- Mevcut vs önerilen H1/CTA kutuları.

**B) Analiz kartı yoksa — eski liste** (`LegacyNarrativeView`, 233–318)

- Disclaimer + işletme adı + madde madde “Geçti/Kaldı X/Y”.
- Aynı görsel şerit (halka, SERP, kaynak).
- Fırsat cümleleri (`TETKIK_OPPORTUNITY` — esnaf diline yakın).
- Aksiyon bloğu: “3. Aşama — Yeni Dijital Dükkan” / “4. Aşama — Reklam Paketi” / “Kapı açık” (`score.ts` 111–139).

### 2.2 Canlı Tezgâh cevabı kartı düşürür (kritik sapma)

`POST /api/tezgah/tetkik/generate` istemciye **şunları basmaz**: `analysis`, `techSeo`, `pageSnippet` (`app/api/tezgah/tetkik/generate/route.ts` 63–85). Motor bunları üretir ve **arşive** tam zarf yazar (`engine.ts` 305–325, `archive.ts` 1–14, generate 59–61).

Workbench `setReport(data)` ile **API gövdesini** basar (`workbench.tsx` 1975–1977). `isTetkikPayload` `analysis` istemez (906–919). Sonuç:

- Ziyaretçi **hemen** LegacyNarrativeView görür (`data-tetkik-legacy`).
- SERP açıklaması `pageSnippet` olmadığı için çoğu zaman “Meta açıklama bulunamadı” uyarısı basar (`tetkik-visuals.tsx` 481–495) — açıklama aslında ölçülmüş olabilir.
- Teknik SEO paneli boş kalır.
- “Hemen uygulanabilir metin önerileri” ve kategori karnesi **görünmez**.
- Çekmeceden eski kayıt açılırsa zarf tamdır; ilk anda üretilen ekran arşivden zayıftır.

Bu, ürün vaadi (“ajans kalitesinde yönetici karnesi”) ile ilk izlenim arasındaki en büyük boşluktur. Testler motorun `analysis` ürettiğini kilitler (`tetkik-engine.test.ts`); generate JSON sözleşmesini kilitlamaz.

### 2.3 KOBİ patronu “vay be” der mi?

**Evet diyebileceği parçalar (ölçüm doğruysa):**

- Tek sayı (0–100) + yeşil/kehribar/kırmızı etiket (`Güçlü Sağlık` / `İyileştirme Gerekli` / `Kritik Müdahale`).
- Fırsat cümleleri düz Türkçe: “WhatsApp yok; ilanı gören kişi siteden aramadan çıkıyor.” (`rubric.ts` 98–112).
- SERP kuklası: Google’da nasıl görüneceğini gösterir (kart gelirse).
- Dönüşüm ağırlığı yüksek (WhatsApp 14 + CTA 10) — esnafın derdiyle hizalı.

**Boğulma / güven kaybı:**

- Çift eşik: halka `healthScoreTone` 80 / 50 (`tetkik-visuals.tsx` 14–22); kamu skor rozeti ve `scoreTone` 70 / 40 (`analysis.ts` 173–180, `[hash]/page.tsx` 45–50). Aynı 65 hem “iyileştirme” hem “iyi” bandına düşebilir.
- Aksiyon başlığı iç dil: “3. Aşama — Yeni Dijital Dükkan” ürün hunisi jargonudur; patron “benim sitemde ne var?” sormaz, “sizin paket numaranız” duyar (`score.ts` 114–125).
- Kaynak şeridi “TTFB”, “HTML doluluk”, “H1 sıra” — uzman jargonu; halka yanında ikinci bir dashboard.
- Revizyon paketi jenerik şablon: `"Karaoğlu | Sipariş ve randevu"` benzeri sabit kuyruk; sitenin gerçek sektör cümlesi yok (`revision.ts` 10–12, 53–67). Düğme metni “Hazır Düzeltme Paketini Üret” kopyalar; yeni LLM çağırmaz (`tetkik-report.tsx` 397–410).
- Disclaimer dürüst ama umut kırıcı: “sonradan çizilen vitrin bu skora girmez” — Wix/Instagram-link-in-bio sitelerinde skor “haksız düşük” hissedilir.

### 2.4 Dışa aktarma

| Kanal | Durum |
|---|---|
| PDF | İstemci `buildTetkikPdf` — düz metin blokları, halka/SERP yok (`document.ts` 12–83). Analiz yoksa madde tablosu. |
| CSV | UTF-8 BOM, kriter + kategori + Geçti/Kaldı + aksiyon; teknik SEO satırları (`csv.ts` 63–87). `techSeo` API’de yoksa CSV’de de yok. |
| Yazdır | `window.print()`; CTA’lar `print:hidden`. |
| Kopyala | Markdown (`renderTetkikReportMarkdown`). |
| Misafir çekmece | `keepGuestOutput(..., data.narrative)` — **yalnız özet metin**, tam rapor değil (`workbench.tsx` 1983). |

PDF “ajans teslimi” değil; yazıcı çıktısı. Görseller PDF’e girmez.

### 2.5 Kamu raporu `/tetkik/[hash]` — daha sade, daha zayıf hunî

`measureDeterministicTetkik` `techSeo` snapshot’a yazar (`public-report.ts` 129–134); sayfa **basmaz** (`[hash]/page.tsx` 62–86). Görsel halka/SERP yok. CTA’lar:

- “Bu eksikleri Tezgâh ile kendin düzelt” → `/tezgah` (araç parametresi yok; varsayılan yine tetkik ama form boş).
- “Onaylı yetenek vitrinine bak” → `/career/vitrin` — KOBİ site sahibine **yanlış oda**.

TTL 90 gün (`TETKIK_REPORT_TTL_DAYS`). Paylaşılabilir lead magnet potansiyeli var; ticari köprü soğuk.

---

## 3. Ticari dönüşüm ve çapraz satış

### 3.1 Kota kuralı (gerçek sözleşme)

| Sabit | Metin / davranış |
|---|---|
| `WEB_STARS_RULE_LINE` | “Web site analizi hesap ve alan adı başına 1 kez ücretsizdir. Basit site önizlemesi ücretsizdir; …” — `lib/copy/free-quota.ts` 23–24 |
| `TETKIK_FREE_RULE_LINE` | “Ücretsiz hak: hesap başına ömür boyu 1 analiz, alan adı başına 1 kez. Sonrası tekil üretim kredisiyle sürer.” — 27–28 |
| Uygulama | `lifetime` 1 + `tetkikDomainClaim` host anahtarı (`www.` düşer) |

**`WEB_STARS_RULE_LINE` hiçbir bileşende basılmaz.** Test sabiti doğrular (`public-home-cta-surface.test.ts` 67–71); ana sayfada kota cümlesi kasten yok (`copy` `primaryQuota` taşımaz). Ziyaretçi “ücretsiz analiz” CTA’sını görür (`primaryCta`), çift kilidi **sonra** keşfeder.

`/tetkik` formu `TETKIK_FREE_RULE_LINE` basar (`public-tetkik-form.tsx` 100–101). Ana sayfa Tezgâh’a götürür; kamu kural satırı orada görünmez.

Kredi paketi boyutu 10 (`TEZGAH_CREDIT_PACK_SIZE`). Pro, tetkike hak açmaz — bu ürün kararı katalogda yazılıdır ve `TezgahUpgradeCard` tetkik odakta Pro’yu ikincil (outline) basar, birincil 10’lu kredidir (`upgrade-card.tsx` 86–90, 171–220).

Misafir hakkı bitince: kayıt + kredi (`TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE`). Üye: kredi (`TEZGAH_TETKIK_MEMBER_PAID_MESSAGE`). Alan adı alınmış: 402, aynı kredi yolu. Kamu kredi hattını **çalıştırmaz**; kredi Tezgâh’ta harcanır (`public-gate.ts` 75–78, `TEZGAH_TETKIK_PUBLIC_CREDIT_MESSAGE`).

Duvar `showMemberCard` / `showGuestCard` ile ödeme kartını açar (`workbench.tsx` 1543–1563). Fatura künyesi + mesafeli satış onayı **aynı kartta** — niyet yüksek, sürtünme yüksek.

### 3.2 Rapor altı “sıcak kapılar”

Rapor gövdesinin altında dört seçenek (`tetkik-report.tsx` 385–491), başlık: **“Raporu eyleme dönüştür (kendi başına hemen uygula)”** — DIY vurgusu satışı yumuşatır.

| Seçenek | Ne yapar | Ticari ısı |
|---|---|---|
| 1. Hazır Düzeltme & SEO Paketi | İstemci şablon kopyalar; kredi yok | Düşük. “Üret” yalanı: ağ yok. Jenerik “sipariş ve randevu” metni. |
| 2. Yeni Vitrinimi Otomatik Kur | `selectTool("dukkan")` + yalnız `businessName` (`workbench.tsx` 2946–2959) | Orta. Sektör, şehir, WhatsApp, hizmet listesi **aktarılmaz**. Banner: “bulguların otomatik aktarıldı” (`2469–2470`) — aktarılan neredeyse yalnız isim. |
| 3. Özel Aracı Oluştur | `saas-builder` + açık madde etiketleri | KOBİ’ye soğuk (hesaplayıcı/form). Kota muaf `local` havuz. |
| 4. Reklam Metni Paketi | `reklam` + özet/aksiyon gövdesi | Düşük skorlu sitede reklam **ters** satış; kod zaten yapısal boşlukta reklamı erteeler (`score.ts` 114–118) ama UI Seçenek 4’ü her skorda basar. |

Dukkan handoff’u “Siteni baştan modernleştirelim, ölçülen eksikler şablona işlendi” **değildir**. `action.stage === "shop"` ile düğme metnini değiştiren bir dal yok.

Kamu raporda dukkan/kredi köprüsü yok; kariyer vitrini var.

Skor düşükken kişiselleştirilmiş cümle (“42/100 — WhatsApp kapısı kapalı; 1 dakikada yeni vitrin”) **yok**.

### 3.3 Lead magnet mimarisi

- Ana sayfa → Tezgâh (LLM maliyetli, 8+45 sn, misafir lifetime 1).  
- `/tetkik` → ucuz deterministik rapor, paylaşım URL, aynı lifetime kova.  
- İki yüzey **farklı vaat**: kamu “karnede çözüm görürsün” der (`tetkik/page.tsx` 32–33) ama LLM çözüm üretmez.  
- Hak bitince kamu “Tezgâh’ta kredi” der; rapor sayfasında kredi CTA’sı yok — kullanıcı hata string’inde kalır.

---

## 4. İyileştirme önerileri (tespit özeti, öncelik sırası)

Kod bu maddelerde değiştirilmedi. Öncelik: dönüşüm × güven × efor.

1. **P0 — Generate JSON’u motorla eşitle.** `analysis`, `techSeo`, `pageSnippet`’i `jsonOk` gövdesine koy. Aksi halde Hydrogen maliyeti ödenir, ziyaretçi eski liste görür. Tek sözleşme testi: route yanıtı `data-tetkik-analysis-card` için yeterli alan taşır.

2. **P0 — İlk ekranı KOBİ diline kilitle.** Üstte tek cümle: “WhatsApp yok / başlık Google’da kesiliyor / sayfa yavaş” (en büyük kaçan puan, `topOpenTetkikGaps`). “3. Aşama — Yeni Dijital Dükkan” yerine “Sitenin iskeleti eksik — yeni vitrin kur”. Halka kalsın; TTFB/KB şeridi “Uzman ayrıntı” altına.

3. **P0 — Sıcak dukkan köprüsü.** `action.stage === "shop"` (veya skor &lt; 50) birincil CTA: “Eksikleri giderilmiş vitrini kur”. Handoff: işletme adı **ve** fırsat listesi, CTA metinleri, varsa WhatsApp boşluğu. Banner’ı gerçekten doldurulan alanlara bağla.

4. **P1 — Kota bitiş anı.** Raporun *üstünde* veya kamu hata yerine: “Bu ücretsiz karnen. Yeni analiz = 10’lu kredi” + `TezgahUpgradeCard` tetkik odağı. `WEB_STARS_RULE_LINE` veya `TETKIK_FREE_RULE_LINE` Tezgâh formunun altında da görünsün (ana sayfa “ücretsiz” vaadini yalanlamasın).

5. **P1 — Fetch hatalarını ayır.** Timeout / 403-challenge / HTML değil / DNS. “Bu site bot koruması gösteriyor; tarayıcıda açılıyorsa bize söyleyin” vs genel 503. UA’yı tarayıcıya yakın yedekle (pinleme korunarak). SPA için disclaimer’ı skorun yanına tek satır: “Yalnız ilk HTML; React vitrini sayılmaz.”

6. **P1 — Kamu `/tetkik/[hash]`’i lead’e çevir.** Aynı (sade) halka + en büyük 2 fırsat + CTA “Bu vitrini Yetkin’de yenile → dukkan” ve “Tam yönetici karnesi için Tezgâh”. `/career/vitrin` ikincil olmasın. Snapshot’taki `techSeo`’yu bas.

7. **P1 — Revizyon paketini snippet’e bağla.** LLM `copyRewrites.suggested` varsa onu kopyala; yoksa jenerik “sipariş ve randevu” basma. Düğme metni “Kopyala”, “Üret” değil.

8. **P2 — Skor eşiği tek tablo.** 80/50 veya 70/40; kamu rozeti, halka, kategori barı aynı. LLM kategori puanını kod ağırlıklarından türet (seo = title+meta+h1+…); modele 0–100 bırakma.

9. **P2 — Parse edilen SEO’yu ya puanla ya göster.** Canonical / OG / robots meta şu an ölü alan. En azından teknik SEO paneline “paylaşım görseli yok” diye ekle.

10. **P2 — Reklam kapısını skora bağla.** `stage !== "ready"` iken Seçenek 4’ü “Önce kapıyı aç” diye kilitle — `score.ts` zaten bunu söylüyor, UI söylemiyor.

11. **P2 — Misafir arşivi.** `keepGuestOutput` tam `tetkik-v1` zarfı yazsın; PDF çekmeceden yeniden üretilsin (`archive.ts` yorumu Y3 ile üye hattı düzeltildi, misafir 1983 hâlâ özet).

12. **P3 — Ölçüm dürüstlüğü vitrini.** “TTFB bizim sunucudan”; “mobil = viewport etiketi”. İleride Lighthouse/CrUX ayrı ürün; şimdi abartılı “hız karnesi” algısını kısmak yeterli.

13. **P3 — Tek giriş.** Ana sayfa `/tezgah?tool=tetkik` vs kaynaklar `/tetkik` — ya kamu formu Tezgâh’a alınır ya hero kamu uca gider; iki vaat (LLM karnesi vs çıplak skor) ayrıştırılır.

---

## 5. Dosya haritası

| Dosya | Rol |
|---|---|
| `lib/tezgah/tetkik/engine.ts` | Tezgâh orkestrasyon |
| `lib/tezgah/tetkik/fetch-html.ts` | Pinli GET, TTFB, boyut |
| `lib/tezgah/tetkik/parse-html.ts` | Statik HTML ayıklama |
| `lib/tezgah/tetkik/score.ts` / `rubric.ts` | 100 puan |
| `lib/tezgah/tetkik/tech-seo.ts` | robots/sitemap |
| `lib/tezgah/tetkik/prompts.ts` / `analysis.ts` / `narrative.ts` | LLM + mühür |
| `lib/tezgah/tetkik/public-report.ts` / `public-gate.ts` | `/tetkik` |
| `app/api/tezgah/tetkik/generate/route.ts` | **Eksik JSON alanları** |
| `components/tezgah/tetkik-report.tsx` / `tetkik-visuals.tsx` | Sonuç UX |
| `components/tezgah/workbench.tsx` | Kota duvarı, handoff |
| `components/tezgah/upgrade-card.tsx` | 10’lu kredi (tetkik odağı) |
| `lib/copy/free-quota.ts` | `WEB_STARS_RULE_LINE` (UI’da basılmıyor) |

---

## 6. Tek cümlelik hüküm

`tetkik` teknik olarak **dürüst bir ilk-HTML skor motoru** + **sıkı SSRF/kota kilidi** + **tasarlanmış ama API’de kırpılmış yönetici karnesi**; ticari olarak ise **lead magnet vaadi güçlü, dukkan/kredi köprüsü soğuk ve yarım** — KOBİ “sitemi yakaladı” hissini SERP ve WhatsApp maddesinde alabilir, ardından iç jargon, eksik kart ve “kendi başına uygula” diyarıyla satış ısısını kaybeder.
