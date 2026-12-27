# yetkin.ai — Faz 2 Ticari Tedavi Raporu

**Tarih:** 27 Aralık 2026  
**Kapsam:** Yalnız `docs/tespit-raporu-faz2-ticari.md` içindeki P1-01, P1-02, P1-03 ve P1-04 maddeleri.  
**Yerel doğrulama:** `http://127.0.0.1:3100`  
**Not:** Faz 1 çalışma ağacındaki düzeltmeler geri alınmadı. Fiyatlar, PayTR/ödeme altyapısı, API güvenliği ve P2 başlıkları değiştirilmedi.

## 1. Özet

| Madde | Durum | Uygulanan tedavi |
| --- | --- | --- |
| P1-01 — Ana sayfa ilk ekran sürtünmesi | Tamamlandı | Hero koşul satırı “Bugün ₺1 kart doğrulama · VKN/TCKN (vergi kimliği) · 30 gün sonra planına göre aylık yenileme, dönem sonu iptal” biçimine indi. Üç etiketsiz plan fiyatı serisi kaldırıldı. “Kartsız kâr hesapla” artık hero içinde büyük, görünür ikincil CTA; `/pazaryeri-kar-hesaplama` yoluna gidiyor. Pilot/yedek şeritteki “İlk 30 gün ücretsiz” ve “Tek tıkla iptal” tekrarları kaldırıldı; PayTR, kart saklamama, e-Arşiv, KDV/TL ve fiyat/stok onayı güven maddeleri korundu. |
| P1-02 — Seçili plan sürekliliği ve çapa | Tamamlandı | `?plan=starter|growth|scale` değeri artık ilgili kartı “Seçili plan” rozeti, featured varyant ve halka vurgusuyla işaretliyor; parametre yoksa `growth` varsayılanı korunuyor. Kart CTA’ları plan adını taşıyor (ör. “Büyüme ile hesap aç ve devam et”). `next` içindeki plan koruması değiştirilmeden doğrulandı. Doğrudan `#eticaret-planlar` açılışında streaming kaynaklı kaçan tarayıcı kaydırması için küçük bir istemci düzeltmesi eklendi. |
| P1-03 — Misafir Pro fatura kopyası | Tamamlandı | Ortak fatura bileşeninin varsayılan T.C. Kimlik No açıklaması yalnız “Bireysel faturada boş bırakılabilir.” oldu. Commerce denemesine özel zorunluluk metni ayrı sabite taşındı ve yalnız Commerce lisans kasasına açık prop ile verildi. Misafir Pro formunda Commerce/deneme referansı kalmadı; 30 günlük paket, 500 kredi ve otomatik yenileme yok bilgisi korundu. |
| P1-04 — Araç köprüleri ve kota duvarı | Tamamlandı | Kâr → Tezgâh Ürün Kartı köprüsü seçilen pazaryerini `market` query olarak taşıyor; Hepsiburada, Amazon TR ve N11 kimlikleri Tezgâh katalog kimliklerine eşleniyor. Desi → Kâr geçişi tahmini kargo tutarını `cargo` query ile taşıyor ve alan düzenlenebilir kalıyor. Kamu `/tetkik` 402/429 uyarısında `/tezgah?tool=tetkik` bağlantısı çıkıyor. Tezgâh Tetkik duvarında yeni analiz hakkı açmayan Pro satın alma yolu kaldırıldı; üye tarafında yalnız üretim kredisi, misafir tarafında kayıt yolu kalıyor. |

## 2. Değişen Dosyalar

### Ürün ve görünür yüzeyler

