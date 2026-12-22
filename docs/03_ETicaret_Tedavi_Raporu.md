# E-Ticaret / Yetkin Commerce — Detay Tedavi Raporu #2

**Referans:** `docs/03_ETicaret_Tespit_Raporu.md`
**Kapsam:** Yalnız rapordaki 4 madde. PayTR webhook imza/idempotency ve `credential-seal.ts` katmanlarına dokunulmadı. Terk edilen ödeme e-postası ve `TRIALING` "ilk 3 adım" checklist'i bu fazda yapılmadı.

---

## 1. Tedavi Özeti

### Madde 1 — [Kritik/Güven] Ödenmemiş `NEW` Vitrin Siparişleri — **UYGULANDI**

| | |
|---|---|
| **Durum** | Çözüldü (rozet + bayat işareti + toplama listesi dışı + erken PREPARED kapısı) |
| **Değiştirilen dosyalar** | `lib/commerce/fulfillment-rules.ts`, `lib/commerce/fulfillment-service.ts`, `components/commerce/fulfillment-desk.tsx`, `lib/commerce/os-load.ts` |
| **Çözüm** | `isUnpaidStorefrontOrder` / `isStaleUnpaidStorefrontOrder` yardımcıları eklendi (`OWN_STORE` + `NEW` = ödeme bekleniyor; 48 saat `STOREFRONT_PAYMENT_PENDING_TTL_MS`). `listFulfillmentOrders` her siparişe `paymentPending`/`paymentStale` alanı döner; fulfillment masası "Ödeme bekleniyor" (48s+ için "· 48 saati geçti, ödenmezse iptal edilebilir") rozeti basar. Ödenmemiş siparişler `pickList`'e girmez. Webhook `NEW→PREPARED` akışı korunur; buna karşılık satıcının ödenmemiş siparişi el ile PREPARED yapması (tekil PATCH ve toplu etiket) 422 ile kapatıldı — aksi hâlde webhook replay stok düşümünü atlıyordu. OS kokpit gelen kutusunda da "Ödeme bekleniyor / 48s+" notu görünür. |

### Madde 2 — [Yüksek/Tutarlılık] `magazam/[storeId]/kanallar` 4 Kanal Senkronu — **UYGULANDI**

| | |
|---|---|
| **Durum** | Çözüldü (yönlendirme kartları) |
| **Değiştirilen dosyalar** | `app/(kernel)/magazam/[storeId]/kanallar/page.tsx`, `lib/copy/sen-voice/magazam.ts` |
| **Çözüm** | Mevcut OS köprü şeridinin altına "Amazon TR ve N11" bölümü eklendi: iki ayrı kart (Amazon TR / N11), her biri "bağlantı Operasyon OS kanallar sekmesinde yönetilir" açıklaması ve `/panel/e-ticaret?sekme=kanallar&magaza=<id>` bağlantısı (`commerceOsHref` + `cockpitHref`). `/e-ticaret` vitrinindeki 4 kanal vaadiyle panel gerçeği artık çelişmiyor. |

### Madde 3 — [Yüksek/Operasyon] Pazaryeri `FAILED` Görünürlüğü — **UYGULANDI**

| | |
|---|---|
| **Durum** | Çözüldü (salt-okunur, iki yüzey) |
| **Değiştirilen dosyalar** | `lib/commerce/daily-brief.ts`, `lib/commerce/os-load.ts`, `lib/commerce/os-types.ts`, `components/commerce/os-cockpit.tsx`, `lib/kernel/notice/kinds.ts`, `lib/kernel/notice/mail.ts`, `tests/commerce/os-load-variants.test.ts`, `tests/commerce/faz3-aksiyon-motorlari.test.ts` (mock güncellemesi) |
| **Çözüm** | **Günlük brif:** `scanStoreSkus` `commerceChannelListing` `FAILED` sayar → `BriefPayload.syncFailedListings`; özet cümlesine "X ilan senkron hatasında." satırı; `CommerceDailyBriefNoticeBody.syncFailedCount` (opsiyonel, geriye uyumlu) ve e-posta gövdesine "Senkron hatası: X ilan" satırı. **OS kokpit:** `OsChannelView.failedListings` alanı; `loadOsCockpit` `groupBy(channel)` ile FAILED sayar; kanal kartında "X ilan senkron hatasında" rozeti (`data-sync-failed-badge`). Sync/retry mimarisine yazma yok. |

### Madde 4 — [Orta/Ödeme Hijyeni] iyzico Sabit Kimlik/Şehir — **UYGULANDI**

| | |
|---|---|
| **Durum** | Çözüldü |
| **Değiştirilen dosyalar** | `lib/commerce/storefront-pos/checkout.ts`, `components/commerce/storefront-buy-button.tsx` |
| **Çözüm** | Checkout gövdesine opsiyonel `city` (≤80 krk) ve `identityNumber` (10-11 hane, boşluksuz) alanları eklendi; format ihlali 422. iyzico checkout formu bu alanları zorunlu tuttuğu için `pos.provider === "IYZICO"` iken eksikse sipariş kaydı açılmadan 422 ("iyzico ödemesi için teslimat şehri ve kimlik numarası (TCKN/VKN) gerekli."). `identityNumber: "11111111111"` ve `city: "Istanbul"` sabitleri kaldırıldı; buyer + shipping + billing adreslerinin `city` alanı gerçek `buyerCity`'den besleniyor. Vitrin formuna "Şehir" ve "Kimlik no (TCKN/VKN)" inputları eklendi (iyzico için zorunlu notuyla). PayTR akışı etkilenmez. |

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | ✅ Temiz (0 hata) |
| `npm run lint` | ✅ Temiz (0 hata; ilk turda JSX apostrof lint'i yakalanıp düzeltildi) |
| `npx vitest run tests/commerce` | ✅ 51 dosya / 399 test geçti |
| `npm run verify:api-auth -- --check` | ✅ OK — 225 route |

---

## 3. Bilerek Sonraki Faza Bırakılanlar

- **Terk edilen ödeme/deneme hatırlatma e-postası** — PayTR iframe'i kapatan veya lisans adımında bırakan kullanıcıya kurtarma akışı (Inngest cron + `emitCitizenNotice` kalıbı hazır).
- **`TRIALING` "ilk 3 adım" onboarding checklist'i** — ürün ekle → kanal bağla → ilk sipariş yönlendirmesi.
- **429-aware backoff** — pazaryeri istemcilerinde (`trendyol/hepsiburada/n11/amazon-client.ts`) rate-limit'e duyarlı yeniden deneme; FAILED birikiminin kök nedeni, bu fazda yalnız görünürlük eklendi.
- **`NEW` siparişlerinin otomatik `EXPIRED`'a çekilmesi** — bu fazda rozet + 48s işareti + manuel iptal yolu seçildi; zamanlayıcıyla toplu kapanış ertelendi (webhook `NEW→PREPARED` ile yarış durumunu doğurmamak için).
