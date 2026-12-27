/**
 * GA4 ürün kimliği eşlemesi. `desk` ölçüm boyutu değil navigasyon bağlamıdır;
 * `purchase` mümkün olduğunca `begin_checkout` ile aynı SKU/ürün kimliğini taşır.
 * Dinamik site/hash parçaları (hosted site id, sertifika hash'i) bilinçli düşülür.
 */

import { JUNIOR_YEARLY_GA_ITEM_ID } from "@/lib/kernel/telemetry/junior-item";

export const TEZGAH_PRO_GA_ITEM_ID = "tezgah:pro" as const;

function lowerPurpose(purpose: string | null | undefined): string {
  return purpose?.trim().toLowerCase() ?? "";
}

export function purchaseItemIdForPurpose(
  purpose: string | null | undefined,
  fallback: string,
): string {
  const raw = purpose?.trim() ?? "";
  const folded = lowerPurpose(raw);

  if (folded.startsWith("tezgah-license:pro") || raw === "TEZGAH_PRO") {
    return TEZGAH_PRO_GA_ITEM_ID;
  }
  if (folded.startsWith("tezgah-credit") || raw === "TEZGAH_CREDIT") {
    return "tezgah:credit-pack";
  }
  if (folded.startsWith("commerce-license:") || raw === "COMMERCE_LICENSE") {
    const unit = folded.startsWith("commerce-license:")
      ? folded.slice("commerce-license:".length).split(":")[0]
      : "";
    return unit === "starter" || unit === "growth" || unit === "scale"
      ? `commerce:${unit}`
      : "commerce:monthly";
  }
  if (folded === "grant-dossier" || raw === "GRANT_DOSSIER") {
    return "tezgah:grant-dossier";
  }
  if (folded === "hibe-agency" || raw === "HIBE_AGENCY") {
    return "tezgah:hibe-agency";
  }
  if (folded.startsWith("junior-license:") || raw === "JUNIOR_LICENSE") {
    return JUNIOR_YEARLY_GA_ITEM_ID;
  }
  if (folded.startsWith("kurumsal-license:job-screening-pack") || raw === "KURUMSAL_SCREENING") {
    return "kurumsal:job-screening-pack";
  }
  if (folded.startsWith("career-license:yetkincv-publication") || raw === "CAREER_PUBLICATION") {
    return "career:yetkincv-exam";
  }
  if (folded.startsWith("hosted-site:") || raw === "HOSTED_SITE") {
    const tier = folded.split(":")[1] ?? "";
    return tier ? `tezgah:hosted-${tier}` : "tezgah:hosted-site";
  }
  if (folded.startsWith("academy-license:") || raw === "ACADEMY_LICENSE") {
    const slug = folded.startsWith("academy-license:")
      ? folded.slice("academy-license:".length).split(":")[0]
      : "";
    return slug ? `academy:${slug}` : "academy:license";
  }
  if (folded === "wallet-top-up" || raw === "WALLET_TOPUP") {
    return "wallet-top-up";
  }
  return fallback;
}
