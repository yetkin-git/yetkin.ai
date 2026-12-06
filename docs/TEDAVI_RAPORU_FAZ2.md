# Tedavi raporu — Faz 2

Tarih: 2026-12-06. Kaynak: `docs/TEDAVI_RAPORU.md` Faz 2 listesi ve `docs/TESPIT_RAPORU.md`.

Bu turda kodlanan maddeler: P-01, M-02, M-03, S-01, G-03, G-04, G-05, G-06, G-07.

Faz 2’nin ilk iki operasyon maddesi bu turda kod değildir: eski siparişlerin laboratuvar listesi ve canlı kasada tek `begin_checkout` karşılaştırması. İkisi de üretim sırrı ve canlı veritabanı ister; bu ortamda çalıştırılmadı.

## P-01 — Ana sayfa ilk ekranı

`app/(public)/page.tsx` artık senkron sayfa bileşenidir. `loadHomeSocialProof()` kahraman yolunda beklenmez. Sayaçlar `HomeSocialProofSlot` içinde okunur ve alt şeritte `<Suspense fallback={null}>` ile akar. Satır yoksa şerit boş kalır; uydurma sayı basılmaz.

## M-02 — Native açılış

Varsayılan sekme `apps/rail-is/src/ui/dron-app-state.ts` içindeki `defaultNativeHomeTab()` ile `lib/dronlar/kayit.ts` sicilinden seçilir. Cüzdan şeridi (`dashboard`) ve hop’u olmayan odalar atlanır. Kapalı oda seçilmez. Akademi `kapali: true` olduğu için ilk açık içerik odası kariyerdir. `use-dron-app.ts` açılışta Akademi nabzı yerine kariyer nabzı ve vize listesini yükler. Kullanıcı Akademi sekmesini açıkça seçerse mevcut oynatıcı yolu durur.

## M-03 — Profil provizyonu

`lib/kernel/auth/require-provisioned-citizen.ts` yazma uçlarının ortak kapısıdır. Oturum önce doğrulanır; bu fonksiyon auth’u tekrar etmez ve okuma uçlarına bağlanmaz.

- E-posta boşsa 401.
- Üretim kimliği UUID değilse satır uydurulmaz (test çiftleri).
- `public.users` satırı varsa yazılmaz.
- Satır yoksa mevcut idempotent UPSERT bir kez onarır (`displayName` boş).
- E-posta veya cüzdan tekilliği çakışırsa 409.
- Veritabanı yok veya geçici hata varsa 503. Sahte profil üretilmez.

Kapı, `public.users` satırı isteyen yazma uçlarında erken 400/404 dönüşlerinden sonra ve `settleHttpIdempotency` öncesinde çağrılır. Misafir üretimde `user` yoksa çağrı atlanır. Bellek içi ticaret testleri `provisionCitizen` ile gerçek UPSERT’i atlar.

## S-01 — Claim ve aday kanoniği

`lib/copy/seo.ts` içindeki `unindexedPageMetadata` başlık, açıklama ve `robots: { index: false, follow: false }` verir. Canonical ve Open Graph URL üretmez. `app/(public)/claim/[token]/page.tsx` ve `app/(public)/ilan/[slug]/aday/[token]/page.tsx` bu yardımcıyı kullanır. Var olmayan `/claim` ve paylaşılan ilan adresi kanonik sayılmaz. Token URL’ye yazılmaz. Kamuya açık `/ilan` sayfasının kendi kanoniği durur.

## G-03 — Ders sesi kovası

`supabase/storage/lesson-audios.sql` herkese açık SELECT’i korur. INSERT, UPDATE ve DELETE yalnız `service_role` içindir ve yalnız `lessons` / `demo` klasörlerine yazılır. Vatandaş JWT yazamaz. Bu dosya kilitli `ops:migrate` sekizlisine eklenmedi; Storage SQL Editor’da uygulanır. Uygulama kodu lisanslı sesi bu kovaya zaten yazmaz.

## G-04 — PayTR IP kararı

`decidePaytrWebhookIp` tek karardır. Boş allowlist HMAC-only bırakır ve IP yüzünden 403 basmaz. Dolu allowlist’te kaynak IP veya resmi CIDR zinciri geçmezse iki adres de `ip_not_allowed` ile 403 döner. Panel alias artık allowlist’i atlayıp HMAC’e devam etmez. Kredi kapısı HMAC’de durur.

## G-05 — Misafir IP tavanı

`HTTP_RATE_LIMITS.tezgahGuestIpDay` günde 24 istektir. `guardTezgahGenerateRate` misafir aktörde önce bu tavana, sonra kullanıcı tavanına bakar. Sayaç mevcut hız kapısından geçer (üretimde Redis/KV). İki depo çifti yoksa kapı süreç belleğine düşer; üretim bu turda depo yokken fail-closed yapılmadı.

## G-06 — RLS bakım yetkisi

`yetkin_apply_rls_owner_policies`, `yetkin_apply_rls_unscoped_deny`, `yetkin_seal_rls_policies_for_table`, `yetkin_auto_apply_rls_policies` ve `yetkin_rls_ownership_columns` için PUBLIC, `anon` ve `authenticated` EXECUTE alındı. `yetkin_auth_user_id()` politika ifadesi olarak `authenticated` üzerinde durur. `search_path` bakım fonksiyonunda sabitlendi. Aynı kilit `prisma/migrations/20261206033000_rls_maintenance_execute_lock` içindedir. Canlı veritabanına bu oturumda uygulanmadı.

## G-07 — Hata zarfı

`app/api` ve `lib/commerce` içinde `return settleHttpIdempotency(` kalmadı. Dönüşler `return await` ile rota `catch` / `jsonFromUnknown` zarfına düşer.

## Doğrulama

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | geçti |
| `npm run verify:boundaries` | geçti |
| `npm run verify:api-auth -- --check` | 191 rota, sapma yok |
| Hedefli Vitest (10 dosya) | 121 test geçti |

Hedefli dosyalar: ana sayfa kanıt yüzeyi, native UI durumları, PayTR webhook ve callback mühürü, provizyon, faz 3 gelir, ticaret phase1, radar, abonelik checkout, lisans checkout.

Tip kontrolünü kapatan üç hizalama: abonelik rotasında `failureHeaders` açık `Record<string, string> | undefined`; iki testte dizi erişimi `noUncheckedIndexedAccess` ile daraltıldı. Fiyat sayfası metni değişmedi. Eski `"30 günlük erişim paketi"` kilidi, sayfadaki `30 günde ${TEZGAH_PRO_MONTHLY_CREDITS} üretim hakkı` cümlesine çekildi.

Playwright ile ana sayfa, claim ve native açılış gezilmedi. Yerel PostgreSQL kapalı olduğu için `tests/**/*.pg.test.ts` çalıştırılmadı. G-03 Storage SQL’i ve G-06 migration’ı canlı veritabanına uygulanmadı.
