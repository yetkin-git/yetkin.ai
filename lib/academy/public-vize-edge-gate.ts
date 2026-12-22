import "server-only";

import { parsePublicTalentId } from "@/lib/career/public-talent";
import { getPrisma } from "@/lib/kernel/db";
import { parseSha256Hex } from "@/lib/kernel/crypto/sha256";
import { resolvePublicAcademyPathwayMastery } from "@/lib/academy/level-pathway-mastery";
import { resolvePublicAcademyProofOfWork } from "@/lib/academy/proof-of-work-verify";

/**
 * `/vize/[id]` varlık kapısı — gerçek HTTP 404 (Tedavi #5).
 *
 * **Neden burada.** `kurumsal-job-edge-gate.ts` ile aynı sebep: Next 16'da sayfa
 * gövdesi kök `app/loading.tsx` Suspense sınırının altında akar; `notFound()`
 * çağrılsa bile durum kodu **200** kalır (ölçüldü). Durum kodunu ancak akış
 * başlamadan `proxy` kesebilir. Sayfadaki `notFound()` gövde doğruluğu için
 * durur; bu kapı sözleşmeyi (404) sağlar.
 *
 * **Kapsam.** `/vize/<id>` üç kayıt türü taşıyabilir ve sayfa aynı sırayla bakar:
 * 1. `yetkin_cv_seals.certificate_hash` (sha256) — YetkinCV kartı.
 * 2. Akademi kamu doğrulaması — sertifika (`academy_certificates`), kanıt
 *    (`resolvePublicAcademyProofOfWork`) ve yol ustalığı (`resolvePublicAcademyPathwayMastery`);
 *    son ikisi deterministiktir, DB'siz çözülür.
 * 3. `career_visa_stamps.id` — kamu yetenek kartı (sha256 olmayan id'ler ve
 *    hash biçiminde damga id'si çakışması dahil; sayfa da hash'ten sonra buraya düşer).
 *
 * **Fail-open.** Veritabanı okunamazsa `"unknown"` döner ve istek sayfaya düşer;
 * sayfa dürüst gövde basar. Canlı bir mühürü yanlışlıkla 404'e düşürmek,
 * geçici bir DB arızasından daha pahalıdır.
 *
 * **Kalan sınır.** Damga satırı var ama canlı projeksiyonda değilse (iptal /
 * düşmüş mühür) kapı `pass` döner; sayfa `notFound()` basar — gövde doğru,
 * durum kodu 200 kalır. Canlılık kontrolü Proof okuma portu gerektirir; kenar
 * için maliyeti gerekçeli değil. Rastgele URL uzayının tamamı (hiç var olmamış
 * id) bu kapıda 404 alır.
 */

/** `/vize/<id>` — tek segment, sondaki eğik çizgi hoş görülür. */
export const PUBLIC_TALENT_EDGE_PATH_RE = /^\/vize\/([^/]+)\/?$/;

export type PublicTalentEdgeVerdict = "pass" | "missing" | "unknown";

export function publicTalentIdFromPath(pathname: string): string | null {
  const match = PUBLIC_TALENT_EDGE_PATH_RE.exec(pathname);
  if (!match) {
    return null;
  }
  const raw = match[1] ?? "";
  if (!raw) {
    return null;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

export async function resolvePublicTalentEdgeVerdict(
  id: string,
): Promise<PublicTalentEdgeVerdict> {
  const hash = parseSha256Hex(id);
  try {
    const prisma = getPrisma();
    if (hash) {
      // Sayfa sırası: YetkinCV mührü → Akademi doğrulaması → damga kartı.
      const [seal, academyCertificate, stamp] = await Promise.all([
        prisma.yetkinCvSeal.findUnique({
          where: { certificateHash: hash },
          select: { id: true },
        }),
        prisma.academyCertificate.findFirst({
          where: { OR: [{ certificateHash: hash }, { serialKey: hash }] },
          select: { id: true },
        }),
        prisma.careerVisaStamp.findUnique({ where: { id }, select: { id: true } }),
      ]);
      if (seal || academyCertificate || stamp) {
        return "pass";
      }
      // Deterministik akademi yüzeyleri: kanıt ve yol ustalığı hash'i DB'siz çözülür.
      if (resolvePublicAcademyProofOfWork(id).status === "found") {
        return "pass";
      }
      if (resolvePublicAcademyPathwayMastery(id)) {
        return "pass";
      }
      return "missing";
    }
    if (!parsePublicTalentId(id)) {
      return "missing";
    }
    const stamp = await prisma.careerVisaStamp.findUnique({
      where: { id },
      select: { id: true },
    });
    return stamp ? "pass" : "missing";
  } catch {
    return "unknown";
  }
}
