# TİCARİ HUNİ TEDAVİ RAPORU — yetkin.ai

- **Tarih:** 2026-12-26
- **Kapsam:** Detay İnceleme Faz 2 — yalnız H-01 … H-11 tedavisi
- **Referans:** `docs/TICARI_HUNI_TESPIT_RAPORU.md`
- **Sonuç:** H-01 … H-11 kapsamındaki 11 bulgu tedavi edildi. H-12 isteğe bağlı bırakıldığı için dokunulmadı.
- **Kural kontrolü:** Sahte sayaç, uydurma referans veya doğrulanmamış ürün bilgisi eklenmedi.

---

## 1. Yönetici özeti

| ID | Durum | Tedavi özeti |
|---|---|---|
| H-01 | Tedavi edildi | `/tezgah` ilk ziyaret ve boş analiz kartındaki “ikna ve dönüşüm karnesi” ifadesi “SEO ve satış performansı” diline çekildi. |
| H-02 | Tedavi edildi | Pazaryeri kâr kancasındaki “tahmini katkı kârı / başabaş fiyatı” jargonu doğal Türkçe net kâr ve en düşük zarar etmeyen fiyat anlatımıyla değiştirildi. |
| H-03 | Tedavi edildi | SEO başlığı ve rehber açıklaması H-01 ile aynı terminolojiye hizalandı; `siz` hitabı `sen` eksenine çekildi. |
| H-04 | Tedavi edildi | “İlk 5” kontenjan/kıtlık kalıntısı kaldırıldı; başlık, e-posta konusu ve WhatsApp başlangıç mesajı “Erken erişim” diline hizalandı. |
| H-05 | Tedavi edildi | `/hibe` ücretsiz/hesap gerektirmez vaadi tekrarları sadeleştirildi; ana bilgi widget giriş cümlesinde kaldı. |
| H-06 | Tedavi edildi | `/e-ticaret` oturumsuz hero'sunda tek birincil CTA plan seçimine iner; giriş artık sade metin bağlantısıdır. |
| H-07 | Tedavi edildi | `/fiyatlandirma` deneme koşulu mikro metinleri `text-xs` (12 px) tabanına çıkarıldı. |
| H-08 | Tedavi edildi | `/fiyatlandirma` eyebrow ve paket kodu etiketleri `text-xs` (12 px) tabanına çıkarıldı. |
| H-09 | Tedavi edildi | `/e-ticaret` büyük harfli bölüm etiketleri `text-xs` (12 px) tabanına çıkarıldı. |
| H-10 | Tedavi edildi | `/tezgah` “Buradan başla” rozeti 10 px yerine `text-xs` (12 px) oldu. |
| H-11 | Tedavi edildi | Canlıda 60×19 px ölçülen `Ana sayfa` bağlantısına `inline-flex min-h-6 items-center` verildi; hedef en az 24 px oldu. |

---

## 2. Bulgu bazında öncesi → sonrası

### H-01 — `/tezgah` jargonu

**Öncesi**

- `app/tezgah/page.tsx:71-72`
  - `SEO, ikna ve dönüşüm karnesini hazır alacaksın.`
- `components/tezgah/workbench.tsx:3155`
  - `Arama, ikna ve dönüşüm karnesi bu kartta görünür.`

**Sonrası**

- `app/tezgah/page.tsx:71`
  - `SEO ve satış performansını hazır alacaksın.`
- `components/tezgah/workbench.tsx:3155`
  - `Arama, SEO ve satış performansı bu kartta görünür.`

**Not:** Ana sayfa ve satış diliyle aynı sade terminoloji kullanıldı; yeni bir ürün iddiası eklenmedi.

---

### H-02 — `/pazaryeri-kar-hesaplama` jargonu

**Öncesi**

- `app/(public)/pazaryeri-kar-hesaplama/page.tsx:32`
  - `Kesintiyi, tahmini katkı kârını ve başabaş fiyatını kayıt olmadan gör.`
- `lib/copy/seo.ts:223`
  - `tahmini katkı kârını ve başabaş fiyatını`

**Sonrası**

- `app/(public)/pazaryeri-kar-hesaplama/page.tsx:32`
  - `Kesintiyi, tahmini net kârını ve zarar etmeden satabileceğin en düşük fiyatı kayıt olmadan gör.`
- `lib/copy/seo.ts:223`
  - `tahmini net kârını ve zarar etmeden satabileceğin en düşük fiyatı`

**Not:** SEO açıklaması 155 karakterde kaldı; sayfa içi açıklamayla aynı doğal ifadeyi kullanıyor.

---

### H-03 — Tetkik SEO başlığı ve rehber açıklaması

**Öncesi**

- `lib/copy/seo.ts:214`
  - `Web Site Analizi — SEO, ikna ve dönüşüm karnesi`
