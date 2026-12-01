# Tedavi Raporu: P0 ve Kritik P1 Bulgularının Düzeltilmesi

- **Tarih:** 1 Aralık 2026
- **Kaynak:** `docs/TESPIT_RAPORU.md`
- **Kapsam:** P0-01 … P0-04; P1-01 … P1-09; P1-10 (kısmen); P2-06, P2-20, P2-21. Ek olarak: yayın kapısı (ANAYASA A4) ve dört kullanıcı kararının uygulanması (§5).
- **Kapsam dışı:** P1-11, P1-12 ve diğer P2 maddeleri (bu turda istenmedi)
- **Durum:** Kod, testler ve doğrulama tamamlandı. §6.1 yasal metin ve §7 yenileme onay kanıtı kod kilitleri §9 ile kapandı. Dağıtımdan önce §6.0 (bakiyeli hesap kapatma) ve §6.3 (baraj altı yayınların geçişi) hukuk ve ürün kararıyla kapatılmalı. §9 migrasyonu uygulama sürümünden önce uygulanmalıdır.

## 1. Durum özeti

| Bulgu | Durum | Özet |
|---|---|---|
| P0-01 Kasa dönüşü | Tamam | GA4 `purchase` yalnız sunucuda doğrulanmış ödemede basılır; sahte `kasa-<masa>` kimliği kaldırıldı |
| P0-02 Kanıt şeridi | Tamam | Sayaçlar kamu görünürlük kuralıyla aynı (ücretli yayın **ve** puan ≥ 70); uzman = farklı kullanıcı; eşik altı gizli; 600 sn önbellek |
| P0-03 Otomatik yenileme | Tamam (kod) | Ayrı, işaretsiz onay; sürüm 2026-12-01; sunucu zorunluluğu tamam. Onay ve zaman damgası sipariş ile abonelik satırına yazılır (§9.2). Eski satırlar geriye dönük true sayılmaz |
| P0-04 Cüzdan ve iade | Kısmen | Kart iadesi vaadi kaldırıldı; self-servis kart iadesi rotası duraklatıldı (§5.10). **Bakiyeli hesap kapatma bu duraklatmadan etkileniyor; karar verildi: duraklatma korunur, kapatma mesajı dürüstleştirildi (§6.0).** Yasal metin duraklatmayla hizalandı (§9.1). Hukuk kararı (§6.0) açık |
| P1-01 TTFB | Tamam | `createContentCache` ile 600 sn; `unstable_cache` kullanılmadı (§5.2) |
| P1-02 Lint ve link | Tamam | `rehber` `<a>` → `<Link>`; `global-error` içindeki `<a>` gerekçesi belgelendi |
| P1-03 Junior SEO | Tamam (teknik) | Ölü sitemap politikası kaldırıldı; `/junior` disallow ve noindex korundu; indexleme kararı iş kararı (§6.9) |
| P1-04 Mobil alt bilgi | Tamam | Alt bilgi akış düzeninde; bağlantılar en az 44 px; `pb-32` kaldırıldı |
| P1-05 Durum etiketleri | Tamam | "Oturum yok" ve "örnek düzen" kaldırıldı |
| P1-06 Güven metni | Tamam | Yazım düzeltildi; yenileme belirteci cümlesi eklendi (karar: `add`, §5.9) |
| P1-07 "Mühürle" CTA | Tamam | "YetkinCV ile Doğrula →" |
| P1-08 Ana sayfa mesajı | Tamam | Başlık ve açıklama KOBİ ve e-ticaret kitlesine yöneldi |
| P1-09 Hesap varlığı | Tamam | 409 metinleri hesap varlığını söylemiyor |
| P1-10 RLS | Kısmen | Statik sicil OK. Canlı doğrulama (`--live`) staging'de henüz çalıştırılmadı (§6.6) |
| P2-06 Meta açıklama | Tamam | 165 → 137 karakter |
| P2-20 Vitrin başlığı | Tamam | "Yedi iş aracı, bugün kullanıma hazır" |
| P2-21 "desi" | Tamam | "Ölçek, tolerans ve ölçü notları." |
| Yayın kapısı (ANAYASA A4) | Tamam, geçiş açık | Yayın satın alımı ve kamu görünürlüğü puan ≥ 70 ister. TESPIT'te ayrı bir kimlik yok; P0-02'nin ek kararıdır (§2). Baraj altı açık yayınlar için geçiş kararı açık (§6.3) |

## 2. Değişiklikler (dosya bazında, önce → sonra)

### P0-01 Kasa dönüşü (doğrulanmamış GA4 purchase)

- `app/(public)/kasa/donus/page.tsx` (yeniden yazıldı)
  - Önce: `ok = outcome !== "fail"` (`:19-21`); `sonuc` yoksa başarı yolu seçiliyordu. `KasaReturnPanel`'e `merchantOid` geçilmiyordu.
  - Sonra: durum `failed | verified | pending`. `verified` yalnız oturum sahibinin kapanmış (PAID/CLEARED) bir emriyle eşleşince oluşur (`loadVerifiedPurchase`, kullanıcı kapsamlı). Başlık doğrulanmışta "Ödeme", beklemede "Ödemen işleniyor". `noindex` korundu.
- `components/kernel/kasa-return-panel.tsx` (yeniden yazıldı)
  - Önce: `transactionId = merchantOid?.trim() || "kasa-<masa>"` (`:136-141`); her dönüşte `trackPurchase` çağrılıyordu.
  - Sonra: `trackPurchase` yalnız `verified` ve `purchase` dolu iken çağrılır; `transactionId` gerçek `merchant_oid`; tekilleştirme `markPurchaseEmitted` ile (sessionStorage anahtarı `yetkin:ga4:purchase-emitted:<oid>`); yönlendirme her durumda kurulur.
  - Gömülü akış: `emitPaytrIframeReturnIfEmbedded(state !== "failed")`. `ok=true` yalnız "başarısız değil" anlamına gelir; bileşendeki yorum bu duruma göre düzeltildi.
- `lib/kernel/payments/wallet-checkout-passport.ts`: `buildPaytrDronCheckoutReturnUrl(origin, outcome, courseSlug?, merchantOid?)`. `merchant_oid` yalnız `ok` dönüşünde ve `^[A-Za-z0-9_-]{6,64}$` biçimindeyse eklenir.
- `app/api/(kernel)/wallet/top-up/route.ts`: dron (native) dönüşüne `merchantOid` iletilir (`buildPaytrDronCheckoutReturnUrl(origin, "ok", courseSlug, merchantOid)`).

### P0-02 Ana sayfa kanıt şeridi

