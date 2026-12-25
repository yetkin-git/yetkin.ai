import { requireSession } from "@/lib/kernel/auth/session";
import { parseSha256Hex } from "@/lib/kernel/crypto/sha256";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { requireRailV1IdempotencyKey } from "@/lib/kernel/http/v1-runtime-shield";
import { checkoutLegalConsentSchema } from "@/lib/kernel/legal/checkout-consent";
import { placeSingleCatalogPurchase } from "@/lib/kernel/payments/single-purchase-checkout";
import { resolvePaytrCheckoutUserIp } from "@/lib/kernel/payments/paytr/checkout";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import {
  buildYetkinCvPublicationPurpose,
  loadYetkinCvPublicationOrderGate,
  loadYetkinCvPublicationState,
  YETKINCV_PUBLICATION_BASKET_NAME,
  YETKINCV_PUBLICATION_RETURN_DESK,
  YETKINCV_PUBLICATION_UNIT,
} from "@/lib/career/yetkincv-publication";
import { YETKINCV_PASS_SCORE } from "@/lib/career/yetkincv";

/**
 * Faz 3 / §4.3 — YetkinCV **kamuya açık yayın** satın alımı (tek seferlik 290 TL).
 *
 * Dürüstlük sınırları:
 * - Sınav, puan, SWOT ve 30/60/90 planı **ücretsizdir** ve bu rotadan geçmez.
 *   Bu rota yalnız **yayını** açar; satın alma tek başına puan basmaz.
 * - Mühür yoksa veya puan baraj altındaysa satın alma kapalıdır (422; ANAYASA A4). Puanı olmayan kullanıcıya "kart yayınlandı"
 *   denmez; önce sınavı çözmesi gerekir.
 * - Zaten yayınlanmışsa ikinci kez ücret alınmaz (`409`), kart açıktır.
 * - Tutar istekten okunmaz; katalog `career/yetkincv-exam` satırından gelir.
 *
 * Ürün bağlantısı: istemciden gelen `certificateHash` doğrulanır ve sipariş niyeti
 * `career-license:yetkincv-publication:<hash>` olur. Böylece ödeme webhook anındaki
 * rastgele "son mühre" değil satın alınan sertifikaya bağlanır. Hash gönderilmezse
 * legacy davranış olarak mevcut en son public-role mühür kullanılır.
 *
 * Çift tahsilat: merchantOid kullanıcı+sertifika+deneme anahtarından deterministiktir.
 * Farklı tarayıcı Idempotency-Key değerleri ikinci PayTR siparişi üretmez. Başka bir
 * yayın siparişi açık/beklemede ise yeni tahsilat 409 ile durur.
 */
export const auth = "session" as const;

function publicationOrderBlockMessage(status: "PENDING" | "PAID" | "CLEARED"): string {
  if (status === "PENDING") {
    return "Bu yayın için açık bir ödeme oturumu var. Ödeme tamamlanmadan ikinci tahsilat açılmaz.";
  }
  return "Ödemen alındı; yayın mührü işleniyor. İkinci tahsilat açılmaz.";
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.checkoutUser, user.id);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const idempotency = requireRailV1IdempotencyKey(request, requestId);
    if (!idempotency.ok) {
      return idempotency.response;
    }
    const body: unknown = await request.json().catch(() => null);
    const record = body != null && typeof body === "object" && !Array.isArray(body) ? body : null;
    const consent = checkoutLegalConsentSchema.safeParse(record);
    if (!consent.success) {
      return jsonFail("Kasa rızası zorunludur.", 422, requestId, request);
    }

    let requestedHash: string | null = null;
    if (record && "certificateHash" in record) {
      const rawHash = (record as Record<string, unknown>).certificateHash;
      const normalized = typeof rawHash === "string" ? parseSha256Hex(rawHash) : null;
      if (!normalized) {
        return jsonFail("Satın alınacak YetkinCV sertifikası doğrulanamadı.", 422, requestId, request);
      }
      requestedHash = normalized;
    }

    const publication = await loadYetkinCvPublicationState(user.id, requestedHash ?? undefined);
    if (!publication.hasSeal) {
      return jsonFail(
        "Yayın için önce YetkinCV vaka testini çöz. Puan satın alınmaz; test sonucundan doğar.",
        422,
        requestId,
        request,
      );
    }
    if (!publication.passing) {
      return jsonFail(
        `Kamuya açık kart için puanın en az ${YETKINCV_PASS_SCORE} olmalı. Puan satın alınmaz; test sonucundan doğar.`,
        422,
        requestId,
        request,
      );
    }
    if (publication.published) {
      return jsonFail(
        "Kamuya açık kariyer kartın zaten açık. İkinci kez ücret alınmaz.",
        409,
        requestId,
        request,
      );
    }
    const certificateHash = publication.certificateHash;
    if (!certificateHash) {
      return jsonFail("Yayın mührü doğrulanamadı.", 422, requestId, request);
    }

    const targetPurpose = buildYetkinCvPublicationPurpose(certificateHash);
    const gate = await loadYetkinCvPublicationOrderGate({ userId: user.id, certificateHash });
    if (gate.blockingOrder) {
      return jsonFail(publicationOrderBlockMessage(gate.blockingOrder.status), 409, requestId, request);
    }

    // FAILED ödeme yeni bir PSP denemesidir; PENDING aynı merchantOid ile sürdürülür.
    const purchaseAttempt = gate.failedAttempts + 1;
    const merchantOidKey = `yetkincv-publication:${certificateHash}:${purchaseAttempt}`;
    const placed = await placeSingleCatalogPurchase({
      userId: user.id,
      email: user.email,
      moduleKey: "career",
      unitKey: YETKINCV_PUBLICATION_UNIT,
      purpose: targetPurpose,
      basketName: YETKINCV_PUBLICATION_BASKET_NAME,
      returnDesk: YETKINCV_PUBLICATION_RETURN_DESK,
      idempotencyKey: idempotency.key,
      merchantOidKey,
      merchantOidOverride: gate.reusablePendingOrder?.merchantOid,
      userIp: resolvePaytrCheckoutUserIp(request.headers),
      consent: consent.data,
    });
    if (!placed.ok) {
      return jsonFail(placed.error, placed.status, requestId, request);
    }
    return jsonOk(placed, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
