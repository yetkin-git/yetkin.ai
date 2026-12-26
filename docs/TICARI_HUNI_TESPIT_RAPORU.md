# TİCARİ HUNİ TESPİT RAPORU — yetkin.ai

- **Tarih:** 2026-12-26
- **Kapsam:** Detay İnceleme Faz 1 — salt-okunur analiz. Kod değişikliği yapılmadı.
- **Hedef sayfalar:** `/e-ticaret`, `/fiyatlandirma`, `/pazaryeri-kar-hesaplama`, `/tezgah`, `/hibe`
- **Kanıt kuralı:** Canlı ölçümler `https://yetkin.ai` üzerinde 390×844 mobil görünümde (Edge headless, Playwright) yapıldı; kod bulguları dosya yolu ve satır numarasıyla verildi.
- **Ön koşul (Bölüm 1):** Commit `2190e9a5` push edildi; canlı sitemap 61 URL, `#nasil-calisir` çapası ve canonical `https://yetkin.ai` doğrulandı.

---

## 1. Canlı Ölçüm Özeti (390×844)

| Sayfa | Yatay taşma | Metin `<12px` öğe | Dokunma hedefi `<24px` | "ücretsiz" geçişi |
|---|---|---|---|---|
| `/e-ticaret` | 0 px | 11 | 0 | 7 |
| `/fiyatlandirma` | 0 px | 30 | 1 (`Ana sayfa`, 60×19) | 29 |
| `/pazaryeri-kar-hesaplama` | 0 px | 2 | 0 | 1 |
| `/tezgah` | 0 px | 5 (en küçük: `Buradan başla` 10 px) | 0 | 3 |
| `/hibe` | 0 px | 2 | 0 | 6 |

Yatay taşma tüm sayfalarda sıfır; F-05 kapanışı canlıda doğrulandı.

---

## 2. Bulgular

