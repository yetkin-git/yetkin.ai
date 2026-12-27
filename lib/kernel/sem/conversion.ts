/**
 * Dönüşüm kancası. GTM düz nesnesi itilmez.
 * Olay `emitGa4Event` ile gider. Etiket yalnız ölçüm kimliği varken bootstrap'tan yüklenir.
 * Komut dosyası bu dosyadan çekilmez.
 *
 * 4.4 (B-03 / B-02 ölçümü): `purchase` vardı ama **huni** yoktu — "1000 geldi, 3
 * ödedi" biliniyordu, "nerede kaybetti" bilinmiyordu. Eklenen olaylar:
 *
 * | Olay              | Nerede tetiklenir                                | Ne ölçer |
 * |-------------------|--------------------------------------------------|----------|
 * | `tezgah_first_output` | `lib/tezgah/engine.ts` (ilk kalıcı çıktı)      | Aktivasyon |
 * | `tezgah_quota_wall`   | `components/tezgah/workbench.tsx` (kota duvarı)| Duvar→ödeme |
 * | `pricing_view`        | `components/pricing/pricing-checkout-tracker`  | Fiyat niyeti |
 * | `pricing_cta_click`   | aynı bileşen (kart CTA tıklaması)             | Sonraki adım niyeti |
 */

import { emitGa4Event, trackPurchase } from "@/lib/kernel/telemetry/funnel";
import { readGaMeasurementId } from "@/lib/kernel/telemetry/measurement-id";

export const SEM_CONVERSION_EVENT = "yetkin:conversion" as const;

export const SEM_CONVERSION_NAMES = {
  purchase: "purchase",
  register: "sign_up",
  form: "generate_lead",
  /** Aktivasyon: kullanıcının Tezgâh’taki ilk kalıcı çıktısı. */
  tezgahFirstOutput: "tezgah_first_output",
  /** Kota duvarı gösterildi (Pro'ya ya da krediye dönüşüm hunisinin başı). */
  tezgahQuotaWall: "tezgah_quota_wall",
  /** Fiyat sayfası görüntülendi. */
  pricingView: "pricing_view",
  /** Fiyat kartındaki CTA'ya tıklandı; kasa başlatıldığı anlamına gelmez. */
  pricingCtaClick: "pricing_cta_click",
  /** Ücretsiz araç sonucu kullanıcıya gösterildi; `tool` detayı kaynağı taşır. */
  freeToolResult: "free_tool_result",
  /** İzinli lead formu başarıyla gönderildi; `source` detayı aracı taşır. */
  leadSubmit: "lead_submit",
  /** E-posta doğrulaması bekleyen kayıt; `sign_up` kaybını ölçülebilir kılar. */
  signUpPending: "sign_up_pending",
  /** Misafir tarayıcısında ilk Tezgâh çıktısı üretildi (istemci-idempotent). */
  tezgahGuestFirstOutput: "tezgah_guest_first_output",
  /** Ana sayfa/e-ticaret ticari plan CTA tıklaması. */
  commerceCtaClick: "commerce_cta_click",
  /** Pilot başvuru formu CTA tıklaması. */
  pilotCtaClick: "pilot_cta_click",
  /** WhatsApp destek/pilot bağlantısı tıklaması. */
  whatsappClick: "whatsapp_click",
} as const;

export type SemConversionName = keyof typeof SEM_CONVERSION_NAMES;

export type SemConversionDetail = Readonly<Record<string, string | number | boolean>>;

function textField(detail: SemConversionDetail, key: string): string | null {
  const value = detail[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function minorField(detail: SemConversionDetail, key: string): number | null {
  const value = detail[key];
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

export function emitSemConversion(
  name: SemConversionName,
  detail: SemConversionDetail = {},
): void {
  if (typeof window === "undefined") {
    return;
  }
  const eventName = SEM_CONVERSION_NAMES[name];
  const payload = { event: eventName, ...detail };
  window.dispatchEvent(new CustomEvent(SEM_CONVERSION_EVENT, { detail: payload }));
  if (!readGaMeasurementId()) {
    return;
  }
  if (name === "purchase") {
    trackPurchase({
      itemId: textField(detail, "itemId") ?? textField(detail, "courseId"),
      itemName: textField(detail, "itemName"),
      valueMinor: minorField(detail, "valueMinor"),
      currency: textField(detail, "currency"),
      transactionId: textField(detail, "transactionId"),
    });
    return;
  }
  const params: Record<string, unknown> = {};
  if (name === "register") {
    params.method = "email";
  }
  for (const [key, value] of Object.entries(detail)) {
    if (key === "email" || key === "password") {
      continue;
    }
    params[key] = value;
  }
  emitGa4Event(eventName, params);
}
