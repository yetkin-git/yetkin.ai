import { TEZGAH_DESK_DEFAULT, type TezgahDeskToolId } from "@/lib/tezgah/catalog";

/**
 * İlk ekran sırası. On araç üç iş grubunda durur;
 * varsayılan araç "Buradan başla" işaretini taşır.
 */
export const TEZGAH_DESK_GROUPS: readonly {
  id: string;
  label: string;
  tools: readonly TezgahDeskToolId[];
}[] = [
  { id: "sales", label: "Satış & Teklif", tools: ["proposal", "ecommerce"] },
  { id: "web", label: "Web & Görsel", tools: ["dukkan", "mobil", "studio-photo", "tetkik"] },
  {
    id: "catalog",
    label: "Liste ve web aracı",
    tools: ["pazaryeri", "reklam", "technical-drawing", "saas-builder"],
  },
];

export const TEZGAH_START_TOOL: TezgahDeskToolId = TEZGAH_DESK_DEFAULT;

export const TEZGAH_START_LINE =
  "Ne yapmak istiyorsun? Müşteriye teklif için «Buradan başla» etiketli aracı aç; formu bilmiyorsan «Örnekle doldur»." as const;
