# yetkin.ai — Faz 2 Tespit Raporu: Ticari Mantık, Modül Senkronizasyonu ve İlk Müşteri (CRO)

**Kapsam:** Kod değişikliği yapılmadan ticari kurgunun, fiyatlandırma psikolojisinin, modüller arası çapraz satış akışının ve ilk müşteri hunisinin denetimi.
**Yöntem:** Salt okunur audit. Kanıt = dosya yolu + satır / bileşen.
**Tarih:** 2026-12-24. Önceki genel rapor (`docs/tespit-raporu-genel.md`) P0 ödeme-dönüş bulgularının bu turda **büyük ölçüde kapandığı** doğrulandı; bu rapor onlara değinmez, ticari katmana odaklanır.

---

## 1. Ticari Yönetici Özeti

**Dönüşüm hunisi puanı: 6/10.**

Altyapı dürüstlük ve teknik açıdan olgun (katalog-sürümlü fiyatlar, misafir+üye PayTR, kart-doğrulamalı deneme, anonim lead magnet'lar, bağlamsal köprü sistemi). Ancak **keşif → ilk değer → ödeme** hattında üç yapısal sızıntı var:

| # | Sızıntı | Kanıt |
|---|--------|-------|
| S1 | **Fiyat sayfası choice overload + misafir ödeme kartı gömülü.** 4 grup / ~12 kart + 7 sütunlu karşılaştırma tablosu tek sayfada; "Kayıt Olmadan Hemen Pro'ya Geç" en yüksek niyetli CTA ama tüm kartların *altında*, 3. bölümde duruyor. | `app/(public)/fiyatlandirma/page.tsx:717-835` |
| S2 | **Sosyal kanıt ve pilot programı huninin dışında.** Sayaç şeridi ≥10 eşiği aşılmadan basılmaz (`lib/pricing/home-social-proof.ts:47`); pilot programı (ilk 5 satıcıya ücretsiz kurulum) yalnız `/fiyatlandirma`'da var — `/`, `/e-ticaret`, `/hibe`'de yok. WhatsApp yalnız `/iletisim` + pilot şeridinde. | `lib/copy/pilot-program.ts`, `app/(public)/page.tsx`, `app/(public)/e-ticaret/page.tsx` |
| S3 | **Çapraz satış yalnız oturumlu kokpitlerde yaşıyor.** `ContextualBridgeStrip` altyapısı hazır ama yalnız `/panel/e-ticaret`, `/panel/hibe`, `/kurumsal/ilanlar`, `/career` içinde basılıyor. Anonim vitrin sayfaları (`/e-ticaret`, `/hibe`, `/tezgah`, `/vize`) birbirine neredeyse hiç bağlanmıyor; tek çapraz bağlantı ana sayfadaki ürün kartları. | `components/kernel/contextual-bridge-presets.tsx`, `components/commerce/os-cockpit.tsx:486`, `app/(public)/e-ticaret/page.tsx` (köprü yok) |

**İkincil sızıntılar:** `/vize` açılış sayfası 3 CTA'sının 3'ü de `/career`'a gidiyor ve sayfa ~43 satır — SEO değeri olan bir landing israf ediliyor (`app/(public)/vize/page.tsx:24-38`). Ana sayfa hero'sunda iki adet `size="lg" w-full` CTA yan yana yarışıyor (`app/(public)/page.tsx:228-245`). `/fiyatlandirma` ~254 KB HTML (önceki rapor P2-7) — mobilde yavaş.

---

## 2. Modül Haritası & Senkronizasyon Tablosu

| Modül | Ana Vaat | Hedef Kitle | Fiyat/Model | Diğer Modüllerle Bağlantı Durumu |
|---|---|---|---|---|
| **Yetkin Commerce (E-Ticaret)** | Trendyol/Hepsiburada/Amazon TR/N11 stok+sipariş tek panel; gerçek kâr | Türkiye KOBİ e-ticaret satıcısı | Aylık lisans: Starter/Büyüme/Kurumsal; 30 gün deneme (1 TL kart doğrulama, VKN/TCKN başına 1 kez) | **Orta.** Panel köprüleri güçlü (→Tezgâh/Hibe/Kurumsal, `bridges.ts:20-38`); Tezgâh→Havuz ürün aktarımı veri seviyesinde (`ecommerce-draft-transfer.tsx`); ama **kamu `/e-ticaret` sayfasında çapraz modül linki yok** — yalnız plan kartları ve kâr aracı. Mağazam vitrinleri (`/magaza/[slug]`, `/v/[slug]`) nav'de yok. |
| **AI Tezgâh** | Ürün kartı, teklif, site analizi, site üretimi — misafir kotasıyla | Bireysel/KOBİ içerik üretimi | Misafir günlük kota + üye aylık hak; **Tezgâh Pro = 30 gün tek seferlik** (abonelik değil); tek seferlik kredi paketi; site yayın paketleri (Basit/Standart/Kurumsal, 30 gün) | **En güçlü modül.** Tetkik→Dükkan handoff (`workbench.tsx:2574-2593`), `?tool=` deep link, `master-sku-transfer`, guest wall'da misafir ödeme + kayıt. Zayıf nokta: Tezgâh→Hibe yalnız üye kota duvarında tek buton (`workbench.tsx:2546`); genel çalışma ekranında modül köprüsü yok. |
| **YetkinHibe** | Açık KOSGEB/TÜBİTAK çağrılarıyla ücretsiz ön tarama; tam proje dosyası | KOBİ, girişimci, hibe danışmanı/ajansı | Tarama ücretsiz (anonim widget); dosya tek seferlik; ajans paketi tek seferlik (satışa kapalıysa `planned`) | **Panelde iyi, vitrine zayıf.** `/panel/hibe` köprüleri var (→Tezgâh/Vitrin/Kurumsal); kamu `/hibe` sayfası ve ana sayfadaki widget sonrası yalnız "hesap aç" akışı var — Tezgâh/E-ticaret'e dönüş önerisi yok. Widget sonucu `panelContinueHref` ile panele taşır (`grant-eligibility-widget.tsx:50-81`) — iyi lead capture. |
| **YetkinCV / Kariyer** | Ücretsiz uygulamalı vaka sınavı → 0-100 puan + doğrulanabilir rozet | İş arayan birey | Sınav ücretsiz; kamu kartı yayını tek seferlik (satışa kapalıysa `PUBLIC_FREE_EVALUATION_LABEL`) | **İyi.** `/career` → Kurumsal ilan + E-ticaret köprüleri (`bridges.ts:77-90`); `/vize/[hash]` viral paylaşım barı (`ProofShareBar`); Tezgâh çıktıları sınav prefill'i olur (`career/page.tsx:190`). Zayıf: `/vize` açılış sayfası sığ. |
| **Kurumsal (İK eleme)** | İlan + ağırlıklı test + kısa liste + görüşme daveti | KOBİ/kurumsal İK | Tek seferlik eleme paketi veya teklif | Köprüler iki yönlü (→Tezgâh/Hibe/Vitrin). B2B kitle; bireysel huniden ayrı. |
| **Vize / Pasaport (doğrulama katmanı)** | `/vize` = kamuya açık doğrulama sayfası ("Kariyer Kartı"); `/pasaport` = panel içi damga sicili | Doğrulayan üçüncü taraflar (işveren) | Ücretli ürün değil — kanıt altyapısı | `/vize` yalnız `/career`'a bağlanır; nav'de yok; `/pasaport` sağ üst hub'da. Modül değil, güven katmanı — doğru kurgulanmış ama vitrin değeri düşük. |
| **Junior** | Çocuk için veli hesaplı öğrenme odası | Veli (alt segment) | Yıllık plan | **Kasıtlı izole:** `robots: noindex` (`app/junior/page.tsx:35`), ayrı shell, public nav'de yok. Veli → ana ürünler çapraz satışı hiç yok; fırsat maliyeti düşük ama kayıtlı. |
| **Mağazam / Hosted vitrin** | `/magaza/[slug]` canlı mağaza, `/v/[slug]` yayınlanan site | E-ticaret satıcısı çıktısı | Commerce lisansına dahil vitrin + ayrı 30 gün yayın paketi | Commerce'in parçası; ayrı modül olarak pazarlanmıyor (doğru). |

**Navigasyon değerlendirmesi:** `PublicTopBar` 7 modül + Anasayfa + hesap aksiyonu taşıyor (`public-top-bar.tsx:36-44`) — ağırlık dengeli, boğucu değil. Panel sidebar'da Commerce "dashboard" altına, Kurumsal "career" altına demote edilmiş (`sidebar-nav.tsx:147-185`) — hiyerarşi doğru. **Eksikler:** `/iletisim` üst menüde yok (footer + pilot üzerinden ulaşılıyor); `/vize` hiçbir menüde yok.

---

## 3. P0 / P1 / P2 Ticari ve CRO Bulguları

### P0 — Gelir hunisini doğrudan kesen bulgular

**P0-1. Misafir ödeme bölümü sayfanın en dibinde; en yüksek niyet anı kaçırılıyor.**
`/fiyatlandirma`'da kart sırası: Commerce 3 plan → Tezgâh (free+Pro+kredi) → Ek Hizmetler 3 plan → Tek seferlik 4 kart → **ancak sonra** "Kayıt Olmadan Hemen Pro'ya Geç" bölümü (`page.tsx:824-835`). Mobilde bu bölüm ~3-4 ekran kaydırma ister. Oysa misafir ödeme tam olarak "kayıt sürtünmesini kaldıramayan ama ödemeye hazır" segment içindir ve Tezgâh Pro kartının (`tezgah:pro`) hemen yanında ikinci CTA olarak durması gerekirken `href`'i `#guest-checkout-heading`'e çeviren mantık (`page.tsx:569-571`) kullanıcıyı yine de sayfa sonuna ışınlıyor.
*Kanıt:* `app/(public)/fiyatlandirma/page.tsx:569-574, 765, 824-835`; `components/tezgah/guest-checkout-card.tsx:116-127`.

**P0-2. Plan kartı ile gerçek ödeme adımı arasında "hangi plan?" boşluğu + plan adı karmaşası.**
Sayfada "Tezgâh Pro" (30 gün tek seferlik, `TEZGAH_PRO_PERIOD_LABEL`) ile "E-Ticaret Başlangıç/Büyüme/Kurumsal" (aylık abonelik) aynı "paket" algısında sunuluyor; `COMPARE_COLUMNS`'ta "Tezgâh Pro" ve "E-Ticaret" ayrı sütunlar ama başlıklar benzer ("Pro", "Büyüme"). Ayrıca `tezgahPro.href` oturumsuz kullanıcıda `#guest-checkout-heading`'e, `commerce:*` kartları `/e-ticaret?plan=` → register'a gidiyor — iki farklı ödeme felsefisi (misafir ödeme vs kayıt→panel→PayTR) aynı sayfada açıklanmadan yan yana. Ziyaretçi "Pro alacağım" deyip hangi Pro olduğunu ayırt etmek zorunda.
*Kanıt:* `lib/pricing/public-vitrine.ts:309-335` (Pro = periodLabel, monthly değil), `page.tsx:95-103` (7 sütun), `page.tsx:208-213` (vitrineHref → register).

**P0-3. `/vize` açılış sayfası huniyi kapatmıyor — 3 CTA aynı yere, sayfa çok sığ.**
`app/(public)/vize/page.tsx` tamamı 43 satır: hero + tek kart + FAQ. Üç `LinkButton`'ın üçü de `/career`'a gidiyor (`careerCta`, `footnoteVerifyCta`, `academyCta` — satır 27-36). `/vize`'ye düşen ziyaretçi (SEO veya paylaşılan mühür linki) "bu nedir, nasıl doğrularım, nasıl kendi kartımı alırım" sorularına ancak SSS'ten cevap alıyor; örnek kart görseli `/career`'ın oturumsuz panelinde var (`public-career-panel.tsx:65-107` `SampleCertificate`) ama `/vize`'de yok. Üstelik `/vize` üst menüde ve footer keşfinde yer almıyor — yalnız `/career` iç linkleri ve kart URL'leriyle bulunuyor.

### P1 — Dönüşümü ölçülebilir şekilde baskılayan bulgular

**P1-1. Sosyal kanıt şeridi yeni üründe görünmez; pilot programı vitrin sayfalarına taşınmamış.**
`buildHomeProofLines` eşik altı satırı düşürür (`home-social-proof.ts:49-99`); sayaçlar <10 ise ana sayfada kanıt şeridi **hiç basılmaz**. Dürüstlük ilkesine uygun ama ilk 100 müşteri döneminde "sosyal kanıt yok" demektir. Buna karşılık gerçek bir erken benimseyen programı var — `PILOT_HEADLINE` "İlk 5 pazaryeri satıcısı için ücretsiz kurulum ve kârlılık analizi" (`pilot-program.ts:15-23`) — ve yalnız `/fiyatlandirma`'da render ediliyor (`page.tsx:927-952`). Bu varlık `/e-ticaret` hero'suna ve ana sayfaya taşınmadan duruyor. WhatsApp numarası da aynı şekilde yalnız pilot + `/iletisim`'de.

**P1-2. Kamu vitrin sayfalarında çapraz satış köprüsü yok — modüller "adacık".**
`ContextualBridgeStrip` + 4 preset (`contextual-bridge-presets.tsx`) yalnız oturumlu kokpitlerde: `os-cockpit.tsx:486` (e-ticaret), `os-cockpit.tsx:249` (hibe), `screening-cockpit.tsx:398` (kurumsal), `career/page.tsx:279`. Kamu sayfalarında karşılığı yok: `/e-ticaret` sayfası Tezgâh'a sadece metin içinde değiniyor (`PUBLIC_SEN.eTicaret.contrasts`, `public.ts:269-277`) ama tıklanabilir köprü basmıyor; `/hibe` sayfası hiçbir modüle link vermiyor (dosya/ajans panelleri + `/iletisim` hariç); `/tezgah` workbench'inde köprü yalnız üye kota duvarında (`workbench.tsx:2546` `/panel/hibe` butonu) ve tetkik handoff'ında. Ziyaretçi tek modül sayfasında kalıp çıkıyor; "ekosistem" vaadi (`home-showcase.svg` + zincir bölümü) vitrin derinliğine inmiyor.

**P1-3. Ana sayfa hero'sunda birincil/ikincil CTA yarışı.**
Hero sağ kartında iki `size="lg" w-full` buton: "Ücretsiz dene" → `/e-ticaret` (mavi) ve "Nasıl çalışır?" → `/rehber` (yeşil) (`page.tsx:228-245`, `public.ts:66-69`). İkisi de tam genişlik, aynı boyut, aynı görsel ağırlık; `buildHint` "Adım adım kurulum" ikincil bir bilgi eylemi ama birincille aynı güçte basılıyor. 5 saniye testinde ziyaretçi "hangisine basacağım" yerine "iki eşit seçenek" görüyor. Zincir bölümü ("Ücretsiz dene → Sonucu gör → Paket seç", `public.ts:125-149`) huniyi zaten anlatıyor — hero CTA'ları bu huninin ilk adımına (`/tezgah?tool=tetkik` veya `/e-ticaret`) net tek yola bağlanmalı.

**P1-4. Kayıt → ilk değer yolunda doğrulama kapısı + bağlamsız iniş.**
`/register` hafif (e-posta + şifre + 2 onay + Google, `register-form.tsx:186-360`) ve satın alma niyetinde soft-path'ler iyi (`pendingVerificationPurchase`, `auth.ts:78-84`: "Tezgâh'ı ücretsiz dene" + "Kayıt olmadan Pro öde"). Ancak: (a) `next` taşımayan kayıtlar `?ilk=1` Tezgâh bandına düşer (`tezgah/page.tsx:34-36,62-70`) — bu iyi; ama `/e-ticaret`, `/hibe`, `/career` CTA'larından gelen kayıtların `next`'i panel hedefine bağlı (`buildCitizenRegisterHref`), email doğrulaması bitmeden hiçbir "ilk değer" anı yok — doğrulama maili spam'e düşerse huni kırılır (`pendingVerification` metni bunu telafi ediyor ama çözüm değil). (b) SSR iskeleti (P2-4): `RegisterForm` client component; `loading.tsx` yalnız geçiş anında iskelet basar — form HTML'de mevcut ama JS'siz submit imkânsız; kayıt hunisinin kritik adımı için kabul edilebilir ama LCP/CLS riski not edilmeli.

**P1-5. `/fiyatlandirma` sayfa ağırlığı ve kart sayısı.**
~254 KB HTML (önceki rapor P2-7), 12+ vitrin kartı + 7 sütunlu sticky tablo + 5 section. Karşılaştırma tablosu ve pilot bloğu ilk ekranda kritik değil; `next/dynamic` ile ertelenebilir. `catalogGap` banner'ı (`page.tsx:701-714`) katalog satırı eksikken tüm sayfayı "henüz açılmadı" tonuna çekiyor — `planned` kart sayısı arttıkça sayfa "satışa kapalı" izlenimi verir; bu dürüst ama dönüşümü öldürür.

### P2 — İyileştirme bulguları

**P2-1. `/vize` isim/vaat karmaşası.** Sayfa başlığı "Kariyer Kartı — YetkinCV Onaylı Yetenek Rozeti" (`seo.ts:136`) ama URL `/vize`; görev tanımındaki "Vize modülü" ile karışıyor. Kullanıcı "vize"yi pasaport/seyahat bağlamında ararsa içerik beklentisini karşılamaz; `PAGE_SEO.publicTalent` başlığı bunu tolere ediyor ama menü etiketi olarak "Vize" basılırsa riskli.

**P2-2. YetkinHibe vitrin sayfasında e-posta yakalama yok.** `/hibe` widget'ı anonim çalışıyor (güçlü) ama sonuç sonrası CTA yalnız panel kaydı (`grant-eligibility-widget.tsx` `panelContinueHref` → `/panel/hibe?hesap=1`). "Sonucu e-postama gönder" lead magnet'ı yok; dosya fiyatı `planned` ise tek çıkış `/iletisim` ("Fiyat listesi açıldığında haber ver", `hibe/page.tsx:118-122`) — form değil link.

**P2-3. Tezgâh'ta misafir→üye geçişi iyi ama "sonucu kaydet" vaadi karşılıksız olabilir.** Zincir adım 2 "Sonucu gör / çıktıyı kaydet" diyor (`public.ts:136-141`); misafir çıktıyı kaydedemez (günlük kota, hesapsız tarihçe yok — `TezgahHistoryDrawer` `signedIn` prop'u ile sınırlı, `workbench.tsx:2501-2510`). Misafir duvara çarptığında (`showGuestCard`) kayıt + misafir ödeme + Google butonu var — iyi; ama "kaydet" vaadi kayıtsız kullanıcıya veriliyorsa metin ayarlanmalı.

