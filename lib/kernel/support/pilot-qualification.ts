export const PILOT_MARKETPLACE_OPTIONS = [
  { value: "trendyol", label: "Trendyol" },
  { value: "hepsiburada", label: "Hepsiburada" },
  { value: "amazon-tr", label: "Amazon TR" },
  { value: "n11", label: "N11" },
  { value: "birden-fazla", label: "Birden fazla" },
  { value: "diger-henuz-yok", label: "Diğer / henüz yok" },
] as const;

export const PILOT_SKU_BAND_OPTIONS = [
  { value: "0-50", label: "0–50" },
  { value: "51-200", label: "51–200" },
  { value: "201-1000", label: "201–1.000" },
  { value: "1001-plus", label: "1.001+" },
] as const;

export const PILOT_ORDER_VOLUME_BAND_OPTIONS = [
  { value: "0-50", label: "0–50" },
  { value: "51-200", label: "51–200" },
  { value: "201-1000", label: "201–1.000" },
  { value: "1001-plus", label: "1.001+" },
] as const;

function singleLine(value: string | undefined, maxLength: number): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function optionLabel(options: readonly { value: string; label: string }[], value: string | undefined): string {
  const normalized = singleLine(value, 80);
  return options.find((option) => option.value === normalized)?.label ?? "";
}

function publicStoreUrl(value: string | undefined): string {
  const cleaned = (value ?? "").replace(/\s+/g, "").trim().slice(0, 500);
  if (!cleaned) {
    return "";
  }
  try {
    const url = new URL(cleaned);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "";
    }
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return "";
  }
}

export function buildPilotQualifiedMessage(input: {
  message: string;
  storeUrl?: string;
  marketplace?: string;
  skuBand?: string;
  orderVolumeBand?: string;
}): string {
  const lines: string[] = [];
  const storeUrl = publicStoreUrl(input.storeUrl);
  const marketplace = optionLabel(PILOT_MARKETPLACE_OPTIONS, input.marketplace);
  const skuBand = optionLabel(PILOT_SKU_BAND_OPTIONS, input.skuBand);
  const orderVolumeBand = optionLabel(PILOT_ORDER_VOLUME_BAND_OPTIONS, input.orderVolumeBand);
  if (storeUrl) {
    lines.push(`Mağaza URL: ${storeUrl}`);
  }
  if (marketplace) {
    lines.push(`Pazaryeri: ${marketplace}`);
  }
  if (skuBand) {
    lines.push(`SKU sayısı: ${skuBand}`);
  }
  if (orderVolumeBand) {
    lines.push(`Aylık sipariş: ${orderVolumeBand}`);
  }
  const message = input.message.trim();
  if (lines.length === 0) {
    return message;
  }
  return [`Pilot nitelendirme özeti`, ...lines, "", message].join("\n");
}
