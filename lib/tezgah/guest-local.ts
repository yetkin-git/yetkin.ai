/**
 * Misafir yatırımı. Form taslağı ve üretilen çıktı tarayıcıda durur;
 * oturum açılınca `/api/tezgah/claim-guest` arşive taşır.
 */

import { clipFormSnapshot, readFormSnapshot } from "@/lib/tezgah/form-snapshot";

const DRAFT_PREFIX = "tezgah:draft:";
const OUTPUTS_KEY = "tezgah:guest-outputs";
const GUEST_FIRST_OUTPUT_EVENT_KEY = "tezgah:guest-first-output-emitted";
let memoryFirstOutputEmitted = false;
export const MAX_GUEST_OUTPUTS = 6;
const MAX_OUTPUTS = MAX_GUEST_OUTPUTS;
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

/**
 * Misafir çıktıları sekme kapanınca kaybolmasın diye `localStorage`'da durur;
 * `localStorage` kapalıysa (gizli mod, kota) `sessionStorage`'a düşer.
 * `outputsBoxes()` localStorage'u öne, sessionStorage'u yedek olarak listeler.
 */
function outputsBoxes(): Storage[] {
  if (typeof window === "undefined") {
    return [];
  }
  const boxes: Storage[] = [];
  try {
    boxes.push(window.localStorage);
  } catch {
    // erişilemez
  }
  try {
    boxes.push(window.sessionStorage);
  } catch {
    // erişilemez
  }
  return boxes;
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
  for (const box of outputsBoxes()) {
    const rows = parseGuestOutputs(box.getItem(OUTPUTS_KEY));
    if (rows.length > 0) {
      return rows;
    }
  }
  return [];
}

function parseGuestOutputs(raw: string | null): GuestLocalOutput[] {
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
  const outputContent = input.outputContent.replace(/\u0000/g, "").trim().slice(0, CONTENT_CAP);
  if (!outputContent) {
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
  const next = JSON.stringify([row, ...readGuestOutputs()].slice(0, MAX_OUTPUTS));
  let storedIn: Storage | null = null;
  for (const box of outputsBoxes()) {
    try {
      box.setItem(OUTPUTS_KEY, next);
      storedIn = box;
      break;
    } catch {
      // Kota doluysa sıradaki depoya düş.
    }
  }
  if (!storedIn) {
    return null;
  }
  // localStorage'a yazıldıysa eski oturum kopyası gölgelemesin.
  try {
    if (storedIn === window.localStorage) {
      window.sessionStorage.removeItem(OUTPUTS_KEY);
    }
  } catch {
    // Temizlenemezse okuma localStorage'dan geldiği için zararsız.
  }
  return row;
}

/**
 * Misafir ilk üretim ölçümü için tarayıcı-içi tekilleştirme. Sunucu misafir
 * çıktısını kişiye bağlamadan arşivlemediği için "ilk" bilgisi ancak istemcide
 * dürüst ölçülebilir; anahtar PII taşımaz.
 */
export function markGuestFirstOutputForMeasurement(): boolean {
  if (memoryFirstOutputEmitted) {
    return false;
  }
  for (const box of outputsBoxes()) {
    try {
      if (box.getItem(GUEST_FIRST_OUTPUT_EVENT_KEY)) {
        memoryFirstOutputEmitted = true;
        return false;
      }
    } catch {
      // erişilemez depo atlanır
    }
  }
  memoryFirstOutputEmitted = true;
  for (const box of outputsBoxes()) {
    try {
      box.setItem(GUEST_FIRST_OUTPUT_EVENT_KEY, "1");
      return true;
    } catch {
      // Kota doluysa sonraki depo denenir.
    }
  }
  return true;
}

export function clearGuestOutputs(): void {
  for (const box of outputsBoxes()) {
    try {
      box.removeItem(OUTPUTS_KEY);
    } catch {
      // Silinemezse bir sonraki oturumda yeniden denenir.
    }
  }
}
