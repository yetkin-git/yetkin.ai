import { requireProvisionedCitizen } from "@/lib/kernel/auth/require-provisioned-citizen";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { rateLimitedJsonResponse } from "@/lib/kernel/security/http-rate-limit";
import { resolveTezgahActor } from "@/lib/tezgah/guest-device";
import { guardTezgahGenerateRate } from "@/lib/tezgah/generate-guard";
import { readTezgahCommandKey } from "@/lib/tezgah/command-key";
import { generateMobilPage } from "@/lib/tezgah/mobil/engine";
import { recordSignedTezgahOutput } from "@/lib/tezgah/record-output";
import { clipFormSnapshot } from "@/lib/tezgah/form-snapshot";
import { mobilGenerateRequestSchema } from "@/lib/tezgah/mobil/schema";

/**
 * Mobil Vitrin (PWA) Oluşturucu — 8. istasyon. Kenar `public`; hak/kredi kapısı motordadır
 * (`generateMobilPage`): önizleme ücretsiz, HTML/manifest/ZIP indirmesi hak/kredi ister.
 * Yol `/generate` ile bittiği için kenar ayrıca `llmIp` patlama kalkanını uygular.
 * Sayfa, manifest ve simgeler şablondan basılır. Arşiv ve cüzdan yalnız tam teslimatta yazılır.
 */
export const auth = "public" as const;

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const parsed = mobilGenerateRequestSchema.safeParse(await request.json().catch(() => ({})));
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
    const result = await generateMobilPage({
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
    const outputId =
      result.delivery === "full" && result.html
        ? await recordSignedTezgahOutput({
            userId: actor.userId,
            guest: actor.guest,
            toolKey: "mobil",
            title: parsed.data.businessName,
            inputSummary: clipFormSnapshot(parsed.data),
            outputContent: result.html,
          })
        : null;
    return jsonOk(
      {
        tool: result.tool,
        delivery: result.delivery,
        previewHtml: result.previewHtml,
        html: result.html,
        manifest: result.manifest,
        guide: result.guide,
        zipBase64: result.zipBase64,
        outputId,
        seals: result.seals,
        filename: result.filename,
        zipFilename: result.zipFilename,
        lane: result.lane,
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
