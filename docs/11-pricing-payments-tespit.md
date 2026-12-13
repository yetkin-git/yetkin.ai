# 11. Fiyatlandırma Vitrini, Paket Mimarisi ve PayTR Tahsilat Hattı — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Rol:** Baş Mimarı + Ürün Yöneticisi + FinTech / CRO  
**Kapsam:** `/fiyatlandirma`, `lib/pricing/**`, `lib/tezgah/checkout.ts`, `lib/kernel/payments/**`, `app/api/(kernel)/payments/**`, `app/api/tezgah/**`, `app/api/commerce/**`, `app/api/career/yetkincv/purchase`, `app/api/kurumsal/satin-al`, `components/legal/**`, `components/tezgah/upgrade-card.tsx`, `components/tezgah/guest-checkout-card.tsx`, `components/commerce/license-checkout.tsx`.  
**Önceki ilgili aşamalar:** `docs/02-detay-tespit-raporu.md` (vitrin/katalog), `docs/03-odeme-performans-tespit-raporu.md` (kasa/PayTR/dönüş). Bu rapor o belgeleri kopyalamaz; **güncel kaynak** üzerinden gelir kalbini yeniden okur.  
**Sınır:** Canlı env / prod DB okunmadı. Katalog tutarları `PriceCatalogEntry.isActive` satırına bağlıdır; raporda rakam uydurulmaz.

---

## 0. Yöntem

- Bulgular yalnız kaynak koda dayanır; satır numaraları denetim anındaki dosya hâline göredir.
- “Kırık” = kullanıcıyı ortada bırakan, vaat ↔ kod sapması veya tahsilat sonrası hak açılmaması.
- Düzeltme önerileri **tespit**tir; bu aşamada uygulanmamıştır.
- `lib/copy/public-vitrine.ts` **yoktur**. Kamu paket kopyası `lib/pricing/public-vitrine.ts` + `app/(public)/fiyatlandirma/page.tsx` + `lib/pricing/trial-copy.ts` üçlüsündedir.

---

## 1. Fiyatlandırma vitrini ve paket kurgusu

### 1.1 Sayfa nasıl dolar?

`/fiyatlandirma` sunucuda `loadPublicPricingVitrine()` çağırır (`fiyatlandirma/page.tsx` 437–438; `lib/pricing/public-vitrine.ts` 151–180). Tutarlar **kod sabiti değildir**: her kart `PriceCatalogEntry` (veya o satırı okuyan dikey çözücü) canlıysa `honesty: "live"` basar; satır yoksa `planned` + tutarsız fiyat yok (`showcase-price.ts` 85–99; `public-vitrine.ts` 147–150).

Katalog boşluğu (Pro, kredi, e-ticaret planları veya hibe dosyasından **biri** `planned`) üst bant basar: “Satın alma kapalı” yerine ücretsiz Tezgâh + `/iletisim` (`page.tsx` 31–48, 445–450, 531–544).

### 1.2 Ziyaretçiye sunulan paketler

Kart sırası **hero vaadinden farklıdır**. Hero “ücretsiz Tezgâh, kredi, Pro” der (`page.tsx` 508–514); ızgara **önce aylık e-ticaret üçlüsünü** basar (`page.tsx` 552–559).

| Kart / kimlik | Başlık (kod) | Fiyat kaynağı | Dönem / yenileme | CTA hedefi |
|---|---|---|---|---|
| `commerce:{starter\|growth\|scale}` | Başlangıç / Büyüme / Kurumsal (`COMMERCE_PLANS`) | `commerce/{unit}` katalog; yoksa kart `planned` | Aylık; 30 gün deneme + 1 TL doğrulama | `/e-ticaret?plan=` (oturumsuz kayıt köprüsü) |
| `tezgah:credit-pack` | `{TEZGAH_CREDIT_PACK_SIZE}` üretim kredisi (10) | `tezgah/credit-pack` | Tek seferlik, yenilenmez | Üye: Tezgâh. Misafir: `register?next=` |
| `free-start` | Ücretsiz Başlangıç | 0 ₺ sabit | Misafir günde 3; üye ayda 30 (`FREE_QUOTA_PUBLIC_LINE`) | `/tezgah?tool=ecommerce` |
| `tezgah:pro` | Tezgâh Pro | `tezgah/pro` | 30 günlük **tek seferlik**; otomatik yenileme yok | Üye: `/tezgah`. Misafir: `#guest-checkout-heading` |
| `tezgah:grant-dossier` | YetkinHibe Tam Proje Dosyası | `resolveHibeDossierPrice()` (`hibe/dossier` birincil) | Tek seferlik | `/hibe#…` |
| `hibe:agency` | Ajans / Danışman | `hibe/agency` | Tek seferlik | Yalnız `live` **ve** tutar varsa kart basılır (`page.tsx` 581–585) |
| `career:yetkincv-exam` | YetkinCV Doğrulama Kartı Yayını | Sınav ücretsiz; tutar varsa **yayın** satırı `career/yetkincv-exam` | Yayın tek seferlik | `/career#yetkincv` |
| `kurumsal` | Kurumsal İlan ve Aday Eleme | `loadKurumsalOfferPrices().jobScreening` | Tek seferlik veya “Özel Teklif Al” | Canlıysa `/kurumsal#kurumsal-paket` |

