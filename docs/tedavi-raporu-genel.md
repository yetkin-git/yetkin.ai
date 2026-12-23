# TEDAVİ RAPORU — Genel (Faz 1)

**Kaynak:** `docs/tespit-raporu-genel.md`
**Tarih:** 2026-12-23
**Durum:** Tüm P0/P1/P2 maddeleri uygulandı; doğrulama kapıları yeşil.

---

## 1. Özet Tablo

| Madde | Durum | Değişen Dosyalar | Kısa Açıklama |
|---|---|---|---|
| P0-1 Misafir ödeme dönüşü | Tamam | `lib/tezgah/guest-checkout.ts`, `app/(public)/fiyatlandirma/page.tsx`, `components/tezgah/guest-return-signal.tsx` (yeni), `lib/kernel/payments/verified-purchase.ts`, `lib/kernel/payments/paytr/iframe-embed.ts`, `lib/kernel/security/edge-security-headers.ts`, `next.config.ts` | `merchantOkUrl`/`merchantFailUrl` ayrıldı, ikisine de `merchant_oid` eklendi. Başarı bandı artık `?odeme=` işaretine değil, sunucuda `merchant_oid` + `guestEmail` + `CLEARED` üçlüsüyle doğrulanan `loadVerifiedGuestPurchase`'a bağlı. `sonuc=fail` ayrı dürüst hata bandı basar. |
| P0-2 iFrame kapanış sözleşmesi | Tamam | `components/commerce/license-checkout.tsx`, `components/tezgah/upgrade-card.tsx`, `components/tezgah/guest-checkout-card.tsx`, `components/commerce/storefront-buy-button.tsx`, `components/tezgah/hosted-sites-panel.tsx`, `components/hibe/grant-dossier-buy.tsx`, `components/hibe/agency-desk.tsx` | 5 alıcıda `onReturn` artık `setIframeUrl(null)` + `router.refresh()`/durum metni basıyor; 2 hibe bileşenindeki ham `<iframe>` `PaytrCheckoutIframe`'e taşındı. |
| P0-3 `/cuzdan` başarısız dalı | Tamam | `app/(kernel)/cuzdan/page.tsx`, `components/kernel/cuzdan-return-signal.tsx` | `sonuc=fail` okunuyor; `merchant_oid` + fail kombinasyonunda doğrulama sorgusu atlanır, poll başlatılmaz, "ödeme tamamlanamadı" bandı basılır. |
| P1-7 `/cuzdan` poll süresi | Tamam | `components/kernel/cuzdan-return-signal.tsx` | `PENDING_POLL_MAX_MS`: `15_000` → `90_000` (wallet top-up formu ile aynı tavan). |
| P1-1 `verify:copy-tone` | Tamam | `components/commerce/os-cockpit.tsx`, `lib/copy/sen-voice/admin.ts`, `lib/copy/sen-voice/magazam.ts`, `lib/copy/sen-voice/public.ts`, `lib/yetkinhibe/program-fit.ts`, `lib/commerce/setup-service.ts`, `tests/copy/sen-axis-surface.test.ts`, `tests/e2e/faz1-nav.spec.ts`, `tests/ui/brand-mark-surface.test.ts` | 9 jargon/savunma ihlali + 2 uzun cümle uyarısı giderildi. Hero H1/description bilinçli yeniden yazıldı; eski metni sabitleyen 3 yüzey testi yeni metne eşitlendi. |
| P1-2 Kırmızı test fixture | Tamam | `tests/yetkinhibe-core/faz1-profile-archive.test.ts` | Sabit `2026-11-23` tarihleri `Date.now()`'a göreli kuruldu (açılış −3 gün, son tarih +200 gün, doğrulama −1 gün). Test zamandan bağımsız; 3/3 yeşil. |
| P2-1 308 yönlendirmeleri | Tamam | `next.config.ts` | `/pricing` → `/fiyatlandirma`, `/vize/portal` → `/vize` (`permanent: true`, apex mutlak hedef — dosyadaki mevcut konvansiyonla aynı). |
| P1-6 Repo hijyeni | Tamam | `.gitignore` (+ `nul` dosyası silindi) | Kök dizindeki 0 baytlık `nul` artefaktı silindi, `.gitignore`'a `nul` eklendi. `docs/` altındaki 15 silinmiş markdown dosyasına **dokunulmadı** (aşağıya bakınız). |
| P1-3 Junior CDN | Tamam | R2 bucket (kod dışı); `scripts/tmp-r2-*.ts` tek seferlik betikler çalıştırılıp silindi | `jr_06_mat-5` ve `jr_06_mat-14` kamu CDN yolundan silindi (imzalı `private/junior/` kopyaları zaten mevcuttu, doğrulandı). 4 boyut uyuşmazlığı + 6 önizleme 404 drift'i `--apply` ile onarıldı. |

---

## 2. Ödeme Dönüş Akışı — P0-1 Mimari Kararı

