#!/usr/bin/env tsx
/**
 * Kullanıcı metninde ton kapısı.
 *
 * 1. Savunma kalıbı (`lib/copy/tone-contract.ts` DEFENSE_PATTERNS) ve
 *    "Hayır." ile açılan SSS cevabı — ALLOW dışında hata.
 * 2. Yasak iç jargon (BANNED_JARGON_TERMS) — ALLOW dışında hata.
 * 3. 25 kelimeyi aşan cümle — bu turda uyarı (çıkış kodunu bozmaz).
 *
 * Yorumlar ve kod kimlikleri taranmaz; yalnız tırnak ve JSX metni.
 * ALLOW: sözleşme gövdesi, mühürlü KVKK, tezgâh promptları, asistan
 * sistem promptu, üretilen belgenin yasal notu.
 *
 *   npm run verify:copy-tone
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  BANNED_JARGON_TERMS,
  DEFENSE_PATTERNS,
  FAQ_REFUSAL_PREFIX,
  MAX_SENTENCE_WORDS,
  TYPOGRAPHY_SPLIT_SUFFIXES,
  TYPOGRAPHY_SUFFIX_TERMS,
  isToneAllowedPath,
} from "../lib/copy/tone-contract";

const ROOT = process.cwd();
const FILE_RE = /\.(ts|tsx)$/;
const SCAN_DIRS = [
  "app/(public)",
  "app/(kernel)",
  "app/layout.tsx",
  "app/manifest.ts",
  "app/llms.txt",
  "components/tezgah",
  "components/hibe",
  "components/commerce",
  "components/career",
  "components/kurumsal",
  "components/rehber",
  "components/dashboard",
  "components/legal",
  "lib/copy",
  "lib/tezgah",
  "lib/yetkinhibe",
  "lib/commerce",
  "lib/career",
  "lib/rehber",
  "lib/pricing",
] as const;

const TR = "A-Za-zÇĞİÖŞÜçğıöşü";

const DEFENSE_RE = new RegExp(DEFENSE_PATTERNS.join("|"), "u");
const FAQ_RE = new RegExp(`^\\s*${FAQ_REFUSAL_PREFIX.replace(".", "\\.")}`);

const STRAIGHT_SUFFIX_TYPOGRAPHY_RE = new RegExp(
  "(?:" + TYPOGRAPHY_SUFFIX_TERMS.map(escapeRegExp).join("|") + ")'[" + TR + "0-9]+|(?<![A-Za-z0-9])(?:2|3)'(?:li|lı|lu|lü)(?![" + TR + "0-9])",
  "gu",
);
const SPLIT_SUFFIX_TYPOGRAPHY_RE = new RegExp(
  "(?:" + TYPOGRAPHY_SPLIT_SUFFIXES.map(escapeRegExp).join("|") + ")(?![" + TR + "0-9])",
  "gu",
);

function correctTypography(bad: string): string {
  return bad.includes("'") ? bad.replace("'", "’") : bad.replace(" ", "’");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function jargonRegExp(term: string): RegExp {
  // Kod kimliği (`PERCENT_BPS`) müşteri cümlesi değildir; yalnız bağımsız BPS yakalanır.
  if (term === "BPS") return /(?<![A-Za-z0-9_])BPS(?![A-Za-z0-9_])/g;
  if (term === "SHA-256") return /SHA-?256/gi;
  if (term === "checksum") return /(?<![A-Za-z0-9])checksum(?![A-Za-z0-9])/gi;
  if (term === "vize") {
    return new RegExp(`(?<!\\/)(?<![${TR}])vize[${TR}]*`, "giu");
  }
  return new RegExp(`(?<![${TR}])${escapeRegExp(term)}[${TR}]*`, "giu");
}

const JARGON_RES = BANNED_JARGON_TERMS.map((term) => ({
  term,
  re: jargonRegExp(term),
}));

type Hit = { line: number; text: string };

function extractTexts(source: string): Hit[] {
  const hits: Hit[] = [];
  let i = 0;
  let line = 1;

  const push = (text: string, at: number) => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return;
    hits.push({ line: at, text: trimmed });
  };

  while (i < source.length) {
    const c = source[i] ?? "";
    if (c === "\n") {
      line += 1;
      i += 1;
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") line += 1;
        i += 1;
      }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      const startLine = line;
      i += 1;
      let text = "";
      while (i < source.length && source[i] !== quote) {
        if (source[i] === "\\") {
          text += source[i + 1] ?? "";
          if (source[i + 1] === "\n") line += 1;
          i += 2;
          continue;
        }
        if (quote === "`" && source[i] === "$" && source[i + 1] === "{") {
          text += " ";
          i += 2;
          let depth = 1;
          while (i < source.length && depth > 0) {
            if (source[i] === "\n") line += 1;
            if (source[i] === "{") depth += 1;
            else if (source[i] === "}") depth -= 1;
            i += 1;
          }
          continue;
        }
        if (source[i] === "\n") line += 1;
        text += source[i];
        i += 1;
      }
      i += 1;
      push(text, startLine);
      continue;
    }
    if (
      c === ">" &&
      source[i + 1] !== "=" &&
      /[A-Za-zÇĞİÖŞÜçğıöşü"']/.test(source[i - 1] ?? "") &&
      /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(source[i + 1] ?? "")
    ) {
        const startLine = line;
        i += 1;
        let text = "";
        while (i < source.length && source[i] !== "<" && source[i] !== "{") {
          if (source[i] === "\n") line += 1;
          text += source[i];
          i += 1;
        }
        push(text, startLine);
        continue;
    }
    i += 1;
  }
  return hits;
}

function rel(file: string): string {
  return relative(ROOT, file).replace(/\\/g, "/");
}

function walk(target: string): string[] {
  if (!existsSync(target)) return [];
  const targetStat = statSync(target);
  if (targetStat.isFile()) {
    return FILE_RE.test(target) && !target.endsWith(".d.ts") ? [target] : [];
  }
  const files: string[] = [];
  for (const entry of readdirSync(target)) {
    const fullPath = join(target, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (entry === "node_modules" || entry === "yetkin_muze") continue;
      files.push(...walk(fullPath));
    } else if (FILE_RE.test(entry) && !entry.endsWith(".d.ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Kod kimliği ve dış sözleşme. Kullanıcı cümlesi değildir:
 * modül yolu, indirme dosya adı, olay kimliği, prompt bölüm anahtarı,
 * çekirdekteki `DATABASE_URL` hata cümlesinin birebir eşleşmesi.
 */
