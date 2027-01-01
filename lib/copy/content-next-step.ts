import type { GlossaryTerm } from "@/lib/copy/glossary";
import { guideRelatedProduct, type PublicGuide } from "@/lib/copy/guides";

export type ContentNextStepKind = "commerce" | "hibe" | "tezgah" | "pricing" | "tetkik";

export type ContentNextStep = {
  kind: ContentNextStepKind;
  id: string;
  href: string;
  title: string;
  body: string;
  cta: string;
  secondaryHref?: string;
  secondaryCta?: string;
};

/** Ticari içerik köprüsü: hedef plan çapasını korur; tutar görünümü sunucuda katalogdan eklenir. */
export function commerceContentNextStep(input: { id: string; title: string; body: string }): ContentNextStep {
  return {
    kind: "commerce",
    id: input.id,
    href: "/e-ticaret#eticaret-planlar",
    title: input.title,
    body: input.body,
    cta: "E-ticaret planlarını gör",
  };
}

function hibeContentNextStep(id: string, subject: string): ContentNextStep {
  return {
    kind: "hibe",
    id,
    href: "/hibe",
    title: "Açık destek çağrısını önce ücretsiz tara",
    body: `${subject} için uygun çağrıyı profilinle eşleştir. Tam proje dosyası gerektiğinde ayrıca seçilir.`,
    cta: "Hibe ön taramasını aç",
  };
}

function tezgahContentNextStep(id: string, subject: string): ContentNextStep {
  return {
    kind: "tezgah",
    id,
    href: "/tezgah",
    title: "İlk taslağı bugün üret",
    body: `${subject} için metni kayıt olmadan dene. Çıktıyı kendi işine göre düzeltirsin.`,
    cta: "Tezgâh’ı ücretsiz aç",
  };
}

/**
 * Eski gövde içi araç bağını kaybetmez. Birincil hedef ticari huniyse araç
 * bağını ikincil bırakır; birincil zaten Tezgâh ise daha özel araç derin
 * bağlantısını birincile taşır.
 */
function withToolAction(step: ContentNextStep, toolHref: string, toolLabel: string): ContentNextStep {
  if (!toolHref || toolHref === step.href) {
    return step;
  }
  if (step.kind === "tezgah" && toolHref.startsWith("/tezgah")) {
    return { ...step, href: toolHref, cta: toolLabel };
  }
  return { ...step, secondaryHref: toolHref, secondaryCta: toolLabel };
}

function pricingContentNextStep(id: string, subject: string): ContentNextStep {
  return {
    kind: "pricing",
    id,
    href: "/fiyatlandirma",
    title: "Paketi ihtiyacına göre seç",
    body: `${subject} için önce taslağı üretirsin. Yayın bedelini ve süresini açık listede görürsün.`,
    cta: "Paketleri ve fiyatları karşılaştır",
  };
}

function tetkikContentNextStep(id: string, subject: string): ContentNextStep {
  return {
    kind: "tetkik",
    id,
    href: "/tetkik",
    title: "Açık sayfanın durumunu ölç",
    body: `${subject} için ilk bulguyu ücretsiz analizle gör. Üretim adımını sonra Tezgâh’ta açarsın.`,
    cta: "Web Site Analizi’ni ücretsiz dene",
  };
}

function commerceGuideNextStep(id: string, subject: string): ContentNextStep {
  return commerceContentNextStep({
    id,
    title: "Pazaryeri işini tek panelde yönet",
    body: `${subject} tek adım. Sipariş, stok ve net kâr aynı panelde durur.`,
  });
}

/** Rehber konusunu ürün hunisine bağlar; aynı kör metin bütün yazılara yapıştırılmaz. */
export function guideContentNextStep(guide: PublicGuide): ContentNextStep {
  const related = guideRelatedProduct(guide.slug);
  const id = `guide:${guide.slug}`;
  let step: ContentNextStep;
  if (related.href === "/e-ticaret") {
    step = commerceGuideNextStep(id, guide.title);
  } else if (related.href === "/hibe") {
    step = hibeContentNextStep(id, guide.title);
  } else if (related.href === "/fiyatlandirma") {
    step = pricingContentNextStep(id, guide.title);
  } else if (related.href === "/tetkik") {
    step = tetkikContentNextStep(id, guide.title);
  } else {
    step = tezgahContentNextStep(id, guide.title);
  }
  return withToolAction(step, guide.toolHref, guide.toolLabel);
}

const HIBE_GLOSSARY_SLUGS = new Set([
  "kosgeb",
  "tubitak",
  "teydeb",
  "kobigel",
  "turquality",
  "adam-ay",
]);

const COMMERCE_GLOSSARY_SLUGS = new Set(["one-cikarma"]);

/** Sözlük teriminin anlamını koruyan çıkış köprüsü. Genel ve belirsiz terimler üretim odasına iner. */
export function glossaryContentNextStep(term: GlossaryTerm): ContentNextStep {
  const id = `glossary:${term.slug}`;
  let step: ContentNextStep;
  if (HIBE_GLOSSARY_SLUGS.has(term.slug)) {
    step = hibeContentNextStep(id, term.term);
  } else if (COMMERCE_GLOSSARY_SLUGS.has(term.slug)) {
    step = commerceGuideNextStep(id, term.term);
  } else if (term.toolHref === "/tetkik") {
    step = tetkikContentNextStep(id, term.term);
  } else {
    step = tezgahContentNextStep(id, term.term);
  }
  return withToolAction(step, term.toolHref, term.toolLabel);
}

/** Tetkik inişinin gövde sonu üretim köprüsü. Sonuç raporundaki ticari köprü ayrıca korunur. */
export const TETKIK_PAGE_NEXT_STEP: ContentNextStep = {
  kind: "tezgah",
  id: "tool:tetkik",
  href: "/tezgah?tool=dukkan",
  title: "Bulguyu uygulanabilir sayfaya çevir",
  body: "Analiz eksikleri gösterir. Yeni vitrin taslağını Tezgâh’ta üretip kendi sitene uygularsın.",
  cta: "Tezgâh’ı ücretsiz aç",
};

/** Ücretsiz hesap araçlarının gövde sonu ticari köprüleri. */
export const CALCULATOR_NEXT_STEPS = {
  cargo: commerceContentNextStep({
    id: "tool:kargo-desi",
    title: "Kargo maliyetini net kârınla birlikte izle",
    body: "Desi tek kalemdir. Gerçek kâr; komisyon, iade ve reklamı da düşünce görünür.",
  }),
  profit: commerceContentNextStep({
    id: "tool:pazaryeri-kar",
    title: "Zarar eden ürünü satıştan önce yakala",
    body: "Başabaş tek ürün için başlangıçtır. Kanal bazlı net kârı ve riskli fiyatı panelde izlersin.",
  }),
  pos: commerceContentNextStep({
    id: "tool:sanal-pos-komisyon",
    title: "Tahsilat kesintisini kâr hesabına bağla",
    body: "POS komisyonu tahsilatı keser. Net kârı pazaryeri komisyonu ve kargoyla birlikte izlersin.",
  }),
} as const;
