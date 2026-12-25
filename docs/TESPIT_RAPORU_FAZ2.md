# yetkin.ai — Faz 2 Ticari Huni, Lead Yakalama ve Vitrin Senkronizasyonu Tespit Raporu

**Tarih:** 2026-06-23  
**Kapsam:** Canlı site (`https://yetkin.ai`) + repository (`D:\yetkin.ai`)  
**Mod:** READ-ONLY audit — ürün kodunda hiçbir değişiklik yapılmadı; bu rapor dosyası dışında dosya yazılmadı.  
**Yöntem:** Next.js sayfa/endpoint kodu okundu, canlı HTML ve HTTP cevapları örneklendi, zararsız honeypot/validasyon API testleri yapıldı.

---

## 1. Ticari Huni Özeti — En Büyük 5 Tıkanıklık

| # | Öncelik | Tıkanıklık | Ticari etki | Kısa kanıt |
|---|---------|------------|-------------|------------|
| 1 | **P1** | Ücretsiz araçlar sonucu gösterdikten sonra **hiçbir e-posta/lead yakalama adımı yok**. Kullanıcı değeri alır, sonucu kopyalar veya genel ürün sayfasına gider; ilişki kurulacak izinli temas oluşmaz. | Üst huni trafiği ölçülebilir/satışa taşınabilir lead'e dönüşmez. Özellikle `/tetkik`'te ömür boyu/domain kilidi sonrası ikinci temas şansı kalmaz. | Canlı HTML: `/tetkik`, `/pazaryeri-kar-hesaplama`, `/sanal-pos-komisyon-hesaplama`, `/kargo-desi-hesaplama` sayfalarında `type="email"` sayısı **0**. `components/tezgah/public-tetkik-form.tsx:64-75`, `components/commerce/marketplace-profit-audit-form.tsx:207-267` |
| 2 | **P1** | **İlk 5 Satıcı Pilot** başvurusu yapılandırılmış bir forma/CRM kaydına düşmüyor; düz `mailto:` ve parametresiz `wa.me` bağlantısı kullanılıyor. | En kritik erken müşteri programı için kaynak, niyet, pazaryeri, mağaza URL'si ve takip durumu kaybolur; başvuru sürtünmesi yüksektir. | `components/pricing/pilot-banner.tsx:35-45`, `lib/copy/legal-launch.ts:173-177`; canlı HTML'de `mailto:destek@yetkin.ai?` ve `wa.me/...?text=` yok |
| 3 | **P1** | `/career/vitrin` ve `/ilan` canlıda boş; üstelik boş vitrin kullanıcıyı boş ilan dizinine gönderiyor. Ana sayfa bu boş vitrini “doğrulanmış profiller” vaadiyle öne çıkarıyor. | İki taraflı pazar yeri güveni ilk ziyarette kırılır; görünür işveren arzı/aday kanıtı ve sosyal kanıt yok. | Canlı `/career/vitrin`: “5 onaylı profil eşiği dolmadı”; canlı `/ilan`: “Bu filtreyle açık ilan yok”. `app/(public)/career/vitrin/page.tsx:163-177`, `app/(public)/ilan/page.tsx:86-89`, `lib/copy/sen-voice/public.ts:224-228` |
| 4 | **P2** | `/fiyatlandirma` üzerindeki yüksek niyetli kurumsal CTA `/kurumsal#kurumsal-paket` hedefine gidiyor ama `/kurumsal` içinde bu id yok. | Kullanıcı doğru paket/form bölümüne inmez; yüksek biletli lead hunisinde ölçülebilir sürtünme. | `lib/pricing/public-vitrine.ts:461-484`; hedef sayfada yalnız `id="kurumsal-paketler"` ve `id="kurumsal-teklif"` var: `app/(public)/kurumsal/page.tsx:114,177`; canlı HTML'de `id="kurumsal-paket"` index `-1` |
| 5 | **P2** | Kurumsal form lead'i veritabanına yazıyor ama API açıkça “Oda açılmaz. Gönderim kuyruğuna düşmez.” diyor; sayfa ise dakikalar/panel beklentisi kuruyor. | Lead kaybolmasa bile takip SLA'sı operatörün admin board'u görmesine bağlı; ilk kurumsal müşteri deneyimi ve dönüşüm güveni zayıflar. | `app/api/lead/route.ts:19-20`, `app/api/lead/route.ts:151-172`; `app/(public)/kurumsal/page.tsx:185-190`, `components/kurumsal/offer-form.tsx:116-118` |

---

## 2. Önceliklendirilmiş Sorun Listesi

### P1 — Doğrudan Gelir / Lead Kaybı

1. **Ücretsiz araç sonuçlarında lead capture yok.**  
   `/tetkik` yalnız URL ister; hesaplayıcılar tamamen client-side sonuç üretir; hiçbirinde “raporu e-postama gönder”, “sonucu kaydet”, “yeni araç/ilan çıkınca haber ver” veya izinli takip alanı yok.  
   Kanıtlar: `components/tezgah/public-tetkik-form.tsx:20-35,64-75`, `app/api/tezgah/tetkik/publish/route.ts:23-55`, `components/commerce/marketplace-profit-audit-form.tsx:48-68,207-267`, `components/commerce/pos-fee-audit-form.tsx:141-182`, `components/commerce/desi-shipping-audit-form.tsx:108-143`.

2. **Pilot programı CRM'siz ve düşük bağlamlı.**  
   Başvuru mailto/WhatsApp dış kanala atılıyor; konu/body/metin prefill yok, pilot bağlamı ve kaynak tracking yok.  
   Kanıtlar: `components/pricing/pilot-banner.tsx:35-45`, `lib/copy/pilot-program.ts:15-23`, `lib/copy/legal-launch.ts:173-177`.

