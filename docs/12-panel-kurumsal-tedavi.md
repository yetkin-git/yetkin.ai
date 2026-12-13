# 12. Panel Dikeyleri & Kurumsal İlan/Eleme — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (kod uygulandı)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/12-panel-kurumsal-tespit.md`  
**Korunan mühürler:** `ownerUserId` / `userId` sahip izolasyonu (IDOR), PayTR tahsilat güvenliği, NACE/hibe ön uyum uyarıları, verify kapıları (`tsc`, `verify:sen-axis`, `verify:copy-tone`, vitest alt paketleri).

Bu belge tespit P0/P1 maddelerinin **uygulama kaydıdır**. Sahiplik filtreleri, katalog kapalıyken çekim yok ve hibe “kurum kararı değildir” dili gevşetilmedi.

---

## 1. E-Ticaret OS ilk gün onboarding ve günlük iş (P0-1, P0-2, P1-5)

### Ne kırılıyordu

Sıfır mağazalı kullanıcıda kokpit mağaza seçiciyi gizliyor, kargo/kâr “önce mağaza” diyordu ama **`/magazam/yeni` CTA’sı yoktu**. Dashboard komuta kartı yine `/panel/e-ticaret`’e iniyordu. Üst bant adımları “Sipariş & Kargo / Kârını Gör” dilindeydi; lisans kapalıyken paket seçici derin bağlantısı zayıf kalıyordu.

### Ne yapıldı

| Dosya | Değişiklik |
|---|---|
| `components/commerce/os-cockpit.tsx` | `view.stores.length === 0` iken **Mağazanı Kur ve Satışa Başla** kartı (`data-zero-store-onboarding`): birincil CTA `/magazam/yeni` (“Yeni Mağaza Aç”), ikincil “İlk Ürünü Havuza Ekle” → `havuz` sekmesi + `#eticaret-urun-studio`. Günlük iş bandı: **Havuz & Ürün → Kanal Eşleme → Sipariş → Kargo & Kâr** (`data-daily-flow`, “Bugün ne yapacağım?”). Lisans kapalı / `lisans-kapisi`: **Paket seç ve aktifleştir →** + `data-license-plan-picker` (`activateHref` ile `?plan=` taşıyan paket seçici). |
| `components/commerce/product-card-studio.tsx` | `id="eticaret-urun-studio"` + `scroll-mt-24` — onboarding ikincil CTA hedefi. |
| `lib/dashboard/command-center.ts` | Sıfır mağaza kartı `href: "/magazam/yeni"`. |
| `lib/copy/sen-voice/dashboard.ts` | `commerceOpenCta: "Yeni Mağaza Aç"`. |
| `tests/dashboard/command-center.test.ts` | Boş mağaza beklentisi `/magazam/yeni` + yeni CTA. |
| `tests/commerce/os-cockpit.test.ts` | Lisans CTA metni güncellendi. |

Çift yüzey (panel operasyon ↔ `/magazam` CRUD) bilinçli bırakıldı; tek iş günü dili üst banda yazıldı.

---

## 2. Kurumsal ilk işveren rehberi ve kamu vitrin sadeleştirmesi (P0-3, P1-3)

### Ne kırılıyordu

Kota `missing` iken form kilitleniyor, “önce öde” soğukluğu kalıyordu. Kamu `/kurumsal` hem satış paketlerini hem tam `KurumsalOpsDeck` kokpitini basıyordu → bilişsel kalabalık.

### Ne yapıldı

| Dosya | Değişiklik |
|---|---|
| `components/kurumsal/screening-cockpit.tsx` | `quota.state === "missing"` iken kilitli form yerine **3 Adımlı Başlangıç Rehberi** (`data-kurumsal-missing-guide`): 1) Fatura Künyeni Tamamla → 2) İlan Paketini Etkinleştir → 3) İlk İlanını Yayınla ve YetkinCV Adaylarını Eşleştir. Fatura + PayTR satın alma bloğu üstte korunur. `exhausted` / `unsold` kilit metinleri aynı. |
| `app/(public)/kurumsal/page.tsx` | Tam OpsDeck kaldırıldı. Vitrin: değer önerisi + paket kartları + ön talep. Oturumlu kullanıcıya **İlan & Eleme Kokpitine Geç** / “Kokpitte paketi etkinleştir” → `/kurumsal/ilanlar`. Operasyon yalnız çalışma odasında. |

Sahiplik, kota kilidi (`pg_advisory_xact_lock`), fatura künyesi zorunluluğu ve IDOR test yüzeyi dokunulmadı.

---

## 3. Hibe ödeme anlatımı tek cümle (P1-1)

### Ne kırılıyordu

Kokpitte “Tezgâh Pro aktif. Tam dosya yine liste tutarıyla…” ile proje masasındaki “Taslak günlük hakla… cüzdandan düşer” çift dil üretiyordu.

### Ne yapıldı

| Dosya | Değişiklik |
|---|---|
| `components/hibe/os-cockpit.tsx` | Tek cümle (`data-hibe-payment-copy`): *“Ücretsiz ön taslak hazır; resmi formata uygun Tam Proje Dosyası tek seferlik paket tutarıyla açılır”* (+ canlı fiyat / Pro notu). |
| `components/hibe/project-desk.tsx` | Aynı tek cümle. PayTR butonu ve cüzdan yolu davranışı aynı; yalnız anlatım birleşti. |

NACE ön uyum uyarısı ve ücretsiz → ücretli dossier hattı değişmedi.

---

## 4. Doğrulama

| Kapı | Sonuç |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run verify:sen-axis` | exit 0 |
| `npm run verify:copy-tone` | exit 0 |
| `npx vitest run tests/commerce/ tests/sales/ tests/ui/` | exit 0 |

### Mühür hizası (tedavi sırasında yeşile çekilen sapmalar)

Tedavi UI’sı kuyruk/yayın dili taşımadı; üç seal test ürün gerçeğine hizalandı (sızıntı gevşetilmedi):

| Dosya | Not |
|---|---|
| `tests/commerce/k1-k6-closure.test.ts` | Kokpit “yayınlandı” demez; kuyruk cümlesi `daily-brief` + `economics-transfer`. |
| `tests/commerce/n1-n6-closure.test.ts` | TY/HB eşleme cümlesi güncel yüzey diline çekildi. |
| `tests/commerce/plan-license-gate.test.ts` | STARTER özellikleri `storePixels` / `storeCoupons` (katalog gerçeği). |

---

## 5. Kapsam dışı (tespit P2 / bilinçli bırakılan)

- Akademi oda açılışı, Sosyal/Freelancer donmuş odalar
- Kurumsal “Yakında” yol haritası kartları (`roadmap-cards.tsx`) — kokpitte kaldı
- Ajans modu boş portföy demo turu
- Pazaryeri transfer sonrası toast (P1-6) — bu turda uygulanmadı
