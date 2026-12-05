/**
 * E-ticaret mağazasından hibe profili ön doldurma.
 * Çalışan sayısı, şirket yaşı ve ihracat uydurulmaz.
 * NACE yalnız kategori metni eşleşirse yazılır.
 * İhracat yalnız iptal edilmemiş sipariş adresinde yurt dışı izi varsa yazılır.
 */

const CATEGORY_NACE: readonly { pattern: RegExp; nace: string }[] = [
  { pattern: /tar[ıi]m/i, nace: "01" },
  { pattern: /g[ıi]da|yiyecek|i[cç]ecek/i, nace: "10" },
  { pattern: /tekstil|giyim|ayakkab/i, nace: "13" },
  { pattern: /plastik|kau[cç]uk|kimya/i, nace: "22" },
  { pattern: /metal/i, nace: "25" },
  { pattern: /makine|makina/i, nace: "28" },
  { pattern: /in[sş]aat/i, nace: "41" },
  { pattern: /toptan/i, nace: "46" },
  { pattern: /perakende|market|ma[gğ]aza|e-?ticaret/i, nace: "47" },
  { pattern: /ta[sş][ıi]ma|kargo|depolama|lojistik/i, nace: "49" },
  { pattern: /otel|konaklama|turizm/i, nace: "55" },
  { pattern: /restoran|kafe|cafe/i, nace: "56" },
  { pattern: /yaz[ıi]l[ıi]m|software|dijital|saas|bili[sş]im/i, nace: "62" },
  { pattern: /dan[ıi][sş]man|m[uü]hendislik/i, nace: "70" },
  { pattern: /ar-ge|arge|laboratuvar/i, nace: "72" },
  { pattern: /sa[gğ]l[ıi]k|medikal|hastane|klinik/i, nace: "86" },
];

const FOREIGN_ADDRESS =
  /almanya|germany|fransa|france|i[ty]alya|italy|ispanya|spain|hollanda|netherlands|ingiltere|\buk\b|england|abd|usa|united states|yurt\s*d[ıi]s[ıi]|export/i;

export type StoreOrderSignal = {
  channel: string;
  status: string;
  totalMinor: number;
  shippingAddress: string;
};

export type StoreFieldSource = {
  field: string;
  origin: string;
};

export type StoreHibePrefill = {
  ad: string;
  isletme: "" | "esnaf" | "kobi";
  nace: string;
  /** Yalnız yurt dışı sipariş izi varsa `ihracat`. Aksi halde boş: kullanıcı beyan eder. */
  yatirim: "" | "ihracat";
  ihracat: "" | "evet";
  scaleLabel: string;
  revenueLabel: string | null;
  orderCount: number;
  sources: readonly StoreFieldSource[];
};

function naceFromCategories(categories: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const category of categories) {
    const text = category.trim();
    if (!text) {
      continue;
    }
    const rule = CATEGORY_NACE.find((row) => row.pattern.test(text));
    if (!rule) {
      continue;
    }
    counts.set(rule.nace, (counts.get(rule.nace) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [nace, count] of counts) {
    if (count > bestCount) {
      best = nace;
      bestCount = count;
    }
  }
  return best;
}

function formatTry(minor: number): string {
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(minor / 100);
}

function readOrders(orders: readonly StoreOrderSignal[] | undefined): {
  orderCount: number;
  revenueMinor: number;
  exportActive: boolean;
} {
  let orderCount = 0;
  let revenueMinor = 0;
  let exportActive = false;
  for (const order of orders ?? []) {
    if (order.status === "CANCELED") {
      continue;
    }
    orderCount += 1;
    const amount = order.totalMinor;
    if (Number.isSafeInteger(amount) && amount > 0 && revenueMinor <= Number.MAX_SAFE_INTEGER - amount) {
      revenueMinor += amount;
    }
    if (!exportActive && FOREIGN_ADDRESS.test(order.shippingAddress ?? "")) {
      exportActive = true;
    }
  }
  return { orderCount, revenueMinor, exportActive };
}

export function prefillFromStore(input: {
  storeName: string;
  categories: readonly string[];
  orders?: readonly StoreOrderSignal[];
}): StoreHibePrefill {
  const ad = input.storeName.trim().slice(0, 80);
  const name = ad.length >= 2 ? ad : "Mağaza";
  const filledCategories = input.categories.map((row) => row.trim()).filter((row) => row.length > 0);
  const nace = filledCategories.length === 0 ? "" : naceFromCategories(filledCategories);
  const wide = filledCategories.length >= 25;
  const isletme: "" | "esnaf" | "kobi" =
    filledCategories.length === 0 ? "" : wide ? "kobi" : "esnaf";
  const orders = readOrders(input.orders);
  const scaleLabel =
    filledCategories.length === 0
      ? "Bu mağazada ürün kartı yok. Ölçek ve sektörü mağaza verisinden alamadık; elle girebilirsin."
      : wide
        ? "Geniş ürün listesi."
        : "Küçük ürün listesi.";
  const revenueLabel =
    orders.orderCount === 0
      ? null
      : orders.revenueMinor > 0
        ? formatTry(orders.revenueMinor)
        : null;
  const revenueOrigin =
    orders.orderCount === 0
      ? "Sipariş kaydı yok — ciroyu mağaza verisinden alamadık; elle girebilirsin."
      : orders.revenueMinor > 0
        ? `İptal hariç ${orders.orderCount} sipariş, tutar ${revenueLabel}. Bu satış cirosudur. Hibe tutarını ayrıca girersin.`
        : `İptal hariç ${orders.orderCount} sipariş var; tutar 0 olduğu için ciro yazılmadı.`;
  const exportOrigin = orders.exportActive
    ? "Sipariş adresinde yurt dışı izi var"
    : "Yurt dışı sipariş izi yok — beyan sende";
  return {
    ad: name,
    isletme,
    nace,
    yatirim: orders.exportActive ? "ihracat" : "",
    ihracat: orders.exportActive ? "evet" : "",
    scaleLabel,
    revenueLabel,
    orderCount: orders.orderCount,
    sources: [
      { field: "Firma adı", origin: "Mağaza adı" },
      {
        field: "Faaliyet alanı",
        origin: nace ? "Ürün kategorisinden eşleşti" : "Kategori eşleşmedi — listeden sen seç",
      },
      {
        field: "İşletme türü",
        origin:
          filledCategories.length === 0
            ? "Ürün kartı yok — sen seç"
            : wide
              ? "Ürün sayısı 25 veya fazla"
              : "Ürün sayısı 25'ten az",
      },
      { field: "Çalışan sayısı", origin: "E-Ticaret'ten gelmedi — sen yaz" },
      { field: "Şirket yaşı", origin: "E-Ticaret'ten gelmedi — sen yaz" },
      { field: "Ciro", origin: revenueOrigin },
      { field: "İhracat", origin: exportOrigin },
    ],
  };
}