- `lib/copy/guides.ts:340`
  - `Ana sayfanın SEO, ikna ve dönüşüm karnesini kayıt olmadan alın.`

**Sonrası**

- `lib/copy/seo.ts:214`
  - `Web Site Analizi — SEO ve satış performansı` — 43 karakter; 60 karakter sınırının altında.
- `lib/copy/guides.ts:340`
  - `Ana sayfanın SEO ve satış performansını kayıt olmadan al.`

**Not:** “alın” hitabı `sen` ekseniyle uyumlu “al” oldu.

---

### H-04 — “İlk 5” kalıntısı

**Öncesi**

- `lib/copy/pilot-program.ts:16`
  - `İlk 5 pazaryeri satıcısı için ücretsiz kurulum ve kârlılık analizi`
- `lib/copy/pilot-program.ts:21`
  - `PILOT | İlk 5 Satıcı Pilot Başvurusu`
- `lib/copy/pilot-program.ts:24`
  - `Merhaba, İlk 5 Satıcı Pilot programına başvurmak istiyorum. Mağazam: `

**Sonrası**

- `lib/copy/pilot-program.ts:16`
  - `Erken erişim: ücretsiz kurulum ve kârlılık analizi`
- `lib/copy/pilot-program.ts:21`
  - `PILOT | Erken Erişim Pilot Başvurusu`
- `lib/copy/pilot-program.ts:24`
  - `Merhaba, erken erişim pilot programına başvurmak istiyorum. Mağazam: `

**Not:** Sayaç veya kontenjan iddiası yok; mevcut `PILOT_BODY` içindeki “Erken erişim dönemi” mesajıyla uyum sağlandı.

---

### H-05 — `/hibe` ücretsiz tekrarı

**Öncesi**

Aynı vaat dört ayrı yerde tekrarlanıyordu:

- `components/hibe/grant-eligibility-widget.tsx:88`
  - `Hesap ve e-posta gerekmez; tarama ücretsizdir.`
- `components/hibe/grant-eligibility-widget.tsx:175`
  - `Tarama ücretsizdir ve hesap gerektirmez.`
- `app/(public)/hibe/page.tsx:33`
  - `Ön uygunluk taraması ücretsizdir.`
- `app/(public)/hibe/page.tsx:103`
  - `Ön tarama ücretsizdir`

**Sonrası**

- Ana bilgi tek sakin cümlede kaldı: `components/hibe/grant-eligibility-widget.tsx:174`
  - `Tarama ücretsizdir ve hesap gerektirmez.`
- Widget hızlı özetindeki tekrar eden ilk madde kaldırıldı. Özet yorumu da gerçek madde sayısına göre `iki maddelik` olarak düzeltildi (`components/hibe/grant-eligibility-widget.tsx:85`).
- SSS yanıtı fiyat ayrımına odaklandı: `app/(public)/hibe/page.tsx:33`
  - `Tam proje dosyası ayrı bir üründür; satış açıksa tutarı bu sayfada görür, panelde tek seferlik ödeme yaparsın.`
- Sayfa açıklaması kapsam ve karar sınırını taşıyor: `app/(public)/hibe/page.tsx:103`
  - `${PUBLIC_GRANT_PROGRAM_LIST} çağrılarıyla ön uyumunu kontrol et. Nihai kararı ilgili kurum verir.`

**Bilgi koruma notu:** Ücretsiz ve hesap gerektirmez bilgisi kaybolmadı; widget'ın ana lead cümlesinde duruyor. Fiyat bulunamadığında gösterilen koşullu yedek cümle (`Ücretsiz ön taramayı kullanmaya devam edebilirsin.`) ayrı bir durum mesajı olduğu için korundu.

---

### H-06 — `/e-ticaret` hero CTA hiyerarşisi

**Öncesi**

`app/(public)/e-ticaret/page.tsx:161-180` içinde oturumsuz kullanıcıya şu üç CTA aynı hiyerarşi alanında yer alabiliyordu:

1. `COPY.registerCta`
2. outline `COPY.loginCta`
3. ghost `COPY.choosePlanCta`

**Sonrası**

- `app/(public)/e-ticaret/page.tsx:167`
  - Tek birincil buton: `<LinkButton href="#eticaret-planlar" size="lg">{COPY.choosePlanCta}</LinkButton>`
- `app/(public)/e-ticaret/page.tsx:168-173`
  - `COPY.loginCta` artık outline buton değil, sade metin bağlantısı; dokunma hedefi `min-h-11` ile korunuyor.
- Hero'daki doğrudan kayıt CTA'sı ve üçüncü ghost plan CTA'sı kaldırıldı.

**Akış notu:** Kayıt ve giriş bağlantıları plan kartlarında çalışmaya devam ediyor; seçili plan `buildCitizenRegisterHref(planPath)` ve `buildCitizenLoginHref(planPath)` üzerinden panel hedefine taşınıyor. Hero yalnız plan seçimine indiriyor.