3. **Yetenek/ilan iki taraflı soğuk başlangıç çıkmazı.**  
   Vitrin boş → kullanıcıyı `/ilan`'a gönderiyor → `/ilan` da boş ve çıkışsız. Ana sayfa boş vitrini öne çıkarıyor.  
   Kanıtlar: `lib/career/talent-directory.ts:20-28`, `app/(public)/career/vitrin/page.tsx:163-177`, `app/(public)/ilan/page.tsx:86-89`, `lib/copy/sen-voice/public.ts:224-228`.

### P2 — Sürtünme / UX / Ölçüm

4. **Kurumsal fiyat CTA kırık anchor.**  
   `href: "/kurumsal#kurumsal-paket"` canlı fiyat durumunda üretiliyor ama hedef id yok.  
   Kanıtlar: `lib/pricing/public-vitrine.ts:478-480`, `app/(public)/kurumsal/page.tsx:114,177`, canlı HTML testi.

5. **Kurumsal lead sonrası operasyonel tetikleyici görünür değil.**  
   Lead `NEW` yazılıyor, admin board var; fakat endpoint yorumu oda/gönderim kuyruğu olmadığını söylüyor. “Dakikalar içinde” beklentisi otomasyon yerine insanın board'u fark etmesine kalıyor.  
   Kanıtlar: `app/api/lead/route.ts:19-20,151-172`, `app/(public)/kurumsal/page.tsx:185-190`.

6. **Hosted yayın paketi CTA'ları misafiri login duvarına düşürüyor.**  
   `/fiyatlandirma` hosted kartları `/tezgah/sitelerim` bağlıyor; sayfa oturum yoksa `/login?next=%2Ftezgah%2Fsitelerim` hedefliyor. Paket bağlamı, kayıt vaadi veya satın alma yolu taşınmıyor.  
   Kanıtlar: `lib/pricing/public-vitrine.ts:205-226` (`href: "/tezgah/sitelerim"`), `app/tezgah/sitelerim/page.tsx:22-26`; canlı fetch ilk cevapta HTML içinde `NEXT_REDIRECT` ve meta refresh gösteriyor.

7. **Fiyat sayfası karar yükü yüksek.**  
   13 farklı vitrin kalemi + 7 kolonlu/8 satırlı karşılaştırma matrisi + misafir checkout + deneme koşulları aynı sayfada. Gruplama ve “önerilen” rozeti iyi; ancak “hangi ürün bana göre?” yönlendirmesi yok.  
   Kanıtlar: `app/(public)/fiyatlandirma/page.tsx:107-197,573-640,870-935`, `lib/pricing/public-vitrine.ts:190-226,461-484`.

8. **Ücretsiz araç hunisi ölçümsüz.**  
   GA/SEM event sistemi var (`pricing_view`, `pricing_cta_click`, `tezgah_first_output`, `tezgah_quota_wall`) ama tetkik/hesaplayıcı/hibe ön tarama sonuçları için özel event ya da server funnel adımı bulunamadı.  
   Kanıtlar: `lib/kernel/sem/conversion.ts:22-34`, `lib/kernel/admin/funnel-constants.ts:39-64`; hesaplayıcı component'lerinde `emitSemConversion` kullanılmıyor.

9. **Editoryal hibe CTA'ları doğrudan kayıt/panel duvarına gidiyor.**  
   Kamu ön tarama yüzeyi `/hibe` varken bazı rehberlerin ana aracı `buildCitizenRegisterHref("/panel/hibe")`; ayrıca `adam-ay` sözlük terimi eski `/tezgah?tool=grant` bağlantısı üzerinden misafiri `/panel/hibe` login duvarına taşıyor.  
   Kanıtlar: `lib/copy/guides.ts:111-113,492-494`, `lib/copy/glossary.ts:210-221`, `lib/tezgah/catalog.ts:891-901`, canlı redirect testi.

10. **Kurumsal hero'daki “canlı kokpit” bağlantısı misafirde login'e dönüyor.**  
    Satın alma öncesi kanıt/demo beklentisi yaratıyor ama misafir göremiyor.  
    Kanıtlar: `app/(public)/kurumsal/page.tsx:95-106`; canlı test `/kurumsal/ilanlar` → `307 /login?next=%2Fkurumsal%2Filanlar`.

11. **Career tarafında erken login sürtünmesi ve iletişim copy/uygulama uyumsuzluğu var.**  
    Sınav için giriş + 45 dakika taahhüt isteniyor. Ayrıca vitrin SEO açıklaması “oturum istenmez” derken yetenek iletişim formu misafire login gate gösteriyor ve API `session` istiyor. Doğrulama/güven için bilinçli tasarım olabilir; ancak copy ile davranış çelişiyor.  
    Kanıtlar: `components/career/yetkincv-station.tsx:213-214`, `lib/career/yetkincv.ts:51`, `lib/copy/seo.ts:199-204`, `components/career/talent-contact-form.tsx:25-34`, `app/api/career/contact/route.ts:15-17,31`.

### P3 — İyileştirme / Tutarlılık

12. **Ana sayfada pilot mesajı iki ayrı bileşenden tekrar render ediliyor.**  
    `HomeSocialProofStrip` içinde pilot section + sayfanın ilerisinde ayrı `PilotBanner`.  
    Kanıtlar: `components/public/home-social-proof-strip.tsx:152-176`, `app/(public)/page.tsx:251-253,477`.

13. **`/magaza` indeks sayfası yok; mağaza vitrini keşfedilemiyor.**  
    `/magaza` canlıda 404. `/magaza/[slug]` var ama yalnız slug bilinirse erişiliyor. Bu, satıcı vitrinlerini “ürün kanıtı” olarak kullanma fırsatını azaltır.  
    Kanıtlar: canlı `/magaza` → 404; dinamik sayfa `app/(public)/magaza/[slug]/page.tsx:67-87`.

