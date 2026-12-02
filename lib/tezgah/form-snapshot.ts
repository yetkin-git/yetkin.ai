/**
 * Form anlık görüntüsü. Arşiv `inputSummary` alanı en çok 500 karakterdir.
 * Yeniden üretim bu JSON'u okur; düz metin özetler forma yazılmaz.
 */

const KEY = /^[a-zA-Z][a-zA-Z0-9]{0,40}$/;
const CAP = 500;

export function clipFormSnapshot(values: Record<string, unknown>): string {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!KEY.test(key)) {
      continue;
    }
    if (typeof value !== "string" && typeof value !== "number") {
      continue;
    }
    const text = String(value).trim();
    if (!text || key === "tool") {
      continue;
    }
    clean[key] = text.slice(0, 180);
  }
  const keys = Object.keys(clean);
  for (let index = keys.length; index >= 0; index -= 1) {
    const raw = JSON.stringify(clean);
    if (raw.length <= CAP) {
      return raw === "{}" ? "" : raw;
    }
    const drop = keys[index - 1];
    if (!drop) {
      break;
    }
    delete clean[drop];
  }
  return "";
}

export function readFormSnapshot(summary: string): Record<string, string> | null {
  const text = summary.trim();
  if (!text.startsWith("{")) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (KEY.test(key) && typeof value === "string" && value.trim()) {
        out[key] = value.slice(0, 2000);
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}
