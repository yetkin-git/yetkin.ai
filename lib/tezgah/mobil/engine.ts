import "server-only";

import { TEZGAH_FAIL_MESSAGE } from "@/lib/tezgah/catalog";
import {
  MOBIL_FILENAME,
  MOBIL_STRUCTURAL_SEALS,
  MOBIL_ZIP_FILENAME,
  type MobilSealId,
} from "@/lib/tezgah/mobil/copy";
import {
  buildMobilPack,
  inspectMobilDelivery,
  type MobilSealResult,
} from "@/lib/tezgah/mobil/render";
import {
  mobilGenerateRequestSchema,
  readMobilDraft,
  type MobilDraft,
  type MobilGenerateRequest,
} from "@/lib/tezgah/mobil/schema";
import { peekTezgahQuota, type TezgahLane } from "@/lib/tezgah/quota";
import { openTemplateGate, settleTemplateGate } from "@/lib/tezgah/template-gate";
import { markTemplatePreview } from "@/lib/tezgah/template-preview";

/**
 * `preview`: yalnız filigranlı telefon önizlemesi (`previewHtml`). `html`, `manifest`, `guide` ve
 * `zipBase64` yoktur. `full`: sunucu hak/kredi doğrulamasından sonra tam paketi döndürür.
 */
export type MobilGenerateResult =
  | {
      ok: true;
      tool: "mobil";
      delivery: "preview" | "full";
      previewHtml: string;
      html: string | null;
      manifest: string | null;
      guide: string | null;
      zipBase64: string | null;
      seals: MobilSealResult[];
      filename: typeof MOBIL_FILENAME;
      zipFilename: typeof MOBIL_ZIP_FILENAME;
      lane: TezgahLane | "preview";
      remaining: number;
      limit: number;
      guest: boolean;
    }
  | {
      ok: false;
      error: string;
      status: 400 | 402 | 429 | 503;
      remaining: number;
      limit: number;
      guest: boolean;
    };

export type GenerateMobilDeps = {
  now?: () => Date;
  renderPack?: (draft: MobilDraft) => {
    html: string;
    manifest: string;
    guide: string;
    zip: Uint8Array;
    zipFilename: typeof MOBIL_ZIP_FILENAME;
  };
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * Mobil Vitrin (PWA) basımı. Şablon basar; AI maliyeti yoktur.
 *
 * Ticari kapı Web Site Oluşturucu Basit seviyesiyle aynıdır:
 * - `delivery: "preview"`: ücretsiz, hak düşmez; yalnız filigranlı önizleme döner.
 * - `delivery: "download"`: ortak üretim hakkı veya kredi düşer; tam HTML, manifest ve ZIP döner.
 *
 * Yapısal mühürler (manifest ve alt çubuk dahil) geçmezse ya da sayfa 500 KB ve üstündeyse reddedilir;
 * bu durumda hak düşmez. Sahte hız skoru yoktur.
 */
export async function generateMobilPage(
  input: {
    actorId: string;
    guest: boolean;
    request: MobilGenerateRequest;
    commandKey?: string | null;
    email?: string | null;
    emailConfirmedAt?: string | null;
  },
  deps: GenerateMobilDeps = {},
): Promise<MobilGenerateResult> {
  const now = deps.now?.() ?? new Date();
  const identity = { email: input.email, emailConfirmedAt: input.emailConfirmedAt };
  const open = await peekTezgahQuota(input.actorId, input.guest, now, "lite", identity);
  const fail = (
    error: string,
    status: 400 | 402 | 429 | 503,
    counters: { remaining: number; limit: number } = open,
  ): MobilGenerateResult => ({
    ok: false,
    error,
    status,
    remaining: counters.remaining,
    limit: counters.limit,
    guest: input.guest,
  });

  const parsed = mobilGenerateRequestSchema.safeParse(input.request);
  if (!parsed.success) {
    return fail("Alanları kısa ve net doldur.", 400);
  }
  const draft = readMobilDraft(parsed.data);
  if (!draft) {
    return fail("Alanları kısa ve net doldur.", 400);
  }

  const renderPack = deps.renderPack ?? buildMobilPack;
  let pack: ReturnType<typeof buildMobilPack>;
  try {
    pack = renderPack(draft);
  } catch {
    return fail(TEZGAH_FAIL_MESSAGE, 503);
  }
  const inspected = inspectMobilDelivery(pack.html, pack.manifest);
  if (!inspected.ok) {
    return fail(TEZGAH_FAIL_MESSAGE, 503);
  }

  if (parsed.data.delivery !== "download") {
    return {
      ok: true,
      tool: "mobil",
      delivery: "preview",
      previewHtml: markTemplatePreview(pack.html),
      html: null,
      manifest: null,
      guide: null,
      zipBase64: null,
      seals: inspected.seals,
      filename: MOBIL_FILENAME,
      zipFilename: pack.zipFilename,
      lane: "preview",
      remaining: open.remaining,
      limit: open.limit,
      guest: input.guest,
    };
  }

  const gate = await openTemplateGate({
    actorId: input.actorId,
    guest: input.guest,
    now,
    mode: "download",
    request: input.request,
    commandKey: input.commandKey,
    email: input.email,
    emailConfirmedAt: input.emailConfirmedAt,
  });
  if (!gate.ok) {
    return fail(gate.error, gate.status, gate);
  }
  const settled = await settleTemplateGate({
    actorId: input.actorId,
    guest: input.guest,
    now,
    slot: gate.slot,
    request: input.request,
    commandKey: input.commandKey,
  });
  if (!settled.ok) {
    return fail(settled.error, settled.status, { remaining: gate.slot.remaining, limit: gate.slot.limit });
  }

  return {
    ok: true,
    tool: "mobil",
    delivery: "full",
    previewHtml: pack.html,
    html: pack.html,
    manifest: pack.manifest,
    guide: pack.guide,
    zipBase64: bytesToBase64(pack.zip),
    seals: inspected.seals,
    filename: MOBIL_FILENAME,
    zipFilename: pack.zipFilename,
    lane: gate.slot.lane,
    remaining: gate.slot.remaining,
    limit: gate.slot.limit,
    guest: input.guest,
  };
}

export function mobilSealLabels(): readonly { id: MobilSealId; label: string }[] {
  return MOBIL_STRUCTURAL_SEALS;
}