14. **`/career/vitrin` site haritasında statik olarak var ama boş durumda noindex.**  
    Bu teknik olarak dürüst bir davranış; ancak SEO sinyali karışık ve boş sayfa Google'a keşif yüzeyi olarak sunuluyor.  
    Kanıtlar: `lib/copy/seo.ts:345-367`, `app/(public)/career/vitrin/page.tsx:44-56`; canlı robots `noindex, follow`.

15. **Sözlükte kullanılmayan `examHref` alanları var.**  
    Veri modeli `examHref`/`examLabel` taşıyor ama sayfa render etmiyor. Bilinçli sadeleştirme olabilir; yine de ölçülü bir ikinci bağlamsal CTA fırsatı kaçıyor.  
    Kanıtlar: `lib/copy/glossary.ts:9-18`, `app/(public)/sozluk/[terim]/page.tsx:83-92`.

16. **`/magaza/[slug]` bilinmeyen/boş slug'larda 200 + ince sayfa basıyor.**  
    Bu bilinçli belgelenmiş bir karar ve `noindex,nofollow` var; hata değil. Ancak örneklenen canlı slug'lar boş göründüğü için paylaşım/SEO kanıtı üretmiyor.  
    Kanıtlar: `app/(public)/magaza/[slug]/page.tsx:23-33,77-86`; canlı `/magaza/ornek-test-magaza` → 200, “Bu adreste açık bir vitrin yok”.

---

## 3. Detaylı Bulgular

## 3.1 Ücretsiz Araçlar → Kayıt / Lead Dönüşüm Hunisi

### 3.1.1 `/tetkik`: güçlü ürün köprüsü, zayıf lead köprüsü

**Mevcut akış:**

1. Kullanıcı yalnız site URL'si girer.
2. API analiz eder, public rapor hash'i döner.
3. Rapor sayfasında aksiyon özeti ve iki ürün CTA'sı görünür:
   - “Bu Sitenin Eksiklerini Yenile — Ücretsiz Vitrin Oluştur” → `/tezgah?tool=dukkan`
   - “Kendi Siteni Ücretsiz Analiz Et” → `/tezgah?tool=tetkik`

**Kanıtlar:**

- Form yalnız URL alanı içerir; e-posta yok: `components/tezgah/public-tetkik-form.tsx:20-35,64-75`.
- API gövdesi yalnız `{ url }` işler; public auth + rate limit vardır: `app/api/tezgah/tetkik/publish/route.ts:23-55`.
- Ömür boyu hesap/misafir cihaz başına 1 ücretsiz analiz + domain başına 1 ücretsiz analiz kilidi: `lib/tezgah/tetkik/public-gate.ts:23-33,64-83`.
- Rapor sonu CTA'ları: `app/(public)/tetkik/[hash]/page.tsx:110-122`.

**Canlı kanıt:**

Daha önce oluşturulmuş gerçek rapor yeniden okundu:

```text
GET https://yetkin.ai/tetkik/962ASoBIVMZh-WdWx9-iRQ
status 200
email inputs 0
"Bu Sitenin Eksiklerini Yenile" mevcut
"Kendi Siteni Ücretsiz Analiz Et" mevcut
"Raporu e-postama" ifadesi bulunamadı (-1)
```

**Değerlendirme:** Ürün köprüsü iyi ama lead köprüsü yok. Özellikle ömür boyu/domain kilidi sonrası kullanıcı bir daha ücretsiz analiz alamayacağı için sonuç anında izinli iletişim alınmazsa ikinci temas neredeyse imkânsızlaşır.

### 3.1.2 Üç ticari hesaplayıcı: sonuç var, sahiplenme yok

**Pazaryeri kâr hesaplayıcı** client-side hesaplar; sunucuya sonuç/input POST edilmez:

- `"use client"`: `components/commerce/marketplace-profit-audit-form.tsx:1`
- Hesaplama doğrudan component içinde: `components/commerce/marketplace-profit-audit-form.tsx:48-68`
- Sonuçta “Taslağı kopyala”, “Aynı girdilerle Tezgâh’ta tam kartı üret” ve `/e-ticaret#eticaret-planlar` köprüsü var: `components/commerce/marketplace-profit-audit-form.tsx:247-267`

**Sanal POS** ve **kargo desi** aynı pattern:

- POS sonuç + koyu upsell aside: `components/commerce/pos-fee-audit-form.tsx:141-182`
- Desi sonuç + koyu upsell aside: `components/commerce/desi-shipping-audit-form.tsx:108-143`

**Canlı kanıt:**

```text
/tetkik                         email inputs 0, forms 1
/pazaryeri-kar-hesaplama        email inputs 0, forms 1
/sanal-pos-komisyon-hesaplama   email inputs 0, forms 1
/kargo-desi-hesaplama           email inputs 0, forms 1
```

**Değerlendirme:** Client-side hesaplama gizlilik ve hız açısından iyi bir tercih. Ancak sonuç sonrası isteğe bağlı “bu hesabı e-postama gönder / panelde takip etmek istiyorum” adımı eklenmedikçe araçlar anonim değer üretip lead üretmiyor. Ayrıca sonuçların server tarafında hiç saklanmaması conversion attribution ve remarketing açısından ölçüm boşluğu yaratıyor.

### 3.1.3 `/hibe` ön tarama da aynı huni boşluğunda

Sonuç kartında iki CTA var:

- “Ücretli proje dosyası seçeneklerini gör”
- “Panelde bu bilgilerle devam et”

Kanıt: `components/hibe/grant-eligibility-widget.tsx:386-408`.

E-posta kaydı, dosya hatırlatması veya “uygun hibe çıkınca haber ver” yok. Hibe niyeti doğası gereği zamanlı takip gerektirir; tek seferlik widget değeri kalıcı ilişkiye dönüşmüyor.

### 3.1.4 Ölçüm boşluğu

Mevcut dönüşüm sistemi iyi tasarlanmış:

