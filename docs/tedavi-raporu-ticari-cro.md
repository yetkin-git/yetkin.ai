# yetkin.ai — Faz 2 Tedavi Raporu: Ticari Mantık, Modül Senkronizasyonu ve İlk Müşteri (CRO)

**Referans:** `docs/tespit-raporu-ticari-cro.md` (S1–S3 sızıntıları ve P0/P1/P2 bulguları)
**Kapsam:** Tespit raporundaki P0-1, P0-2, P0-3 ve P1-1, P1-2, P1-3 maddelerinin kod tedavisi.
**Tarih:** 2026-12-24.

---

## 1. Özet Tablo

| Madde | Durum | Değişen Dosyalar | Kısa Açıklama |
|---|---|---|---|
| P0-1 Misafir ödeme kartı konumu | ✅ Kapandı | `app/(public)/fiyatlandirma/page.tsx` | `TezgahGuestCheckoutCard` sayfa sonundan Tezgâh grubuna (Pro kartının hemen altına) taşındı; `#guest-checkout-heading` artık kısa mesafeli anchor. Blok yalnız oturumsuz ziyaretçiye basılır. |
| P0-2 Plan isimlendirme / ödeme felsefesi | ✅ Kapandı | `app/(public)/fiyatlandirma/page.tsx` | Tezgâh grubu altyazısı "30 günlük tek seferlik Pro (abonelik yok)"; Pro kartına "Tek seferlik ödeme · abonelik yok" mikro notu; karşılaştırma sütunu "Tezgâh Pro (30 gün)"; `hosted` satırındaki savunma tonu ("Açmaz; … ayrıdır") sadeleştirildi. |
| P0-3 `/vize` açılış sayfası | ✅ Kapandı | `app/(public)/vize/page.tsx`, `components/career/sample-certificate.tsx` (yeni), `components/career/public-career-panel.tsx`, `lib/copy/sen-voice/career.ts` | `SampleCertificate` ortak bileşene çıkarılıp `/vize`'ye taşındı; 3 adımlı "Nasıl çalışır?" akışı eklendi; 3 özdeş CTA tek birincil CTA'ya (`/career`) indirildi, ikincil yol metin bağlantısı (`/career/vitrin`). |
| P1-1 Pilot programı + WhatsApp vitrinlere | ✅ Kapandı | `components/pricing/pilot-banner.tsx` (yeni), `app/(public)/page.tsx`, `app/(public)/e-ticaret/page.tsx` | `PILOT_*` + `LEGAL_WHATSAPP_HREF` sabitlerini okuyan yeniden kullanılabilir `PilotBanner` bileşeni oluşturuldu; ana sayfa (ürünler bölümü sonrası) ve `/e-ticaret` hero altına monte edildi. |
| P1-2 Kamu vitrin köprüleri | ✅ Kapandı | `lib/kernel/contextual-bridge-params.ts`, `lib/copy/sen-voice/bridges.ts`, `components/kernel/contextual-bridge-presets.tsx`, `app/(public)/e-ticaret/page.tsx`, `app/(public)/hibe/page.tsx`, `app/tezgah/page.tsx` | `tezgah` emit kaynağına eklendi; `vitrin.tezgah` ve `vitrin.hibe` kopya satırları + `TezgahContextualBridges` / `HibeVitrineContextualBridges` preset'leri eklendi; `/e-ticaret` mevcut preset'i kamu href override'larıyla kullanıyor. `cameFrom` döngü koruması korundu. |
| P1-3 Ana sayfa hero CTA hiyerarşisi | ✅ Kapandı | `app/(public)/page.tsx` | İkincil "Nasıl çalışır?" butonu `size="lg" variant="wixGreen"` → `size="md" variant="ghost"`; birincil "Ücretsiz dene" (`/e-ticaret`, `wixBlue lg`) güçlü bırakıldı. |

**Test sözleşmesi güncellemeleri (davranış değişikliğinin doğal sonucu):**
- `tests/kernel/contextual-bridge-params.test.ts` — `isBridgeEmitKaynak("tezgah")` artık `true`; preset sayısı 4 → 6.
- `tests/ui/public-home-cta-surface.test.ts` — ikincil CTA regex'i `size="md" variant="ghost"`.
- `tests/career/action-plan.test.ts`, `tests/kernel/page-session-shield.test.ts` — `data-sample-certificate` işareti ortak bileşene taşındığı için yeni dosyaya işaret ediyor.

---

## 2. Dönüşüm Hunisi Öncesi / Sonrası