| ID | Sayfa / Dosya | Öncelik | Kategori | Sorun (Birebir Alıntı) | Önerilen Düzeltme |
|---|---|---|---|---|---|
| H-01 | `/tezgah` — `app/tezgah/page.tsx:71-72`; `components/tezgah/workbench.tsx:3155`; canlı `/tezgah` (1 geçiş) | YÜKSEK | Dil / Yapay jargon | `"SEO, ikna ve dönüşüm karnesini hazır alacaksın."` (hoş geldin şeridi, `?ilk=1`); `"Arama, ikna ve dönüşüm karnesi bu kartta görünür."` | "ikna ve dönüşüm karnesi" → "satış hazırlık raporu" veya "SEO ve satış karnesi". Her iki yerde aynı ifade. |
| H-02 | `/pazaryeri-kar-hesaplama` — `app/(public)/pazaryeri-kar-hesaplama/page.tsx:32`; `lib/copy/seo.ts:223`; canlı (1 geçiş) | YÜKSEK | Dil / Yapay jargon | `"Kesintiyi, tahmini katkı kârını ve başabaş fiyatını kayıt olmadan gör."` | "tahmini katkı kârını ve başabaş fiyatını" → "tahmini kârını ve zarar etmeden satabileceğin en düşük fiyatı". Kanca sayfasının ilk cümlesi; jargonu kaldır. |
| H-03 | `/tezgah` — `lib/copy/seo.ts:214`; `lib/copy/guides.ts:340` | YÜKSEK | Dil / Yapay jargon | `title: "Web Site Analizi — SEO, ikna ve dönüşüm karnesi"`; `"Ana sayfanın SEO, ikna ve dönüşüm karnesini kayıt olmadan alın."` | Başlık ve rehber metninde aynı ifadeyi değiştir (H-01 ile tek karar). Başlık 60 karakter sınırına dikkat et. |
| H-04 | `/e-ticaret`, `/fiyatlandırma` — `lib/copy/pilot-program.ts:16, 21, 24`; canlı `/e-ticaret` (1 geçiş "İlk 5") | ORTA | Güven / Hizalama | `"İlk 5 pazaryeri satıcısı için ücretsiz kurulum ve kârlılık analizi"`; `"PILOT \| İlk 5 Satıcı Pilot Başvurusu"` | Aynı sayfadaki `PILOT_BODY` artık `"Erken erişim dönemi"` diyor; "İlk 5" kontenjan benzeri kıtlık sinyali veriyor ve yeni mesajla çelişiyor. Karar gerekli: "İlk 5" kalsın mı, kaldırılsın mı? Test (`pricing-proof-surface.test.ts`) PILOT_CONTACT_MESSAGE'da "İlk 5" bekliyor; kararla birlikte test de güncellenmeli. |
| H-05 | `/hibe` — `app/(public)/hibe/page.tsx:33`; `components/hibe/grant-eligibility-widget.tsx:88, 175`; `app/(public)/hibe/page.tsx:103` | ORTA | Dil / Tekrar | Widget: `"Hesap ve e-posta gerekmez; tarama ücretsizdir."` (88) ve `"Tarama ücretsizdir ve hesap gerektirmez."` (175); sayfa: `"Ön tarama ücretsizdir"` (103), SSS: `"Ön uygunluk taraması ücretsizdir."` (33). Canlı `/hibe` içinde 6 "ücretsiz" geçişi. | Aynı kartta aynı vaat üç kez geçiyor. Widget lead (175) ve sayfa açıklaması (103) birleştirilsin; highlight (88) ve SSS'den biri kaldırılsın. |
| H-06 | `/e-ticaret` — `app/(public)/e-ticaret/page.tsx:161-180` | ORTA | CRO / Sürtünme | Oturumsuz hero'da üç ayrı CTA: `COPY.registerCta`, `COPY.loginCta` (outline), `COPY.choosePlanCta` (ghost, 179). | Birincil eylem tek olsun. Oturumsuz ziyaretçi için "Planı seç" birincil, "Giriş yap" metin bağlantısı olarak kalsın. |
| H-07 | `/fiyatlandirma` — `lib/pricing/trial-copy.ts:110`; `app/(public)/fiyatlandirma/page.tsx:817, 1027-1028` | ORTA | Mobil / Okunabilirlik + CRO | `"İlk 30 gün ₺1 kart doğrulama … tek tıkla iptal"` ve `text-[11px] leading-5` ile basılan `TRIAL_CARD_MICRO`. Deneme koşulları en küçük yazıda. | Deneme koşulu satırlarını en az `text-xs` (12 px) yap; `₺1 doğrulama` ve `tek tıkla iptal` ifadelerini paket kartında da görünür tut. |
| H-08 | `/fiyatlandirma` — `app/(public)/fiyatlandirma/page.tsx:333, 403, 473, 525, 711, 1001` | ORTA | Mobil / Okunabilirlik | `text-[11px] font-semibold uppercase tracking-[0.16em]` (eyebrow ve paket kodu etiketleri). Canlıda 30 öğe `<12px`. | `text-[11px]` → `text-xs` (12 px). Büyük harf, uzun aralık nedeniyle 12 px tabanı yeterli. |
| H-09 | `/e-ticaret` — `app/(public)/e-ticaret/page.tsx:229, 248, 295` | ORTA | Mobil / Okunabilirlik | `text-[11px] font-semibold uppercase tracking-[0.16em]` ("Üç plan", "Bugün canlı"). Canlıda 11 öğe `<12px`. | `text-xs` yap. |
| H-10 | `/tezgah` — `components/tezgah/workbench.tsx:2478` | ORTA | Mobil / Okunabilirlik | `Buradan başla` canlıda `font-size: 10px`. | `text-[10px]` → en az `text-xs`. Hedef: 24 px altı dokunma alanı varsa birlikte büyüt. |
| H-11 | `/fiyatlandirma` — kaynak sayfa dosyasında değil (ortak üst gezinme) | DÜŞÜK | Mobil / Dokunma | Canlıda `Ana sayfa` bağlantısı 60×19 px. | Ortak üst gezinme bağlantısına `min-h-6 items-center` (24 px) ekle. Kaynak dosyası bu turda aranmadı. |
| H-12 | `lib/copy/guides.ts`; `components/public/home-social-proof-strip.tsx:17` | DÜŞÜK | Dil / Yorum | Yorum satırında `"yerli altyapı"`. Yorum olduğu için kullanıcıya basılmıyor. | Yorumu güncelle; tutarlılık için yeni ifadeyle hizala. Görünür etkisi yok. |