- `tezgah_first_output`
- `tezgah_quota_wall`
- `pricing_view`
- `pricing_cta_click`

Kanıt: `lib/kernel/sem/conversion.ts:22-34`.

Anonim günlük funnel sayaçları ise yalnız `vitrine_visit`, `free_lesson`, `checkout_intent`, `vize_hit` yazıyor: `lib/kernel/admin/funnel-constants.ts:39-64` ve `prisma/schema/kernel.prisma:490-501`.

Bu yüzden şu sorular cevaplanamıyor:

- Kaç kişi kâr hesaplayıcıyı tamamladı?
- Kaç tetkik raporu üretildi, kaçı Tezgâh CTA'sına gitti?
- Hangi ücretsiz araç kayıt/ödeme üretiyor?
- Hibe ön taramasından kaç dosya satışı doğuyor?

---

## 3.2 `/kurumsal`, `/fiyatlandirma` ve “İlk 5 Satıcı Pilot” Akışı

### 3.2.1 `/kurumsal`: satış altyapısı güçlü ama vaat/operasyon uyumu zayıf

**Güçlü taraflar:**

- Açık B2B değer önerisi, paket kartları ve form var: `app/(public)/kurumsal/page.tsx:40-54,114-192`.
- Form firma, e-posta, il, paket, not ve honeypot içeriyor: `components/kurumsal/offer-form.tsx:78-240`.
- `/api/lead` public ama IP rate-limit, honeypot'a gerçekçi sahte yanıt, alan doğrulama, 24 saat mükerrer kilidi ve pg advisory lock içeriyor: `app/api/lead/route.ts:61-181`.
- `KurumsalOfferRequest` ve `NEW → CONTACTED → QUALIFIED → WON | LOST` status altyapısı var: `prisma/schema/b2b.prisma:63-93`.
- Admin board mevcut: `app/(kernel)/admin/b2b/page.tsx`, `app/api/(kernel)/admin/b2b/[id]/route.ts`.

Bu, repo içindeki en olgun inbound lead altyapısıdır.

**Sorunlar:**

1. Endpoint yalnız kurumsal paketlere kapalı. `packageKey` `isKurumsalOfferPackage` kontrolünden geçmezse 400 döner: `app/api/lead/route.ts:105-107`. Canlı zararsız testte `packageKey:"pilot-seller"` → `400 {"error":"Paket seçin."}`.
2. Endpoint açıkça “Oda açılmaz. Gönderim kuyruğuna düşmez.” diyor: `app/api/lead/route.ts:19-20`.
3. Sayfa “panelin dakikalar içinde açılması” beklentisi kuruyor: `app/(public)/kurumsal/page.tsx:185-190`; form başarı mesajı “Panelin hazır olunca e-posta ile haber veririz” diyor: `components/kurumsal/offer-form.tsx:116-118`.
4. Hero'daki “Canlı kokpiti gör” bağlantısı `/kurumsal/ilanlar`; misafir canlı testte `307 /login?next=%2Fkurumsal%2Filanlar` aldı. Satın alma öncesi kanıt/demo yerine login duvarı çıkıyor: `app/(public)/kurumsal/page.tsx:95-106`.

Not: outbound tasarımcı `NEW`/`CONTACTED` teklif satırlarını seed olarak okuyabiliyor (`lib/kernel/outreach/generate.ts:121-149`); ancak bu müşteriye otomatik alındı yanıtı, panel açma veya SLA zamanlayıcısı değildir.

**Sonuç:** Lead yazma iyi; lead'in dakikalar içinde ticari aksiyona dönüşmesi garanti altında değil.

### 3.2.2 `/fiyatlandirma`: şeffaf ama karar yükü yüksek; iki yüksek niyetli bağlantı kusurlu

**Olumlu taraflar:**

- Fiyatlar ve koşullar görünür; “planned/live” dürüstlük rozetleri var.
- Tezgâh Pro için misafir checkout mevcut; kayıt öncesi e-posta + fatura + consent ile ödeme alınabiliyor: `components/tezgah/guest-checkout-card.tsx:31-204`, `app/(public)/fiyatlandirma/page.tsx:801-812`.
- Deneme kopyası tutarlı: ilk 30 gün ücretsiz, ₺1 kart doğrulama, TCKN/VKN, tek tıkla iptal (`lib/pricing/trial-copy.ts:21-147`).

**Karar yükü:**

Canlı HTML'de 13 tekil `data-vitrine-item` ölçüldü (`commerce:starter`, `commerce:growth`, `commerce:scale`, `free-start`, `tezgah:pro`, `tezgah:credit-pack`, 3 hosted paket, `tezgah:grant-dossier`, `hibe:agency`, `career:yetkincv-exam`, `kurumsal`). Bunlar aynı sayfada şu grupları sunuyor:

- Commerce aylık planlar: starter/growth/scale
- Tezgâh free-start, kredi paketi, Pro
- 3 hosted yayın paketi
- Hibe dosyası ve ajans paketi
- YetkinCV sınavı
- Kurumsal ilan/eleme
- Misafir checkout alanı

Karşılaştırma matrisi ayrıca 7 kolon ve 8 satır taşıyor: `app/(public)/fiyatlandirma/page.tsx:107-197,870-935`. Bu düşük kalite değil; ancak ilk ziyarette “hangi yol bana uygun?” sorusunu cevaplayan yönlendirici eksik.

**Kırık kurumsal anchor:**

- Vitrin `kurumsal` CTA'sı canlı paket fiyatı varken `/kurumsal#kurumsal-paket` üretiyor: `lib/pricing/public-vitrine.ts:478-480`.
- `/kurumsal` sayfasında yalnız `id="kurumsal-paketler"` ve `id="kurumsal-teklif"` var: `app/(public)/kurumsal/page.tsx:114,177`.
- Canlı HTML testinde `id="kurumsal-paket"` bulunamadı (`indexOf = -1`).

