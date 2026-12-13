import "server-only";

import { TEZGAH_FAIL_MESSAGE } from "@/lib/tezgah/catalog";
import {
  DUKKAN_FILENAME,
  DUKKAN_STRUCTURAL_SEALS,
  DUKKAN_ZIP_FILENAME,
  isDukkanPaidLevel,
  type DukkanLevelId,
  type DukkanSealId,
} from "@/lib/tezgah/dukkan/copy";
import {
  buildDukkanPack,
  inspectDukkanDelivery,
  type DukkanSealResult,
} from "@/lib/tezgah/dukkan/render";
import {
  dukkanGenerateRequestSchema,
  formatDukkanGenerateError,
  readDukkanDraft,
  type DukkanDraft,
  type DukkanGenerateRequest,
} from "@/lib/tezgah/dukkan/schema";
import { peekTezgahQuota, type TezgahLane } from "@/lib/tezgah/quota";
import { openTemplateGate, settleTemplateGate, type TemplateGateMode } from "@/lib/tezgah/template-gate";
import { markTemplatePreview } from "@/lib/tezgah/template-preview";

/**
 * `preview`: yalnız filigranlı `previewHtml` (tüm seviyelerde ücretsiz). `html`, `zipBase64` ve
 * `guide` yoktur. `full`: sunucu hak/kredi doğrulamasından sonra tam HTML ve ZIP döndürür.
 */
export type DukkanGenerateResult =
  | {
      ok: true;
      tool: "dukkan";
      level: DukkanLevelId;
      delivery: "preview" | "full";
      previewHtml: string;
      html: string | null;
      guide: string | null;
      zipBase64: string | null;
      seals: DukkanSealResult[];
      filename: typeof DUKKAN_FILENAME;
      zipFilename: typeof DUKKAN_ZIP_FILENAME;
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

export type GenerateDukkanDeps = {
  now?: () => Date;
  renderPack?: (draft: DukkanDraft) => {
    html: string;
    guide: string;
    zip: Uint8Array;
    zipFilename: typeof DUKKAN_ZIP_FILENAME;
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
 * Web Site Oluşturucu (Basit / Standart / Kurumsal). Şablon basımı; AI maliyeti yoktur.
 *
 * Ticari kapı (sunucuda):
 * - Her seviye + `delivery: "preview"`: ücretsiz, hak düşmez. Yalnız filigranlı önizleme döner.
 * - **Basit** + `delivery: "download"`: ortak üretim hakkı veya kredi düşer; tam HTML/ZIP döner.
 * - **Standart / Kurumsal** + `delivery: "download"`: Tezgâh Pro penceresi veya tekil kredi.
 *   Ücretsiz havuz düşmez; ücretsiz hak kapıyı açmaz. Başarıda tam teslimat döner.
 *
 * Yapısal mühürler geçmezse ya da sayfa 500 KB ve üstündeyse üretim reddedilir; bu durumda hak düşmez.
 * Sahte 100/100 hız skoru yoktur. Cüzdana yalnız kredi hattı başarı sonrası yazılır.
 */
export async function generateDukkanPage(
  input: {
    actorId: string;
    guest: boolean;
    request: DukkanGenerateRequest;
    commandKey?: string | null;
    email?: string | null;
    emailConfirmedAt?: string | null;
  },
  deps: GenerateDukkanDeps = {},
): Promise<DukkanGenerateResult> {
  const now = deps.now?.() ?? new Date();
  const identity = { email: input.email, emailConfirmedAt: input.emailConfirmedAt };
  const open = await peekTezgahQuota(input.actorId, input.guest, now, "lite", identity);
  const fail = (
    error: string,
    status: 400 | 402 | 429 | 503,
    counters: { remaining: number; limit: number } = open,
  ): DukkanGenerateResult => ({
    ok: false,
    error,
    status,
    remaining: counters.remaining,
    limit: counters.limit,
    guest: input.guest,
  });

  const parsed = dukkanGenerateRequestSchema.safeParse(input.request);
  if (!parsed.success) {
    return fail(formatDukkanGenerateError(parsed.error), 400);
  }
  const draft = readDukkanDraft(parsed.data);
  if (!draft) {
    return fail("Alanları kısa ve net doldur.", 400);
  }

  const paidLevel = isDukkanPaidLevel(draft.level);
  const wantsDownload = parsed.data.delivery === "download";

  const renderPack = deps.renderPack ?? buildDukkanPack;
  let pack: ReturnType<typeof buildDukkanPack>;
  try {
    pack = renderPack(draft);
  } catch {
    return fail(TEZGAH_FAIL_MESSAGE, 503);
  }
  const inspected = inspectDukkanDelivery(pack.html, draft.level);
  if (!inspected.ok) {
    return fail(TEZGAH_FAIL_MESSAGE, 503);
  }

  // Filigranlı önizleme: tüm seviyelerde ücretsiz, hak düşmez, temiz çıktı verilmez.
  if (!wantsDownload) {
    return {
      ok: true,
      tool: "dukkan",
      level: draft.level,
      delivery: "preview",
      previewHtml: markTemplatePreview(pack.html),
      html: null,
      guide: null,
      zipBase64: null,
      seals: inspected.seals,
      filename: DUKKAN_FILENAME,
      zipFilename: pack.zipFilename,
      lane: "preview",
      remaining: open.remaining,
      limit: open.limit,
      guest: input.guest,
    };
  }

  const mode: TemplateGateMode = paidLevel ? "paid" : "download";
  const gate = await openTemplateGate({
    actorId: input.actorId,
    guest: input.guest,
    now,
    mode,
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
    tool: "dukkan",
    level: draft.level,
    delivery: "full",
    previewHtml: pack.html,
    html: pack.html,
    guide: pack.guide,
    zipBase64: bytesToBase64(pack.zip),
    seals: inspected.seals,
    filename: DUKKAN_FILENAME,
    zipFilename: pack.zipFilename,
    lane: gate.slot.lane,
    remaining: gate.slot.remaining,
    limit: gate.slot.limit,
    guest: input.guest,
  };
}

export function dukkanSealLabels(): readonly { id: DukkanSealId; label: string }[] {
  return DUKKAN_STRUCTURAL_SEALS;
}