**Vitrinde yoktur (ama gelir hattındadır):**

| Ürün | Nerede satılır | Kanıt |
|---|---|---|
| Hosted web sitesi: Basit / Standart / Kurumsal Yayın | `/tezgah/sitelerim` | `HOSTED_SITE_PLANS` (`lib/tezgah/hosting/plans.ts` 37–69); fiyat `tezgah/hosted-{tier}`; kasa `placeHostedSiteCheckout` |
| Akademi kurs lisansı | Akademi dikeyi | `academy-license:` purpose; vitrin “Kurs kartı basılmaz” (`public-vitrine.ts` 148) |
| Junior yıllık | Junior | `junior-license:yearly` |
| Cüzdan yükleme | `/cuzdan` | `wallet-top-up` |

### 1.3 Paketlerin gerçek sınırları (ürün sözleşmesi)

Kaynak: `lib/tezgah/catalog.ts`, `lib/pricing/public-vitrine.ts`, `lib/tezgah/hosting/plans.ts`.

| Hak | Ücretsiz | Tezgâh Pro (500 / 30 gün) | 10’lu kredi | Hosted yayın | E-ticaret lisansı |
|---|---|---|---|---|---|
| Metin üretimi (teklif, kart, reklam…) | Misafir 3/gün, üye 30/ay | 500 hak, ücretsiz ay içi **düşülmez** | 10 hak | — | — |
| Web Site Analizi (tetkik) | Hesap + alan adı başına **1** ömür boyu | **Ek hak yok** | Yeni analiz = 1 kredi | — | — |
| Dükkân HTML/ZIP Basit | Önizleme ücretsiz; indirme 1 hak | Pro penceresi veya kredi | Evet | — | — |
| Dükkân Standart / Kurumsal indirme | Önizleme ücretsiz; indirme **satın alma** | Pro **veya** kredi açar (`TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE` 133–134) | Evet | — | — |
| `yetkin.ai/v/{slug}` canlı yayın, özel alan, SEO | — | **Açmaz** | **Açmaz** | Ayrı 30 günlük paket (`plans.ts` 8–9, 37–69) | — |
| Hibe tam dosya | Ücretsiz ön tarama | **Açmaz** | **Açmaz** | — | — |
| Pazaryeri / mağaza OS | — | Yalnız ürün açıklaması üretimi | — | — | Aylık lisans |
| YetkinCV sınav | Ücretsiz | — | — | — | — |
| YetkinCV kamu kartı | Katalog satırı varsa ücretli yayın | — | — | — | — |

Pro kart satırları bu ayrımı **kısmen** söyler: “Standart ve Kurumsal web siteleri bu paketle (veya tekil üretim kredisiyle) açılır” (`public-vitrine.ts` 277–278). Cümle **üretim/indirme** içindir; hosted yayın aboneliği aynı cümlede yoktur. Karşılaştırma tablosunda hosted sütunu da yoktur (`COMPARE_COLUMNS` 83–91).

Tetkik sınırı fiyat sayfasında **yoktur**. “Pro tetkik hakkı vermez” yalnız Tezgâh `upgrade-card` tetkik odağında yazılıdır (`upgrade-card.tsx` 172–181; `catalog.ts` 103–106). Vitrin ziyaretçisi Pro satın alıp analiz beklerse sürpriz duvar.

