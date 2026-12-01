import "server-only";

import { PUBLIC_SEAL_VISIBLE_WHERE } from "@/lib/career/cv-store";
import { TALENT_DIRECTORY_K_MIN } from "@/lib/career/k-anonymity";
import { YETKINCV_PASS_SCORE } from "@/lib/career/yetkincv";
import { createContentCache } from "@/lib/content/cache";
import { getPrisma } from "@/lib/kernel/db";

/**
 * Ana sayfa sosyal kanıt — **gerçek veri, sıfır uydurma**.
 *
 * İlke: proje "sahte veri üretilmez" kültürünü kodla zorlar (`/career/vitrin`
 * boş durumu, fiyat dürüstlüğü). Bu yüzden her sayaç veritabanından okunur ve
 * **anlamlı eşiği aşmadan** yayımlanmaz. Veri yoksa bölüm hiç basılmaz;
 * "0 kullanıcı" veya uydurma referans görünmez.
 *
 * K-anonimlik: uzman sayacı `/career/vitrin` diziniyle aynı eşiği (`kMin = 5`) kullanır.
 * Kişisel veri okunmaz: uzman sayımı için yalnız farklı kullanıcı kimlikleri (`DISTINCT userId`)
 * okunur, hiçbir profil alanı okunmaz.
 */

/** Kanıt şeridi için ölçülmüş gerçek sayaçlar. */
export type HomeSocialProof = {
  /** Doğrulanmış YetkinCV mührü (rozet) sayısı. */
  verifiedSeals: number;
  /** Üretilmiş ve doğrulanabilir kamu kartı sayısı (vize). */
  publicCards: number;
  /** Üretilen tezgâh çıktısı (belge) sayısı. */
  documents: number;
  /** Doğrulanmış uzman sayısı — yalnız k-anonimlik eşiği aşıldıysa. */
  verifiedExperts: number;
};

/** Yayıma hak kazanmış tek satır. `label` sayıyı taşır, `hint` ne olduğunu söyler. */
export type HomeProofLine = {
  id: "seals" | "cards" | "documents" | "experts";
  count: number;
  label: string;
  hint: string;
};

/**
 * Sayaç eşiği. `> 0` tek başına yetmez: "1 belge üretildi" güven üretmez,
 * aksine ürünün boş olduğunu gösterir. Şerit için anlamlı taban 10.
 * Uzman sayacı bu tabanın üstüne k-anonimlik eşiğini de arar.
 */
export const HOME_PROOF_MIN_COUNT = 10 as const;

export function isPublishableProofCount(
  count: number,
  minCount: number = HOME_PROOF_MIN_COUNT,
): boolean {
  return Number.isInteger(count) && count >= Math.max(minCount, 1);
}

function trCount(count: number): string {
  return new Intl.NumberFormat("tr-TR").format(count);
}

/**
 * Sayaçları şerit satırlarına çevirir. **Saf fonksiyon**: yayım kararı burada,
 * I/O yok. Eşiği aşmayan satır düşer; hiçbiri kalmazsa boş dizi döner.
 */
export function buildHomeProofLines(counts: HomeSocialProof): HomeProofLine[] {
  const lines: HomeProofLine[] = [];
  if (isPublishableProofCount(counts.verifiedSeals)) {
    lines.push({
      id: "seals",
      count: counts.verifiedSeals,
      label: `${trCount(counts.verifiedSeals)} doğrulanmış yetkinlik rozeti`,
      hint: "YetkinCV vaka testinden geçmiş, kamuya açık doğrulama bağı olan rozetler.",
    });
  }
  if (isPublishableProofCount(counts.publicCards)) {
    lines.push({
      id: "cards",
      count: counts.publicCards,
      label: `${trCount(counts.publicCards)} paylaşılabilir kariyer kartı`,
      hint: "Herkese açık /vize adresinde doğrulanan kartlar. Kimlik gösterilmez.",
    });
  }
  if (isPublishableProofCount(counts.documents)) {
    lines.push({
      id: "documents",
      count: counts.documents,
      label: `${trCount(counts.documents)} üretilmiş iş belgesi`,
      hint: "Tezgâh'ta üretilen teklif, ürün kartı ve proje dosyaları.",
    });
  }
  // Uzman sayacı k-anonimlik eşiği (5) ile ürün tabanının (10) büyüğünü arar.
  if (isPublishableProofCount(counts.verifiedExperts, Math.max(TALENT_DIRECTORY_K_MIN, HOME_PROOF_MIN_COUNT))) {
    lines.push({
      id: "experts",
      count: counts.verifiedExperts,
      label: `${trCount(counts.verifiedExperts)} doğrulanmış uzman`,
      hint: "Uzman dizininde listelenen, rozeti doğrulanmış kişiler.",
    });
  }
  return lines;
}

const EMPTY: HomeSocialProof = {
  verifiedSeals: 0,
  publicCards: 0,
  documents: 0,
  verifiedExperts: 0,
};

/**
 * Yayın kapısı (P0-02): yalnız baraj üstü puanlı mühürler sayılır (`YETKINCV_PASS_SCORE`).
 * Başarısız puanla oluşan bir mühür, yayımlanmış olsa bile ana sayfada kanıt sayılmaz.
 * Kamu kartı sayısı `cv-store` görünürlük kuralının birebir aynısıdır.
 */
const PASSING_SEAL_WHERE = { score: { gte: YETKINCV_PASS_SCORE } } as const;
const PUBLIC_CARD_WHERE = { ...PUBLIC_SEAL_VISIBLE_WHERE, ...PASSING_SEAL_WHERE } as const;

/** Sayaçlar en çok bu kadar eskir (saniye). Ana sayfa her istekte COUNT çalıştırmaz (P1-01). */
export const HOME_PROOF_CACHE_TTL_SECONDS = 600 as const;

const homeProofCache = createContentCache<HomeSocialProof>({ ttlSeconds: HOME_PROOF_CACHE_TTL_SECONDS });

/**
 * DB okuması. Hata **fırlatır**: böylece geçici bir hata boş sonucu önbelleğe yazmaz;
 * çağıran katman (`loadHomeSocialProof`) hatayı yutup şeridi gizler.
 */
async function readHomeSocialProofCounts(): Promise<HomeSocialProof> {
  const prisma = getPrisma();
  const [verifiedSeals, publicCards, documents, publicExpertRows] = await Promise.all([
    prisma.yetkinCvSeal.count({ where: PASSING_SEAL_WHERE }),
    prisma.yetkinCvSeal.count({ where: PUBLIC_CARD_WHERE }),
    prisma.tezgahOutput.count(),
    // Uzman = aynı görünürlük kuralındaki FARKLI kullanıcılar (DISTINCT userId).
    prisma.yetkinCvSeal.findMany({
      where: PUBLIC_CARD_WHERE,
      distinct: ["userId"],
      select: { userId: true },
    }),
  ]);
  return {
    verifiedSeals,
    publicCards,
    documents,
    verifiedExperts: publicExpertRows.length,
  };
}

/**
 * Gerçek sayaçları OKUR (600 sn önbellekli). DB yoksa veya sorgu patlarsa sıfır döner
 * → şerit basılmaz. Hiçbir varsayılan/uydurma sayı yazılmaz.
 */
export async function loadHomeSocialProof(): Promise<HomeSocialProof> {
  if (!process.env.DATABASE_URL?.trim()) {
    return EMPTY;
  }
  try {
    return await homeProofCache.read("home-social-proof", readHomeSocialProofCounts);
  } catch {
    return EMPTY;
  }
}
