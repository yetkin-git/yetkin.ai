# 07 — Final Tedavi: Ana Sayfa Güven Şeridi (C1-a & C1-b)

**Referans:** `docs/07_Final_Guven_Ve_Hiz_Tespit_Raporu.md`
**Kapsam:** Yalnız C1-a (4 desteklenen pazaryeri kanalı rozeti) ve C1-b (pilot program şeridi).
**Tarih:** 22.12.2026

---

## 1. Tedavi Özeti

### Değiştirilen dosyalar

| Dosya | Değişiklik |
|-------|-----------|
| `lib/pricing/home-trust-badges.ts` | `COMMERCE_CHANNELS`'tan türetilen `HOME_CHANNEL_BADGES` eklendi. Kanal etiketleri `Record<CommerceChannelName, string>` haritasında (Trendyol, Hepsiburada, Amazon TR, N11); kanal eklenip çıkarıldıkça rozet sayısı ve listesi koddan gelir — kopyaya sabit "4" yazılmadı. |
| `components/public/home-social-proof-strip.tsx` | İki yeni bölüm eklendi: (a) `data-home-channel-strip` — "{n} pazaryeri kanalı desteklenir" lead'i + 4 kanal hap rozeti + `COMMERCE_TRUST_LINES` dürüstlük/onay sınırı alt bilgi olarak; (b) `data-home-pilot` — `PILOT_HEADLINE` / `PILOT_BODY` / `PILOT_EMAIL_CTA` / `PILOT_WHATSAPP_CTA` ile e-posta (`LEGAL_SUPPORT_MAILTO`) ve WhatsApp (`LEGAL_WHATSAPP_HREF`) CTA'lı pilot şeridi. İkisi de `lines.length === 0` durumunda da basılır; `HOME_PROOF_MIN_COUNT` ve sayaç mantığına dokunulmadı. |
| `app/(public)/page.tsx` | Sayfa altındaki yinelenen pilot bölüm (`data-home-pilot`, ~40 satır) kaldırıldı; aynı blok şerit bileşenine taşındığı için `pilot-program`, `legal-launch` ve `buttonClassName` importları temizlendi. `BadgeCheck` hâlâ `RESOURCE_ICON_BY_HREF` içinde kullanıldığı için import korundu. |

### Uygulanan çözüm

- **C1-a:** Kanal rozetleri `COMMERCE_CHANNELS` (`lib/commerce/marketplace-types.ts:1`) kaynağından beslenir; "aktif müşteri" iması yok, yalnız yetenek iddiası ("4 pazaryeri kanalı desteklenir"). Onay/veri sınırı `COMMERCE_TRUST_LINES` birebir alt bilgi olarak basılır. Kanal bölümündeki trust-lines ile pilot kartındaki eski trust-lines listesi tekilleştirildi (satırlar kanal bölümüne taşındı; pilot kartında tekrar basılmaz).
- **C1-b:** Pilot CTA, güven şeridinin içinde her zaman render edilir — eşik altı dönemde de ziyaretçi "ilk 5 satıcı için ücretsiz kurulum ve kârlılık analizi" güvencesini ve doğrudan e-posta/WhatsApp aksiyonunu görür. Blok sayfanın en altından güven şeridinin hemen altına taşındı; statik render'da `Suspense`/DB beklemesinden bağımsızdır.

### Dokunulmayanlar (kural gereği)

`app/layout.tsx`, `proxy.ts`, `cookies()`, `connection()`, `Ga4Bootstrap`, CSP / nonce mimarisi — hiçbirine dokunulmadı. Uydurma sayı, referans veya sahte istatistik eklenmedi; `HOME_PROOF_MIN_COUNT=10` ve `buildHomeProofLines`/`loadHomeSocialProof` DB sayaç mantığı aynen korundu.

---

## 2. Doğrulama Çıktıları

| Komut | Sonuç |
|-------|-------|
| `npx tsc --noEmit -p tsconfig.json` | ✅ exit 0, hata yok |
| `npm run lint` | ✅ exit 0, uyarı/hata yok |
| `npx vitest run tests/ui` (29 dosya) | ✅ 171 test geçti — `pricing-proof-surface`, `brand-mark-surface`, `home-*`, `public-home-cta-surface` dahil (`tests/pricing/` dizini repoda yok) |
| `npm run verify:api-auth -- --check` | ✅ 225 route, sapma yok |

Not: `tests/ui/commerce-license-checkout.test.ts` stderr'inde `ECONNREFUSED :3000` AggregateError'ları göründü; test dosyası yine de geçti (5/5) — dev sunucusu kapalıyken yapılan isteklere ait mevcut gürültü, bu değişiklikle ilgisiz.

---

## 3. Park Edilen / Sonraki Ölçeklenme Fazı Notu

Tedavi raporunun §3'ündeki P1 bulguları **kapsam dışı** bırakıldı ve planlandığı gibi park edildi:

- **P1 Edge Cache:** `app/layout.tsx`'teki `cookies()` + `RequestBoundCsp`'deki `connection()` + `Ga4Bootstrap`'teki `headers()` üçlüsü her HTML isteğini dinamik tutuyor; `no-store`'un kökü bunlar.
- **P-static-hash / sabit nonce:** Nonce-CSP ile public cache yapısal olarak bağdaşmadığından statik sayfa profili build-anı `sha256-` hash listesi veya PPR dinamik-delik mimarisi gerektirir; ikisi de ayrı iş kalemi.
- **Sonraki faz sırası (rapor §4 önerisi korunur):** önce Katman 1 (consent'in client'a taşınması, layout'taki dinamik API'lerin kaldırılması) → `/` için `revalidate≈600` ISR pilotu → `PUBLIC_CACHEABLE_PATHS` allowlist + statik CSP profili + erken-çıkış fast-path.
- Bu tedavide eklenen bloklar tamamen statik kopya + `COMMERCE_CHANNELS` sabitinden türetildiği için ISR/cache profil geçişine engel oluşturmaz; sayaçlar zaten 600 sn içerik önbelleğindedir.