- `lib/career/cv-store.ts`: `PUBLIC_SEAL_VISIBLE_WHERE` dışa aktarıldı; kamu görünürlüğünün tek kaynağı. Bu turda baraj kuralı eklendi (bkz. "Yayın kapısı" bölümü).
- `lib/pricing/home-social-proof.ts`
  - Önce: "doğrulanmış rozet" = tüm mühürler; "kamu kartı" = `certificateHash != ""` (neredeyse tüm satırlar); `verifiedExperts: verifiedSeals` (`:126`), yani mühür sayısı "uzman" diye gösteriliyordu. Önbellek yoktu; her istekte üç sayım yapılıyordu.
  - Sonra: rozet = `score >= YETKINCV_PASS_SCORE` (70) (`PASSING_SEAL_WHERE`); kart = `PUBLIC_CARD_WHERE` (görünürlük kuralı + baraj); uzman = `distinct: ["userId"]` (aynı kural). Satır eşiği `HOME_PROOF_MIN_COUNT = 10`; uzman eşiği `max(TALENT_DIRECTORY_K_MIN = 5, 10)`. `createContentCache` ile `HOME_PROOF_CACHE_TTL_SECONDS = 600`. DB hatasında sonuç önbelleğe yazılmaz ve şerit gizlenir.
- `components/public/home-social-proof-strip.tsx`: başlık "Platformda sayılan kanıtlar"; eşik ve yenileme süresini belirten not.
- `app/(public)/page.tsx` aynı zinciri kullanır: `loadHomeSocialProof` → `buildHomeProofLines` → `HomeSocialProofStrip`.

### P0-03 Otomatik yenileme onayı ve sürüm

- `lib/kernel/legal/checkout-consent.ts`
  - Önce: sürüm `2026-09-08`; kanıt yalnız iki onay alanı taşıyordu; yenileme onayı yoktu.
  - Sonra: `CHECKOUT_LEGAL_CONSENT_VERSION = "2026-12-01"`; `CHECKOUT_LEGAL_CONSENT_VERSION_HISTORY = ["2026-09-08", "2026-12-01"]`; `checkoutAutoRenewalConsentSchema` (`autoRenewalAccepted: z.literal(true)`); `CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD`; `isKnownCheckoutConsentVersion`.
- `lib/commerce/subscription-checkout.ts` (`:331`): `parseCommerceSubscriptionConsent` yenileme onayını `checkoutAutoRenewalConsentSchema.safeParse` ile doğrular.
- `app/api/commerce/stores/[storeId]/subscription/route.ts`: eksik onayda 422 `CHECKOUT_AUTO_RENEWAL_CONSENT_REQUIRED`.
- `components/legal/checkout-consent-fields.tsx` (`:71`): isteğe bağlı `autoRenewal` alanı; işaretsiz üçüncü kutu (`data-checkout-auto-renewal`); tutar, periyot ve tek tıkla iptal metni.
- `lib/copy/legal-launch.ts`: `LEGAL_CHECKOUT_CONSENT_COPY.autoRenewalLabel(tutar, periyot)`.
- `components/commerce/license-checkout.tsx` (`:122`)
  - Önce: ödeme yalnız iki kutuya bağlıydı.
  - Sonra: `autoRenewalAccepted` (paket değişince sıfırlanır). Ödeme için canlı yenileme tutarı ve onay birlikte zorunlu; istek `CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD` gönderir.
  - Düzeltme: önceki "tutar yoksa onay istenmez" istisnası kaldırıldı; istemci kuralı sunucu kuralıyla eşitlendi.
- `components/tezgah/guest-checkout-card.tsx`: ipucu metni güncellendi; Tezgâh Pro'ya yenileme kutusu eklenmedi (bkz. §5.1).
- `lib/kernel/auth/signup-metadata.ts`: `SIGNUP_LEGAL_CONSENT_VERSION`, `CHECKOUT_LEGAL_CONSENT_VERSION` ile aynı oldu; yeni e-posta kayıtları 2026-12-01 damgalanır (bkz. §6.8).
- `lib/academy/paytr-license-bridge.ts` (`consentFromOrder`): rıza, siparişin kendi sürümüyle (`isKnownCheckoutConsentVersion`) okunur ve `distanceContractAccepted` ile `digitalImmediatePerformanceAccepted` alanları şarttır. Sürüm yükseltmesinden önce açılmış ve sonra tahsil edilmiş siparişler lisanssız kalmaz.
- `lib/academy/engine.ts`: yalnız tip değişikliği; satın alma komutunun rıza tipi `CheckoutLegalConsent` yerine `CheckoutConsentEvidence`.
- `apps/rail-is/src/screens/WalletTopUpScreen.tsx`: `DRON_CHECKOUT_CONSENT_VERSION = "2026-12-01"`.
- Yorum satırları: `lib/copy/junior-guardian-notice.ts` ve `lib/junior/guardian-notice.ts` yalnız "6502 kasa sürümü `2026-12-01`" yorumunu taşır; metin gövdesi değişmedi.
- Üretilen artefaktlar (sıralı üretildi: önce `generate:openapi-v1`, sonra `generate:v1-client`): `lib/kernel/http/openapi-v1.json`, `packages/kernel/src/generated/v1.ts`, `apps/rail-is/src/generated/v1.ts`.
- `supabase/migrations/20261201100000_google_oauth_signup_consent_version.sql` (yeni, henüz izlenmiyor): Google kayıt tetikleyicisi `consent_version` değerini 2026-12-01 yapar. Uygulanmış `20261114043000_google_oauth_signup_consent.sql` değiştirilmedi. Henüz hiçbir veritabanına uygulanmadı.

### P0-04 Cüzdan dili ve kart iadesi

- `lib/copy/sen-voice/cuzdan.ts`
  - Önce: "Kullanılmayan bakiye, yüklendiği karta iade edilir." (`:26-27`); "Cüzdan bakiyesi Tezgâh üretim kredileri…" biçiminde kart iadesini çağrıştıran açıklama.
  - Sonra: `refundBody`: "Cüzdan bakiyesi platform içi dijital üretim kredisidir; nakde çevrilmez ve banka hesabına aktarılmaz. Kullanılmayan bakiye için kart iadesi yalnızca hesap kapatma sürecinde değerlendirilir."; `description`: "Cüzdan bakiyen platform içi dijital üretim kredisidir (ön ödemeli kullanım hakkı)…"; `kasaReturnPending: "Ödemen işleniyor"`.
  - Hesap kapatma akışının iade metinleri (`refundConfirm*`, `refundDone` vb.) korunmuştur; o akışın iade davranışı §6.1'de açık karardır.
