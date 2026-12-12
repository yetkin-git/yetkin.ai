# Ops — E-Ticaret kanal açılışı (`comingSoon`)

İndeks: `.system_docs/OPS_RUNBOOK.md`.  
Kod evi: `lib/commerce/os-rules.ts` (`OS_CHANNEL_CATALOG`, `channelComingSoon`), `lib/commerce/os-service.ts` (`connectChannel`), kokpit UI `components/commerce/os-cockpit.tsx`.

Bu not, henüz canlı olmayan bir kanalı **bayrak + API sözleşmesiyle** açmak / geçici kapatmak içindir. Credential icat edilmez; canlı pazaryeri anahtarları `.env*` dışına yazılmaz.

## Sözleşme (değişmez)

| Katman | Davranış |
|--------|----------|
| Katalog | `OS_CHANNEL_CATALOG[].comingSoon` — UI ve sunucu aynı listeden okur |
| UI | `comingSoon: true` → düğme **"Yakında"**, Bağla kapalı |
| API | `connectChannel(..., connect: true)` → **HTTP 422**, gövde `"Bu kanal yakında."` |
| Kes | `connect: false` comingSoon olsa da izinli (bağlantıyı koparmak) |

Canlı kanallarda bayrak **`false`** kalır. Bugün (2026-12-13) beş kanal da `comingSoon: false` (OWN_STORE, TRENDYOL, HEPSIBURADA, AMAZON, N11).

## Yeni kanalı “Yakında”ya almak

1. `lib/commerce/os-rules.ts` içinde ilgili satırın `comingSoon` değerini `true` yap.
2. Deploy sonrası kokpitte kanal kartı "Yakında" basmalı; Bağla tıklanmamalı.
3. Doğrulama (lab / staging oturumu):
   - `POST /api/commerce/os` — `action: connect` + `kind` + `connect: true` → **422** + `"Bu kanal yakında."`
   - UI regressiyon: `tests/commerce/os-channel-license.test.ts` bayrak beklentisini güncelle.
4. Credential / listing REST yüzeyi yoksa bilinçli “yalnız OS” politikası sürer (bkz. magazam kanallar bandı).

## Kanalı açmak (bayrağı kapatmak)

1. Entegrasyon client + credential mühürü + webhook (gerekirse) canlı ve fail-closed.
2. Plan / lisans kapısı: bağlama zaten aktif lisans ister (`os-service` 403 yolu).
3. `comingSoon: false` yap; commit + deploy.
4. Staging’de Bağla → CONNECTED; kes → DISCONNECTED.
5. İlgili birim testlerinde `channelComingSoon("<KIND>") === false` mühürünü güncelle / doğrula.

## Operatör kontrol listesi

- [ ] Bayrak yalnız `OS_CHANNEL_CATALOG` üzerinden değişti (UI’da hardcode yok).
- [ ] 422 mesajı `"Bu kanal yakında."` ile aynı kaldı (istemci metin eşlemesi bozulmaz).
- [ ] Magazam TY/HB CRUD yüzeyi Amazon/N11 bağlamaz; panel deep-link durur.
- [ ] `npx vitest run tests/commerce/os-channel-license.test.ts tests/commerce/p2-commerce-e2e-seal.test.ts`
- [ ] Canlı anahtarlar yalnız env; log / UI hint son 4 hane dışı sızdırmaz.

## İlgili mühürler

- `tests/commerce/os-channel-license.test.ts` — katalog bayrakları + bağlama lisans kapısı
- `tests/commerce/p2-commerce-e2e-seal.test.ts` — e2e zincir + 422 cümlesi
- `tests/commerce/p1-surface-bridge.test.ts` — magazam ↔ panel kanal ayrımı