function isMachineToken(text: string): boolean {
  const value = text.trim();
  if (value.startsWith("@/") || value.startsWith("./") || value.startsWith("node:")) return true;
  if (/\.(csv|docx|pdf|png|svg|tsx?)$/i.test(value)) return true;
  if (/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/.test(value)) return true;
  if (value === "DATABASE_URL tanımlı değil.") return true;
  if (value === "görsel brif" || value === "### Görsel brif") return true;
  return false;
}

function longSentences(text: string): string[] {
  if (/[{}=>]|function |import |export |<\/?[a-z]/.test(text)) return [];
  return text
    .split(/[.!?]+/u)
    .map((part) => part.trim())
    .filter((part) => part.split(/\s+/u).filter(Boolean).length > MAX_SENTENCE_WORDS);
}

const issues: string[] = [];
const warnings: string[] = [];

const files = SCAN_DIRS.flatMap((dir) => walk(join(ROOT, dir)));

for (const file of files) {
  const path = rel(file);
  const source = readFileSync(file, "utf8");
  const toneAllowed = isToneAllowedPath(path);
  for (const hit of extractTexts(source)) {
    if (hit.text.includes("</") || hit.text.includes("{/*") || hit.text.includes("className=")) continue;
    if (isMachineToken(hit.text)) continue;
    if (path !== "lib/copy/tone-contract.ts") {
      for (const found of hit.text.matchAll(STRAIGHT_SUFFIX_TYPOGRAPHY_RE)) {
        issues.push(path + ":" + hit.line + " tipografi — `" + found[0] + "` yerine `" + correctTypography(found[0]) + "`");
      }
      for (const found of hit.text.matchAll(SPLIT_SUFFIX_TYPOGRAPHY_RE)) {
        issues.push(path + ":" + hit.line + " tipografi — `" + found[0] + "` yerine `" + correctTypography(found[0]) + "`");
      }
    }
    if (toneAllowed) continue;
    const routeSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(hit.text);
    const defense = DEFENSE_RE.exec(hit.text);
    DEFENSE_RE.lastIndex = 0;
    if (defense?.[0]) {
      issues.push(`${path}:${hit.line} savunma — \`${defense[0]}\``);
    }
    if (FAQ_RE.test(hit.text)) {
      issues.push(`${path}:${hit.line} savunma — \`${FAQ_REFUSAL_PREFIX}\``);
    }
    if (routeSlug) continue;
    for (const jargon of JARGON_RES) {
      jargon.re.lastIndex = 0;
      const found = jargon.re.exec(hit.text);
      if (found?.[0]) {
        issues.push(`${path}:${hit.line} jargon — \`${found[0]}\``);
      }
    }
    for (const sentence of longSentences(hit.text)) {
      const words = sentence.split(/\s+/u).filter(Boolean).length;
      warnings.push(`${path}:${hit.line} uzun cümle (${words} kelime)`);
    }
  }
}

if (warnings.length > 0) {
  const sample = warnings.slice(0, 40).map((row) => `  ! ${row}`);
  const more = warnings.length > 40 ? [`  ! … ${warnings.length - 40} uyarı daha`] : [];
  console.warn(["verify:copy-tone uyarı (uzun cümle, çıkış kodu değil):", ...sample, ...more].join("\n"));
}

if (issues.length > 0) {
  console.error(["verify:copy-tone BAŞARISIZ:", ...issues.map((row) => `  ✗ ${row}`)].join("\n"));
  process.exit(1);
}

console.log(
  `verify:copy-tone OK — ${files.length} dosya, ${issues.length} hata, ${warnings.length} uzun cümle uyarısı (ALLOW dışında).`,
);
