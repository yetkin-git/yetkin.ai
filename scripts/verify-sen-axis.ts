#!/usr/bin/env tsx
/**
 * Tarama: app + components + lib/copy + lib/tezgah + lib/yetkinhibe (yetkin_muze yok; 410 sen-voice hariç).
 * Yasak: siz kaçakları (hesabınız, cüzdanınız, hoş geldiniz, Bakiyeniz…) ve
 * `seçiniz/yazın/adınızı/freelancer` gibi ikinci tekil şahıs kılıklı emir kipleri.
 *
 * Ş9 / B-07 — `lib/tezgah` kapsam dışı kaldığı için hibe sihirbazının alan
 * tanımlarındaki `"yazınız"` / `"seçiniz"` metinleri kapıdan kaçıyordu. Aynı
 * gerekçe `lib/yetkinhibe` için de geçerlidir: başlık, not ve kopya metinleri orada.
 *
 *   npm run verify:sen-axis
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const FILE_RE = /\.(ts|tsx)$/;
const SCAN_DIRS = [
  "app",
  "components",
  "lib/copy",
  "lib/tezgah",
  "lib/yetkinhibe",
  "lib/rehber",
  "lib/career",
  "lib/commerce",
] as const;

/** 410 envanteri — canlı `lib/copy/sen-voice` tavanında yoktur. Kaynak `archived/`. */
const FROZEN_SEN_VOICE = new Set([
  "archived/lib/copy/sen-voice/arena.ts",
  "archived/lib/copy/sen-voice/devlabs.ts",
  "archived/lib/copy/sen-voice/hibe.ts",
  "archived/lib/copy/sen-voice/junior.ts",
  "archived/lib/copy/sen-voice/kurumsal.ts",
  "archived/lib/copy/sen-voice/pazaryeri.ts",
  "archived/lib/copy/sen-voice/social.ts",
  "archived/lib/copy/sen-voice/studio.ts",
]);

/**
 * M-01 — bilinçli `siz` istisnası: **mühürlü hukuki metin**.
 *
 * `lib/copy/junior-guardian-notice.ts` 6698 sayılı KVKK kapsamında **veliye**
 * sunulan resmî aydınlatma metnidir. Üç nedenle `sen` aksına çevrilmez:
 *
 * 1. **Hukuki dil**: KVKK aydınlatması resmî muhatap dilidir; "siz" burada marka
 *    aksı değil hukuk dilidir. "sen" aksına çevirmek metni hukuken zayıflatır.
 * 2. **Mühür**: gövdenin SHA-256 özeti `lib/junior/guardian-notice.ts` içinde
 *    sabittir ve **veli onayı bu sürüme bağlıdır**. Metin değişirse sürüm artar,
 *    tüm velilerin yeniden onayı gerekir (yürürlükteki Junior pilotu kapanır).
 * 3. **Native istemci**: `apps/rail-is/.../JuniorProfileScreen.tsx` sürüm dizesini
 *    sabit taşır; sunucu sürümü artsa da istemci güncellenene kadar uyumsuz kalır.
 *
 * Bu yüzden dosya tarama dışında tutulur — **gizlenmez**, sicile yazılır. Metin
 * gerçekten değişecekse sıra: yeni sürüm + yeni özet + native istemci sürümü +
 * veli yeniden onayı. Marka kopyası değişikliği bu sırayı atlayamaz.
 */
const FROZEN_LEGAL_SEN_EXCEPTIONS = new Set([
  "lib/copy/junior-guardian-notice.ts",
  // Sözleşme gövdesi resmî muhatap dilini korur (§5.4). Marka aksı bu dosyaya yazılmaz.
  "lib/copy/legal-launch.ts",
]);

const SIZ_LEAKS = [
  "hesabınız",
  "cüzdanınız",
  "hoş geldiniz",
  "Hoş geldiniz",
  "Bakiyeniz",
  "kullanabilirsiniz",
  "Kimliğiniz",
  "hesabınıza",
  "yapabilirsiniz",
  "dönebilirsiniz",
  "kutunuzu",
  "e-postanıza",
  "profilinizi",
  "rehberleriniz",
  "bakiyenizi",
  "Paranız",
  "üretiminiz",
  "korunursunuz",
  "kopyalayın",
  "unutmayın",
  "kilitleyin",
  "dağıtın",
  "Hesap açın",
  "mühürleyin",
  "sizi buraya",
  // E-Ticaret Faz 1 (O-01) — commerce yüzeyindeki siz kaçakları.
  "hakkınız",
  "yazınız",
];