---

### H-07 — `/fiyatlandirma` deneme koşulu mikro metinleri

**Öncesi**

- `app/(public)/fiyatlandirma/page.tsx:817`
- `app/(public)/fiyatlandirma/page.tsx:1027-1028`

`TRIAL_CARD_MICRO` ve hukuk bağlantısı `text-[11px] leading-5` ile basılıyordu.

**Sonrası**

Aynı satırlar `text-xs leading-5` oldu:

- `app/(public)/fiyatlandirma/page.tsx:817`
- `app/(public)/fiyatlandirma/page.tsx:1027-1028`

---

### H-08 — `/fiyatlandirma` 11 px eyebrow/paket etiketleri

**Öncesi**

Aşağıdaki yerlerde `text-[11px] font-semibold uppercase` kullanılıyordu:

- `app/(public)/fiyatlandirma/page.tsx:333`
- `app/(public)/fiyatlandirma/page.tsx:403`
- `app/(public)/fiyatlandirma/page.tsx:473`
- `app/(public)/fiyatlandirma/page.tsx:525`
- `app/(public)/fiyatlandirma/page.tsx:711`
- `app/(public)/fiyatlandirma/page.tsx:1001`

**Sonrası**

Aynı etiketler `text-xs font-semibold uppercase` oldu. `tracking` değerleri korunarak yalnız yazı tabanı büyütüldü.

---

### H-09 — `/e-ticaret` 11 px etiketler

**Öncesi**

- `app/(public)/e-ticaret/page.tsx:229`
- `app/(public)/e-ticaret/page.tsx:248`
- `app/(public)/e-ticaret/page.tsx:295`

`text-[11px] font-semibold uppercase tracking-[0.16em]` kullanılıyordu.

**Sonrası**

Yeni satırlar:

- `app/(public)/e-ticaret/page.tsx:224`
- `app/(public)/e-ticaret/page.tsx:243`
- `app/(public)/e-ticaret/page.tsx:290`

Hepsi `text-xs font-semibold uppercase tracking-[0.16em]` oldu.

---

### H-10 — `/tezgah` “Buradan başla” rozeti

**Öncesi**

- `components/tezgah/workbench.tsx:2477`
  - `text-[10px] font-semibold`

**Sonrası**

- `components/tezgah/workbench.tsx:2477-2478`
  - `text-xs font-semibold`

---

### H-11 — `Ana sayfa` bağlantısı dokunma hedefi

**Öncesi**

- `app/(public)/fiyatlandirma/page.tsx:733`
  - `<Link href="/" className="text-[var(--safir-deep)] hover:underline">Ana sayfa</Link>`
  - Canlı ölçüm: yaklaşık 60×19 px.

**Sonrası**

- `app/(public)/fiyatlandirma/page.tsx:733`
  - `<Link href="/" className="inline-flex min-h-6 items-center text-[var(--safir-deep)] hover:underline">Ana sayfa</Link>`
  - `min-h-6` = 24 px minimum yükseklik.

**Kaynak doğrulaması:** Tespit raporundaki “ortak üst gezinme” varsayımı kodda doğrulanmadı. Ortak `PublicTopBar` bağlantıları zaten `inline-flex min-h-11 items-center` taşıyor (`components/public/public-top-bar.tsx:45-57`). 60×19 px ölçülen görünür `Ana sayfa` metni, `/fiyatlandirma` hero'su içindeki sayfa-yerel bağlantıydı; tedavi gerçek ölçülen bağlantıya uygulandı.

---

## 3. Test ve regresyon mühürü değişiklikleri

| Dosya | Değişiklik |
|---|---|
| `tests/ui/pricing-proof-surface.test.ts` | Pilot başvuru konusu ve mesajı “Erken Erişim / erken erişim” beklentisine güncellendi. |
| `tests/ui/treatment-surface.test.ts` | H-01 … H-11 için dört geri-dönüş mühürü eklendi: jargon/İlk 5 yasağı, hibe tekrar sadeleşmesi, tek hero CTA, 12 px altı metin ve 24 px dokunma hedefi. |
| `tests/commerce/e-ticaret-vitrine-surface.test.ts` | Eski hero kayıt CTA beklentisi yeni hiyerarşiye göre güncellendi; plan kartlarının kayıt/giriş bağlantılarını panele taşıdığı doğrulanıyor. |
| `tests/commerce/p2-commerce-e2e-seal.test.ts` | Aynı sözleşme güncellendi: hero plan seçimine iner, kayıt/giriş plan kartlarından seçili planla devam eder. |