Bu küçük gibi görünen ama yüksek biletli lead hunisinde doğrudan sürtünme yaratan somut bir bağlantı hatasıdır.

**Hosted paket dead-end:**

- Hosted plan CTA'ları `/tezgah/sitelerim`: `lib/pricing/public-vitrine.ts:205-226`.
- Bu sayfa oturum yoksa login'e redirect eder: `app/tezgah/sitelerim/page.tsx:22-26`.
- Canlı fetch ilk cevabı HTTP 200 gövdesinde `NEXT_REDIRECT` ve `/login?next=%2Ftezgah%2Fsitelerim` meta refresh içeriyor.

Misafir kullanıcı paket bağlamı korunmadan login'e gidiyor; kayıt/checkout köprüsü yok.

### 3.2.3 “İlk 5 Satıcı Pilot” — en değerli kampanya en zayıf lead altyapısında

**Mevcut görünürlük:**

- `/fiyatlandirma` özel pilot section.
- `/e-ticaret` `PilotBanner` içeriyor: `app/(public)/e-ticaret/page.tsx:194-195`.
- Ana sayfada `PilotBanner` var: `app/(public)/page.tsx:477`.
- Ayrıca ana sayfadaki `HomeSocialProofStrip` içinde aynı pilot section yeniden var: `components/public/home-social-proof-strip.tsx:152-176`.

**CTA davranışı:**

- E-posta: `LEGAL_SUPPORT_MAILTO` → düz `mailto:destek@yetkin.ai`
- WhatsApp: `LEGAL_WHATSAPP_HREF` → düz `https://wa.me/905516751674`

Kanıtlar: `components/pricing/pilot-banner.tsx:35-45`, `lib/copy/legal-launch.ts:173-177`.

Canlı `/fiyatlandirma` HTML gözlemi: e-posta anchor'ı Cloudflare e-posta koruması nedeniyle `/cdn-cgi/l/email-protection#...` olarak basılıyor; RSC serialization içinde ham `mailto:destek@yetkin.ai` görünüyor. Her iki durumda da subject/body prefill yok. WhatsApp anchor'ı canlıda parametresiz `https://wa.me/905516751674` olarak basılıyor.

**Sürtünme:**

- Konu satırı yok.
- E-posta gövdesi prefill yok.
- WhatsApp `?text=` prefill yok.
- Mağaza URL'si, pazaryeri, SKU/ürün sayısı, aylık sipariş, telefon tercihi gibi nitelik alanları yok.
- Kayıt DB'ye düşmüyor; dolayısıyla ilk 5 kontenjanı, kaynak sayfa ve takip durumu sistemde görünmez.
- Pilot başvurusu `/api/lead`'e gönderilemez; `packageKey` whitelist dışı.

**Önemli fırsat:** `/iletisim` zaten public, honeypot'lu, rate-limit'li, mükerrer kayıt kontrollü bir web formu sunuyor ve `SupportThread` kuyruğuna yazıyor: `app/(public)/iletisim/page.tsx:24-35`, `app/api/support/contact/route.ts:56-131`, `lib/kernel/support/store.ts:152-163`. Pilot CTA'sının en azından bu forma bağlanması çok düşük eforlu bir iyileştirme olur.

---

## 3.3 `/career`, `/career/vitrin`, `/magaza/[slug]`, `/ilan` Vitrin Doluluğu ve Senkronizasyonu

### 3.3.1 `/career`: ürün vaadi güçlü, erken taahhüt yüksek

`/career` public kernel path olarak erişilebilir: `lib/kernel/security/edge-guard.ts:267-275`.

Sayfa YetkinCV sınavını ve vitrin fikrini anlatıyor; ancak sınav için login ve 45 dakikalık zaman taahhütü gerekiyor: `components/career/yetkincv-station.tsx:213-214`, `lib/career/yetkincv.ts:51`. Bu tasarım kalite güveni için bilinçli olabilir. Sorun, bu talebin arkasında görünür işveren/arz kanıtı olmamasıdır.

### 3.3.2 `/career/vitrin`: boş ama filtreli; boşluğu başka boş sayfaya bağlıyor

Canlı durum:

```text
robots: noindex, follow
mesaj: “Bu uzmanlık ve şehir grubunda henüz 5 onaylı profil eşiği dolmadı…”
```

Kod kanıtları:

- Metadata yalnız `directory.status === "listed"` ise indexler: `app/(public)/career/vitrin/page.tsx:44-56`.
- Boş durum iki CTA basıyor: sınava git + açık kurumsal ilanları incele: `app/(public)/career/vitrin/page.tsx:163-177`.
- `/ilan` hedefi sabit: `lib/career/talent-directory.ts:20-28`.
- Dizine yalnız ücretli yayın mührü ve geçer puan girer: `lib/career/talent-directory-load.ts:77-83`.

Bu K-min ve ücretli yayın politikası kalite/gizlilik açısından savunulabilir. Fakat ticari sonuç soğuk başlangıç döngüsüdür:

```text
görünür aday kanıtı yok → görünür işveren ilanı yok → vitrin boş → aday güvenmiyor → işveren kanıt görmüyor
```

Üstelik ana sayfa “Yetenek Vitrini — sınavı geçen yeteneklerin doğrulanmış profilleri” kartını gösteriyor: `lib/copy/sen-voice/public.ts:224-228`. Kullanıcı bu vaatle gelip boş filtre UI görünce güven kaybı büyür.

Ayrıca dizin SEO açıklamasında “İletişim doğrudan kart sahibiyle; oturum istenmez” yazıyor (`lib/copy/seo.ts:199-204`), fakat dolu bir kartta bile misafir kullanıcı login gate görüyor: `components/career/talent-contact-form.tsx:25-34`, `app/(public)/vize/[id]/page.tsx:299-312`; API tarafı da `auth = "session"` ve `requireSession` çalıştırıyor: `app/api/career/contact/route.ts:15-17,31`. Bu, arz dolduğunda karşılaşılacak ikinci bir copy/davranış uyumsuzluğudur.

