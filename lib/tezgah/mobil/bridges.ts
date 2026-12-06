import type { Route } from "next";
import type { DukkanSectorId } from "@/lib/tezgah/dukkan/copy";

/**
 * Mobil vitrin → Web Site Oluşturucu. İşletme bilgisi ön-dolgulu gelir;
 * seviye seçimi kullanıcıda kalır. Alan adları katalogdaki `dukkan` aracıyla aynıdır.
 */
export function mobilWebsiteHandoffHref(input: {
  businessName: string;
  sector: DukkanSectorId;
  place: string;
  whatsapp: string;
  services: readonly string[];
}): Route {
  const params = new URLSearchParams({
    tool: "dukkan",
    businessName: input.businessName.trim().slice(0, 80) || "İşletme",
    sector: input.sector,
    place: input.place.trim().slice(0, 80) || "Türkiye",
    whatsapp: input.whatsapp.trim().slice(0, 32),
    services: input.services.slice(0, 5).join("\n").slice(0, 450),
  });
  return `/tezgah?${params.toString()}` as Route;
}