### 1.4 Karşılaştırma tablosu — netlik skoru

`COMPARE_ROWS` (`page.tsx` 99–138) yedi sütun: Ücretsiz, Pro, Üretim kredisi, E-Ticaret, Hibe, YetkinCV, Kurumsal.

**İyi:** “—” = kapsam dışı (`page.tsx` 619–620). Pro’da hibe ve YetkinCV “—”. E-ticaret üretim kotası “—”.

**Kafa karışıklığı:**

1. **Üç “Kurumsal”.** E-ticaret Scale başlığı `Kurumsal` (`plan-gates.ts` 107–108); vitrin kartı `Kurumsal İlan ve Aday Eleme`; hosted `Kurumsal Yayın`. Tablo tek “Kurumsal” sütunuyla eleme paketini kastediyor; Scale ile çarpışır.
2. **Pazaryeri satırı.** Pro hücresi “Ürün açıklaması”, E-ticaret `true`. Hosted yok; Dükkân “site üretimi” yok.
3. **Kredi sütunu.** DOCX/ZIP “Tezgâh çıktısına göre” — tetkik/dükkân/hosted farkı okunmaz.
4. **YetkinCV sütunu.** “Sınav ücretsiz · yayın tek seferlik” — tutar kartta katalogdaysa basılır, tabloda yok.
5. **Hero ↔ ızgara.** Dönüşüm hikâyesi “ücretsiz dene → Pro/kredi” iken ilk görsel ağırlık **otomatik yenilemeli e-ticaret**.

### 1.5 CTA ve “Satın Al” yanılsaması

Vitrin butonları **doğrudan PayTR açmaz**.

| Durum | Pro CTA | Kredi CTA |
|---|---|---|
| Oturumsuz | “Misafir Pro ödeme formunu gör” → `#guest-checkout-heading` (`page.tsx` 439–441, 576–577) | “Üretim kredisi için hesap aç” → kayıt (`442–444`, 567) |
| Oturumlu | “Tezgâh’a git” | “Tezgâh’a git” |

Yani vitrin **keşif + yönlendirme**; tahsilat Tezgâh `TezgahUpgradeCard`, misafir Pro formu, `/e-ticaret` lisans ekranı, `/kurumsal`, `/career`, `/tezgah/sitelerim` üzerindedir. CRO: fiyat sayfasında “Satın Al” yok; niyet ikinci yüzeye taşınır. Misafir kredi için kayıt zorunlu, Pro için değil — asimetri anlatılmaz.

Misafir Pro başlığında `500 kredi` **sabit yazılır** (`guest-checkout-card.tsx` 142); katalog sabiti `TEZGAH_PRO_MONTHLY_CREDITS` import edilmez. Katalog değişirse vitrin kartı güncellenir, misafir form başlığı sapar.

---

## 2. Ödeme akışı, fatura künyesi, yasal onay

### 2.1 “Satın Al”dan PayTR iframe’e — hatlar

Ortak iskelet: katalog tutarı → `PaymentOrder` PENDING → PayTR `get-token` → gömülü iframe. Web tarayıcı dönüşü **`/cuzdan?masa=&merchant_oid=`** (`paytr/checkout.ts` 35–36, 432–447). Native dron `/kasa` pasaportu ayrı hattır (Aşama 3); self-serve web **`/kasa` kullanmaz**.

#### A) Misafir Tezgâh Pro (`/fiyatlandirma` altı)

Kaynak: `guest-checkout-card.tsx` + `POST /api/tezgah/guest-checkout`.

| Adım | Ne |
|---|---|
| 0 | Kapalı CTA: “Kayıt Olmadan Hemen Pro’ya Geç” (`117–127`) |
| 1 | `GET /api/tezgah/offers` — katalog yoksa form “Listede aktif fiyat satırı yok” (`193–196`) |
| 2 | **E-posta** (zorunlu) |
| 3 | **Fatura künyesi** (aşağı 2.2) — kayıtlı künye yok; her seferinde tam form |
| 4 | **İki yasal kutu** (mesafeli + dijital ifa); otomatik yenileme **yok** (Pro tek seferlik) |
| 5 | “{fiyat} ile 30 günlük paketi aç” → POST → iframe aynı kartta |