### 3.3.3 `/ilan`: canlıda tamamen boş ve boş durum çıkışsız

Canlı durum:

```text
robots: noindex, follow
mesaj: “Bu filtreyle açık ilan yok. Yeni ilanlar işveren doğrulamasından sonra burada görünür.”
```

Kod kanıtı: `app/(public)/ilan/page.tsx:86-89`.

Boş durumda kullanıcıya:

- işveren olarak ilan/teklif başlat,
- aday olarak sınava git,
- ilan açıldığında haber ver,

gibi hiçbir sonraki adım sunulmuyor. Bu, vitrin → ilan bağlantısını gerçek bir dead-end yapıyor.

### 3.3.4 `/magaza`: indeks yok; satıcı vitrinleri ticari kanıt olarak kullanılamıyor

- `/magaza` canlıda **404**.
- Yalnız `app/(public)/magaza/[slug]/page.tsx` var; bağımsız indeks sayfası yok.
- Örnek/bilinmeyen slug'lar 200 dönse de ince “Bu adreste açık bir vitrin yok” kartı ve `noindex,nofollow` basıyor: `app/(public)/magaza/[slug]/page.tsx:23-33,77-86`.
- Canlı `/sitemap.xml` örneğinde 68 `<loc>` vardı; `/magaza/` sayısı 0, `/ilan` sayısı 0, `/career/vitrin` mevcuttu. Kodda dinamik sitemap yalnız satılabilir ürünü olan aktif mağazaları ve doğrulanmış açık ilanları ekleyecek şekilde tasarlanmış; bu nedenle yokluk büyük olasılıkla gerçek uygun envanter eksikliğini gösteriyor: `app/sitemap.ts:53-76`, `lib/commerce/storefront-sitemap.ts:6-18,40-56`.

`noindex` ince sayfa kararı doğru ve bilinçli belgelenmiş. Sorun soft-404 değil; **keşif ve ticari kanıt yokluğu**.

### 3.3.5 Navigasyon ve footer senkronizasyonu

Üst nav öncelikleri (marka `/` bağlantısı ve hesap aksiyonları hariç):

- E-Ticaret
- YetkinHibe
- Tezgâh
- Fiyatlandırma
- Kariyer
- Kurumsal
- Rehber

Kanıt: `components/public/public-top-bar.tsx:35-43,54-72`. `PublicTopBar` içinde `/ilan` ve `/career/vitrin` doğrudan yok. Bu bilinçli bir sadeleştirme olabilir; ancak ana sayfa boş vitrini kaynak kartı olarak öne çıkarırken nav tarafında görünmez olması tutarsız bir discovery modeli yaratıyor.

Footer keşif satırında yalnız Rehber, Fiyatlandırma, Ücretsiz Site Tetkiki ve Sözlük var: `components/legal/legal-site-footer.tsx:27-55`, `lib/copy/platform-discovery.ts:32-53`. Diğer üç hesaplayıcı global footer/header'da yok ama ana sayfa kaynaklar bölümünde açıkça listeleniyor: `lib/copy/sen-voice/public.ts:201-249`. Bu nedenle hesaplayıcıların tamamen yetim olduğu söylenemez; sadece global discovery zayıf.

---

## 3.4 Editoryal İçerik (`/sozluk`, `/rehber`) → Ürün Köprüsü

### 3.4.1 Güçlü taraf: bağlamsal köprüler sistematik

Repo sayımı kapsamı doğruluyor: `lib/copy/glossary.ts` içinde 30 terim slug'ı, `lib/copy/guides.ts` içinde 15 rehber slug'ı var.

**Sözlük terim sayfası:**

- Tanım hero'da.
- “Tezgâh'ta nasıl uygulanır?” bölümü.
- Terime özel `toolHref`/`toolLabel`.
- Genel Tezgâh CTA'sı.

Kanıt: `app/(public)/sozluk/[terim]/page.tsx:73-92`.

**Rehber makale sayfası:**

- Makale adımları.
- Terime/konuya özel `toolHref`.
- Genel Tezgâh CTA'sı.
- “İlgili ürün” bağlantısı.

Kanıt: `app/(public)/rehber/[slug]/page.tsx:102-116`.

Canlı örnekler `/rehber/trendyol-urun-aciklamasi`, `/rehber/kosgeb-is-plani`, `/sozluk/guvenlik-siginagi` 200 ve bağlamsal CTA içeriyor.

### 3.4.2 Zayıf taraf: okuyucu hâlâ anonim kalıyor

Editoryal sayfalarda ürün köprüsü var ama lead capture yok:

- “Bu kontrol listesini e-postama gönder”
- “Yeni rehber çıkınca haber ver”
- “Bu konuyu panelde uygulamak için e-posta bırak”
- “İlan/vitrin açıldığında haber ver”

Hiçbiri yok. Bu nedenle SEO trafiği ürünü deneyebilir ama izinli tekrar temas kanalı oluşmuyor.

### 3.4.3 Ürün eşlemesi sınırlı ama genel fallback var

`guideRelatedProduct` yalnız 7 slug için özel ürün bağlantısı veriyor; diğerleri `/fiyatlandirma` fallback'ine düşüyor: `lib/copy/guides.ts:623-640`.

Fallback kötü değil; ancak rehber sayısı 15 olduğu için yarıdan fazlası genel fiyat sayfasına gidiyor. Bağlam gücü azalabilir.

### 3.4.4 Hibe rehberlerinde gereksiz erken kayıt duvarı

Bazı hibe rehberleri ana aracı doğrudan `/panel/hibe` hedefiyle register URL'sine bağlıyor: `lib/copy/guides.ts:111-113,492-494`. Oysa `/hibe` public ön tarama widget'ı daha düşük sürtünmeli ilk adım olabilir.

