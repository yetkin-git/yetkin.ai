import type { Route } from "next";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { inferKurumsalVerticalFromText } from "@/lib/sales/kurumsal-criteria-suggest";

/** YetkinCV mühür yüzeyi — teklif kanıtı buraya taşınır. */
export const PROPOSAL_YETKINCV_HREF = "/career#yetkincv" as const;

/**
 * Hibe analizi. Proje fikri `fikir` ile gider; firma adı (`ad`) kirlenmez.
 */
export function proposalHibeAnalysisHref(input: {
  expertise: string;
  jobPost: string;
}): Route {
  const title = (input.expertise.trim() || "Proje teklifi").slice(0, 80);
  const idea = input.jobPost.trim().slice(0, 400);
  const params = new URLSearchParams({ sekme: "analiz" });
  const fikir = (idea || title).slice(0, 400);
  if (fikir) {
    params.set("fikir", fikir);
  }
  return `/panel/hibe?${params.toString()}` as Route;
}

/** Teklif → kurumsal. Aday eleme soruları için ilan masası; misafir kayıt yoluyla gider. */
export function proposalKurumsalScreeningHref(input: {
  expertise: string;
  jobPost: string;
  signedIn?: boolean;
}): Route {
  const position = (input.expertise.trim() || input.jobPost.trim() || "Proje uzmanı").slice(0, 80);
  const scope = `${input.expertise} ${input.jobPost}`.trim();
  const params = new URLSearchParams({
    kaynak: "tezgah",
    pozisyon: position,
  });
  const uzmanlik = inferKurumsalVerticalFromText(scope);
  if (uzmanlik) {
    params.set("uzmanlik", uzmanlik);
  }
  const konu = input.jobPost.trim().slice(0, 120);
  if (konu.length >= 3) {
    params.set("konu", konu);
  }
  const path = `/kurumsal/ilanlar?${params.toString()}`;
  return (input.signedIn ? path : buildCitizenRegisterHref(path)) as Route;
}

/** Hibe masasında seçili çağrı, tavan ve bütçe özeti Tezgâh teklifine tohum olur. */
export function hibeTezgahProposalHref(input: {
  grantId: string;
  title: string;
  sourceLabel: string;
  ceilingLabel: string | null;
}): Route {
  const ceiling = input.ceilingLabel
    ? `Program üst limiti: ${input.ceilingLabel}. Alacağın tutar proje bütçesine göre hesaplanır.`
    : "Program üst limiti listede yok.";
  const jobPost = [
    `Seçili çağrı: ${input.sourceLabel} — ${input.title}.`,
    ceiling,
    "Bütçe özeti: kalemleri bu üst limitin altında gerekçelendir. Kapsam, hedefler ve gerekçe maddelerini net yaz.",
  ]
    .join(" ")
    .slice(0, 700);
  const params = new URLSearchParams({
    kaynak: "hibe",
    tool: "proposal",
    jobPost,
    expertise: "Hibe / proje danışmanlığı",
    deliveryMode: "summary",
  });
  const grantId = input.grantId.trim().slice(0, 80);
  if (grantId) {
    params.set("grantId", grantId);
  }
  return `/tezgah?${params.toString()}` as Route;
}
