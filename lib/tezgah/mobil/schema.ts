import { z } from "zod";
import {
  DUKKAN_DELIVERY_MODES,
  DUKKAN_SECTORS,
  DUKKAN_TONES,
  type DukkanDeliveryMode,
  type DukkanSectorId,
  type DukkanToneId,
} from "@/lib/tezgah/dukkan/copy";
import { normalizeDukkanWhatsapp, parseDukkanServices } from "@/lib/tezgah/dukkan/schema";

const shortText = z.string().trim().min(2).max(80);

function enumIds<T extends string>(ids: readonly T[]): [T, ...T[]] {
  const [first, ...rest] = ids;
  if (!first) {
    throw new Error("Mobil vitrin listesi boş.");
  }
  return [first, ...rest];
}

const sectorIds = enumIds(DUKKAN_SECTORS.map((sector) => sector.id));
const toneIds = enumIds(DUKKAN_TONES.map((tone) => tone.id));

/** Mobil vitrin girdisi. Sektör, ton, numara ve hizmet kuralları Web Site Oluşturucu ile ortaktır. */
export const mobilGenerateRequestSchema = z
  .strictObject({
    businessName: shortText,
    sector: z.enum(sectorIds),
    place: shortText,
    whatsapp: z.string().trim().min(10).max(32),
    services: z.string().trim().min(2).max(450),
    hours: z.string().trim().max(120).optional().default(""),
    tone: z.enum(toneIds),
    /** Web Site Oluşturucu Basit seviyesiyle aynı kapı: önizleme ücretsiz, indirme hak/kredi ister. */
    delivery: z.enum(DUKKAN_DELIVERY_MODES).optional().default("preview"),
  })
  .superRefine((value, ctx) => {
    if (!normalizeDukkanWhatsapp(value.whatsapp)) {
      ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "numara" });
    }
    if (!parseDukkanServices(value.services)) {
      ctx.addIssue({ code: "custom", path: ["services"], message: "hizmet" });
    }
    if (value.hours.trim() && (value.hours.trim().length < 2 || value.hours.trim().length > 120)) {
      ctx.addIssue({ code: "custom", path: ["hours"], message: "saat" });
    }
  });

/** `delivery` verilmezse `preview` sayılır; çağıranlar yalnızca indirme isterken yazar. */
export type MobilGenerateRequest = Omit<z.infer<typeof mobilGenerateRequestSchema>, "delivery"> & {
  delivery?: DukkanDeliveryMode;
};

export type MobilDraft = {
  businessName: string;
  sector: DukkanSectorId;
  place: string;
  whatsapp: string;
  services: string[];
  hours: string | null;
  tone: DukkanToneId;
};

export function readMobilDraft(input: MobilGenerateRequest): MobilDraft | null {
  const whatsapp = normalizeDukkanWhatsapp(input.whatsapp);
  const services = parseDukkanServices(input.services);
  if (!whatsapp || !services) {
    return null;
  }
  const hoursRaw = (input.hours ?? "").trim();
  if (hoursRaw && (hoursRaw.length < 2 || hoursRaw.length > 120)) {
    return null;
  }
  return {
    businessName: input.businessName.trim(),
    sector: input.sector,
    place: input.place.trim(),
    whatsapp,
    services,
    hours: hoursRaw.length >= 2 ? hoursRaw : null,
    tone: input.tone,
  };
}
