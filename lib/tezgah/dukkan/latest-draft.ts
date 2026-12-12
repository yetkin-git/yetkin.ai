/**
 * Web Site Oluşturucu — son üretilen vitrin taslağı.
 * `/tezgah` ↔ `/tezgah/sitelerim` gezisinde önizleme ve yayın kartı kaybolmasın diye
 * `localStorage` (+ yedek `sessionStorage`) altında tutulur.
 */

import type { DukkanLevelId, DukkanSectorId } from "@/lib/tezgah/dukkan/copy";
import type { DukkanSealResult } from "@/lib/tezgah/dukkan/render";
import { stripTemplatePreviewMark } from "@/lib/tezgah/template-preview";

export const DUKKAN_LATEST_DRAFT_KEY = "yetkin_dukkan_latest_draft" as const;

export type DukkanLatestDraftShop = {
  previewHtml: string;
  html: string | null;
  seals: DukkanSealResult[];
  zipBase64: string | null;
  zipFilename: string;
  level: DukkanLevelId;
  request: Record<string, string>;
  businessName: string;
  sector: DukkanSectorId;
  place: string;
  services: string[];
};

export type DukkanLatestDraft = {
  version: 1;
  savedAt: string;
  outputId: string | null;
  values: Record<string, string>;
  shop: DukkanLatestDraftShop;
};

function boxes(): Storage[] {
  if (typeof window === "undefined") {
    return [];
  }
  const out: Storage[] = [];
  try {
    out.push(window.localStorage);
  } catch {
    // Kota / gizli mod.
  }
  try {
    out.push(window.sessionStorage);
  } catch {
    // Kota / gizli mod.
  }
  return out;
}

function isSeal(row: unknown): row is DukkanSealResult {
  if (!row || typeof row !== "object") {
    return false;
  }
  const item = row as DukkanSealResult;
  return (
    typeof item.id === "string" &&
    typeof item.label === "string" &&
    typeof item.passed === "boolean"
  );
}

function isShop(row: unknown): row is DukkanLatestDraftShop {
  if (!row || typeof row !== "object") {
    return false;
  }
  const shop = row as DukkanLatestDraftShop;
  return (
    typeof shop.previewHtml === "string" &&
    shop.previewHtml.length > 0 &&
    (shop.html === null || typeof shop.html === "string") &&
    Array.isArray(shop.seals) &&
    shop.seals.every(isSeal) &&
    (shop.zipBase64 === null || typeof shop.zipBase64 === "string") &&
    typeof shop.zipFilename === "string" &&
    typeof shop.level === "string" &&
    shop.request != null &&
    typeof shop.request === "object" &&
    typeof shop.businessName === "string" &&
    typeof shop.sector === "string" &&
    typeof shop.place === "string" &&
    Array.isArray(shop.services)
  );
}

function parseDraft(raw: string): DukkanLatestDraft | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const row = parsed as DukkanLatestDraft;
    if (row.version !== 1 || typeof row.savedAt !== "string" || !isShop(row.shop)) {
      return null;
    }
    const values =
      row.values && typeof row.values === "object" && !Array.isArray(row.values)
        ? Object.fromEntries(
            Object.entries(row.values).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          )
        : {};
    return {
      version: 1,
      savedAt: row.savedAt,
      outputId: typeof row.outputId === "string" ? row.outputId : null,
      values,
      shop: {
        ...row.shop,
        // ZIP büyük olabilir; geri yüklemede indirme yeniden istenir.
        zipBase64: null,
        services: row.shop.services.filter((line): line is string => typeof line === "string"),
      },
    };
  } catch {
    return null;
  }
}

export function readDukkanLatestDraft(): DukkanLatestDraft | null {
  for (const box of boxes()) {
    try {
      const raw = box.getItem(DUKKAN_LATEST_DRAFT_KEY);
      if (!raw) {
        continue;
      }
      const draft = parseDraft(raw);
      if (draft) {
        return draft;
      }
    } catch {
      // Okunamazsa diğer depoya bak.
    }
  }
  return null;
}

export function writeDukkanLatestDraft(input: {
  shop: DukkanLatestDraftShop;
  values: Record<string, string>;
  outputId?: string | null;
}): DukkanLatestDraft | null {
  const draft: DukkanLatestDraft = {
    version: 1,
    savedAt: new Date().toISOString(),
    outputId: input.outputId ?? null,
    values: { ...input.values },
    shop: {
      ...input.shop,
      // Kota: ZIP'i yazma; önizleme + HTML yeter.
      zipBase64: null,
    },
  };
  const payload = JSON.stringify(draft);
  let wrote = false;
  for (const box of boxes()) {
    try {
      box.setItem(DUKKAN_LATEST_DRAFT_KEY, payload);
      wrote = true;
    } catch {
      // Kota doluysa diğer depoyu dene; üretim yine sürer.
    }
  }
  return wrote ? draft : null;
}

export function clearDukkanLatestDraft(): void {
  for (const box of boxes()) {
    try {
      box.removeItem(DUKKAN_LATEST_DRAFT_KEY);
    } catch {
      // Silinemezse bir sonraki yazım üzerine yazar.
    }
  }
}

/** Yayın / arşiv için temiz HTML: tam teslimat varsa o, yoksa filigransız önizleme. */
export function dukkanDraftPublishableHtml(shop: Pick<DukkanLatestDraftShop, "html" | "previewHtml">): string {
  const full = (shop.html ?? "").trim();
  if (full) {
    return full;
  }
  return stripTemplatePreviewMark(shop.previewHtml).trim();
}

export function dukkanDraftCardTitle(businessName: string): string {
  const name = businessName.trim() || "Vitrin";
  return `Yayına Hazır Son Taslak (${name})`;
}

export function slugifyDukkanBusinessName(name: string): string {
  const trMap: Record<string, string> = {
    ç: "c",
    ğ: "g",
    ı: "i",
    ö: "o",
    ş: "s",
    ü: "u",
  };
  const normalized = name
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (char) => trMap[char] ?? char)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "vitrin";
}