Daha belirgin tutarsızlık sözlük tarafında görünüyor: rehber copy dosyasının başındaki yorum hibe rehberlerinin “eski `?tool=grant` duvarına değil, hibe masasına” gitmesi gerektiğini söylüyor (`lib/copy/guides.ts:1-5`); fakat sözlükteki `adam-ay` terimi hâlâ `toolHref: "/tezgah?tool=grant"` taşıyor (`lib/copy/glossary.ts:210-221`). Bu eski bağlantı sunucuda `/panel/hibe?sekme=proje` hedefine taşınıyor (`lib/tezgah/catalog.ts:891-901`, `app/tezgah/page.tsx:26-31`). Canlı doğrulamada `/tezgah?tool=grant` ilk cevabı 200 verse de HTML içinde `url=/panel/hibe?sekme=proje` meta refresh ve `NEXT_REDIRECT` işareti var; devamında `/panel/hibe?sekme=proje` misafirde **307 `/login?next=...`** döndürüyor. Yani editoryal trafik beklenmedik biçimde oturum duvarına düşüyor.

### 3.4.5 Küçük veri/render uyumsuzluğu

`GlossaryTerm` tipi `examHref`/`examLabel` alanı taşıyor ama sözlük sayfası render etmiyor: `lib/copy/glossary.ts:9-18`, `app/(public)/sozluk/[terim]/page.tsx:83-92`. Bu bilinçli sadeleştirme olabilir; yine de veri varsa ya kullanılmalı ya da veri modelinden temizlenmeli.

---

## 3.5 Lead / Bülten / Demo Altyapısı Hazırlık Analizi

### 3.5.1 Mevcut yapı envanteri

| Yapı | Amaç | Lead için uygunluk | Sınır / risk |
|------|------|--------------------|--------------|
| `KurumsalOfferRequest` + `/api/lead` | Kurumsal paket teklifi | En olgun inbound lead pattern: honeypot, rate limit, mükerrer kilit, admin status | `packageKey` whitelist kurumsal paketlerle sınırlı; companyName/city/package alanları genel araç lead'i için semantik olarak zorlama olur |
| `SupportThread` + `/api/support/contact` | Web/e-posta destek | Public, name/email/subject/message; honeypot, rate limit, duplicate, triage ve admin kuyruğu hazır | Destek kuyruğu ile satış/lead pipeline karışır; kaynak, consent, structured payload, satış status alanı yok |
| `CareerContactRequest` + `/api/career/contact` | Yetenek kartına iletişim | Yetenek özelinde iyi | `auth = "session"`; misafir lead capture değil: `app/api/career/contact/route.ts:15-17,31` |
| `B2bLeadCampaignItem` | Outbound kampanya kuyruğu | Superadmin/outbound senaryoda uygun | Inbound public lead değil; seed `actorUserId` superadmin mantığına bağlı |
| `PaymentOrder.guestEmail` | Misafir ödeme / claim | Yüksek niyetli transactional e-posta | Pazarlama lead'i değildir; KVKK/izin açısından ayrı değerlendirilmeli |
| `FunnelDailyCounter` | Anonim huni sayacı | Ölçüm için iyi taban | Kişisel veri yok; lead capture yerine geçmez, free-tool adımları da henüz yok |

İlgili repository route envanteri (`lead|contact|support|newsletter|demo` eşleşmeleri):

```text
app/api/(kernel)/admin/support/route.ts
app/api/career/contact/route.ts
app/api/lead/route.ts
app/api/support/contact/route.ts
```

Generic `newsletter`, `leads`, `demo_requests` tablosu/endpoint'i bulunmadı.

Zararsız canlı honeypot testi: `POST /api/support/contact` gövdesine `website` dolu gönderildiğinde endpoint gerçek kayıt açmadan `200 {"received":true,"duplicate":false,"thread":{"status":"NEW"}}` biçiminde yanıt döndü. Bu, public web form altyapısının çalışır durumda olduğunu doğrular; satış lead'i semantiği taşımadığı sonucunu değiştirmez.

### 3.5.2 En düşük eforlu geçici çözüm

Kod yazılmadan yalnız mimari öneri olarak:

**Kısa vade / stopgap:** Pilot ve demo başvurularını `/api/support/contact`'a yapılandırılmış konuyla düşürmek mümkün. Örneğin konu alanı `PILOT | ilk-5-satici` gibi sabitlenebilir. Bu hiç migration gerektirmez ve mevcut spam/rate-limit/duplicate altyapısını kullanır.

Ancak bu kalıcı çözüm olmamalı çünkü:

- satış lead'i destek talebiyle aynı kuyruğa düşer,
- AI destek yanıtı yanlış ton/kanal üretebilir,
- status modeli satış pipeline değildir,
- kaynak ve consent yapılandırılmış saklanmaz.

### 3.5.3 Önerilen kalıcı minimal yapı

`KurumsalOfferRequest`'i zorlamak yerine küçük bir genel lead tablosu daha temiz olur:

```text
PublicLead / lead_captures
- id
- email
- name? / companyName?
- source            // tetkik, profit-audit, pos-audit, desi-audit, hibe-scan, pilot, newsletter, demo, ilan-alert, vitrin-alert
- contextJson       // tool girdileri veya sonuç özeti; kişisel veri minimizasyonu ile
- consentVersion
- marketingConsent  // boolean
- status            // NEW, CONTACTED, QUALIFIED, WON, LOST, UNSUBSCRIBED
- duplicateFingerprint
- createdAt / updatedAt
```

Uygulama deseni olarak `/api/lead`'deki şu parçalar referans alınabilir:

- honeypot + gerçekçi sahte yanıt,
- IP rate-limit,
- 24 saat duplicate window,
- `pg_advisory_xact_lock`,
- admin status board.