Hesap **ödeme öncesi açılmaz**; şifre yok; hak e-postadaki `/claim/[token]` ile (`guest-checkout-card.tsx` 27–29; `guest-checkout/route.ts` 28–29).

PayTR `merchantOkUrl` yine `/cuzdan?masa=tezgah` (`guest-checkout.ts` 191–195). `/cuzdan` `requirePageSession` ister (`cuzdan/page.tsx` 31). Misafirin oturumu yoktur → **giriş duvarı**. İframe `onReturn` yalnız `router.refresh()` (`guest-checkout-card.tsx` 184–189); claim e-postasına güvenilir. PSP tam sayfa yönlendirirse kullanıcı **satın alma anında login’e** düşer.

#### B) Üye Tezgâh Pro / kredi (`TezgahUpgradeCard`)

| Adım | Ne |
|---|---|
| 1 | `GET /api/tezgah/offers` — `pro.open` / `creditPack.open` yoksa “Satın alma kapalı” (`upgrade-card.tsx` 259–262) |
| 2 | Künye eksikse **aynı kartta** fatura formu + opsiyonel “Profilde düzenle” (`185–198`) |
| 3 | İki yasal kutu |
| 4 | Pro ve/veya kredi butonu → `PUT /api/profile/billing` (gerekirse) → `POST /api/tezgah/checkout` |
| 5 | iframe veya `kind: "settled"` ise reload |

Tetkik odağında kredi birincil, Pro ikincil outline (`207–223`). Bu netlik **yalnız Tezgâh tetkik istasyonunda** vardır.

#### C) E-ticaret lisansı (`LicenseCheckout`)

| Adım | Ne |
|---|---|
| 0 | `/e-ticaret` → kayıt/giriş → mağaza kokpiti lisans ekranı |
| 1 | **Paket seçimi zorunlu**; `?plan=` yoksa sessiz Büyüme yok (`license-checkout.tsx` 44–47, 76, 253–257) |
| 2 | `billingReady` değilse **sayfa dışına** “Fatura künyesine git” (`356–362`) — Tezgâh’taki inline form yok |
| 3 | Deneme: 1,00 TL doğrulama; TCKN/VKN yoksa deneme kapanır, tam fiyat (`magazam.ts` `billingMissingTrial`; `TRIAL_HONESTY_LINE`) |
| 4 | **Üç kutu:** mesafeli + dijital ifa + **otomatik yenileme** (önceden işaretli değil) (`364–374`; `checkout-consent.ts` 40–42) |
| 5 | `POST /api/commerce/stores/{id}/subscription` |

Katalog kapalıysa `blockedReason: "catalog_closed"`; çekim başlamaz (`subscription-checkout.ts` 246–257). Vitrin `planned` basar; tahsilat `listPriceMinor` ile **sessizce devam etmez** — `plan-offer.ts` 15–16 yorumu “422 vermez, açılış tutarına düşer” der ama kokpit `catalogActive` ile kapatır. Yorum ile kasa **sapması**: okuyan geliştirici hardcode çekim sanabilir; fiili kasa kapalıdır.

#### D) Hosted yayın (`/tezgah/sitelerim`)

Site sahibi + yayın HTML şart (`subscription.ts` 54–82). Dönem 30 gün, otomatik yenileme yok (`plans.ts` 8–9). `returnDesk: "tezgah"` (`subscription.ts` 37, 98) — **Sitelerim değil**.

#### E) YetkinCV yayın / Kurumsal eleme

YetkinCV: mühür + baraj puan yoksa 422; tutar katalog (`purchase/route.ts` 53–67, 78–84). Kurumsal: billing **istek gövdesinde zorunlu** (önce kokpit 422 ölü uçtu; `satin-al/route.ts` 37–42, 51–53).

### 2.2 Fatura künyesi sürtünmesi

Bileşen: `CheckoutBillingFields` + `normalizeBillingInput` (`billing-info.ts`).

**Bireysel (zorunlu):** ad soyad, cep `05XXXXXXXXX`, kısa adres ≥ 8 karakter. **TCKN isteğe bağlı** (`163–173` alan; `213–227` doğrulama). İpucu: e-ticaret denemesi için TCKN/VKN şart (`tcknHint` 13–14).

**Kurumsal (zorunlu):** unvan, vergi dairesi, 10 hane VKN, cep, adres.

