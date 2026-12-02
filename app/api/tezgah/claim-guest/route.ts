import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { TEZGAH_TOOL_IDS } from "@/lib/tezgah/catalog";
import { recordSignedTezgahOutput } from "@/lib/tezgah/record-output";

/**
 * Misafir çıktısını oturum açılmış arşive taşır.
 * Kota düşmez. Aynı içerik ikinci kez gelirse yeni satır açılır;
 * istemci başarılı yanıtta yerel listeyi siler.
 */
export const auth = "session" as const;

const claimSchema = z.strictObject({
  outputs: z
    .array(
      z.strictObject({
        toolKey: z
          .string()
          .refine((value): value is (typeof TEZGAH_TOOL_IDS)[number] =>
            (TEZGAH_TOOL_IDS as readonly string[]).includes(value),
          ),
        title: z.string().trim().min(1).max(160),
        inputSummary: z.string().trim().max(500),
        outputContent: z.string().trim().min(1).max(80_000),
      }),
    )
    .min(1)
    .max(6),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.llmUser, user.id);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const parsed = claimSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Misafir çıktısı aktarılamadı.", 400, requestId, request);
    }
    const ids: string[] = [];
    for (const row of parsed.data.outputs) {
      const id = await recordSignedTezgahOutput({
        userId: user.id,
        guest: false,
        toolKey: row.toolKey,
        title: row.title,
        inputSummary: row.inputSummary,
        outputContent: row.outputContent,
      });
      if (id) {
        ids.push(id);
      }
    }
    if (ids.length === 0) {
      return jsonFail("Misafir çıktısı arşive yazılamadı.", 503, requestId, request);
    }
    return jsonOk({ claimed: ids.length, outputIds: ids }, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
