import { requireProvisionedCitizen } from "@/lib/kernel/auth/require-provisioned-citizen";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { rateLimitedJsonResponse } from "@/lib/kernel/security/http-rate-limit";
import { resolveTezgahActor } from "@/lib/tezgah/guest-device";
import { guardTezgahGenerateRate } from "@/lib/tezgah/generate-guard";
import { readTezgahCommandKey } from "@/lib/tezgah/command-key";
import { generatePazaryeriCatalog } from "@/lib/tezgah/pazaryeri/engine";
import { recordSignedTezgahOutput } from "@/lib/tezgah/record-output";
import { clipFormSnapshot } from "@/lib/tezgah/form-snapshot";
import { pazaryeriGenerateRequestSchema } from "@/lib/tezgah/pazaryeri/schema";

/**
 * Pazaryeri katalog fabrikası. Kenar `public`; günlük hak handler'dadır.
 * Yol `/generate` ile bittiği için kenar ayrıca `llmIp` patlama kalkanını uygular.
 * Ayrıştırma, başlık tavanı ve CSV kodda basılır. Cüzdan yazılmaz.
 */
export const auth = "public" as const;

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const parsed = pazaryeriGenerateRequestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Alanları kısa ve net doldur.", 400, requestId, request);
    }
    const command = readTezgahCommandKey(request);
    if (!command.ok) {
      return jsonFail(command.error, 400, requestId, request);
    }
    const user = await requireSession(request).catch(() => null);
    const actor = await resolveTezgahActor(user, request);
    const limited = await guardTezgahGenerateRate(request, actor.userId);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    if (user) {
      await requireProvisionedCitizen(user);
    }
    const result = await generatePazaryeriCatalog({
      actorId: actor.userId,
      guest: actor.guest,
      email: actor.email,
      emailConfirmedAt: actor.emailConfirmedAt,
      request: parsed.data,
      commandKey: command.key,
    });
    if (!result.ok) {
      return jsonFail(result.error, result.status, requestId, request);
    }
    const outputId = await recordSignedTezgahOutput({
      userId: actor.userId,
      guest: actor.guest,
      toolKey: "pazaryeri",
      title: parsed.data.market,
      inputSummary: clipFormSnapshot(parsed.data),
      outputContent: result.csv,
    });
    return jsonOk(
      {
        tool: result.tool,
        filename: result.filename,
        csv: result.csv,
        outputId,
        columns: result.columns,
        rows: result.rows,
        remaining: result.remaining,
        limit: result.limit,
        guest: result.guest,
      },
      200,
      requestId,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
