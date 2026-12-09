import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { fetchPublicHomepage } from "@/lib/tezgah/tetkik/fetch-html";
import { inspectTetkikUrl, TetkikAccessError } from "@/lib/tezgah/tetkik/guard";
import { extractTetkikPreviewMeta, type TetkikSitePreview } from "@/lib/tezgah/tetkik/preview";
import { normalizeTetkikSiteAddress } from "@/lib/tezgah/tetkik/site-address";

/**
 * Hafif site önizleme rotası (`GET /api/tezgah/tetkik/preview?url=...`).
 * Kenar `public` + IP rate-limit. Kota/kredi düşmez, `tetkik_domain_claims` yazmaz.
 * SSRF koruması `inspectTetkikUrl` + IP-pinned `fetchPublicHomepage` üzerinden sağlanır.
 */
export const auth = "public" as const;

const PREVIEW_TIMEOUT_MS = 5_000;

export async function GET(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tetkikPreviewIp);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }

    const rawUrl = new URL(request.url).searchParams.get("url") ?? "";
    const normalized = normalizeTetkikSiteAddress(rawUrl);
    if (!normalized) {
      return jsonFail("Geçerli bir site adresi girin.", 400, requestId, request);
    }

    const inspected = inspectTetkikUrl(normalized);
    if (!inspected.ok) {
      return jsonFail("Bu adres önizleme için uygun değil.", 400, requestId, request);
    }

    try {
      const page = await fetchPublicHomepage(inspected.url, {
        timeoutMs: PREVIEW_TIMEOUT_MS,
      });
      const preview = extractTetkikPreviewMeta(page.html, page.finalUrl);
      return jsonOk(preview, 200, requestId, request);
    } catch (error) {
      if (error instanceof TetkikAccessError && error.kind === "rejected") {
        return jsonFail("Bu adres önizleme için uygun değil.", 400, requestId, request);
      }
      const unreachable: TetkikSitePreview = {
        reachable: false,
        finalUrl: inspected.url.href,
        hostname: inspected.url.hostname.replace(/^www\./i, ""),
        title: "",
        description: "",
        favicon: null,
        ogImage: null,
      };
      return jsonOk(unreachable, 200, requestId, request);
    }
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