- `app/(public)/page.tsx` — Hero ikincil eylemi gerçek ikincil CTA olarak büyütüldü (`lg`, `outline`); kart istemeyen hızlı deneme yolu görünürleştirildi.
- `lib/copy/sen-voice/public.ts` — Hero koşul satırı sadeleştirildi; ikincil CTA metni/bağı `/pazaryeri-kar-hesaplama` ve “Kartsız kâr hesapla” oldu; açıklama “Kayıt ve kart istemez” bilgisini taşıyor.
- `lib/pricing/home-trust-badges.ts` — Yedek kanıt şeridi yalnız “Anahtar teslim kurulum” ve “Ekiple doğrudan iletişim” satırlarına indi; deneme/iptal tekrarları çıkarıldı.
- `components/public/home-social-proof-strip.tsx` — İki kalan yedek satır için grid iki sütuna dengelendi.
- `app/(public)/e-ticaret/page.tsx` — URL planıyla kart vurgusu, “Seçili plan” rozeti, plan adlı CTA ve anchor düzeltme bileşeni bağlantısı eklendi.
- `components/commerce/plan-anchor-scroll.tsx` — Yeni küçük istemci bileşeni; doğrudan `#eticaret-planlar` açılışında hedefin `scroll-margin-top` payıyla görünür alana gelmesini onarır.
- `lib/kernel/identity/billing-info.ts` — Varsayılan TCKN hint’i ürün-nötr hale getirildi; Commerce deneme hint’i ayrı export edildi.
- `components/legal/checkout-billing-fields.tsx` — `tcknHint` opsiyonel override prop’u eklendi; varsayılan davranış diğer tüm yüzeylerde nötr kaldı.
- `components/commerce/license-checkout.tsx` — Commerce lisans kasası Commerce denemesi zorunluluk metnini açıkça geçiyor.
- `lib/commerce/marketplace-profit-audit.ts` — Pazaryeri kimliği Tezgâh `market` kimliğine eşlendi; Tezgâh köprü URL’sine yazıldı; `cargo` query ön-dolumu için doğrulayıcı yardımcı eklendi.
- `components/commerce/calculator-cross-links.tsx` — `profitCalculatorHref` eklendi; kardeş araç bağlantısı isteğe bağlı kargo tutarlı kâr URL’si üretebiliyor.
- `components/commerce/desi-shipping-audit-form.tsx` — Hesaplanan `cargoMinor` kâr hesaplayıcı bağlantısına aktarılıyor.
- `components/commerce/marketplace-profit-audit-form.tsx` — `cargo` query değeri güvenli biçimde ilk form değeri olarak okunuyor; kullanıcı değiştirebiliyor.
- `app/(public)/pazaryeri-kar-hesaplama/page.tsx` — `useSearchParams` kullanan form Next 16 gereği `Suspense` içine alındı.
- `components/tezgah/public-tetkik-form.tsx` — 402/429 hata durumunda “Tezgâh’ta krediyle devam et” bağlantısı `/tezgah?tool=tetkik` yoluyla basılıyor.
- `components/tezgah/upgrade-card.tsx` — Tetkik odağında Pro ödeme düğmesi kaldırıldı; paywall kararı tetkikte yalnız kredi paketinin açık olmasına bağlandı.
- `components/tezgah/workbench.tsx` — Tetkik misafir duvarında misafir Pro kartı gizlendi; üye tetkik duvarında genel Pro açıklaması ve ilgisiz YetkinHibe bağlantısı basılmıyor, kredi kartı kalıyor.

### Testler