/**
 * M-01 (Tedavi) — mühür kapsamı genişletildi.
 *
 * Önceki liste 21 kalıptı ve **en görünür ihlali görmüyordu**: ana sayfa H1'i
 * "İşinizi Büyüten…" idi, listede "İşinizi" yoktu.
 *
 * Düz `includes` yerine **kelime sınırlı regex**: "görün" gibi kısa kalıplar
 * "görünür", "görünüm" içinde de eşleşip yüzlerce yanlış alarm üretiyordu.
 * Yeni kalıplar Türkçe sonek taşıyabilir (`açın` → `açınca` hariç tutulur),
 * bu yüzden sınır `(?<![A-Za-zÇĞİÖŞÜçğıöşü])` / `(?![A-Za-zÇĞİÖŞÜçğıöşü])`.
 */
const SIZ_LEAK_WORDS = [
  "İşinizi",
  "işletmenize",
  "siparişlerinizi",
  "stoklarınızı",
  "bakiyenize",
  "dönüş yapıyoruz",
  "anlayın",
  "açın",
  "görün",
  "seçiniz",
  "yazınız",
  // Kelime sınırlı: CSS `box-sizing` gibi teknik dizgiler yanlış alarm üretmez.
  "sizin",
  "Adınızı",
  "dönersiniz",
  "fikrinizi",
  "işletmenizin",
  "ürünlerinizi",
] as const;

/**
 * Ş9 / B-07 — çok kelimeli kalıplar. `Freelancer` tek başına yasaklanmaz: oda ve
 * meslek adıdır. Yasak olan, bireysel KOBİ'ye "freelancer" diyen **alan etiketi**dir.
 */
const SIZ_LEAK_PHRASES = ["Freelancer adı", "Freelancer adınız"] as const;

const TR_LETTERS = "A-Za-zÇĞİÖŞÜçğıöşü";

/**
 * Ekli siz biçimleri. Kök sözcük (`sizin`) yetmez: "Sitenizin", "eksiklerinizi",
 * "Cüzdanınızdaki", "kartınıza", "giriniz" sonekin üstüne hâl eki bindirir.
 * `size` JSX prop'u (`size="sm"`) ve CSS (`size-4`) eşleşmez.
 * `yalnız` / `deniz` / `henüz` yanlış pozitiftir.
 */
const SIZ_PRONOUN_SOURCE = "sizin|size|sizi|sizden";
const SIZ_SUFFIX_SOURCE =
  "(?:nız|niz|nuz|nüz|yınız|yiniz|unuz|ünüz|ınız|iniz)(?:daki|deki|taki|teki|dan|den|tan|ten|da|de|ta|te|nın|nin|nun|nün|nı|ni|nu|nü|ın|in|un|ün|ki|[aeıiuü])?";

const SIZ_FORM_RE = new RegExp(
  `(?<![${TR_LETTERS}_.:\\[\\]-])(?:${SIZ_PRONOUN_SOURCE})(?:le|la)?(?![${TR_LETTERS}_:=\\[\\]\\-])|(?:${SIZ_SUFFIX_SOURCE})(?![${TR_LETTERS}])`,
  "gu",
);

const SIZ_FALSE_STEMS = ["yalnız", "deniz", "henüz"] as const;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SIZ_LEAK_PATTERNS: readonly { needle: string; re: RegExp }[] = [
  ...SIZ_LEAKS,
  ...SIZ_LEAK_WORDS,
].map((needle) => ({
  needle,
  re: new RegExp(`(?<![${TR_LETTERS}])${escapeRegExp(needle)}(?![${TR_LETTERS}])`, "u"),
}));

const LIVE_FROZEN_SEN_VOICE = [
  "arena.ts",
  "devlabs.ts",
  "hibe.ts",
  "junior.ts",
  "kurumsal.ts",
  "pazaryeri.ts",
  "social.ts",
  "studio.ts",
] as const;

const issues: string[] = [];

for (const name of LIVE_FROZEN_SEN_VOICE) {
  const live = join(ROOT, "lib/copy/sen-voice", name);
  if (existsSync(live)) {
    issues.push(`canlı sen-voice donmuş oda — arşive çek: lib/copy/sen-voice/${name}`);
  }
}

function rel(file: string): string {
  return relative(ROOT, file).replace(/\\/g, "/");
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (entry === "node_modules" || entry === "yetkin_muze" || entry === "yetkin.ai") {
        continue;
      }
      files.push(...walk(fullPath));
    } else if (FILE_RE.test(entry)) {
      files.push(fullPath);
    }
  }
  return files;
}