Kayıtlı künye kasada **dar özet** + “Değiştir” (`collapsible`, `checkout-billing-fields.tsx` 23–58). Tezgâh üye: tekrarlayan alışta sürtünme düşük. İlk ödeme + misafir: ~4–6 alan + 2 kutu.

**CRO yargısı:** Bireysel Tezgâh/Pro için TCKN opsiyonel — 6502 fatura için makul, sürtünme orta. E-ticaret denemesi kimlik ister; vitrin mikro satırı (`TRIAL_CARD_MICRO`) bunu **söylemez** (`trial-copy.ts` 101–102). Ziyaretçi 1 TL bekler, kasada TCKN duvarı — **sürpriz**. Kurumsal künye ağır ama B2B’de beklenen. E-ticaret’in künyeyi ayrı profile göndermesi Tezgâh inline’ına göre **daha fazla terk**.

### 2.3 Yasal onay

`CheckoutConsentFields`: iki kutu, linkler `/legal/mesafeli-satis` ve `#dijital-ifa-istisnasi` (`legal-launch.ts` 491–496). Otomatik yenileme yalnız e-ticaret. Tik’ler `CHECKOUT_LEGAL_CONSENT_PAYLOAD` ile POST’ta `true` gider; UI işareti olmadan buton `disabled` (`upgrade-card.tsx` 84). Sunucu şeması `z.literal(true)` (`checkout-consent.ts` 25–28).

İki kutu yasal zorunluluk; üç kutu (e-ticaret) dönüşümü düşürür ama yenileme tuzağı iddiasını kapatır (P0-03, `2026-12-01` sürümü). Vitrin dipnotu cayma istisnasını sözleşmeye iter (`page.tsx` 681–689) — kasada kısa kutu + link, uzun metin yok. **Akıcı tarafı yasal asgari; asıl terk künye + (misafir) `/cuzdan` duvarı.**

---

## 3. Webhook, lisans, dönüş masası, katalog dürüstlüğü

### 3.1 PayTR bildirim → clearing → kancalar

Kanonik: `POST /api/payments/webhooks/paytr` (`webhooks/paytr/route.ts`). Panel alias `/api/paytr/callback` aynı CREDIT ağızı değil, aynı handler (`callback-guard.ts` 1–12). Tarayıcı dönüşü CREDIT yazmaz.

Başarı: HMAC + tutar eşleşmesi → `clearSuccessfulPaymentOrder` (atomik: CREDIT + ürün DEBIT seçili niyetler + PAID→CLEARED; `CLEARED` kısa devre `applied: false`) → lisans kancaları (`webhook-settle.ts` 124–209).

```
settlePaytrWebhookSuccess
  → clearSuccessfulPaymentOrder   // tutar mismatch → anomaly, CREDIT yok
  → academy / junior / commerce / career kancaları
  → tezgah kancası (try/catch; hata license_gap anomali)
  → guest claim kancası (try/catch; defter yok)
```

Idempotency: `PaymentOrder` CAS + ledger `idempotencyKey` unique (`clearing.ts` 119–124, 142–144). İkinci webhook bakiyeyi iki kez yazmaz.

Misafir: `userId === null` → durum CLEARED, CREDIT yok, `awaitingClaim: true` (`clearing.ts` 149–153). Claim’de sahiplik + defter.

Canlı yayın kapatma: webhook 503, PayTR retry (`route.ts` 57–72). Clearing exception: Inngest yedek; event key yoksa 503 (`227–273`).

### 3.2 Lisans aktivasyonu — atomik mi, taranıyor mu?

| Ürün | Teslim | Idempotent | `license-gap` taraması |
|---|---|---|---|
| Tezgâh Pro | Clearing CREDIT (cüzdan) + kanca DEBIT + `tezgahSubscription` (`paid-lane.ts` 493–543, 559–578) | `appliedMerchantOids` + debit key | **Hayır** — `isClearedLicensePurpose` Pro/kredi içermez (`license-gap.ts` 116–124) |
| 10 kredi | CREDIT cüzdanda kalır (üretim DEBIT’i sonra) + `tezgahCreditBalance` | oid listesi | **Hayır** |
| Hosted | `fulfillHostedSiteOrder` `FOR UPDATE` + tek UPDATE (`subscription.ts` 32–35, 140–175) | oid listesi | **Evet** (`hosted`) |
| E-ticaret | commerce kanca | `appliedMerchantOids` | **Evet** |
| Kariyer yayın | `sealedPublication` | merchantOid | **Evet** |
| Junior / Akademi | ilgili kanca | evet | **Evet** |
| Hibe dosya | kanca “clearing_credited”; üretim ayrı komut | — | Hayır (lisans koltuğu değil) |
| Hibe ajans | `hibeAgencyPackage` | oid | Hayır |
| Kurumsal eleme | kariyer dışı sales entitlement | — | `isClearedLicensePurpose` listesinde **yok** |

