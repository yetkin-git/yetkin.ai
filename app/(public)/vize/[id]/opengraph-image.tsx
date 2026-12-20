import { ImageResponse } from "next/og";
import { loadPublicTalentCard } from "@/lib/career/public-talent-load";
import { loadPublicYetkinCvByHash } from "@/lib/career/yetkincv-store";
import { loadPublicAcademyVerifyByHash } from "@/lib/academy/load";
import { parseSha256Hex } from "@/lib/kernel/crypto/sha256";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import { OG_IMAGE_SIZE } from "@/lib/copy/seo";

export const alt = `${YETKIN_BRAND} doğrulanmış rozet`;
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

/** Rozet paylaşım plakası. Vatandaş kimliği ve e-posta yazılmaz. */
export default async function VisaOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const resolution = await loadPublicTalentCard(id).catch(() => null);
  const found = resolution?.status === "found" ? resolution.card : null;
  let title = found?.featured.title ?? "Kariyer Kartı";
  let count = found ? String(found.seals.length) : "";

  // SHA-256 id'leri: önce YetkinCV mührü, sonra Akademi sicili (sayfa ile aynı öncelik).
  if (!found && parseSha256Hex(id)) {
    const [seal, academy] = await Promise.all([
      loadPublicYetkinCvByHash(id).catch(() => null),
      loadPublicAcademyVerifyByHash(id).catch(() => null),
    ]);
    if (seal) {
      title = `YetkinCV ${seal.score}/100`;
      count = `${seal.score}/100`;
    } else if (academy?.status === "found") {
      title =
        academy.kind === "pathway-mastery"
          ? academy.view.pathwayTitle
          : academy.view.courseTitle;
      count = "";
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(135deg, #0b1220 0%, #12203a 55%, #0f2744 100%)",
          color: "#ffffff",
          padding: 64,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%" }}>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{YETKIN_BRAND}</div>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 980 }}>
            <div style={{ display: "flex", fontSize: 22, letterSpacing: 3, textTransform: "uppercase", color: "#d4b15a" }}>
              Doğrulanmış rozet
            </div>
            <div style={{ display: "flex", marginTop: 18, fontSize: 54, fontWeight: 600, lineHeight: 1.15 }}>
              {title.slice(0, 80)}
            </div>
            {count ? (
              <div style={{ display: "flex", marginTop: 16, fontSize: 24, color: "#d6e4f5" }}>
                {count} doğrulanmış rozet
              </div>
            ) : null}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
