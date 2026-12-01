/**
 * Self-servis kart iadesi (`POST /api/wallet/refund`) geçici olarak durdurulmuştur.
 *
 * Gerekçe: yasal metinler (`lib/copy/legal-launch.ts`) ile kart iadesi kapsamı arasında
 * çelişki vardır; hukuk netleşene kadar kullanıcı talebiyle kart iadesi açılmaz.
 * Bakiye, kullanım ve sipariş kayıtları değişmez.
 *
 * Kapsam dışı: lisans teslim hatası iadeleri (`lib/kernel/payments/license-gap-refund.ts`)
 * kullanıcı talebi değil, başarısız teslimatın telafisidir; bu bayrak onları durdurmaz.
 *
 * Etki: bakiyesi olan hesap, iade adımı kapalıyken kapatılamaz. Kapatma kapısı
 * (`lib/kernel/identity/close-account-gate.ts`) bu bayrağa göre açıklama metnini seçer.
 * Karar kaydı: `docs/TEDAVI_RAPORU.md` §6.0.
 *
 * Yeniden açmak için bu değer `false` yapılır ve hukuk onayı `docs/TEDAVI_RAPORU.md`
 * §5 kaydına işlenir.
 */
const WALLET_CARD_REFUND_PAUSED = true as const;

export function isWalletCardRefundPaused(): boolean {
  return WALLET_CARD_REFUND_PAUSED;
}