Bu öneri bu rapor kapsamında uygulanmadı; kod yazılmadı.

---

## 4. Faz 2 Tedavi Önerileri — İlk 10 Müşteri İçin Low-Effort / High-Impact Plan

Aşağıdaki plan “yeni büyük ürün” değil, mevcut trafiği ve güveni ilk müşteriye çevirme odaklıdır. Öncelik sırası bilinçli olarak lead'i sisteme alma → boş vitrinleri anlamlı çıkışa bağlama → ölçüm kurmadır.

### İlk 48 saat — doğrudan lead kaybını kapatan küçük işler

1. **Pilot CTA'yı yapılandırılmış başvuruya çevir.**  
   En düşük efor: `mailto` yerine `/iletisim` formuna pilot bağlamlı yönlendirme; konu otomatik “İlk 5 Satıcı Pilot Başvurusu”. Daha iyi çözüm: pilot mini formu (ad, e-posta, telefon/WhatsApp, mağaza URL'si, pazaryeri, ürün/SKU sayısı, aylık sipariş). WhatsApp ikincil kalsın ve `?text=` ile önceden doldurulsun.

2. **Kurumsal kırık anchor'ı düzelt.**  
   `/kurumsal#kurumsal-paket` hedefini mevcut gerçek bölüme bağla (`#kurumsal-paketler` veya `#kurumsal-teklif`) ya da sayfada doğru id üret. Bu tek satır düzeyinde ama yüksek biletli lead hunisindeki sürtünmeyi azaltır.

3. **Hosted CTA'larını login duvarı yerine bağlamlı kayıt/satın alma yoluna çevir.**  
   `/tezgah/sitelerim` yerine `/register?next=...` veya hosted paket açıklama/checkout adımı. En azından seçilen paket query'si korunmalı.

4. **`/ilan` boş durumuna çıkış ekle.**  
   “İşveren olarak ilk ilanı aç / kurumsal teklif al”, “Aday olarak YetkinCV sınavına hazırlan”, “İlan açıldığında haber ver” CTA'ları. Böylece `/career/vitrin` → `/ilan` artık çıkmaz olmaz.

5. **Ücretsiz araç sonuçlarına tek alanlı opsiyonel e-posta yakalama ekle.**  
   İlk versiyonda ayrıntılı form değil: “Bu sonucu ve uygulama adımlarını e-postama gönder” + açık KVKK/izin metni + source bilgisi. Tetkikte rapor URL'si, hesaplayıcıda sonuç özeti bağlama yazılmalı.

### 1–2 hafta — ilk 10 müşteri için arz/kanıt ve takip

6. **İlk 5 pilot satıcıyı concierge ile gerçek vitrine dönüştür.**  
   Sahte veri değil, gerçek pilot müşteri envanteri: mağaza, ürün, görsel, POS/kargo ayarı. Amaç `/magaza/[slug]` ve sosyal kanıt şeridinde gerçek kanıt üretmek.

7. **Kurumsal tarafta en az 3 gerçek ilan/proje üret.**  
   Founder-led outbound ile gerçek işverenlerden ilan alın; `/ilan` boş durumdan çıksın. Bu, YetkinCV adaylarına da sınav için somut neden verir.

8. **Kurumsal lead operasyonunu görünür SLA'ya bağla.**  
   Ya sayfa kopyasını manuel dönüş süresiyle uyumlu hâle getir ya da lead sonrası admin'e anında bildirim/görev + otomatik alındı e-postası ekle. “Dakikalar içinde” vaadi ancak izlenebilir kuyrukla sürdürülmeli.

9. **Ücretsiz araç funnel event'lerini ölç.**  
   Minimum event seti:
   - `free_tool_start`
   - `free_tool_result` (tool adıyla)
   - `free_tool_cta_click`
   - `lead_submit`
   - `pilot_apply_click/submit`

10. **Editoryal içerikte bağlama özel lead mıknatısı kullan ve hibe köprülerini kamu yüzeyine çek.**  
    Önce eski `/tezgah?tool=grant` ve doğrudan `/panel/hibe` köprülerini `/hibe` ön taramasına çevir. Ardından tüm rehberlere genel bülten koymak yerine 2-3 yüksek niyetli içerikte bağlamsal teklif kullan:
    - Trendyol açıklama rehberi → ürün kartı kontrol listesi
    - KOSGEB rehberi → hibe uygunluk takip listesi
    - tetkik rehberi → rapor özeti e-posta

### Kanıt ve başarı ölçütleri

İlk 10 müşteri hedefi için basit ölçüm panosu yeterli:

```text
ücretsiz araç sonucu  → lead capture oranı
pilot görüntüleme     → başvuru oranı
lead                  → ilk temas süresi
ilk temas             → kurulum/demo oranı
kurulum/demo          → ödeme veya pilot aktif kullanım oranı
```

Bu beş satır bile bugünkü “trafik geldi ama kim nerede kayboldu bilinmiyor” durumundan daha değerli olur.

---

## 5. Kapanış Değerlendirmesi

yetkin.ai'nin ürün mimarisi zayıf değil; tam tersine ödeme, guest checkout, kurumsal lead tablosu, destek kuyruğu, rate-limit, honeypot, admin board ve editoryal ürün köprüleri gibi parçalar olgun. Temel sorun **parçaların ticari huni uç uca bağlanmaması**:

- ücretsiz değer anonim kalıyor,
- pilot dış kanala kaçıyor,
- boş vitrin/ilan yüzeyleri güven yerine şüphe üretiyor,
- yüksek niyetli CTA'larda küçük ama maliyetli bağlantı hataları var,
- lead sonrası operasyonel sahiplenme görünür değil.

En hızlı kazanım, yeni trafik satın almak değil; mevcut ücretsiz araç/pilot/editoryal trafiğini izinli lead'e çevirmek ve ilk gerçek müşteri kanıtlarını vitrine taşımak olacaktır.
