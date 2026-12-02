/**
 * Tezgâh köprüsünden gelen pozisyon metnini ilan uzmanlığına ve 3 kritere bağlar.
 * Deterministiktir: model çağrısı yok, soru bankası bu dosyaya girmez.
 */

import type { KurumsalJobVerticalId } from "@/lib/sales/kurumsal-screening";

const FOLD: Record<string, string> = {
  ç: "c",
  ğ: "g",
  ı: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  â: "a",
  î: "i",
  û: "u",
};

function fold(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (char) => FOLD[char] ?? char);
}

const VERTICAL_HINTS: readonly { id: KurumsalJobVerticalId; needles: readonly string[] }[] = [
  { id: "GRANT", needles: ["hibe", "tesvik", "kosgeb", "tubitak", "ar-ge", "arge", "proje uzman"] },
  { id: "ECOMMERCE", needles: ["e-ticaret", "eticaret", "trendyol", "hepsiburada", "pazaryeri", "magaza", "siparis"] },
  { id: "MARKETING", needles: ["pazarlama", "reklam", "seo", "sosyal medya", "icerik"] },
  { id: "SOFTWARE", needles: ["yazilim", "gelistirici", "developer", "yapay zeka", "yazilimci"] },
  { id: "OFFICE", needles: ["ofis", "muhasebe", "insan kaynak", "operasyon"] },
];

/** Metinden uzmanlık. Eşleşme yoksa `null` — çağıran varsayılan seçmez. */
export function inferKurumsalVerticalFromText(text: string): KurumsalJobVerticalId | null {
  const folded = fold(text);
  let best: { id: KurumsalJobVerticalId; score: number } | null = null;
  for (const row of VERTICAL_HINTS) {
    let score = 0;
    for (const needle of row.needles) {
      if (folded.includes(needle)) {
        score += needle.length;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { id: row.id, score };
    }
  }
  return best?.id ?? null;
}

const OPENING_WEIGHTS = ["50", "30", "20"] as const;

/**
 * Metne uyan 3 yetkinlik ve %100'e tamamlanan 50/30/20 ağırlık.
 * Metin hiçbir etikete değmezse katalog sırasının ilk üçü önerilir.
 */
export function suggestKurumsalCriteria(
  skills: readonly { key: string; label: string }[],
  text: string,
): { keys: string[]; weights: Record<string, string> } {
  const folded = fold(text);
  const scored = skills.map((skill, index) => {
    const label = fold(skill.label);
    const words = label.split(/[^a-z0-9]+/).filter((word) => word.length >= 4);
    let score = 0;
    if (label.length >= 4 && folded.includes(label)) {
      score += 5;
    }
    for (const word of words) {
      if (folded.includes(word)) {
        score += 2;
      }
    }
    return { key: skill.key, index, score };
  });
  const matched = scored
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const picked = [...matched];
  for (const row of scored) {
    if (picked.length >= 3) {
      break;
    }
    if (!picked.some((item) => item.key === row.key)) {
      picked.push(row);
    }
  }
  const keys = picked.slice(0, 3).map((row) => row.key);
  const weights: Record<string, string> = {};
  keys.forEach((key, index) => {
    weights[key] = OPENING_WEIGHTS[index] ?? "20";
  });
  return { keys, weights };
}
