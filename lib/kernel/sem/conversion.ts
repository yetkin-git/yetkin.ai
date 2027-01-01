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
import {
  isAnonymousConversionPlanSlug,
  type AnonymousConversionEventInput,
  type AnonymousConversionEventName,
  type AnonymousConversionSurface,
} from "@/lib/kernel/sem/conversion-counter-contract";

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

const CLIENT_COUNTER_EVENT_NAMES = new Set<AnonymousConversionEventName>([
  "pricing_view",
  "pricing_cta_click",
  "free_tool_result",
  "generate_lead",
]);

const PRICING_ITEM_PLAN_SLUGS: Readonly<Record<string, string>> = {
  "free-start": "free-start",
  "tezgah:pro": "tezgah-pro",
  "tezgah:credit-pack": "tezgah-credit-pack",
  "tezgah:hosted-basit": "tezgah-hosted-basit",
  "tezgah:hosted-standart": "tezgah-hosted-standart",
  "tezgah:hosted-kurumsal": "tezgah-hosted-kurumsal",
  "tezgah:grant-dossier": "hibe-grant-dossier",
  "hibe:agency": "hibe-agency",
  "career:yetkincv-exam": "career-yetkincv-exam",
  "commerce:starter": "commerce-starter",
  "commerce:growth": "commerce-growth",
  "commerce:scale": "commerce-scale",
  kurumsal: "kurumsal-screening",
};

function freeToolSurface(tool: string | null): AnonymousConversionSurface | null {
  if (tool === "profit-audit" || tool === "pos-audit" || tool === "desi-audit" || tool === "tetkik") {
    return tool;
  }
  if (tool === "hibe-scan") {
    return "hibe";
  }
  return null;
}

function leadSurface(form: string | null): AnonymousConversionSurface | null {
  if (
    form === "support" ||
    form === "kurumsal" ||
    form === "tetkik" ||
    form === "profit-audit" ||
    form === "pos-audit" ||
    form === "desi-audit"
  ) {
    return form;
  }
  if (form === "hibe-scan") {
    return "hibe";
  }
  return null;
}

/**
 * COM-05 rızadan bağımsız sayaç yükü. GA4 detayındaki key/value çantası taşınmaz;
 * yalnız allowlist olay, sabit yüzey ve sabit plan slug'ı gider. `credentials: "omit"`
 * çerez gönderimini kapatır. Sunucu-taraflı kritik olaylar (sign_up, purchase,
 * tezgah_first_output) istemciden ikinci kez sayılmaz.
 */
function anonymousCounterPayload(
  eventName: string,
  detail: SemConversionDetail,
): AnonymousConversionEventInput | null {
  const counterEventName = eventName === "lead_submit" ? "generate_lead" : eventName;
  if (!CLIENT_COUNTER_EVENT_NAMES.has(counterEventName as AnonymousConversionEventName)) {
    return null;
  }
  const payload: AnonymousConversionEventInput = {
    eventName: counterEventName as AnonymousConversionEventName,
  };
  if (eventName === "pricing_view" || eventName === "pricing_cta_click") {
    payload.surface = "pricing";
  }
  if (eventName === "free_tool_result") {
    const surface = freeToolSurface(textField(detail, "tool"));
    if (surface) {
      payload.surface = surface;
    }
  }
  if (counterEventName === "generate_lead") {
    const surface = leadSurface(textField(detail, "form") ?? textField(detail, "source"));
    if (surface) {
      payload.surface = surface;
    }
  }
  if (eventName === "pricing_cta_click") {
    const slug = PRICING_ITEM_PLAN_SLUGS[textField(detail, "item_id") ?? ""];
    if (slug && isAnonymousConversionPlanSlug(slug)) {
      payload.planSlug = slug;
    }
  }
  return payload;
}

function emitAnonymousCounterEvent(payload: AnonymousConversionEventInput | null): void {
  if (!payload || typeof window === "undefined" || typeof window.fetch !== "function") {
    return;
  }
  void window.fetch("/api/metrics/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "omit",
    cache: "no-store",
    keepalive: true,
  }).catch(() => undefined);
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
  emitAnonymousCounterEvent(anonymousCounterPayload(eventName, detail));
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
