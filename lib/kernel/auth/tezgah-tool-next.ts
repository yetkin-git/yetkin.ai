/**
 * Auth `next` sorgusunda korunacak `tool` değerleri.
 *
 * B1: çekirdek dikey odayı import etmez. Liste `lib/tezgah/catalog.ts`
 * içindeki `TEZGAH_TOOL_IDS` ile aynı dizidir — katalog bu sabiti yeniden
 * dışa aktarır, böylece iki kopya oluşmaz.
 */
export const TEZGAH_NEXT_TOOL_IDS = [
  "ecommerce",
  "proposal",
  "grant",
  "tetkik",
  "dukkan",
  "mobil",
  "reklam",
  "pazaryeri",
  "studio-photo",
  "technical-drawing",
  "saas-builder",
] as const;

export type TezgahNextToolId = (typeof TEZGAH_NEXT_TOOL_IDS)[number];