**P0 — Tezgâh Pro kanca vs katalog:** `fulfillTezgahOrder` teslim anında **güncel** `tezgah/pro` tutarını sipariş tutarıyla karşılaştırır; sapmada `{ applied: false, reason: "catalog" }` (`paid-lane.ts` 563–566). Para CLEARED, Pro penceresi açılmaz. Kanca throw etmezse `license_gap` anomali **yazılmaz**; tarama da Pro’yu görmez. Operatör kör.

**P0 — Pro kanca yetersiz bakiye:** Clearing CREDIT ile kanca DEBIT aynı webhook’ta sırayla. CREDIT yazılıp kanca düşerse cüzdan dolu, Pro kapalı (`paid-lane.ts` 572–577). Kullanıcı `/cuzdan` “ödeme alındı” görür (`cuzdan-return-signal.tsx` 163–167).

Hosted teslim yorumu dürüst: site yok / askı → para alınmış, gap alarmı (`subscription.ts` 136–138).

### 3.3 `returnDesk` — doğru masaya dönüş mü?

`PAYTR_RETURN_DESKS`: tezgah, e-ticaret, hibe, junior, kurumsal, career, cuzdan (`checkout.ts` 56–64). Tanınmayan masa parametresi **sessizce düşer**; URL nötr `/cuzdan` (`440–442`). Native `kasaReturnDesk` tanınmayanı **tezgâha** çevirir (`kasa-return-panel.tsx` 79) — web/native asimetri.

| Satın alınan | `returnDesk` | `/cuzdan` butonu | Gerçek iş masası |
|---|---|---|---|
| Pro / kredi | `tezgah` | “Tezgâh Pro’ya Dön” → `/tezgah` | Kredi için etiket yanlış (Pro der) |
| Hosted yayın | `tezgah` (`HOSTED_SITE_RETURN_DESK`) | `/tezgah` | **`/tezgah/sitelerim` değil** |
| E-ticaret | `e-ticaret` | `/panel/e-ticaret` | Doğru |
| Hibe | `hibe` | `/panel/hibe?sekme=proje&odeme=` | Doğru |
| Kurumsal | `kurumsal` | `/kurumsal/ilanlar` | Doğru |
| YetkinCV yayın | `career` | `/career` | Doğru |
| Misafir Pro | `tezgah` | `/cuzdan` oturum ister | **Login duvarı**; hak claim e-postasında |

Webhook gecikmesi: `/cuzdan` 2,5 sn × ~15 sn poll; timeout’ta başarı iddia edilmez (`cuzdan-return-signal.tsx` 29–31, 183–210). GA4 `purchase` yalnız PAID/CLEARED + oturum sahibi (`verified-purchase.ts` 37–70). Misafir oid başka oturuma bağlanmaz (IDOR).

### 3.4 Katalog dinamik okuma vs hardcode

| Yüzey | Tutar | Satır yoksa |
|---|---|---|
| Kamu vitrin Tezgâh/hibe/kariyer | Katalog | `planned`, CTA ücretsiz/iletişim, fiyat basılmaz |
| Tezgâh / misafir / single-purchase / kurumsal / kariyer kasa | Katalog | **422**, tahsilat yok |
| Hosted kasa | `tezgah/hosted-{tier}` | 422 (`plans.ts` 4–5) |
| E-ticaret vitrin | Katalog canlıysa live | `planned` |
| E-ticaret `resolveCommercePlanOffer.amountMinor` | `liveAmount ?? listPriceMinor` (`plan-offer.ts` 119) | Kodda 1990/3990/7990 ₺ (`plan-gates.ts` 55, 75, 110) |
| E-ticaret fiili checkout | `catalogActive` kapalı → `catalog_closed` | Çekim yok |
| `TRIAL_RENEWAL_FLOOR_LINE` | `COMMERCE_PLANS.reduce(listPriceMinor)` | Vitrin altı “aydan başlayan” **katalog dışı taban** (`trial-copy.ts` 123–129) — vitrin bu sabiti basmaz; rehber/başka yüzey basarsa sapma |
| Misafir form “500 kredi” | `TEZGAH_PRO_MONTHLY_CREDITS` değil, düz metin | Sabit sapması |