### Karar: dönüş `/fiyatlandirma`'da kalır, `/kasa/donus`'a yönlendirilmez

**Gerekçe:**

- `/kasa/donus` doğrulaması `loadVerifiedPurchase({ userId, merchantOid })` üzerinden çalışır ve `userId`'yi **oturumdan** alır (`isSupabaseUserId` + `order.userId === session.id` IDOR kilidi). Misafirin oturumu yoktur; oraya yönlendirseydik sayfa sonsuza dek "pending" gösterirdi — doğrulama teknik olarak imkânsızdı.
- `/fiyatlandirma` zaten misafir checkout'unun yaşadığı sayfa; kullanıcı ödeme sonrası doğal olarak oraya döner. Aktivasyon bağlantısı e-postayla gittiği için sayfanın tek görevi dürüst durum basmak.
- Misafir emirlerinde `userId: null` + `guestEmail` yazılır ve webhook sonrası `CLEARED` + `awaitingClaim: true` durumuna geçer (`clearing.ts`). Bağ olarak `merchant_oid` (24+ bit rastgele önek, tahmin edilemez) + `guestEmail` + `CLEARED` üçlüsü kullanıldı; `loadVerifiedGuestPurchase` bu üçlüden başkasını kabul etmez.

### Akış

```
PayTR iFrame
  ├─ ok  → /fiyatlandirma?odeme=misafir-ok&sonuc=ok&merchant_oid=…
  └─ fail→ /fiyatlandirma?odeme=misafir-fail&sonuc=fail&merchant_oid=…

Sunucu (fiyatlandirma/page.tsx):
  sonuc=fail            → dürüst hata bandı (data-pricing-guest-fail), poll yok
  merchant_oid + CLEARED→ "Ödemen alındı!" bandı (data-pricing-guest-ok)
  merchant_oid + diğer  → pending bandı + GuestCheckoutReturnSignal (90 sn poll → router.refresh)

GuestCheckoutReturnSignal (istemci):
  emitPaytrIframeReturnIfEmbedded(state !== "failed")
  → üst pencere PaytrCheckoutIframe.onReturn → setIframeUrl(null) + sonuç metni
```

### Güvenlik notları

- `?odeme=misafir-ok` artık **hiçbir yerde tek başına kanıt değil**; eski spoofable bant kaldırıldı.
- `PAYTR_RETURN_PATHS`'e `/fiyatlandirma` eklendi; buna bağlı olarak `isPaytrReturnBridgePath` (`frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN`) ve `next.config.ts` header dışlama regex'i + açık `/fiyatlandirma` header girdisi güncellendi — sayfa PayTR iFrame'i içinde açılabilir.
- Misafir doğrulaması fail-safe: emir yoksa / `userId !== null` ise / `guestEmail` yoksa / `status !== CLEARED` ise `null` döner; sahte satır basılmaz.

---

## 3. Doğrulama Çıktıları

| Komut | Sonuç |
|---|---|
| `npm run lint` | exit 0 — temiz |
| `npx tsc --noEmit` | exit 0 — temiz |
| `npm run verify:copy-tone` | `OK — 595 dosya, 0 hata, 0 uzun cümle uyarısı` |
| `npx vitest run tests/yetkinhibe-core/faz1-profile-archive.test.ts` | 3/3 test geçti |
| `npm run verify:sen-axis` | `OK — 1057 dosya` tarandı |
| `npm run verify:boundaries` | `OK` — tüm mühürler yerinde |
| `npm run verify:paytr-reconciliation-seals` | 4 dosya / 55 test geçti (ödeme mührü regresyonu yok) |
| `npm run verify:junior-audio-cdn-full` | `OK — 11 ön izleme manifest boyutuyla CDN'de; kilitli dersler kamu yolunda kapalı` |
| `npm run build` | exit 0 — `prisma generate` + tüm `verify:prebuild` kapıları + `next build` başarılı |

---

## 4. Kullanıcıya / Altyapıya Kalan Aksiyonlar

1. **Vercel env (kullanıcı girecek):** `TRUSTED_PROXY_HOPS=2` ve Redis/KV bilgileri — kodda hardcode edilmedi, panelden girilmeli.
2. **`docs/` silinmiş dosyalar:** Git status'te 15 markdown dosyası silinmiş görünüyor (`01_*`–`07_*` tespit/tedavi raporları + `Analiz_22.12.2026.md`). Tedavi talimatı gereği **dokunulmadı**; commit öncesi bu silmelerin bilinçli mi (eski raporlar arşivlendi/temizlendi) yoksa kazara mı olduğuna karar verilmeli.
3. **Junior CDN:** İşlem tamamlandı; ek operasyonel aksiyon gerekmiyor. (Tek seferlik `tmp-r2-*` betikleri çalıştırılıp silindi; gerekirse `npm run ops:sync-media-r2 -- --apply` ile tekrar doğrulanabilir.)
4. **Commit:** Değişiklikler henüz commit'lenmedi; istersen ayrı bir commit olarak paketleyebilirim.