- `tests/e2e/faz2-ticari.spec.ts` — Yeni 11 Playwright doğrulaması: iki viewport’ta hero CTA’ları, üç plan parametresi, doğrudan anchor, Hepsiburada köprüsü, desi kargo aktarımı, kontrollü 402 ve `remaining: 0` duvarı.
- `tests/tezgah/faz2-ticari-tedavi.test.ts` — Yeni unit/surface mühürleri: hero kopyası, plan vurgusu, anchor düzeltmesi, pazaryeri eşlemesi, kargo aktarımı ve tetkik Pro yasağı.
- `tests/commerce/marketplace-profit-audit.test.ts` — `market` query ve `cargo` ön-dolum doğrulamaları eklendi.
- `tests/commerce/desi-shipping-audit.test.ts` — `profitCalculatorHref` tutar aktarımı doğrulandı.
- `tests/tezgah/tool-query.test.ts` — Tezgâh `market` query ön-dolumu ve yabancı kimlik reddi doğrulandı.
- `tests/kernel/billing-info-surface.test.ts` — nötr varsayılan TCKN hint’i ve Commerce-only override mühürlendi.
- `tests/commerce/e-ticaret-vitrine-surface.test.ts`, `tests/ui/public-purchase-next-step.test.ts` — plan sürekliliği ve plan adlı CTA yüzeyi güncellendi.
- `tests/ui/public-home-cta-surface.test.ts`, `tests/tezgah/surface.test.ts`, `tests/ui/pricing-proof-surface.test.ts` — yeni hero ve yedek şerit beklentileri güncellendi.
- `tests/e2e/faz1-nav.spec.ts` — yalnız değişen hero ikincil bağlantı beklentisi güncellendi; Faz 1 tedavi senaryosu dosyasına dokunulmadı.

## 3. Doğrulama Kanıtları

### P1-01 — Ana sayfa ilk ekran

Yerel DOM ölçümü, zorunlu çerezler seçildikten sonra:

| Viewport | Birincil CTA | Kartsız kâr CTA’sı | Koşul satırı |
| --- | --- | --- | --- |
| 390×844 | `top=429`, `bottom=473`, `width=300`, görünür, href `/e-ticaret#eticaret-planlar` | `top=565`, `bottom=609`, `width=300`, görünür, href `/pazaryeri-kar-hesaplama` | `top=479`, `bottom=519`; metin: “Bugün ₺1 kart doğrulama · VKN/TCKN (vergi kimliği) · 30 gün sonra planına göre aylık yenileme, dönem sonu iptal” |
| 1440×900 | `top=141`, `bottom=185`, `width=378`, görünür, href `/e-ticaret#eticaret-planlar` | `top=277`, `bottom=321`, `width=378`, görünür, href `/pazaryeri-kar-hesaplama` | `top=191`, `bottom=231`; aynı metin |

Playwright tıklama kanıtı:

- 390×844 ve 1440×900’de “30 gün denemeyi incele” tıklandı → `/e-ticaret#eticaret-planlar`.
- Aynı iki boyutta “Kartsız kâr hesapla” tıklandı → `/pazaryeri-kar-hesaplama`; form düğmesi “Kârı ve kart taslağını gör” görünür.
- Yedek pilot şeridinde DOM’da yalnız iki öğe kaldı: `founder` (“Anahtar teslim kurulum”) ve `contact` (“Ekiple doğrudan iletişim”). Şerit metni “İlk 30 gün ücretsiz” veya “Tek tıkla iptal” içermiyor.
- `HOME_TRUST_BADGES` sırası korundu: `paytr`, `free-trial`, `invoice`, `local`. Kanal altındaki “API anahtarların şifreli saklanır” ve “Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez” satırlarına dokunulmadı.

### P1-02 — Plan sürekliliği ve çapa

Playwright sonucu:

- `/e-ticaret?plan=starter` → `#commerce-starter` içinde “Seçili plan”, CTA “Başlangıç ile hesap aç ve devam et”; tıklama sonrası `next=/panel/e-ticaret?plan=starter`.
- `/e-ticaret?plan=growth` → `#commerce-growth` içinde “Seçili plan”, CTA “Büyüme ile hesap aç ve devam et”; tıklama sonrası `next=/panel/e-ticaret?plan=growth`.
- `/e-ticaret?plan=scale` → `#commerce-scale` içinde “Seçili plan”, CTA “E-Ticaret Kurumsal ile hesap aç ve devam et”; tıklama sonrası `next=/panel/e-ticaret?plan=scale`.
- Her senaryoda sayfada tam bir adet “Seçili plan” rozeti vardı.

Doğrudan `/e-ticaret#eticaret-planlar` açılış ölçümü:

| Viewport | scrollY | Başlık top | Başlık bottom | Hash |
| --- | ---: | ---: | ---: | --- |
| 390×844 | 4452 | 95.5 | 151.5 | `#eticaret-planlar` |
| 1440×900 | 2211 | 96 | 124 | `#eticaret-planlar` |

Bu ölçüm 64px üst menü payının üzerinde güvenli boşluk bırakıyor. İstemci düzeltmesi, Next streaming sırasında tarayıcının native hash kaydırmasını kaçırdığı yarış durumunda aynı hedefe onarıyor.

### P1-03 — Misafir Pro fatura kopyası

Yerel `/fiyatlandirma#guest-checkout-heading` ölçümünde “Kayıt Olmadan Hemen Pro’ya Geç” açıldı:

- Form başlığı: “Tezgâh Pro — 30 günlük erişim paketi · 500 kredi (otomatik yenileme yok) · ₺590”.
- T.C. Kimlik No etiketi metni: “T.C. Kimlik NoBireysel faturada boş bırakılabilir.”
- DOM kontrolü: `hasCommerceHint=false`, `hasNeutralHint=true`.
- Statik yüzey mührü: Commerce zorunluluk metni yalnız `components/commerce/license-checkout.tsx` içinde `CHECKOUT_BILLING_TCKN_COMMERCE_TRIAL_HINT` prop’uyla geçiliyor; `guest-checkout-card.tsx` içinde `tcknHint=` yok.

### P1-04 — Araç köprüleri ve kota duvarı

Playwright sonucu:

- Hepsiburada seçili kâr hesaplaması sonrası “Aynı girdilerle Tezgâh’ta tam kartı üret” bağlantısı `market=hepsiburada` içerdi. Tıklama sonrası URL `/tezgah?...market=hepsiburada...` ve `select[name="market"]` değeri `hepsiburada` oldu.
- Desi örneği 30×20×10 cm, 0 kg → tahmini kargo `₺74,90`; “Pazaryeri kâr hesaplama” bağlantısı `/pazaryeri-kar-hesaplama?cargo=74.90` oldu. Geçişte `Kargo / desi gideri` alanı `74.90` dolu geldi; `80` yazılarak düzenlenebilir olduğu doğrulandı.
- Kontrollü `/api/tezgah/tetkik/publish` 402 yanıtında `/tetkik` uyarı bloğu göründü; “Tezgâh’ta krediyle devam et” bağlantısı `/tezgah?tool=tetkik` yoluna tıklanabilir şekilde gitti.
- Kontrollü `/api/tezgah/quota?tool=tetkik` yanıtı `remaining: 0`, `guest: true` iken Tezgâh duvarında “Ücretsiz kayıt ol” göründü; “Kayıt Olmadan Hemen Pro” metni ve Pro düğmesi görünmedi.
- Statik üye yüzeyi mührü: `upgrade-card.tsx` tetkik dalında `offers.creditPack.open` var, `offers.pro.open` ve `pay("pro")` yok.

### Kontrol kapıları

| Kontrol | Sonuç |
| --- | --- |
| Değişen dosyalarda `npx eslint` | Geçti, çıktı yok |
| `npx tsc --noEmit` | Geçti, çıktı yok |
| `npx vitest run` | 505 dosya / 3308 test geçti |
| `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test tests/e2e/faz2-ticari.spec.ts --project=kapi` | 11/11 geçti |
| `tests/e2e/faz1-tedavi.spec.ts` | 11/11 geçti; Faz 1 tedavi senaryoları gerilemedi |
| `npm run verify:api-auth -- --check` | OK — 227 route (`session:140`, `public:37`, `closed:11`, `cron:2`, `admin:25`, `webhook:12`) |
| `npm run verify:boundaries` | OK |
| `npm run verify:paytr-reconciliation-seals` | OK; ek 4 dosya / 55 test geçti |
| `npm run ops:list-paytr-pending` | OK — 0 PENDING, yazma yok |
| `npm run ops:audit-academy-ledger` | OK — yazma yok |