**“Satın alma kapalı” çıkmazı:** Tezgâh üye kartı katalog kapalıyken dürüst mesaj (`TEZGAH_CATALOG_CLOSED_MESSAGE`). Vitrin katalog boşluğunda yumuşak CTA. Hosted: panelde fiyat yoksa buton açılmaz (`hosted-sites-panel` `priceLabel`). En tehlikeli çıkmaz **kapalı katalog değil; açık katalog + başarısız Pro teslim + taranmayan gap**.

Eski `commerce/monthly` hâlâ yüklenir (`public-vitrine.ts` 172, 377–408) ama ızgarada kart olarak **basılmaz** (yalnız `commercePlans`). Admin’de iki “e-ticaret aylık” ailesi operatör sapması (Aşama 2 ile aynı).

---

## 4. Önceliklendirilmiş iyileştirme matrisi

### P0 — gelir, güven, “ödedim hak yok”

| ID | Madde | Neden |
|---|---|---|
| P0-1 | **Misafir Pro dönüşü:** PayTR `merchant_ok` `/cuzdan` oturum duvarına gitmesin. Bekleyen claim sayfası (`/claim/bekleniyor?oid=` veya fiyat sayfasında “e-postanı kontrol et”) | En düşük sürtünmeli CRO yolu ödeme anında login’e kırılıyor (`guest-checkout.ts` 191–195 + `cuzdan/page.tsx` 31) |
| P0-2 | **Tezgâh Pro/kredi `license-gap`:** CLEARED + `appliedMerchantOids` yoksa anomali. Teslim `reason: "catalog"\|"balance"` throw/alarm | Para alınmış Pro açılmaz; tarama kör (`license-gap.ts` 116–124; `paid-lane.ts` 563–577) |
| P0-3 | **Pro teslimini sipariş tutarına kilitle**, anlık katalog fiyatına değil (veya fiyat değişince eski siparişi yine teslim et) | Admin fiyat güncellemesi sessiz lisans boşluğu |
| P0-4 | **Vitrinde tetkik + hosted sınırı:** Pro tetkik açmaz; canlı yayın ayrı paket (`/tezgah/sitelerim`). Karşılaştırma tablosuna satır veya dipnot | Sürpriz duvar; iade/destek maliyeti |
| P0-5 | Hosted ödeme dönüşü `masa=tezgah` yerine **Sitelerim** (yeni desk veya query). Buton “Tezgâh Pro’ya Dön” olmasın | Yayın parası ödeyen `/tezgah` hub’ına düşer (`HOSTED_SITE_RETURN_DESK`) |

### P1 — dönüşüm ve paket netliği

| ID | Madde | Neden |
|---|---|---|
| P1-1 | `/fiyatlandirma` ızgarasını hero ile hizala: ücretsiz → Pro → kredi **önce**; e-ticaret aboneliği ikinci blok | İlk ekran yenilemeli B2B lisansı; KOBİ Tezgâh niyeti kayar |
| P1-2 | Hosted Basit/Standart/Kurumsal Yayın kartlarını vitrine al (katalogdan tutar; satır yoksa planned) | Gelir kalbi vitrinde görünmüyor |
| P1-3 | “Kurumsal” adlarını ayır: Scale = “E-ticaret Kurumsal”, yayın = “Site Yayını Kurumsal”, eleme = mevcut ilan adı | Üç ürün aynı kelime |
| P1-4 | E-ticaret lisans kasasında künye **inline** (Tezgâh deseni); profil hop’u terk |
| P1-5 | Vitrin/mikro metinde deneme için TCKN/VKN şartını söyle | 1 TL vaadi → kimlik duvarı |
| P1-6 | Misafir formdaki `500` → `TEZGAH_PRO_MONTHLY_CREDITS` | Hardcode sapması |
| P1-7 | Kredi paketi dönüş etiketi “Üretim kredine dön”; Pro etiketi Pro’ya kalsın | `RETURN_LABEL.tezgah` tek metin (`cuzdan-return-signal.tsx` 43–44) |
| P1-8 | `plan-offer.ts` yorumunu kasa gerçeğine eşle: katalog kapalıyken `listPriceMinor` **çekilmez** | Gelecek regressiyon |

