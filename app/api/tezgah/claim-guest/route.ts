import { createHash } from "node:crypto";
import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { getPrisma } from "@/lib/kernel/db";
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
 * Kota düşmez. Aynı oturumun son kayıtlarıyla birebir aynı içerik tekrar
 * gelirse yeni satır açılmaz (çift sekme / retry kaynaklı mükerrer koruması).
 * İstemci başarılı yanıtta yerel listeyi siler.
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

type ClaimRow = z.infer<typeof claimSchema>["outputs"][number];

/** Son kayıtlarla karşılaştırma penceresi; eski geçmiş taranmaz. */
const CLAIM_DEDUPE_WINDOW = 60;

function claimFingerprint(row: {
  toolKey: string;
  title: string;
  inputSummary: string;
  outputContent: string;
}): string {
  const clean = (value: string) => value.replace(/\u0000/g, "").trim();
  return createHash("sha256")
    .update(
      [clean(row.toolKey), clean(row.title), clean(row.inputSummary), clean(row.outputContent)].join("\n"),
    )
    .digest("hex");
}

/** Kullanıcının son çıktılarını çekip parmak izlerini döndürür; DB yoksa boş küme. */
async function recentClaimFingerprints(userId: string): Promise<Set<string>> {
  if (!process.env.DATABASE_URL?.trim()) {
    return new Set();
  }
  try {
    const recent = await getPrisma().tezgahOutput.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: CLAIM_DEDUPE_WINDOW,
      select: { toolKey: true, title: true, inputSummary: true, outputContent: true },
    });
    return new Set(recent.map(claimFingerprint));
  } catch {
    // Dedupe okunamazsa kayıt akışı sürer; mükerrer satır riski kabul edilir.
    return new Set();
  }
}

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
    const seen = await recentClaimFingerprints(user.id);
    const ids: string[] = [];
    let skippedDuplicates = 0;
    for (const row of parsed.data.outputs as ClaimRow[]) {
      const fingerprint = claimFingerprint(row);
      if (seen.has(fingerprint)) {
        skippedDuplicates += 1;
        continue;
      }
      const id = await recordSignedTezgahOutput({
        userId: user.id,
        guest: false,
        toolKey: row.toolKey,
        title: row.title,
        inputSummary: row.inputSummary,
        outputContent: row.outputContent,
      });
      if (id) {
        seen.add(fingerprint);
        ids.push(id);
      }
    }
    if (ids.length === 0 && skippedDuplicates === 0) {
      return jsonFail("Misafir çıktısı arşive yazılamadı.", 503, requestId, request);
    }
    return jsonOk(
      { claimed: ids.length, skippedDuplicates, outputIds: ids },
      200,
      requestId,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