**P2-4. Karşılaştırma tablosu "—" yoğun.** `COMPARE_ROWS` (8 satır × 7 sütun) birçok hücrede "—"; tablo bilgi veriyor ama ilk bakışta "çoğu pakette yok" izlenimi verebilir. `hosted` satırı "Açmaz; Sitelerim yayın paketi ayrıdır" gibi savunma tonlu hücreler içeriyor (`page.tsx:159-170`).

**P2-5. İletişim kanalı keşfedilebilirliği.** WhatsApp (`LEGAL_WHATSAPP_HREF`) ve destek formu yalnız `/iletisim` + fiyat pilot şeridinde. Kayıt formu hata durumunda `/iletisim`'e link veriyor (`register-form.tsx:303-305`) — iyi; ama vitrin sayfalarının hiçbirinde "soru mu var? WhatsApp" mikro-CTA yok.

---

## 4. İlk Müşteri Kazanımı İçin 5 Hızlı Aksiyon Önerisi

| # | Aksiyon | Etki | Efor | Kanıt dayanağı |
|---|---------|------|------|----------------|
| 1 | **Pilot programı + WhatsApp'ı `/e-ticaret` hero'suna ve ana sayfaya taşı.** `PILOT_*` kopyası ve `LEGAL_WHATSAPP_HREF` zaten SSOT'ta; yeni bileşen = mevcut `pilot-program.ts` sabitlerini okuyan küçük bir şerit. "İlk 5 satıcıya ücretsiz kurulum" erken benimseyen için en güçlü dönüşüm aracı ve şu an sadece fiyat sayfasının en altında. | Yüksek | Düşük (kopya+bileşen montajı) | `lib/copy/pilot-program.ts`, `app/(public)/fiyatlandirma/page.tsx:927-952` |
| 2 | **Kamu vitrin sayfalarına `ContextualBridgeStrip` ekle.** Altyapı hazır (`contextual-bridge-presets.tsx`); `/e-ticaret` → Tezgâh/Hibe/Kurumsal, `/hibe` → Tezgâh/E-ticaret, `/tezgah` guest görünümü → Commerce/Hibe preset'lerini `cameFrom` ile bas. Oturum kontrolü `cameFrom` mantığıyla zaten çözülmüş. | Yüksek (S3'ü kapatır) | Orta (preset'lere `from` değerleri + sayfa montajı) | `components/kernel/contextual-bridge-presets.tsx:15-106` |
| 3 | **`/fiyatlandirma`'da misafir ödeme kartını Tezgâh Pro kartının yanına taşı** (veya Pro kartının outline CTA'sı olarak "Kayıt olmadan öde →" ekle). Sayfa sonundaki bölüm anchor olarak kalabilir; kritik olan Pro kartının `href`'inin `#guest-checkout-heading` yerine doğrudan `TezgahGuestCheckoutCard`'ı Pro kartı içinde açması. | Yüksek (P0-1) | Orta | `page.tsx:569-574, 824-835`; `guest-checkout-card.tsx` yeniden kullanılabilir (`open` state'i dışarıdan tetiklenebilir hâle getirmek gerekir) |
| 4 | **`/vize` açılış sayfasını gerçek landing'e çevir:** `SampleCertificate` görselini `/career`'dan taşı, "Nasıl doğrularım / Nasıl kendi kartımı alırım" 3 adımı, tek net CTA → `/career` sınavı. Sayfa şu an 3 özdeş butonla israf ediliyor. | Orta | Düşük | `app/(public)/vize/page.tsx:16-42`, `public-career-panel.tsx:65-107` |
| 5 | **Ana sayfa hero CTA hiyerarşisini netleştir:** "Nasıl çalışır?" → `/rehber`'i ghost/text link'e düşür, birincil "Ücretsiz dene"yi huniye bağla (öneri: `/tezgah?tool=tetkik` — kayıt gerektirmeyen en düşük sürtünmeli ilk değer; veya `/e-ticaret` trial). İki `size="lg"` butonun yarışını bitir. | Orta-Yüksek | Düşük (kopya + varyant) | `app/(public)/page.tsx:227-246`, `public.ts:66-74` |

**Bonus (P2, backlog):** `/fiyatlandirma`'da `planned` kartları `<details>`/sekme arkasına alma; `/fiyatlandirma` HTML'ini hafifletme (P2-7); `/hibe` sonuç ekranına "e-postama gönder" lead magnet'ı; register'a `next` taşımayan girişlerde ilk-değer bandını ürün bağlamına göre özelleştirme.

---

## Ek: Doğrulanan Sağlıklı Alanlar (bozulmasın)

- **Fiyat dürüstlüğü:** Tüm tutarlar `PriceCatalogEntry`'den; `planned` kartlar soft-CTA'ya düşer, uydurma fiyat yok (`public-vitrine.ts:50-60` yorum bloğu + `catalogItem`).
- **Deneme şeffaflığı:** 1 TL doğrulama, VKN/TCKN tek hak, tek tık iptal, otomatik yenileme tabanı tek SSOT (`trial-copy.ts`) — 4 yüzeyde aynı cümle.
- **Ödeme dönüş onarımı:** Önceki rapor P0-1/P0-2 büyük ölçüde kapanmış — `guest-checkout.ts:191-198` ok/fail ayrı URL + `merchant_oid`; `guest-checkout-card.tsx:183-193`, `license-checkout.tsx:477-488`, `grant-dossier-buy.tsx:106-115` dönüşte iframe'i kapatıyor.
- **Lead magnet envanteri güçlü:** `/tetkik` (anonim site analizi), 3 hesaplayıcı, `/sozluk`, `/rehber`, hibe widget'ı, misafir Tezgâh kotası, ücretsiz YetkinCV sınavı — kayıt duvarı ürüne değer sonrası.
- **Köprü altyapısı olgun:** `cameFrom` döngü koruması, pozisyon parametresi taşıma (`kurumsalTezgahHref`), panel context notları — tasarım doğru, sadece kamu yüzeyine açılmamış.