---

## 3. Çözülmüş Bulgular (Doğrulandı)

- `"kural tabanlı eşleme"` — `grant-eligibility-widget.tsx` artık `"Sonuç, açık çağrıların şartlarını işletme bilgilerinle karşılaştırarak çıkar."` diyor. Canlıda eşleşme yok.
- `"Yerli altyapı"` ve `"pazaryeri diliyle"` — `lib/pricing/home-trust-badges.ts` yeni rozetlerle değişti; 5 canlı sayfada eşleşme yok.
- `"kontenjan"`, `"sınırlı"`, `"birebir kurulum"` — 5 canlı sayfada eşleşme yok.
- `"Tarama ücretsizdir"` tekrarı: Düzeltme notu — kullanıcının belirttiği "iki kez geçen" ifade kodda tam eşleşme olarak **bir kez** geçiyor (widget:175). Satır 88 farklı bir cümle (küçük harf "tarama"). Tekrar kavramsal; H-05'te raporlandı.
- Hitap (`sen` / `siz`): 5 canlı sayfada görünür metinde `siz` kelimesi yok (sayım: 0). Ürün dili `sen` ile tutarlı. Kod içinde `siz` yalnızca `lib/copy/sen-voice/public.ts:46` yorumunda geçiyor. Tutarsızlık bulunmadı.
- Deneme koşulları tutarlılığı: `/e-ticaret` ("30 gün", "Aylık yenileme onayına bağlıdır", "panelden iptal") ile `/fiyatlandirma` ("otomatik yenileme" 5 geçiş, "tek tıkla iptal" 3 geçiş) aynı kaynaktan (`lib/pricing/trial-copy.ts`) besleniyor. Çelişki yok.

---

## 4. En Kritik 3 Bulgu

1. **H-01 / H-02 / H-03 — Jargon birinci değer sayfalarında duruyor.** `/tezgah` karşılama şeridi ve `/pazaryeri-kar-hesaplama` kanca cümlesi hâlâ "ikna ve dönüşüm karnesi" ve "tahmini katkı kârını ve başabaş fiyatını" diyor. Kullanıcının ilk değer gördüğü yerler.
2. **H-04 — "İlk 5" kalıntısı.** Pilot banner ve başvuru konusu hâlâ "İlk 5" kıtlık dili kullanıyor; aynı sayfadaki "Erken erişim dönemi" mesajıyla çelişiyor. Ürün kararı gerekiyor.
3. **H-07 / H-08 — Deneme koşulları ve fiyat etiketleri 11 px.** `/fiyatlandirma` üzerinde "₺1 kart doğrulama" ve "tek tıkla iptal" en küçük yazıda; sayfada 30 öğe 12 px altında. Dönüşüm ve yasal görünürlük açısından öncelikli.

---

## 5. Kapsam Sınırları

- Bu rapor yalnızca Faz 1 (salt-okunur) bulgularını içerir; kod değiştirilmedi.
- Kayıtlı kullanıcı akışları (ödeme, panel, kayıt) test edilmedi; yalnızca oturumsuz görünüm ölçüldü.
- Dokunma hedefi ölçümü yalnızca `<24px` `a` ve `button` öğelerini kapsar; formlar ve `input` öğeleri ölçülmedi.
- Hiçbir commit veya push bu dosya için yapılmadı.
