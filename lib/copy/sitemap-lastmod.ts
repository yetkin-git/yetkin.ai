/**
 * Site haritası `lastmod`.
 * İstek saati yazılmaz: her çağrıda `new Date()` Google'ın alanı yok saymasına yol açar.
 * Sıra: açık `SITE_CONTENT_REVISED_AT` ortam günü, yoksa içerik dosyalarının
 * değişim günü (UTC), onun da alt sınırı editöryal mühür `SITE_CONTENT_REVISED_AT`.
 */

import { statSync } from "node:fs";
import { join } from "node:path";
import { SITE_CONTENT_REVISED_AT } from "@/lib/copy/seo";

/**
 * İçerik saati kaynakları. `statSync` argümanı dize sabiti olmak zorunda:
 * döngü değişkeni veya fonksiyon parametresi `@vercel/nft` izini tüm projeye yayar
 * («Dynamic filesystem access causes tracing of the whole project»).
 */
const CONTENT_CLOCK_IDS = ["seo", "legal", "json-ld", "limits", "pilot", "sitemap", "guides", "glossary"] as const;

type ContentClockId = (typeof CONTENT_CLOCK_IDS)[number];

function contentClockMtimeMs(id: ContentClockId): number | null {
  try {
    switch (id) {
      case "seo":
        return statSync(join(process.cwd(), "lib/copy/seo.ts")).mtimeMs;
      case "legal":
        return statSync(join(process.cwd(), "lib/copy/legal-launch.ts")).mtimeMs;
      case "json-ld":
        return statSync(join(process.cwd(), "lib/copy/json-ld.ts")).mtimeMs;
      case "limits":
        return statSync(join(process.cwd(), "lib/junior/limits.ts")).mtimeMs;
      case "pilot":
        return statSync(join(process.cwd(), "lib/academy/pilot-sku.ts")).mtimeMs;
      case "sitemap":
        return statSync(join(process.cwd(), "app/sitemap.ts")).mtimeMs;
      case "guides":
        return statSync(join(process.cwd(), "lib/copy/guides.ts")).mtimeMs;
      case "glossary":
        return statSync(join(process.cwd(), "lib/copy/glossary.ts")).mtimeMs;
      default: {
        const unreachable: never = id;
        return unreachable;
      }
    }
  } catch {
    // dosya yoksa bu saat kaynağı düşer
    return null;
  }
}

let cached: Date | null = null;

function utcDay(ms: number): Date {
  const day = new Date(ms);
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

function parseEnvDay(raw: string | null | undefined): Date | null {
  const value = raw?.trim() ?? "";
  if (!value) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}(?:T[\d:.+-Z]+)?$/u.test(value)) {
    return null;
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return utcDay(parsed);
}

export function resolveSitemapLastModified(input: {
  floor: Date;
  envStamp: string | null;
  fileMtimesMs: readonly number[];
  nowMs: number;
}): Date {
  const nowDay = utcDay(input.nowMs);
  const envDay = parseEnvDay(input.envStamp);
  if (envDay) {
    return envDay.getTime() > nowDay.getTime() ? nowDay : envDay;
  }
  let newest = utcDay(input.floor.getTime()).getTime();
  for (const ms of input.fileMtimesMs) {
    if (!Number.isFinite(ms)) {
      continue;
    }
    const day = utcDay(ms).getTime();
    if (day > newest) {
      newest = day;
    }
  }
  if (newest > nowDay.getTime()) {
    return nowDay;
  }
  return new Date(newest);
}

export function readPublicArticleCopyLastModified(
  id: "guides" | "glossary",
  env: NodeJS.ProcessEnv = process.env,
): Date {
  const mtimeMs = contentClockMtimeMs(id);
  return resolveSitemapLastModified({
    floor: SITE_CONTENT_REVISED_AT,
    envStamp: env.SITE_CONTENT_REVISED_AT ?? null,
    fileMtimesMs: mtimeMs === null ? [] : [mtimeMs],
    nowMs: Date.now(),
  });
}

export function readSitemapLastModified(env: NodeJS.ProcessEnv = process.env): Date {
  const useCache = env === process.env;
  if (useCache && cached) {
    return cached;
  }
  const fileMtimesMs: number[] = [];
  for (const id of CONTENT_CLOCK_IDS) {
    const mtimeMs = contentClockMtimeMs(id);
    if (mtimeMs !== null) {
      fileMtimesMs.push(mtimeMs);
    }
  }
  const stamp = resolveSitemapLastModified({
    floor: SITE_CONTENT_REVISED_AT,
    envStamp: env.SITE_CONTENT_REVISED_AT ?? null,
    fileMtimesMs,
    nowMs: Date.now(),
  });
  if (useCache) {
    cached = stamp;
  }
  return stamp;
}