const files = SCAN_DIRS.flatMap((dir) => walk(join(ROOT, dir))).filter((file) => {
  const path = rel(file);
  return !FROZEN_SEN_VOICE.has(path) && !FROZEN_LEGAL_SEN_EXCEPTIONS.has(path);
});

const KNOWN_SIZ_NEEDLES = new Set<string>([...SIZ_LEAKS, ...SIZ_LEAK_WORDS, ...SIZ_LEAK_PHRASES]);

function wordAt(source: string, index: number): string {
  let start = index;
  let end = index;
  const letter = new RegExp(`[${TR_LETTERS}]`, "u");
  while (start > 0 && letter.test(source[start - 1] ?? "")) start -= 1;
  while (end < source.length && letter.test(source[end] ?? "")) end += 1;
  return source.slice(start, end);
}

function isFalseSizStem(word: string): boolean {
  const lower = word.toLocaleLowerCase("tr-TR");
  if (lower.endsWith("deniz") || lower.endsWith("kronize")) return true;
  return SIZ_FALSE_STEMS.some((stem) => lower === stem || lower.startsWith(stem));
}

/**
 * Ekli biçim yalnız kullanıcı metninde aranır.
 * `const size` / `size="sm"` koddur; `size` zamiri tırnak veya JSX içindeyse kaçar.
 */
function extractUserTexts(source: string): string[] {
  const texts: string[] = [];
  let i = 0;
  const push = (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length > 0) texts.push(trimmed);
  };
  while (i < source.length) {
    const c = source[i] ?? "";
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      i += 1;
      let text = "";
      while (i < source.length && source[i] !== quote) {
        if (source[i] === "\\") {
          text += source[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (quote === "`" && source[i] === "$" && source[i + 1] === "{") {
          text += " ";
          i += 2;
          let depth = 1;
          while (i < source.length && depth > 0) {
            if (source[i] === "{") depth += 1;
            else if (source[i] === "}") depth -= 1;
            i += 1;
          }
          continue;
        }
        text += source[i];
        i += 1;
      }
      i += 1;
      push(text);
      continue;
    }
    if (
      c === ">" &&
      source[i + 1] !== "=" &&
      /[A-Za-zÇĞİÖŞÜçğıöşü"']/.test(source[i - 1] ?? "") &&
      /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(source[i + 1] ?? "")
    ) {
        i += 1;
        let text = "";
        while (i < source.length && source[i] !== "<" && source[i] !== "{") {
          text += source[i];
          i += 1;
        }
        push(text);
        continue;
    }
    i += 1;
  }
  return texts;
}

/** Metin dosyası yorum satırlarını da taşır; yorumda kaçak da kaçaktır. */
for (const file of files) {
  const source = readFileSync(file, "utf8");
  const path = rel(file);
  for (const pattern of SIZ_LEAK_PATTERNS) {
    pattern.re.lastIndex = 0;
    if (pattern.re.test(source)) {
      issues.push(`${path}: siz kaçağı — \`${pattern.needle}\``);
    }
  }
  for (const phrase of SIZ_LEAK_PHRASES) {
    if (source.includes(phrase)) {
      issues.push(`${path}: siz kaçağı — \`${phrase}\``);
    }
  }

  const seenForms = new Set<string>();
  for (const visible of extractUserTexts(source)) {
    if (visible.includes("</") || visible.includes("{/*") || visible.includes("className=")) continue;
    SIZ_FORM_RE.lastIndex = 0;
    for (const match of visible.matchAll(SIZ_FORM_RE)) {
      const index = match.index ?? 0;
      const word = wordAt(visible, index);
      if (isFalseSizStem(word)) continue;
      const token = match[0] ?? "";
      if (!token || seenForms.has(token) || KNOWN_SIZ_NEEDLES.has(token)) continue;
      seenForms.add(token);
      issues.push(`${path}: siz kaçağı — \`${token}\``);
    }
  }
}

if (issues.length > 0) {
  console.error(["verify:sen-axis BAŞARISIZ:", ...issues.map((row) => `  ✗ ${row}`)].join("\n"));
  process.exit(1);
}

console.log(
  `verify:sen-axis OK — ${files.length} dosya, ${
    SIZ_LEAKS.length + SIZ_LEAK_WORDS.length + SIZ_LEAK_PHRASES.length
  } kök kalıp + ekli biçim (${SIZ_PRONOUN_SOURCE} | ${SIZ_SUFFIX_SOURCE}) tarandı (app + components + lib/copy + lib/tezgah + lib/yetkinhibe + lib/rehber + lib/career + lib/commerce; 410 sen-voice hariç).`,
);