### `/fiyatlandirma`
- **Önce:** "Kayıt Olmadan Hemen Pro'ya Geç" bölümü ~12 kartın ve 7 sütunlu tablonun **altında** (~3-4 ekran kaydırma); Tezgâh Pro kartının CTA'sı `#guest-checkout-heading`'e ışınlıyordu ama hedef sayfa sonundaydı.
- **Sonra:** Misafir ödeme formu Tezgâh grubunda, Pro kartının hemen altında; anchor kısa mesafeye indi. Oturumlu kullanıcıya misafir formu basılmıyor (hesabıyla devam eder). Pro kartında "Tek seferlik ödeme · abonelik yok" mikro notu ve grup altyazısında "abonelik yok" ifadesiyle E-Ticaret aylık lisanslarından ayrım ilk bakışta okunuyor. `hosted` satırındaki "Açmaz; Sitelerim yayın paketi ayrıdır" / "Açmaz" hücreleri "Sitelerim yayın paketi ayrı" / "—" olarak sadeleşti.

### `/` (ana sayfa)
- **Önce:** Hero sağ kartında iki adet `size="lg" w-full` buton (mavi "Ücretsiz dene" + yeşil "Nasıl çalışır?") eşit ağırlıkla yarışıyordu; pilot programı ve WhatsApp kanalı sayfada yoktu.
- **Sonra:** Birincil CTA tek güçlü eylem; ikincil "Nasıl çalışır?" soluk `ghost` varyanta düştü. Ürünler bölümünden sonra `PilotBanner` şeridi (ilk 5 satıcıya ücretsiz kurulum + e-posta/WhatsApp) basılıyor.

### `/e-ticaret`
- **Önce:** Sayfada çapraz modül bağlantısı yoktu; pilot programı yalnız `/fiyatlandirma`'daydı.
- **Sonra:** Hero altına `PilotBanner`; sayfa sonuna (final CTA bandından önce) `EcommerceContextualBridges` — Tezgâh (`/tezgah?tool=ecommerce&kaynak=e-ticaret`), YetkinHibe (`/hibe?kaynak=e-ticaret`, kamu vitrini) ve Kurumsal (`/kurumsal?kaynak=e-ticaret`, kamu vitrini) hedefleri. `?kaynak=` ile gelen kullanıcıya kaynak merkezine geri köprü basılmaz.

### `/hibe`
- **Önce:** Kamu sayfası hiçbir modüle link vermiyordu.
- **Sonra:** SSS bölümünden önce `HibeVitrineContextualBridges` — Tezgâh (`/tezgah?kaynak=hibe`) ve E-Ticaret (`/e-ticaret?kaynak=hibe`) kamu vitrin yollarına.

### `/tezgah` (misafir/genel görünüm)
- **Önce:** Köprü altyapısı Tezgâh'ı "yaymaz" sayıyordu; misafir workbench altında modül çıkışı yoktu.
- **Sonra:** `tezgah` emit kaynağına alındı; oturumsuz ziyaretçiye workbench altında `TezgahContextualBridges` — E-Ticaret (`/e-ticaret?kaynak=tezgah`) ve YetkinHibe (`/hibe?kaynak=tezgah`). Üye görünümünde basılmaz (kokpit köprüleri zaten var). `?kaynak=` geri-dönüş koruması çalışır.

### `/vize`
- **Önce:** 43 satır; 3 butonun 3'ü de `/career`'a; örnek kart görseli yoktu.
- **Sonra:** `SampleCertificate` önizlemesi (ortak bileşen, `/career` ile aynı), "Nasıl çalışır?" 3 adımlı akış (testi çöz → kart bağlantısı oluşur → paylaş/doğrula), tek birincil CTA "Ücretsiz testi başlat" → `/career`, ikincil metin bağlantısı "Yetenek vitrinini incele" → `/career/vitrin`.

---

## 3. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npm run lint` | ✅ exit 0 (eslint ., uyarısız) |
| `npx tsc --noEmit` | ✅ exit 0 |
| `npm run verify:copy-tone` | ✅ `596 dosya, 0 hata, 0 uzun cümle uyarısı` |
| `npm run verify:sen-axis` | ✅ `1059 dosya ... tarandı` |
| `npm run verify:boundaries` | ✅ `kernel↛dikey, UI↛prisma/yazma motoru, ...` |
| `npx vitest run` (tam paket) | ✅ 489 dosya / 3162 test geçti |
| `npm run build` | ✅ exit 0 — prebuild kapıları + Next.js build tamamlandı |