### P2 — cilâ, operatör, ölçüm

| ID | Madde | Neden |
|---|---|---|
| P2-1 | `commerce/monthly` operatör kılavuzu / admin’de “vitrine çıkmaz” bayrağı | Çift aile |
| P2-2 | Kurumsal eleme + hibe ajans `license-gap` veya eşdeğer alarm | Para–hak sapması kör |
| P2-3 | Native `kasaReturnDesk` default tezgâh vs web default cüzdan — tek sözleşme | Asimetri |
| P2-4 | Vitrin CTA: oturumlu kullanıcıya Tezgâh’ta değil, mümkünse **aynı sayfada** Pro/kredi iframe (upgrade kartı göm) | İkinci yüzey kaybı |
| P2-5 | Misafir kredi yolu (veya vitrinde “kredi için hesap şart” tek cümle) | Pro misafir, kredi kayıt — asimetri |
| P2-6 | Karşılaştırma tablosuna “Canlı site yayını” satırı (“—” / Sitelerim) | Hosted keşfi |
| P2-7 | `TRIAL_RENEWAL_FLOOR_LINE` kod tabanı basılıyorsa katalogdan oku | A1 |

---

## 5. Tespit özeti (yönetici)

Sistem **fiyat uydurmama** ve **PayTR HMAC + tutar eşleşmesi + idempotent clearing** konusunda olgundur. E-ticaret deneme/yenileme dili tek SSOT’tan okunur; kurumsal/kariyer masaları dönüş listesine alınmıştır.

Gelir kalbinin zayıf halkaları vitrin **keşif** ve tahsilat **sonrası hak**tır:

1. `/fiyatlandirma` hosted yayın paketlerini göstermez; Pro ile “web sitesi” vaadi üretim/ZIP ile canlı hosting’i karıştırır; tetkik istisnası fiyat sayfasında yoktur.
2. Misafir Pro (bilinçli CRO kısayolu) ödeme dönüşünde oturumlu cüzdana gider.
3. Tezgâh Pro teslimi katalog anına bağlıdır ve `license-gap` tar<amaz; “ödeme alındı” cüzdan kartı hak açıldığını garanti etmez.
4. Hosted tahsilatı Sitelerim’e değil Tezgâh hub’ına, “Pro’ya dön” etiketiyle döner.

Bu dört madde kapanmadan vitrin cilâsı dönüşümü şişirmez; destek ve iade şişirir.

---

## 6. Kanıt dizini (dosyalar)

| Dosya | Rol |
|---|---|
| `app/(public)/fiyatlandirma/page.tsx` | Kamu vitrin, karşılaştırma, misafir Pro bölümü |
| `lib/pricing/public-vitrine.ts` | Katalog bağlama, kart metinleri, facts |
| `lib/pricing/showcase-price.ts` | `live` / `planned` |
| `lib/pricing/trial-copy.ts` | E-ticaret deneme SSOT |
| `lib/tezgah/catalog.ts` | Kota, tetkik, dükkân ücret kapıları |
| `lib/tezgah/hosting/plans.ts` + `subscription.ts` | Yayın paketleri ve kasa |
| `lib/commerce/plan-gates.ts` + `plan-offer.ts` | E-ticaret kademe + listPriceMinor |
| `components/tezgah/guest-checkout-card.tsx` + `upgrade-card.tsx` | Tezgâh kasası UI |
| `components/legal/checkout-billing-fields.tsx` + `checkout-consent-fields.tsx` | Künye + rıza |
| `lib/kernel/payments/paytr/webhook-settle.ts` + `clearing.ts` | Bildirim ve defter |
| `lib/kernel/payments/license-gap.ts` | Lisans boşluğu (Pro yok) |
| `lib/tezgah/paid-lane.ts` | Pro/kredi teslim |
| `components/kernel/cuzdan-return-signal.tsx` | Web dönüş masası |
| `lib/kernel/payments/paytr/checkout.ts` | `PAYTR_RETURN_DESKS` |
