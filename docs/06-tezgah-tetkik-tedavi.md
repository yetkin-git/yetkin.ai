# 2. Tezgâh — Web Site Analizi (`tetkik`) — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (kod uygulandı)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/06-tezgah-tetkik-tespit.md`  
**Kapsam:** P0 API sözleşmesi, KOBİ dili, dukkan/kredi köprüsü, kota şeffaflığı, fetch hata ayrımı, kamu karne hunisi.  
**Korunan kapılar:** SSRF IP pinleme, `domain-claim.ts` çift kilit, `sealRewriteCurrent`, kota peek/consume/refund, `auth = "public"` üretim ucu, Hydrogen skoru kodda kalır.

---

## 1. Generate JSON = arşiv zarfı (P0)

`POST /api/tezgah/tetkik/generate` `jsonOk` gövdesine `analysis`, `techSeo` ve `pageSnippet` eklendi. Motorun ürettiği yönetici karnesi artık canlı Tezgâh ekranına basılır; çekmece ile ilk an aynı zarfı görür.

Workbench `isTetkikPayload` bu alanları reddetmez. Misafir arşivi `encodeTetkikArchive(data)` ile `tetkik-v1` yazar (yalnız özet metin değil).

Sözleşme: `tests/tezgah/tetkik-engine.test.ts` rota kaynağında üç alanı kilitler; motor testi `analysis` / `techSeo` / `pageSnippet` dönüşünü doğrular.

**Dosyalar:** `app/api/tezgah/tetkik/generate/route.ts`, `components/tezgah/workbench.tsx`, `tests/tezgah/tetkik-engine.test.ts`, `tests/tezgah/tetkik-station.test.ts`.

---

## 2. KOBİ dili ve tek skor bandı (P0 & P2)

Aksiyon başlıkları ürün hunisi jargonundan çıktı:

| Stage | Önce | Sonra |
|---|---|---|
| `shop` | 3. Aşama — Yeni Dijital Dükkan | Sitenin Temel İskeleti Eksik — Modern Vitrinini Kur |
| `ads` | 4. Aşama — Reklam Paketi | İletişim Kapın Kapalı — Önce WhatsApp ve Formu Aç |
| `ready` | Kapı açık | Dönüşüm Kapıların Hazır — Müşteri Çekmeye Başla |

`healthScoreTone` ve `scoreTone` tek tablo: **75+ Güçlü / 45–74 İyileştirme Gerekli / &lt;45 Kritik Müdahale**. Kamu karne rozeti aynı fonksiyonu kullanır.

Parse edilen `canonical` ve `ogTitle` teknik SEO paneline **Kanonik Bağlantı** ve **Sosyal Paylaşım Etiketi** olarak girer; ana 100 puana eklenmez. `pageSnippet` bu iki alanı da taşır.

**Dosyalar:** `lib/tezgah/tetkik/score.ts`, `lib/tezgah/tetkik/analysis.ts`, `lib/tezgah/tetkik/parse-html.ts`, `lib/tezgah/tetkik/types.ts`, `components/tezgah/tetkik-visuals.tsx`, `app/(public)/tetkik/[hash]/page.tsx`, `lib/tezgah/tetkik/public-report.ts`.

---

## 3. Sıcak dukkan köprüsü ve dürüst kopyala (P0 & P2)

Rapor aksiyon başlığı: **Eksikleri Hemen Gider — Tek Tıkla Harekete Geç**.

- Seçenek 1: LLM `copyRewrites.suggested` varsa o metinler kopyalanır; düğme **Önerilen Metinleri Kopyala**. Yoksa jenerik paket **kopyalanır** (Üret yalanı kalktı).
- Seçenek 2: `tetkikDukkanBrief` eksikleri, fırsatları, mevcut başlık/CTA ve WhatsApp boşluğunu `dukkan` formuna ve handoff bandına taşır; `services` açık maddelerle dolar.
- Seçenek 4: `action.stage !== "ready"` iken ikincil/outline + *Önce iletişim kapılarını açman önerilir.*

**Dosyalar:** `components/tezgah/tetkik-report.tsx`, `lib/tezgah/tetkik/handoff.ts`, `components/tezgah/workbench.tsx`.

---

## 4. Kota şeffaflığı ve 10’lu kredi (P1)

`tetkik` formunun altında `TETKIK_FREE_RULE_LINE` basılır. Raporun altında `data-tetkik-credit-cta` bandı **10’lu Üretim Kredisi Paketi** çağırır: üye `TezgahUpgradeCard focusTool="tetkik"`; misafir kayıt köprüsü.

**Dosyalar:** `components/tezgah/workbench.tsx`.

---

## 5. Fetch hata ayrımı (P1)

`TetkikAccessError` türleri: `rejected` | `unreadable` | `blocked` | `timeout`.

| Olay | Mesaj | Kota |
|---|---|---|
| 403 / 429 | Bu site otomatik taramaya kapalı (bot koruması aktif); ücretsiz hakkın iade edildi. | iade |
| AbortError / TimeoutError | Site yanıt süresi aşıldı; ücretsiz hakkın iade edildi. | iade |
| SSRF / özel ağ | mevcut reddetme cümlesi | iade |
| diğer okunamaz | genel 503 | iade |

Pinleme ve UA değişmedi. Aynı ayrım kamu ölçümü ve B2B ölçümünde de var.

**Dosyalar:** `lib/tezgah/tetkik/guard.ts`, `lib/tezgah/tetkik/fetch-html.ts`, `lib/tezgah/tetkik/engine.ts`, `lib/tezgah/tetkik/rubric.ts`, `lib/tezgah/tetkik/public-report.ts`, `lib/tezgah/tetkik/b2b-measure.ts`.

---

## 6. Kamu `/tetkik/[hash]` hunisi (P1)

`/career/vitrin` kalktı.

1. Birincil: **Bu Sitenin Eksiklerini Yenile — Ücretsiz Vitrin Oluştur** → `/tezgah?tool=dukkan`
2. İkincil: **Kendi Siteni Ücretsiz Analiz Et** → `/tezgah?tool=tetkik`

Snapshot `techSeo` (robots.txt, sitemap.xml, kanonik, sosyal etiket) karne sayfasında görünür. Skor rozeti 75/45 bandındadır.

**Dosyalar:** `app/(public)/tetkik/[hash]/page.tsx`.

---

## 7. Doğrulama

| Kapı | Sonuç |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run verify:sen-axis` | exit 0 |
| `npm run verify:copy-tone` | exit 0 |
| `npx vitest run tests/tezgah/` | exit 0 (49 dosya, 347 test) |

SSRF, domain claim, `sealRewriteCurrent` ve kota iadesi testleri yeşil kaldı.
