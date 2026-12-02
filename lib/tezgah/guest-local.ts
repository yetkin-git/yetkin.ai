/**
 * Misafir yatırımı. Form taslağı ve üretilen çıktı tarayıcıda durur;
 * oturum açılınca `/api/tezgah/claim-guest` arşive taşır.
 */

import { clipFormSnapshot, readFormSnapshot } from "@/lib/tezgah/form-snapshot";

const DRAFT_PREFIX = "tezgah:draft:";
const OUTPUTS_KEY = "tezgah:guest-outputs";
const MAX_OUTPUTS = 6;
const CONTENT_CAP = 80_000;

export type GuestLocalOutput = {
  id: string;
  toolKey: string;
  title: string;
  inputSummary: string;
  outputContent: string;
  createdAt: string;
};

function storage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readTezgahDraft(toolId: string): Record<string, string> | null {
  const raw = storage()?.getItem(`${DRAFT_PREFIX}${toolId}`);
  if (!raw) {
    return null;
  }
  return readFormSnapshot(raw);
}

export function writeTezgahDraft(toolId: string, values: Record<string, string>): void {
  const box = storage();
  if (!box) {
    return;
  }
  const snapshot = clipFormSnapshot(values);
  const key = `${DRAFT_PREFIX}${toolId}`;
  try {
    if (!snapshot) {
      box.removeItem(key);
      return;
    }
    box.setItem(key, snapshot);
  } catch {
    // Kota doluysa üretim yine sürer; taslak o oturumda kalır.
  }
}

export function readGuestOutputs(): GuestLocalOutput[] {
  const raw = storage()?.getItem(OUTPUTS_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((row): row is GuestLocalOutput => {
      if (!row || typeof row !== "object") {
        return false;
      }
      const item = row as GuestLocalOutput;
      return (
        typeof item.id === "string" &&
        item.id.startsWith("local:") &&
        typeof item.toolKey === "string" &&
        typeof item.title === "string" &&
        typeof item.outputContent === "string"
      );
    });
  } catch {
    return [];
  }
}

export function rememberGuestOutput(input: {
  toolKey: string;
  title: string;
  values: Record<string, string>;
  outputContent: string;
}): GuestLocalOutput | null {
  const box = storage();
  const outputContent = input.outputContent.replace(/\u0000/g, "").trim().slice(0, CONTENT_CAP);
  if (!box || !outputContent) {
    return null;
  }
  const row: GuestLocalOutput = {
    id: `local:${crypto.randomUUID()}`,
    toolKey: input.toolKey.slice(0, 40),
    title: input.title.trim().slice(0, 160) || "Tezgâh çıktısı",
    inputSummary: clipFormSnapshot(input.values),
    outputContent,
    createdAt: new Date().toISOString(),
  };
  const next = [row, ...readGuestOutputs()].slice(0, MAX_OUTPUTS);
  try {
    box.setItem(OUTPUTS_KEY, JSON.stringify(next));
  } catch {
    return null;
  }
  return row;
}

export function clearGuestOutputs(): void {
  try {
    storage()?.removeItem(OUTPUTS_KEY);
  } catch {
    // Silinemezse bir sonraki oturumda yeniden denenir.
  }
}