- `app/(kernel)/cuzdan/page.tsx`: "Bakiyemi İade Et" düğmesi (`WalletRefundButton`) kaldırıldı; iade kartı yalnız `refundBody` gösterir; defter okunamadığında boş defter yerine dürüst durum gösterilir.
- `lib/copy/sen-voice/dashboard.ts`: `walletStrip.body`, `cuzdan.description` ile aynı metne çekildi.
- `lib/kernel/payments/prisma-wallet-card-refund.ts`: kart iadesi sorgusunun lisans dışlama listesine `AND purpose NOT LIKE 'commerce-license:%'` satırı eklendi.
  - Önce: liste yalnızca `commerce-license:monthly` tam eşleşmesini içeriyordu; starter, growth ve scale planları bu koşulla kart iadesi kapsamında kalıyordu.
  - Sonra: TS tarafındaki `isActivatedProductRefundBlocked` politikası SQL'e taşındı.
  - Karar: `keep` (kullanıcı kararı, §5.11). Filtre, iade rotası yeniden açıldığında etkili olur.
- `lib/kernel/payments/wallet-card-refund-pause.ts` (yeni): `isWalletCardRefundPaused()` sabit `true` döner. Kullanıcı kararı: `pause` (§5.10).
- `app/api/(kernel)/wallet/refund/route.ts`
  - Önce: oturum doğrulamasından sonra doğrudan rate limit, idempotency kaydı ve `refundUnusedWalletBalanceForUser` çağrılıyordu.
  - Sonra: `requireSession`'dan sonra duraklatma kontrolü. Açıksa `wallet.refund.paused` olayı loglanır ve 503 döner: "Kart iadesi geçici olarak durduruldu. Bakiyen olduğu gibi kalır; destek için bize yazabilirsin." Rate limit, idempotency kaydı ve iade servisi çağrılmaz. Oturumsuz istek, duraklatma kontrolünden önce oturum kontrolünde reddedilir.
  - **Etki (uygulama sırasında tespit edildi):** Hesap kapatma paneli (`components/kernel/account-close-panel.tsx`, `/profil` ve `/pasaport`) bakiye > 0 iken iade adımını bu rotadan yapar. Sunucu kapatma kapısı (`lib/kernel/identity/close-account-gate.ts`, `assertAccountCloseable`) bakiye > 0 iken kapatmayı reddeder. Duraklatma sonrasında bakiyeli hesap kapatılamaz.
  - **Karar ve uygulama (§6.0, `keep_pause_honest_copy`):** `close-account-gate.ts` içine `ACCOUNT_CLOSE_BALANCE_PAUSED_BLOCK` eklendi; `assertAccountCloseable` duraklatma açıkken bu metni döndürür: "Cüzdanda kullanılmamış bakiye var ve kart iadesi geçici olarak durduruldu. Bakiyen olduğu gibi kalır; hesabını bu süre içinde kapatamazsın. Destek için bize yazabilirsin." Önceki metin (önce: "… /cuzdan üzerinde Bakiyemi İade Et adımını tamamla") bu tarihten beri bayattı: P0-04'te Cüzdan'daki düğme kaldırılmıştı; iade adımı profil/pasaport kapatma panelinde. Duraklatma kalkınca önceki metin otomatik olarak geri gelir (koşullu seçim).

### Yayın kapısı (ANAYASA A4, karar `gate_now`)

Kural: ücretli yayın **ve** baraj üstü puan. Baraj altı mühür, yayın satın alınmış olsa bile kamuya açılmaz (A4: başarı kanıtı satılamaz ve baraj altında kamuya sunulamaz). TESPIT'in P0-02 önerisi yalnız `sealedPublication` filtresini istiyordu; bu karar onun ötesine geçer.

- `lib/career/yetkincv.ts`: `isPublicSealVisible(seal)` = `sealedPublication && score >= YETKINCV_PASS_SCORE`. Tek kural; diğer tüm yüzeyler bunu kullanır.
- `lib/career/cv-store.ts`
  - `PUBLIC_SEAL_VISIBLE_WHERE` içine `score: { gte: YETKINCV_PASS_SCORE }` eklendi (önce: `sealedPublication: true, certificateHash: { not: "" }`).
  - `loadContactOptInForSealHash`: önce yalnız `sealedPublication` kontrol edilirdi; şimdi `isPublicSealVisible` ile kontrol edilir.
- `lib/career/talent-directory-load.ts`: önce `where: { sealedPublication: true }`; şimdi `where: { sealedPublication: true, score: { gte: YETKINCV_PASS_SCORE } }`.
- `app/api/career/contact/route.ts`: `select`'e `score` eklendi; önce `!seal.sealedPublication`, şimdi `!isPublicSealVisible(seal)`. Yanıt biçimi değişmedi.
- `lib/career/yetkincv-store.ts` (`loadPublicYetkinCvByHash`): önce `published: row.sealedPublication`; şimdi `published: isPublicSealVisible(row)`. Sahip ve hash görünümü aynı kuralı kullanır.
- `lib/career/yetkincv-publication.ts`
  - `YetkinCvPublicationState` alanı `passing` eklendi (`score >= 70`); `published` = `isPublicSealVisible`.
  - `loadYetkinCvPublicationByHash` baraj kuralını uygular.
  - `fulfillYetkinCvPublication` sırası: mühür yoksa `no_seal`; aynı `merchantOid` zaten yayındaysa `already_published` (idempotent); baraj altıysa `below_pass` ve `career.publication.below_pass` uyarı logu. Baraj kontrolünün idempotent kontrolden sonra gelmesi, webhook yeniden gönderiminin yanlış alarm üretmesini önler.