Not: Aynı çalıştırmada eski `tests/e2e/faz1-nav.spec.ts` içinde iki başarısızlık gözlendi: ana sayfada artık bulunmayan “Fiyatlar” metni ve `/career` sayfasında eski “Kariyer” başlığı. Bunlar P2 terminoloji/navigation kapsamına giren, bu turda bilinçli olarak değiştirilmeyen eski beklentilerdir; zorunlu Faz 1 regresyon dosyası `faz1-tedavi.spec.ts` 11/11 geçmiştir.

## 4. Kalan Risk / Canlı Kontrol Listesi

Faz 1 + Faz 2 canlıya çıktığında tek seferde şu maddeler doğrulanmalı:

1. **Ana sayfa 390×844 ve 1440×900:** “30 gün denemeyi incele” ve “Kartsız kâr hesapla” ilk ekranda görünür ve tıklanabilir olmalı; koşul satırı canlı katalog/try biçiminde bozulmadan okunmalı.
2. **Güven şeridi:** PayTR 3D Secure, kart saklamama, e-Arşiv, KDV dahil TL, API anahtarlarının şifreli saklanması ve fiyat/stok onay sınırı canlıda görünmeli; yedek şeritte deneme/iptal tekrarı çıkmamalı. Gerçek sosyal kanıt eşiği dolarsa dinamik şeridin devreye girmesi beklenen davranıştır.
3. **Plan sürekliliği:** Fiyatlandırmadan veya doğrudan `/e-ticaret?plan=starter|growth|scale` ile gelişte doğru kart vurgulanmalı; kayıt ve giriş `next` yolu aynı planı korumalı. Oturumlu kullanıcıda plan CTA’sının `/panel/e-ticaret?plan=...` içeriği yeniden kontrol edilmeli.
4. **Anchor yarışı:** Yeni sekmede, doğrudan bağlantıyla ve istemci içi geçişte `/e-ticaret#eticaret-planlar` başlığı üst menü altında kalmadan görünür alana gelmeli. Üretim CDN/önbellek davranışı yerelden farklı olabilir.
5. **Commerce deneme fatura akışı:** Gerçek oturumlu Commerce lisans ekranında TCKN/VKN zorunluluk açıklaması ve ₺1 kart doğrulama koşulu korunmalı; misafir Tezgâh Pro formunda Commerce referansı çıkmamalı. Ödeme yapılmadan, yalnız form ve fiyat sunumu kontrol edilmeli.
6. **Araç köprüleri:** Hepsiburada, Amazon TR, N11 ve Trendyol için Kâr → Tezgâh geçişinde kanal korunmalı. Desi → Kâr geçişinde tutar kullanıcı tarafından değiştirilebilmeli; POS kesintisi pazaryeri komisyonuyla karıştırılmamalı.
7. **Tetkik kota yolları:** Canlı veya kontrollü bir dolu hak senaryosunda `/tetkik` hata bağlantısı `/tezgah?tool=tetkik` yoluna gitmeli. Oturumlu Tezgâh Tetkik duvarında Pro satın alma düğmesi görünmemeli; kredi paketi katalogda açıkken yalnız kredi ödeme yolu kalmalı.
8. **Kapsam dışı bırakılanlar:** Ürün bazlı OG görselleri, `/dashboard` indeks politikası ve geniş terminoloji/marka adlandırması P2 kapsamında ayrıca ele alınmalı. `faz1-nav.spec.ts` içindeki eski “Fiyatlar” ve “Kariyer” beklentileri bu P2 kararlarıyla birlikte güncellenmeli.
9. **Ödeme altyapısı:** Bu turda PayTR, fiyat ve API güvenliği değiştirilmedi. Canlı kontrolde gerçek ödeme başlatılmamalı; varsa sandbox/test kartı veya salt-okuma operasyon çıktıları kullanılmalı.