**Ara doğrulama notu:** H-06'nın kesin “tek birincil Plan CTA” kararı uygulandıktan sonra ilk tam `vitest` çalıştırmasında eski sözleşmeyi donduran iki test kırmızıya düştü (`498/500` dosya geçti, 2 dosya eski `buildCitizenRegisterHref(panelPath)` beklentisiyle başarısız oldu). Bu iki test bilinçli ürün kararına göre güncellendi; ardından tam suite yeşil alındı.

---

## 4. Zorunlu doğrulama kapıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | **PASS** — çıkış kodu 0, hata çıktısı yok. |
| `npx vitest run` | **PASS** — 500/500 test dosyası, 3252/3252 test. Süre: 295.72 sn. |
| `npm run verify:sen-axis` | **PASS** — 1068 dosya, 46 kök kalıp + ekli biçim tarandı; hata yok. |
| `npm run verify:copy-tone` | **PASS** — 600 dosya, 0 hata, 0 uzun cümle uyarısı. |
| `npx next build` | **PASS** — Next.js 16.4.5 Turbopack; derleme 17.3 sn, TypeScript 17.2 sn; 227 statik sayfa üretim adımı tamamlandı, çıkış kodu 0. |

### Ek depo kapıları

| Komut | Sonuç |
|---|---|
| `npm run verify:api-auth -- --check` | **PASS** — 227 rota: session 140, public 37, closed 11, cron 2, admin 25, webhook 12. |
| `npm run verify:boundaries` | **PASS** — kernel/dikey sınır, UI yazma motoru, oda duvarları ve tablo sahipliği kontrolleri yeşil. |
| Hedefli vitest (`e-ticaret`, `pricing-proof`, `treatment`, `public-purchase`) | **PASS** — 5/5 dosya, 63/63 test. |

### Doğrulama çıktısı notları

- `npx next build` sırasında `ops.rate_limit.store_not_shared` uyarıları basıldı: `RATE_LIMIT_REDIS_REST_*` ve `KV_REST_API_*` boş; sayaç süreç-içi. Bu build'i durdurmadı ve bu tedavi kapsamında değiştirilmedi.
- Tam vitest çıktısında bazı testler localhost `3000` bağlantısı için `ECONNREFUSED` stderr logu üretti; ilgili test dosyaları dahil tüm suite yeşil tamamlandı. Bu loglar başarısızlık değil.

---

## 5. Statik kalıntı taraması

Ürün kaynaklarında şu ifadeler için tarama yapıldı ve eşleşme kalmadı:

```text
İlk 5
ikna ve dönüşüm karnesi
tahmini katkı kârını ve başabaş fiyatını
kayıt olmadan alın
Hesap ve e-posta gerekmez; tarama ücretsizdir
Ön uygunluk taraması ücretsizdir
Ön tarama ücretsizdir
```

Komut kapsamı: `app`, `components`, `lib` — sonuç: **0 eşleşme**.

Kapsamlı dosyalarda küçük font taraması:

```text
app/(public)/fiyatlandirma/page.tsx
app/(public)/e-ticaret/page.tsx
components/tezgah/workbench.tsx
```

`text-[11px]` ve `text-[10px]` için sonuç: **0 eşleşme**.

Not: Yukarıdaki yasaklı dizgeler `tests/ui/treatment-surface.test.ts` içinde yalnız negatif regresyon oracle'ı olarak geçiyor; kullanıcıya basılan ürün metni değil.

---

## 6. Değişen dosyalar

### Ürün ve kopya

- `app/tezgah/page.tsx`
- `components/tezgah/workbench.tsx`
- `app/(public)/pazaryeri-kar-hesaplama/page.tsx`
- `lib/copy/seo.ts`
- `lib/copy/guides.ts`
- `lib/copy/pilot-program.ts`
- `components/hibe/grant-eligibility-widget.tsx`
- `app/(public)/hibe/page.tsx`
- `app/(public)/e-ticaret/page.tsx`
- `app/(public)/fiyatlandirma/page.tsx`

### Testler

- `tests/ui/pricing-proof-surface.test.ts`
- `tests/ui/treatment-surface.test.ts`
- `tests/commerce/e-ticaret-vitrine-surface.test.ts`
- `tests/commerce/p2-commerce-e2e-seal.test.ts`

### Rapor

- `docs/TICARI_HUNI_TEDAVI_RAPORU.md`

---

## 7. Kapsam dışı ve depo notları

- H-12 yorum satırı temizliği isteğe bağlı olduğu için bu turda değiştirilmedi.
- Commit veya push yapılmadı.
- Çalışma ağacında bu görev öncesinde var olan unrelated değişikliklere (ör. eski doküman silmeleri, `package*.json`, `next-env.d.ts`, `openapi-v1.json`) dokunulmadı.
- Junior içerik, görsel op, ses veya kasa/ödeme dosyaları değişmediği için ilgili özel operasyon kapıları çalıştırılmadı.