- `app/api/career/yetkincv/purchase/route.ts`: `placeSingleCatalogPurchase` çağrısından önce `!publication.passing` → 422 "Kamuya açık kart için puanın en az 70 olmalı. Puan satın alınmaz; test sonucundan doğar." (mesajdaki sayı `YETKINCV_PASS_SCORE`'dan üretilir).
- `app/(public)/vize/[id]/page.tsx`: önce özet kartın altında her zaman satın alma CTA'sı; şimdi puan ≥ 70 ise CTA, değilse aynı kural metni. Baraj altında kullanıcıya boş bir düğme gösterilmez.
- Değişmeyenler (bilinçli): `lib/pricing/home-social-proof.ts` zaten `PASSING_SEAL_WHERE` kullanıyordu. `app/api/(kernel)/payments/license-gap-runtime.ts` (operasyon sorgusu) ve `/api/career/verify/[hash]` değişmedi (§6.3, §6.12).

### P1-01 Ana sayfa TTFB

- `lib/pricing/home-social-proof.ts` (P0-02 ile birlikte): önce her istekte üç sorgu; sonra 600 sn önbellek.
- `unstable_cache` ve `use cache` kullanılmadı (bkz. §5.2).

### P1-02 Lint ve link

- `app/(public)/rehber/page.tsx`: `import Link from "next/link"`; `<a href="/legal/mesafeli-satis">` → `<Link href="/legal/mesafeli-satis">`.
- `app/global-error.tsx`: ana sayfa `<a href="/">` bağlantısı bilinçli bırakıldı; `eslint-disable-next-line @next/next/no-html-link-for-pages` yanında gerekçe yorumu yazıldı.

### P1-03 Junior SEO

- `lib/copy/seo.ts` `sitemapRoutePolicy`: `/junior` 0.9 bandından çıkarıldı; ölü `/junior/ders/` 0.7 politikası kaldırıldı.
- `ROBOTS_DISALLOW_PATHS` (`lib/copy/seo.ts:323`) ve layout `noindex` değişmedi.

### P1-04 Mobil alt bilgi

- `components/legal/legal-site-footer.tsx`
  - Önce: `fixed inset-x-0 bottom-0 z-40` (`:18`); bağlantılar `text-[11px] px-2 py-1` (`:13`).
  - Sonra: akış düzeni (`mt-12 border-t`); bağlantılar `min-h-[44px] text-sm`.
- `app/(public)/layout.tsx`: `pb-32` kaldırıldı; içerik `<div>{children}</div>` içinde.

### P1-05 Durum etiketleri

- `lib/copy/sen-voice/cuzdan.ts`
  - Önce: `balanceGuestValue: "Oturum yok"` (`:9`); oturum açıkken de gösteriliyordu. "Liste henüz yüklenemedi — örnek düzen" (`:52`).
  - Sonra: `balanceGuestValue: "Bakiyen şu an yüklenemedi, lütfen sayfayı yenile"`; `unboundBadge: "Hareket listesi yüklenemedi"`; `unboundBody` eklendi; "örnek düzen" kaldırıldı.

### P1-06 Güven metni

- `lib/copy/sen-voice/public.ts` (`home.trust`)
  - Önce: "Kart bilgin bizde tutulmaz."; "her belge bağla doğrulanır"; üç öğe.
  - Sonra: "Kart numaran bizde saklanmaz; ödemeler PayTR güvencesiyle işlenir."; "her belge bağlantıyla doğrulanır"; dört öğe. Yeni dördüncü öğe: **"Yenileme için ödeme sağlayıcısı belirteci saklanır."** (karar: `add`, §5.9).
  - Gerçeklik kontrolü: `prisma/schema/commerce.prisma` `commerce_subscriptions` tablosunda `paytrUtoken` / `paytrCtoken` (`paytr_utoken`, `paytr_ctoken`) alanları var; `lib/commerce/paytr-stored-card.ts` bu belirteçlerle çekim yapar. Saklanan şey kart numarası değildir; iki cümle çelişmez.

### P1-07 Ürün sözlüğü

- `lib/tezgah/catalog.ts:876`: önce `"Bu Yetkinliği YetkinCV ile Mühürle →"`; sonra `"YetkinCV ile Doğrula →"`.

### P1-08 Ana sayfa mesajı (ayrıca P2-06, P2-20)

- `lib/copy/sen-voice/public.ts`
  - `home.title` (`:42`): önce "İşini Hızlandıran Akıllı İş Araçları"; sonra "KOBİ ve e-ticaret için akıllı iş araçları".
  - `home.description` (`:44`): önce "Teklif ve ürün metnini dakikalar içinde hazırla, pazaryeri stoklarını tek panelden yönet, hibe fırsatlarını gör ve yetkinliğini belgele."; sonra "KOBİ'ler ve e-ticaret satıcıları için: teklif ve ürün metnini dakikalar içinde hazırla, pazaryeri stoklarını tek panelden yönet, hibe fırsatlarını gör."
  - `benchTitle` (`:65`, P2-20): önce "Yedi araç, bugün teslim"; sonra "Yedi iş aracı, bugün kullanıma hazır".
- `lib/copy/seo.ts` `PAGE_SEO.home.description` (`:96-97`, P2-06): önce 165 karakter; sonra 137 karakter. TESPIT'in önerdiği 129 karakter yerine brief'in en fazla 150 karakter sınırı uygulandı.

### P1-09 Hesap varlığı

- `app/api/(kernel)/auth/claim-order/route.ts` (satır 141): önce "Bu e-posta zaten kayıtlı…" (409); sonra "Bu e-posta adresiyle misafir işlemine devam edilemiyor. Mevcut hesabınla giriş yapabilir veya farklı bir e-posta kullanabilirsin."
- `lib/tezgah/guest-checkout.ts` (`GUEST_EMAIL_REGISTERED`, 409): aynı genel metne çevrildi. Gerekçe: hesap numaralandırmayı önlemek (P1-09).
- `components/tezgah/guest-checkout-card.tsx`: ipucu metni genel hâle getirildi.

### P2-21 "desi"

- `lib/tezgah/catalog.ts:588`: önce "Ölçek, tolerans, desi."; sonra "Ölçek, tolerans ve ölçü notları."

### P1-10 RLS (kısmen)

- `npm run verify:rls-status` (statik) OK. Canlı kontrol bu turda çalıştırılmadı (bkz. §6.6).

## 3. Test güncellemeleri

İlk tam koşuda 10 dosyada 11 test başarısızdı. Her biri ilgili kaynak değişikliğine uygun beklenti güncellemesi veya test hijyeni düzeltmesiyle giderildi.

| Test dosyası | Güncellenen beklenti | Neden |
|---|---|---|
| `tests/kernel/legal-launch-surface.test.ts` | `CHECKOUT_LEGAL_CONSENT_VERSION = "2026-12-01"`; `LEGAL_UPDATED_LABEL = "Yürürlük: 1 Aralık 2026"` | Sürüm yükseltmesi (P0-03) |
| 〃 | Footer `bottom-0` içermez, `mt-12 border-t` içerir; public layout `pb-3[02]` içermez | P1-04 |
| `tests/kernel/google-oauth.test.ts` | Migrasyon yolu `20261201100000_google_oauth_signup_consent_version.sql` | P0-03 tetikleyicisi |
| `tests/tezgah/faz3-gelir.test.ts` | "Mevcut hesabınla giriş yapabilir" | P1-09 |
| `tests/ui/brand-mark-surface.test.ts` | `PUBLIC_SEN.home.title = "KOBİ ve e-ticaret için akıllı iş araçları"`; yeni güven satırı | P1-06, P1-08 |
| `tests/copy/sen-axis-surface.test.ts` | Yeni başlık; açıklamada "teklif ve ürün metnini" ve "KOBİ'ler ve e-ticaret satıcıları için" | P1-06, P1-08 |
| `tests/ui/home-bench-surface.test.ts` | `benchTitle = "Yedi iş aracı, bugün kullanıma hazır"` | P2-20 |
| `tests/ui/rehber-workflow-surface.test.ts` | Layout `pb-3[02]` içermez; test adı "alt bilgi akış düzenindedir…" | P1-04 |
| `tests/dashboard/citizen-surface.test.ts` | `walletStrip.body`, `cuzdan.description` ile aynı metin | P0-04 |
| `tests/commerce/plan-license-gate.test.ts` | `catalogOpen &&\s+planChosen` düzenli ifadesi | Biçim değişikliğine dayanıklı kontrol; anlam aynı |
| `tests/yetkinhibe-core/match-grant-programs-for-brief.test.ts` | `…, NOW)` ile `NOW = 2026-11-15T09:00:00Z` | Saat bağımlılığı: kaynak doğrulaması 1 Kasım 2026; tazelik sınırı `GRANT_VERIFICATION_MAX_AGE_MS` = 30 gün (`lib/yetkinhibe/grant-catalog-core.ts:27`), 1 Aralık 2026 itibarıyla aşıldı. Test varsayılan saatle bugün başarısız oluyordu; kod değişmedi |
| `tests/e2e/faz1-nav.spec.ts` (Playwright; bu turda koşulmadı) | Yeni H1 adı | P1-08 |
| `tests/kernel/treatment-2026-12-p0.test.ts` (yeni, 11 test) | Kapsam: `merchant_oid` kuralı (P0-01); eşikler, uzman sınırı ve 600 sn önbellek (P0-02); yenileme onayı zorunluluğu ve geçmiş sürüm (P0-03); CUZDAN_SEN metni (P0-04); `GUEST_EMAIL_REGISTERED` metni (P1-09) | Yeni koruma testleri |
| `tests/tezgah/faz3-gelir.test.ts` (ikinci koşu) | `yetkincv-store.ts` beklentisi `published: row.sealedPublication` → `published: isPublicSealVisible(row)` | Yayın kapısı (ANAYASA A4); beklenti yeni sözleşmeye göre güncellendi, zayıflatılmadı |
| `tests/kernel/wallet-refund-route.test.ts` | Duraklatma modülü değişebilir bayrakla taklit edildi (varsayılan: kapalı, iade akar); yeni test: duraklatılmışken 503 ve iade servisine çağrı yok | Kart iadesi duraklatması (§5.10) |
| `tests/kernel/wallet-card-refund.test.ts` | Yeni test: duraklatma açıkken bakiyeli kapatma mesajı `ACCOUNT_CLOSE_BALANCE_PAUSED_BLOCK`'tur; "Bakiyemi İade Et" ve "/cuzdan" içermez; destek yolunu anlatır | Hesap kapatma yan etkisi (§6.0) |
| `tests/career/publication-pass-gate.test.ts` (yeni, 9 test) | Baraj sınırı (69/70); satın alma kapısının sırası; idempotent kontrolün baraj kontrolünden önce gelmesi; kamu kartı, dizin, iletişim ve hash kapıları; vize CTA koşulu; güven satırı; varsayılan duraklatma; duraklatmanın iade sırası | §5.8–§5.10 |

İlk koşudaki hata dağılımı: `plan-license-gate` 1, `sen-axis-surface` 1, `citizen-surface` 1, `google-oauth` 1, `legal-launch-surface` 2, `faz3-gelir` 1, `brand-mark-surface` 1, `home-bench-surface` 1, `rehber-workflow-surface` 1, `match-grant-programs-for-brief` 1. Toplam 11.

İkinci koşu (yayın kapısı ve duraklatma sonrası): `faz3-gelir` 1 test başarısız oldu; yukarıdaki satıra göre giderildi. Ardından tam paket geçti.

## 4. Doğrulama sonuçları

Aşağıdaki sonuçlar, tüm kod değişiklikleri (yayın kapısı, kart iadesi duraklatması ve kapatma mesajı dâhil) bittikten sonra çalışma ağacının son hâli üzerinde koşuldu. Son değişiklik sonrası `tsc`, `eslint .`, tam `vitest` ve `verify:sen-axis`, `verify:boundaries`, `verify:api-auth` yeniden koşuldu.

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | Çıkış 0 |
| `npx eslint .` | Çıkış 0 |
| `npx vitest run` (tam paket) | 443/443 dosya; 2755/2755 test geçti (çıkış 0) |
| `npm run verify:v1-contract-artifacts` | OK (OpenAPI, v1 istemci, kernel paketi) |
| `npm run verify:api-auth -- --check` | OK; 188 rota (oturum 112, herkese açık 30, kapalı 11, cron 2, yönetici 23, webhook 10) |
| `npm run verify:boundaries` | OK |
| `npm run verify:sen-axis` | OK; 751 dosya tarandı |
| `npm run verify:no-secrets` | OK |
| `npm run verify:amount-minor` | OK |
| `npm run verify:junior-content` | OK (çıkış 0; açık kapsam notları derlemeyi kırmaz) |
| `npm run verify:junior-sync` | OK |
| `npm run verify:junior-visual-ops` | OK; `junior.storyboard.debt` bilinen kalite borcu olarak raporlandı (yayın engeli değil) |
| `npm run verify:public-size` | OK; public paketi 55.6 MB (uyarı eşiği 850 MB) |
| `npm run verify:paytr-reconciliation-seals` | OK; 3 dosya, 22 test |
| `npm run verify:rls-status` (statik) | OK |
| `npm run verify:rls-status -- --live` | Çalıştırılmadı (staging'de yapılacak) |
| `npm run ops:list-paytr-pending` | Önceki koşu OK; 0 bekleyen (salt okunur; bu turda yenilenmedi) |
| `npm run ops:audit-academy-ledger` | Önceki koşu OK (bu turda yenilenmedi) |
| `npm run verify:atomic-seals` | BAŞARISIZ; bu işten önce de var: `tests/academy/` altındaki 5 zorunlu surface test dosyası diskte ve git'te yok |

## 5. Kararlar ve gerekçeler

1. **Tezgâh Pro'ya yenileme onayı eklenmedi.** TESPIT P0-03, Pro'nun aylık yenilendiğini varsayıyor. Yasal metin (`lib/copy/legal-launch.ts:121`) Pro için "Otomatik yenileme yoktur" diyor ve `lib/tezgah/paid-lane.ts:30` tek seferlik erişim modelini gösteriyor. Yenileme onayı yalnız E-Ticaret İşletme Lisansı için istenir (aylık yenilenen abonelik). Sunucu tarafında yenileme onayı abonelik rotasında zorunludur.
2. **`unstable_cache` / `use cache` kullanılmadı.** Proje `cacheComponents` kapalı ve nonce CSP nedeniyle dinamik render ediyor. Bunun yerine `createContentCache` (`lib/content/cache.ts`) kullanıldı: 600 sn, tek uçuşta (single-flight), hatalar önbelleğe alınmaz.
3. **Geçmiş sürüm kanıtı korundu.** `CHECKOUT_LEGAL_CONSENT_VERSION_HISTORY` ve `isKnownCheckoutConsentVersion` sayesinde 2026-09-08 ile ödenmiş siparişler lisans tesliminde reddedilmez (`consentFromOrder`).
4. **Google tetikleyicisi için yeni migrasyon.** Uygulanmış migrasyon dosyası değiştirilmedi; yeni dosya fonksiyonu yeniden tanımlıyor (gövde aynı, yalnız sürüm 2026-12-01).
5. **`sonuc=ok` tek başına başarı sayılmaz.** Başarı yalnız sunucu doğrulamasıyla (`loadVerifiedPurchase`) gösterilir.
6. **Meta açıklama 137 karakter.** TESPIT'in 129 karakterlik önerisi yerine brief'in en fazla 150 karakter sınırı uygulandı.
7. **Güven satırının mevcut öğesi korundu.** "Kart numaran bizde saklanmaz…" cümlesi değişmedi; yenileme belirteci cümlesi ayrı öğe olarak eklendi (§5.9).

Kullanıcı kararları (dört soru, yanıtlandı ve uygulandı):

8. **Yayın kapısı: `gate_now` (ANAYASA A4).** Yayın satın alımı, kamu kartı, uzman dizini, iletişim kapısı ve hash görünümü `sealedPublication && score >= 70` kuralına bağlandı. Gerekçe: A4 gereği başarı kanıtı satılamaz; baraj altı mühür kamuda başarı gibi görünmemeli. Sonuç: baraj altında yeni yayın satın alınamaz; mevcut baraj altı açık yayınlar kapanır (§6.3).
9. **Güven satırı: `add`.** "Yenileme için ödeme sağlayıcısı belirteci saklanır." eklendi. Dayanak: `commerce_subscriptions` içinde `paytr_utoken` / `paytr_ctoken` alanları ve `lib/commerce/paytr-stored-card.ts` ile saklı belirteçle çekim. Cümle kodla uyumludur (A5).
10. **Kart iadesi rotası: `pause`.** Self-servis kart iadesi 503 ile kapalıdır; bakiye ve kayıtlar değişmez. Kapsam dar: yalnız `POST /api/wallet/refund`. Lisans teslim hatası telafileri ve akademi yetersiz-lisans iadesi kullanıcı talebi değildir; bu duraklatmanın dışındadır (§6.13). Yan etki: bakiyeli hesap kapatılamaz; kullanıcı bu yan etkiyi bilerek duraklatmayı korudu ve kapatma mesajının dürüstleştirilmesini seçti (§6.0). Yeniden açma: `lib/kernel/payments/wallet-card-refund-pause.ts` içinde `WALLET_CARD_REFUND_PAUSED = false`, hukuk onayıyla birlikte (§6.1). **Bu kararın hesap kapatma üzerindeki etkisi uygulama sırasında tespit edildi ve §6.0'da kullanıcı kararına bağlandı.**
11. **Ticari lisans filtresi: `keep`.** `commerce-license:%` dışlaması `lib/kernel/payments/prisma-wallet-card-refund.ts` içinde kaldı. Duraklatma nedeniyle şu an erişilemez; iade yeniden açıldığında e-ticaret mağaza lisanslarını (`commerce-license:*`) kart iadesinden çıkaran koruma olarak çalışır.

## 6. Açık kalanlar

**§6.0 — Bakiyeli hesap kapatma (karar verildi, hukuk kararı bekleniyor).** Kart iadesi duraklatması (§5.10) bakiyesi olan kullanıcıların hesabını kapatmasını engelliyor: kapatma bakiye sıfırlanana kadar reddediliyor ve sıfırlamanın tek yolu olan iade adımı 503 dönüyor. Üç yol vardı: (a) duraklatmayı tutup mesajı dürüstleştirmek; (b) duraklatmayı geri almak ve riski hukuk kararına kadar kabul etmek; (c) bakiyeyi yalnız hesap kapatma işleminin içinde iade etmek. **Kullanıcı (a) seçti ve uygulandı.** Sonuç: bakiyeli hesap, hukuk kararına kadar kapatılamaz; mesaj bunu ve destek yolunu açıkça söyler. Bu, yasal risk taşır (kapatma hakkı ve kapatma sürecinde iade değerlendirmesi, §6.1): hukuk kararı, bu kullanıcılar için hangi yolun uygulanacağını belirlemelidir. Destek kanalı bu talepleri karşılamaya hazır olmalıdır (§8).

Öncelik sırasıyla:

1. **[Kapandı — §9.1] Yasal metin, uygulamanın yaptığı işle çelişiyordu.**
   - Kapanış öncesi `lib/copy/legal-launch.ts` kullanılmamış top-up bakiyesinin Cüzdan'dan self-servis kart iadesiyle talep edilebileceğini yazıyordu. Rota duraklatılmıştı (§5.10); metin yapılamayan bir işlemi vaat ediyordu.
   - Aynı metinde B.5 kart iadesinin yalnız hesap kapatma sürecinde değerlendirileceğini söylüyordu; kasa ipucu bakiyenin nakde çevrilmediğini belirtiyordu. §9.1 bu cümleleri tek kurala bağladı.
   - Hukuk iki yoldan birini seçmeliydi: (a) metni duraklatmayla hizalamak; (b) iade kuralını kesinleştirip `WALLET_CARD_REFUND_PAUSED`'ı `false` yapmak. Yol (a) §9.1'de uygulandı. Duraklatma açık kaldı.
2. **[Kapandı — §9.2] Yenileme onayı kanıtı kalıcı değil.** Ayrıntı §7; kapanış §9.2.
3. **[Bloke edici, veri ve ürün — A4 geçişi] Baraj altı açık yayınların geçişi.**
   - Yayın kapısı, puanı 70 altında olup daha önce açılmış kamu kartlarını kapatır: kart `/vize` sayfasında özet olarak kalır; uzman dizininden ve iletişim akışından çıkar. Uygulama kodunda `sealedPublication = true` yazan tek yol ödemeli yayın kancasıdır (`fulfillYetkinCvPublication`); bu satırların her biri bir ödeme kaydına bağlıdır.
   - Dağıtımdan önce salt okunur sayım alınmalı ve sonucu kaydedilmelidir (`70` = `YETKINCV_PASS_SCORE`, `lib/career/yetkincv.ts`):
     ```sql
     SELECT user_id, score, publication_paid_merchant_oid, published_at
     FROM yetkin_cv_seals
     WHERE sealed_publication = true AND score < 70
     ORDER BY published_at;
     ```
   - Satır sayısı etkilenen mühür sayısıdır. Bu sayıya göre iade, ücretsiz geçiş veya yayın hakkının korunması kararı verilir. Otomatik iade tetiklenmez; açık yayın satırı teslim sayıldığı için lisans-boşluğu taramasında (`app/api/(kernel)/payments/license-gap-runtime.ts:53`) yer alır. Karar verilmeden kimseye iade yapılmamalıdır.
   - Baraj altında ödeme yapmış ama yayın açılamamış sipariş için `fulfillYetkinCvPublication` `below_pass` döner. Bu sipariş lisans-boşluğu taramasında `missing_purchase` olarak görünür (`lib/kernel/payments/license-gap.ts:158-160`) ve telafi akışına (`lib/kernel/payments/license-gap-refund.ts`) düşer; sessizce kaybolmaz.
4. **[Kapandı] Belirteç açıklaması.** Güven satırına "Yenileme için ödeme sağlayıcısı belirteci saklanır." eklendi (karar: `add`, §5.9).
5. **[Dağıtım] Migrasyonu uygulayın:** `supabase/migrations/20261201100000_google_oauth_signup_consent_version.sql`. Uygulanmazsa Google kayıtları eski sürüm damgası basmaya devam eder (güvenlik etkisi yok; kanıt sürümü uyuşmaz).
6. **[P1-10] Canlı RLS doğrulaması:** staging'de `npm run verify:rls-status -- --live` (salt okunur). Açık çıkarsa P0'a yükselir.
7. **[Dağıtım] Native uygulama:** `apps/rail-is` eski build (`2026-09-08`) gönderirse sunucu 400 döner. Yayın sırası ve geçiş süresi belirlenmeli.
8. **[Hukuk] Kayıt rızası sürümü:** `lib/kernel/auth/signup-metadata.ts` artık 2026-12-01 damgası basıyor. Kullanım ve KVKK metni bu sürüm için değişmediyse hukuk onayı gerekir.
9. **[İş kararı] Junior indexleme (P1-03):** `/junior` şu an disallow ve noindex. Pazarlama sayfası indexlenecekse karar gerekir.
10. **[Ölçüm] Gömülü dönüşte oturum yok:** Üçüncü taraf çerezi engelliyse dönüş `pending` kalır ve GA4 `purchase` basılmaz (güvenli taraf). Bu ölçüm kaybı kabul edilebilir mi?
11. **[Ön-var] `verify:atomic-seals` kırık:** `tests/academy/` altındaki 5 dosya yok. Geri yükleme veya arşiv kararı gerekir.
12. **[Ürün, opsiyonel] Doğrulama ucu baraj altı mühürü döndürür.** `/api/career/verify/[hash]` (`verifyYetkinCvSealByHash`) mühürün bütünlüğünü (HMAC) ve kayıtlı puanı döndürür; `valid` yalnız imza geçerliyse `true` olur. Yanıtta "geçti" etiketi yoktur, yani başarı iddiası üretmez. Bu bilinçli olarak değiştirilmedi. Ürün baraj altında doğrulamayı da kapatmak isterse ayrı karar gerekir.
13. **[Operasyon] Duraklatmanın kapsamı dar.** `POST /api/wallet/refund` kapalıdır. Kullanıcı talebi dışındaki akışlar açıktır: `lib/kernel/payments/license-gap-refund.ts` (teslim edilemeyen lisanslar için telafi) ve `lib/academy/license-insufficient-refund.ts` (akademi, yetersiz lisans). Bunlar başarısız teslimatın telafisidir ve kullanıcı talebiyle başlamaz. Duraklatmanın etkisini izlemek için `wallet.refund.paused` olayı sayılabilir. Hukuk metninde bu iki kavram (kullanıcı talebi ve teslim telafisi) ayrı anlatılmalıdır.
14. **[Ürün, tutarlılık] Birden fazla mühür.** Görünürlük satır bazındadır: eski, baraj üstü ve açık bir mühür, sonraki baraj altı bir sınavdan sonra da dizinde ve kendi hash'iyle açık kalır. Sahibin yayın durumu ve satın alma ise en son mühre göre gösterilir (mevcut kural). Bu bilinçli bir ürün kararı değilse, sahibin tüm mühürlerini tek kuralla kapatmak gerekir.
15. **[Depo hijyeni]**
    - `docs/TEDAVI_RAPORU.md` git'te izlenen bir dosya; HEAD'de eski bir tedavi raporu (39 KB) var. Bu yeni rapor, bu oturumun başında çalışma ağacında bulunmayan dosyanın yerine yazıldı. Eski sürüm `git show HEAD:docs/TEDAVI_RAPORU.md` ile geri alınabilir.
    - 32 `docs/*.md` rapor dosyası çalışma ağacında silinmiş (`D`) görünüyor. Bu tedavi bunları silmedi; commit öncesi gözden geçirilmeli.
    - `docs/TESPIT_RAPORU.md` HEAD'den farklı; girdi raporudur ve bu tedavide değiştirilmedi.
    - Çalışma ağacında bu raporun kapsamı dışında çok sayıda değişiklik var (ör. `package.json`, `vitest.config.ts`, `prisma/schema/commerce.prisma`, `lib/kernel/env.ts`, `lib/kernel/payments/order-purpose.ts`). Bunlar bu raporda ele alınmadı; commit'ler kapsamlara göre ayrılmalı.
    - İzlenmeyen (`??`) dosyalar: `supabase/migrations/20261201100000_google_oauth_signup_consent_version.sql`, `tests/kernel/treatment-2026-12-p0.test.ts`, `tests/career/publication-pass-gate.test.ts`, `lib/kernel/payments/wallet-card-refund-pause.ts`, `tests/commerce/plan-license-gate.test.ts`, `lib/commerce/plan-offer.ts`, `lib/tezgah/guest-device.ts`, `prisma/migrations/20261130120000_commerce_store_plan_starter_default/migration.sql`.
16. **Kapsam dışı (bu turda istenmedi):** P1-11 (Junior ses ve çocuk verisi aydınlatması), P1-12 (sessiz `catch`), P2-01…P2-05, P2-07…P2-19, P2-22…P2-24.

## 7. Kalıcılık notu

**Kapanış:** §9.2. Aşağıdaki madde, kapanış öncesi boşluğun kaydıdır.

`lib/kernel/legal/checkout-consent.ts` bu bölüme bağlıdır.

- Otomatik yenileme onayı (`autoRenewalAccepted`) rıza kanıt şemasında (`CheckoutConsentEvidence`: `consentVersion` ve iki onay alanı) yoktur. Onay yalnız istek anında `checkoutAutoRenewalConsentSchema` ile doğrulanır.
- `prisma/` içinde yenileme **onayı** alanı bulunmuyor. Abonelik tablosunda (`commerce_subscriptions`) yenileme için ödeme sağlayıcısı belirteçleri (`paytr_utoken`, `paytr_ctoken`) ve dönem alanı vardır; onayın kendisi kaydedilmez. Bu nedenle yenileme onayı veritabanında sonradan gösterilebilir bir kayıt olarak tutulmuyor.
- Bu tedavi kapsamında şema değişikliği yapılmadı; şema değişikliği, saklama süresi ve kanıt biçimi hukuk onayı gerektiriyor.
- Gereken iş: `PaymentOrder` veya abonelik tablosuna `autoRenewalAccepted` ve `autoRenewalConsentAt` alanları, migrasyon, geriye dönük veri politikası ve hukuk onayı. Ayrı PR olarak planlanmalı.
- Bugünkü durum: onay alınıyor ve istek anında zorunlu tutuluyor. Uyuşmazlıkta ödeme kaydı (sürüm ve iki onay alanı) gösterilebilir; yenileme onayının kendisi ayrıca gösterilemez.

## 8. Dağıtım sırası

0. **Ön koşullar (dağıtımı bloke eder):**
   - §6.3 sayımı alınmış ve geçiş kararı verilmiş olmalı.
   - §6.1 yasal metin kararı §9.1 ile verildi (yol a): kart iadesi vaadi kaldırıldı, duraklatma duruyor. §6.0 hukuk kararı hâlâ açık.
   - Destek kanalı, bakiyeli hesap kapatma taleplerini karşılamaya hazır olmalı (§6.0; bu sürümle bu hesaplar kapanmaz).
1. Supabase migrasyonu `20261201100000` (Google kayıt tetikleyicisi).
2. Web ve API dağıtımı. Yayın kapısı ve kart iadesi duraklatması bu sürümle birlikte çıkar. Yenileme onay kolonları için §9.2 migrasyonu bu adımdan önce uygulanır; onsuz abonelik kasası yeni kolonlara yazamaz.
3. Native build (`2026-12-01` sürümü).
4. Staging'de `npm run verify:rls-status -- --live` (salt okunur).

Ana sayfa sayaçları 600 sn önbelleklidir; dağıtımdan sonra en fazla on dakika eski sayı görünebilir.

## 9. Lansman Kapanış Güncellemesi (Kilitler Kapatıldı)

- **Tarih:** 1 Aralık 2026
- **Kapanan kod kilitleri:** §6.1 madde 1 (yasal metin) ve §7 / §6 madde 2 (yenileme onay kanıtı).
- **Açık kalanlar:** §6.0 bakiyeli hesap kapatma hukuk kararı; §6.3 baraj altı yayın geçişi; §6.5–§6.16 dağıtım ve iş kararları. Bu bölüm onları kapatmaz.

### 9.1 Yasal metin (§6.1, yol a)

Karar: metin duraklatmayla hizalandı. `WALLET_CARD_REFUND_PAUSED` true kaldı; self-servis kart iadesi rotası açılmadı.

`lib/copy/legal-launch.ts` iki cümleyi tek kaynak yaptı:

- `LEGAL_WALLET_BALANCE_IS_CREDIT`: bakiye platform içi ön ödemeli dijital üretim kredisidir; nakde çevrilmez ve banka hesabına aktarılmaz.
- `LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE`: kullanılmamış bakiye iadesi talepleri yalnızca hesap kapatma veya destek kanalı üzerinden mevzuat kapsamında değerlendirilir.

Bu iki cümle `LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH`, iade maddesi, ön bilgilendirme, B.5 dijital ifa istisnası ve kasa `walletHint` içinde aynı metindir. Eski "Cüzdan sayfasından self-servis kart iadesiyle talep edilebilir" cümlesi kalktı. "Yetkili Ödeme Kuruluşu takası / valör" cümlesi bu paragraftan çıkarıldı: duraklatma açıkken kart iadesi takvimi vaat edilemez.

`lib/copy/sen-voice/cuzdan.ts` `refundBody` aynı iki cümleyi okur. Hesap kapatma onay diyalogları (`refundConfirm*`) bu turda değiştirilmedi; kapatma kapısı §6.0'daki duraklatma metnini basmaya devam eder.

Duraklatma `false` yapılacaksa bu cümleler yeniden hukuk metni ister. Kod, vaadi tek başına geri getirmez.

### 9.2 Yenileme onay kanıtı (§7)

Şema:

- `payment_orders.auto_renewal_accepted` `BOOLEAN NOT NULL DEFAULT false`
- `payment_orders.auto_renewal_consent_at` `TIMESTAMP(3)` NULL
- `commerce_subscriptions` aynı iki kolon
- Migrasyon: `prisma/migrations/20261201190000_auto_renewal_consent_evidence/migration.sql`

Geriye dönük politika: mevcut satırlar false ve NULL kalır. `true` geriye yazılmaz. Kanıt ancak `autoRenewalAccepted = true` ve dolu `autoRenewalConsentAt` birlikte okununca vardır. false + NULL "kullanıcı reddetti" değildir. Yenileme çekicisi (`lib/commerce/subscription-renewal.ts`) bu kolona bakmaz; eski aboneliklerin çekimi bu migrasyonla kesilmez.

Yazım:

- `CheckoutConsentEvidence` yenileme alanlarını taşır. Tek seferlik kasada bu alanlar yazılmaz; `toCheckoutConsentEvidence` damgasız `true` üretmez.
- `toAutoRenewalConsentEvidence` zamanı uydurmaz. Geçersiz tarihte "Otomatik yenileme onayı zaman damgası zorunludur." fırlatır.
- `POST /api/commerce/stores/[storeId]/subscription` onay geçer geçmez `new Date()` alır ve kanıtı `placeCommerceSubscriptionOrder` içine verir.
- Sipariş satırı bu isteğin zamanını yazar. Aynı siparişte damga doluysa ezilmez.
- Abonelik satırı ilk dolu damgayı korur. Açık dönemde damga yoksa bu kasa ilk kaydı yazar.
- Lisans ifası abonelik kaydını yeniden kurarken damgayı kopyalar; false'a düşürmez.

Dağıtım: bu kolonları yazan uygulama sürümü, migrasyondan sonra çıkmalıdır. Migrasyon uygulanmadan abonelik kasası yeni kolonlara yazamaz.

### 9.3 Doğrulama

Sırayla, çıkış kodu 0:

| Komut | Sonuç |
|---|---|
| `npx prisma generate` | Prisma Client 7.9.1 üretildi |
| `npx tsc --noEmit` | hata yok |
| `npx eslint .` | hata yok |
| `npx vitest run` | 443 dosya, 2757 test geçti |
