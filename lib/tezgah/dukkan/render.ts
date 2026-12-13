import { TEZGAH_DELIVERY_SIGNATURE } from "@/lib/tezgah/delivery-signature";
import {
  DUKKAN_CTA_LABEL,
  DUKKAN_PUBLISH_GUIDE_FILENAME,
  DUKKAN_ROBOTS_FILENAME,
  DUKKAN_SCHEMA_FILENAME,
  DUKKAN_STRUCTURAL_SEALS,
  DUKKAN_ZIP_FILENAME,
  dukkanLevelById,
  dukkanSectorById,
  dukkanToneById,
  type DukkanLevelId,
  type DukkanSealId,
} from "@/lib/tezgah/dukkan/copy";
import { escapeHtml } from "@/lib/tezgah/dukkan/escape";
import {
  isDukkanGoogleMapsUrl,
  normalizeDukkanEmail,
  normalizeDukkanHeroImage,
  normalizeDukkanLocation,
  type DukkanDraft,
  type DukkanFaqItem,
  type DukkanPackage,
} from "@/lib/tezgah/dukkan/schema";
import { buildStoreZip, type ZipTextFile } from "@/lib/tezgah/pro/zip";
import { parseHomepageHtml } from "@/lib/tezgah/tetkik/parse-html";
import { TETKIK_HTML_BUDGET_BYTES } from "@/lib/tezgah/tetkik/rubric";

const HEX = /^#[0-9a-f]{6}$/i;

/** Yürütülmeyen veri bloğu. Kurumsal seviyedeki Schema (JSON-LD) tek izinli `<script>` biçimidir. */
const JSON_LD_OPEN = '<script type="application/ld+json">';
const JSON_LD_BLOCK = /<script type="application\/ld\+json">[^<]*<\/script>/g;

/**
 * Başlık ve açıklama düz metinde pencereye kilitlenir.
 * Kaçış bundan sonra uygulanır; skor aynı boyu görür.
 * Sığmayan ad, dolgu cümlesine düşer. Ham ad yapıştırılmaz.
 */
export function fitPlainWindow(lead: string, filler: string, min: number, max: number): string {
  const safeLead = lead.replace(/[^\p{L}\p{N}\s.,\u0027-]/gu, " ").replace(/\s+/g, " ").trim();
  const base = filler.replace(/\s+/g, " ").trim();
  if (base.length < min || base.length > max) {
    throw new Error("Dükkan dolgu cümlesi pencere dışında.");
  }
  if (!safeLead) {
    return base;
  }
  const joined = `${safeLead}. ${base}`;
  if (joined.length >= min && joined.length <= max) {
    return joined;
  }
  return base;
}

export function dukkanHtmlBytes(html: string): number {
  return new TextEncoder().encode(html).length;
}

export type DukkanSealResult = {
  id: DukkanSealId;
  label: string;
  passed: boolean;
};

/**
 * JSON-LD gövdesi HTML'e güvenle gömülür: `<`, `>`, `&`, `=` ve `javascript:` kaçışlanır.
 * Ayrıştırıcı kaçışı geri çözer; sayfada betik, olay özniteliği veya `javascript:` kalmaz.
 */
export function jsonLdSafe(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/=/g, "\\u003d")
    .replace(/javascript(\s*):/gi, "javascript$1\\u003a");
}

/**
 * Yapısal mühür — sahte TTFB / sahte 100 hız skoru yoktur.
 * Viewport, XSS yokluğu, dönüşüm hattı ve semantik başlık doğrulanır.
 * `kurumsal` seviyesinde SEO mührü ayrıca Schema (JSON-LD) ve sosyal meta ister.
 */
export function inspectDukkanSeals(html: string, level?: DukkanLevelId): DukkanSealResult[] {
  const parsed = parseHomepageHtml(html);
  const withoutData = html.replace(JSON_LD_BLOCK, "");
  const noScript =
    !/<script/i.test(withoutData) &&
    !/javascript\s*:/i.test(html) &&
    !/<[^>]*\son[a-z0-9]+\s*=/i.test(withoutData);
  const h1Count = parsed.headingLevels.filter((level) => level === 1).length;
  const headingOk =
    parsed.title.length >= 10 &&
    parsed.title.length <= 60 &&
    parsed.metaDescription.length >= 50 &&
    parsed.metaDescription.length <= 160 &&
    h1Count === 1 &&
    parsed.headingLevels[0] === 1 &&
    parsed.headingLevels.slice(1).every((heading) => heading === 2);
  const proOk = level === "kurumsal" ? html.includes(JSON_LD_OPEN) && parsed.openGraph : true;
  const byId: Record<DukkanSealId, boolean> = {
    viewport: /width/i.test(parsed.viewport),
    xss: noScript,
    conversion: parsed.whatsapp === true && parsed.phone === true,
    seo: headingOk && proOk,
  };
  return DUKKAN_STRUCTURAL_SEALS.map((seal) => ({
    id: seal.id,
    label: seal.label,
    passed: byId[seal.id],
  }));
}

/** Boyut, betik/XSS ve dört yapısal mühür. Sahte ttfbMs / 100 skoru yoktur. */
export function inspectDukkanDelivery(
  html: string,
  level?: DukkanLevelId,
): { ok: true; htmlBytes: number; seals: DukkanSealResult[] } | { ok: false } {
  const htmlBytes = dukkanHtmlBytes(html);
  if (htmlBytes <= 0 || htmlBytes >= TETKIK_HTML_BUDGET_BYTES) {
    return { ok: false };
  }
  const seals = inspectDukkanSeals(html, level);
  if (seals.some((seal) => !seal.passed)) {
    return { ok: false };
  }
  return { ok: true, htmlBytes, seals };
}

function hex(value: string): string {
  if (!HEX.test(value)) {
    throw new Error("Dükkan rengi pencere dışında.");
  }
  return value;
}

function text(value: string): string {
  return escapeHtml(value);
}

/** Paket kartı girilmediyse hizmetlerden türer. Fiyat uydurulmaz. */
function resolvePackages(draft: DukkanDraft): DukkanPackage[] {
  if (draft.packages.length > 0) {
    return draft.packages;
  }
  return draft.services.map((service) => ({
    name: service,
    description: "Kapsam ve fiyat için WhatsApp'tan yaz.",
    priceLabel: "Fiyat için yaz",
  }));
}

/** SSS girilmediyse yalnız kullanıcının verdiği bilgiden (saat, bölge, kanal) türer. */
function resolveFaq(draft: DukkanDraft, hoursLine: string): DukkanFaqItem[] {
  if (draft.faq.length > 0) {
    return draft.faq;
  }
  return [
    { question: "Nasıl iletişime geçerim?", answer: "WhatsApp'tan yaz veya Hemen ara düğmesiyle ara." },
    { question: "Çalışma saatleri nedir?", answer: hoursLine },
    { question: "Hangi bölgeye hizmet veriyorsun?", answer: `Hizmet bölgesi: ${draft.place}.` },
  ];
}

export function resolveDukkanMapsHref(draft: Pick<DukkanDraft, "businessName" | "place" | "location">): string {
  const safeLocation = draft.location ? normalizeDukkanLocation(draft.location) : null;
  if (safeLocation && isDukkanGoogleMapsUrl(safeLocation)) {
    return safeLocation;
  }
  const query = safeLocation ? safeLocation : `${draft.businessName} ${draft.place}`.trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function dukkanSchemaGraph(draft: DukkanDraft, description: string, faq: readonly DukkanFaqItem[]) {
  const safeImage = draft.heroImage ? normalizeDukkanHeroImage(draft.heroImage) : null;
  const safeLocation = draft.location ? normalizeDukkanLocation(draft.location) : null;
  const streetAddress = safeLocation && !isDukkanGoogleMapsUrl(safeLocation) ? safeLocation : undefined;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "LocalBusiness",
      name: draft.businessName,
      description,
      telephone: `+${draft.whatsapp}`,
      areaServed: draft.place,
      ...(safeImage?.startsWith("https://") ? { image: safeImage } : {}),
      address: {
        "@type": "PostalAddress",
        ...(streetAddress ? { streetAddress } : {}),
        addressLocality: draft.place,
        addressCountry: "TR",
      },
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Hizmetler",
        itemListElement: draft.services.map((service) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: service },
        })),
      },
    },
  ];
  if (faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export function dukkanPublishGuide(draft: DukkanDraft): string {
  const sector = dukkanSectorById(draft.sector);
  const level = dukkanLevelById(draft.level);
  const proFiles =
    draft.level === "kurumsal"
      ? `- \`${DUKKAN_ROBOTS_FILENAME}\` — arama motoru erişim dosyası (siteyi yayınladığın kök dizine koy)
- \`${DUKKAN_SCHEMA_FILENAME}\` — sayfaya gömülü Schema (JSON-LD) verisinin kopyası
`
      : "";
  const levelNotes: Record<DukkanLevelId, string> = {
    basit: "Basit seviye tek sayfalık iletişim ve WhatsApp vitrinidir. Paket, yorum ve SSS bölümü yoktur; bunlar için Standart seviyeyi seç.",
    standart:
      "Standart seviye paket/fiyat kartları, müşteri yorumları ve SSS bölümlerini ekler. Boş bıraktığın paket ve SSS hizmet, saat ve bölge bilgisinden türetilir; yorum yazmadıysan bölüm WhatsApp'tan yorum isteyen bir çağrı gösterir.",
    kurumsal:
      "Kurumsal seviye çok bölümlü bir yapı (üst menü, hakkımızda, süreç, paketler, yorumlar, SSS, iletişim), SEO meta etiketleri, sosyal paylaşım (Open Graph) ve Schema (JSON-LD) içerir. Yorum yalnız sen yazarsan görünür.",
  };
  const seoStep =
    draft.level === "kurumsal"
      ? `
5. Yayına aldıktan sonra \`<head>\` içine kendi adresinle bir \`<link rel="canonical" href="https://alanadin.com/">\` satırı ekle ve Google Search Console'a siteni tanıt. Schema verisini Google'ın Zengin Sonuçlar Testi ile doğrula.`
      : "";
  return `# Yayınlama Rehberi

Bu paket **${draft.businessName}** için web sitesi kaynağıdır (${sector.label}).

Seviye: **${level.label}** — ${level.summary}

${levelNotes[draft.level]}

## Dosyalar

- \`index.html\` — tek dosyalık site (stil gömülü, çalışan betik yok)
- \`${DUKKAN_PUBLISH_GUIDE_FILENAME}\` — bu rehber
${proFiles}
## Nasıl yayınlanır?

1. \`index.html\` dosyasını Netlify Drop, Cloudflare Pages, GitHub Pages veya herhangi bir statik hosta yükle.
2. Adresi **https** ile aç. Düz http, güvenli adres maddesini düşürür.
3. WhatsApp ve telefon bağlantıları sayfada hazırdır; numarayı değiştirmeye gerek yoktur.
4. Paket kartları, yorumlar ve SSS alanları senin girdilerinden gelir. Fiyat etiketi ve yorum metni senin yazdığın metindir.${seoStep}

## Güvenlik

Üretilen HTML içinde çalışan \`<script>\` yoktur. \`javascript:\` ve \`on*=\` olay öznitelikleri nötralize edilir. Kurumsal seviyedeki Schema bloğu yürütülmeyen bir veri bloğudur (\`application/ld+json\`). Önizleme iframe'i betik çalıştırmaz.

— ${TEZGAH_DELIVERY_SIGNATURE}
`;
}

export function buildDukkanZip(html: string, guide: string, extraFiles: readonly ZipTextFile[] = []): Uint8Array {
  const files: ZipTextFile[] = [
    { name: "index.html", text: html },
    { name: DUKKAN_PUBLISH_GUIDE_FILENAME, text: guide },
    ...extraFiles,
  ];
  return buildStoreZip(files);
}

/** Kurumsal paket ek dosyaları: robots.txt ve Schema kopyası. Diğer seviyelerde boştur. */
export function dukkanExtraFiles(draft: DukkanDraft): ZipTextFile[] {
  if (draft.level !== "kurumsal") {
    return [];
  }
  const sector = dukkanSectorById(draft.sector);
  const description = fitPlainWindow(`${draft.businessName}, ${draft.place}`, sector.description, 50, 160);
  const faq = resolveFaq(draft, draft.hours ?? sector.hours);
  return [
    { name: DUKKAN_ROBOTS_FILENAME, text: "User-agent: *\nAllow: /\n" },
    { name: DUKKAN_SCHEMA_FILENAME, text: `${JSON.stringify(dukkanSchemaGraph(draft, description, faq), null, 2)}\n` },
  ];
}

const BASE_CSS = `:root{--paper:__PAPER__;--ink:__INK__;--accent:__ACCENT__;--accent-ink:__ACCENT_INK__;--line:__LINE__}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;font-family:ui-sans-serif,system-ui,"Segoe UI",sans-serif;background:var(--paper);color:var(--ink);line-height:1.65;letter-spacing:-0.011em}
main{max-width:68rem;margin:0 auto;padding:1.75rem 1.35rem 7rem}
.mark{width:3.25rem;height:3.25rem;color:var(--accent);filter:drop-shadow(0 10px 18px color-mix(in srgb,var(--accent) 28%,transparent))}
.hero{position:relative;overflow:hidden;border-radius:1.6rem;padding:1.75rem 1.4rem 1.6rem;border:1px solid color-mix(in srgb,var(--line) 80%,transparent);box-shadow:0 22px 50px color-mix(in srgb,var(--ink) 8%,transparent)}
.hero:not(.has-media){background:radial-gradient(120% 90% at 100% 0%,color-mix(in srgb,var(--accent) 32%,transparent),transparent 58%),linear-gradient(165deg,color-mix(in srgb,var(--accent) 16%,var(--paper)),var(--paper))}
.hero.has-media{background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 8%,var(--paper)),var(--paper))}
.hero-media{margin:1.1rem 0 0;border-radius:1.15rem;overflow:hidden;border:1px solid var(--line);background:var(--paper);box-shadow:0 16px 32px color-mix(in srgb,var(--ink) 10%,transparent)}
.hero-media img{display:block;width:100%;max-height:22rem;object-fit:cover}
.kicker{display:inline-flex;align-items:center;margin:0.85rem 0 0;padding:0.28rem 0.7rem;border-radius:999px;font-size:0.72rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;background:color-mix(in srgb,var(--accent) 14%,var(--paper));color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 28%,transparent)}
.place{margin:0.45rem 0 0;font-size:0.95rem;opacity:0.78}
h1{margin:0.45rem 0 0;font-size:clamp(1.85rem,4.2vw,3.05rem);line-height:1.08;letter-spacing:-0.035em;font-weight:780}
.lead{margin:0.9rem 0 0;font-size:clamp(1.05rem,1.6vw,1.28rem);max-width:38rem;line-height:1.55}
.actions{display:flex;flex-wrap:wrap;gap:0.55rem;margin:1.2rem 0 0}
a.cta,button{display:inline-block;background:var(--accent);color:var(--accent-ink);text-decoration:none;border:0;border-radius:999px;padding:0.78rem 1.15rem;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 10px 22px color-mix(in srgb,var(--accent) 28%,transparent);transition:transform .15s ease,filter .15s ease}
a.cta:hover,button:hover{filter:brightness(1.06);transform:translateY(-1px)}
h2{margin:2.4rem 0 0.9rem;font-size:clamp(1.2rem,2.2vw,1.65rem);letter-spacing:-0.02em}
ul,ol{list-style:none;padding:0;margin:0;display:grid;gap:0.7rem}
li{padding:1rem 1.1rem;border:1px solid var(--line);border-radius:1.05rem;background:color-mix(in srgb,var(--paper) 82%,white);box-shadow:0 10px 26px color-mix(in srgb,var(--ink) 6%,transparent)}
.packs li,.faq li,.reviews li,.steps li{display:grid;gap:0.35rem}
.packs .price{font-weight:700;color:var(--accent)}
p{margin:0.5rem 0 0}
form{display:grid;gap:0.6rem;margin-top:0.75rem}
textarea{width:100%;min-height:6rem;padding:0.8rem;border:1px solid var(--line);border-radius:0.9rem;background:var(--paper);color:var(--ink);font:inherit}
.form-hint{margin:0;font-size:0.8rem;opacity:0.65}
.dock{position:fixed;left:0;right:0;bottom:0;display:flex;gap:0.5rem;padding:0.75rem 1rem;background:color-mix(in srgb,var(--paper) 92%,transparent);border-top:1px solid var(--line);backdrop-filter:blur(10px)}
.wa-fab{position:fixed;right:1rem;bottom:5.2rem;z-index:6;display:inline-flex;align-items:center;gap:0.45rem;padding:0.85rem 1.2rem;border-radius:999px;background:var(--accent);color:var(--accent-ink);text-decoration:none;font-weight:800;box-shadow:0 14px 32px color-mix(in srgb,var(--accent) 42%,transparent)}
.credit{margin:2rem 0 0;font-size:0.75rem;letter-spacing:0.02em;opacity:0.55;text-align:center}
.credit a{color:inherit;text-decoration:none}
.credit a:hover{text-decoration:underline}
@media (min-width:40rem){main{padding-bottom:2.75rem}.dock{display:none}.wa-fab{bottom:1.25rem}}
@media (min-width:960px){main{max-width:68rem}.hero.has-media{display:grid;grid-template-columns:1.1fr 0.9fr;gap:2rem;align-items:center}.hero.has-media .hero-media{margin:0}.hero.has-media .hero-media img{max-height:none;min-height:18rem}.services,.packs{grid-template-columns:1fr 1fr}}`;

/** Koyu zemin (Gece Vitrini): mailto bağlantısı varsayılan maviyle boğulmasın. */
const GECE_MAIL_CSS = `
a.mail{color:#f0d78a;font-weight:600;text-decoration:none;text-underline-offset:0.18em;transition:color .15s ease,filter .15s ease,text-decoration-color .15s ease}
a.mail:hover,a.mail:focus{color:#ffe9b0;text-decoration:underline;text-decoration-thickness:2px;filter:brightness(1.18);outline:none}
a.mail:focus-visible{outline:2px solid #ffe9b0;outline-offset:3px}`;

const PRO_CSS = `
section[id]{scroll-margin-top:4.75rem}
.top{position:sticky;top:0;z-index:4;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.4rem 1rem;padding:0.8rem 1.35rem;background:color-mix(in srgb,var(--paper) 88%,transparent);border-bottom:1px solid var(--line);backdrop-filter:blur(14px)}
.top .brand{font-weight:800;color:var(--ink);text-decoration:none;letter-spacing:-0.02em}
.top nav{display:flex;flex-wrap:wrap;gap:0.25rem 0.95rem;font-size:0.9rem}
.top nav a{color:var(--ink);font-weight:600;text-decoration:none}
main.wide{max-width:68rem}
ul.cards,ol.steps{grid-template-columns:repeat(auto-fit,minmax(14rem,1fr))}
.hero{padding:2rem 1.6rem 1.8rem}
footer{max-width:68rem;margin:0 auto;padding:0 1.35rem 6.5rem}
@media (min-width:40rem){footer{padding-bottom:2.5rem}}
@media (min-width:960px){main.wide,footer{max-width:68rem}.services,.packs,ul.cards{grid-template-columns:1fr 1fr}}`;

export function renderDukkanHtml(draft: DukkanDraft): string {
  if (!/^905\d{9}$/.test(draft.whatsapp)) {
    throw new Error("Dükkan numarası pencere dışında.");
  }
  if (draft.services.length < 3 || draft.services.length > 5) {
    throw new Error("Dükkan hizmet listesi pencere dışında.");
  }
  if (draft.packages.length > 6) {
    throw new Error("Dükkan paket listesi pencere dışında.");
  }
  if (draft.faq.length > 5) {
    throw new Error("Dükkan SSS listesi pencere dışında.");
  }
  if (draft.reviews.length > 4) {
    throw new Error("Dükkan yorum listesi pencere dışında.");
  }
  const sector = dukkanSectorById(draft.sector);
  const tone = dukkanToneById(draft.tone);
  const level = draft.level;
  const rich = level !== "basit";
  const pro = level === "kurumsal";
  const phone = draft.whatsapp;
  const title = fitPlainWindow(draft.businessName, sector.title, 10, 60);
  const description = fitPlainWindow(`${draft.businessName}, ${draft.place}`, sector.description, 50, 160);
  const cta = DUKKAN_CTA_LABEL[sector.cta];
  const services = draft.services.map((service) => `<li>${text(service)}</li>`).join("");
  const hoursLine = draft.hours ?? sector.hours;
  const message = text(`Merhaba, ${draft.businessName} için yazıyorum.`);
  const waHref = `https://wa.me/${phone}`;

  const packages = rich ? resolvePackages(draft) : [];
  const faq = rich ? resolveFaq(draft, hoursLine) : [];

  const packagesBlock =
    packages.length > 0
      ? `<section id="paketler">
<h2>Vitrin paketleri</h2>
<ul class="packs${pro ? " cards" : ""}">${packages
          .map(
            (pack) =>
              `<li><strong>${text(pack.name)}</strong><span class="price">${text(pack.priceLabel)}</span><p>${text(pack.description)}</p></li>`,
          )
          .join("")}</ul>
</section>`
      : "";

  const reviewsBlock = rich
    ? `<section id="yorumlar">
<h2>Müşteri yorumları</h2>
${
  draft.reviews.length > 0
    ? `<ul class="reviews${pro ? " cards" : ""}">${draft.reviews
        .map((item) => `<li><p>“${text(item.text)}”</p><strong>— ${text(item.author)}</strong></li>`)
        .join("")}</ul>`
    : `<p>Müşteri yorumları burada yayınlanır. Deneyimini bize WhatsApp'tan yazabilirsin.</p>
<p><a class="cta" href="${waHref}?text=${encodeURIComponent("Merhaba, yorumum:")}" target="_blank" rel="noopener">Yorum yaz (WhatsApp)</a></p>`
}
</section>`
    : "";

  const faqBlock =
    faq.length > 0
      ? `<section id="sss">
<h2>Sık sorulanlar</h2>
<ul class="faq${pro ? " cards" : ""}">${faq
          .map((item) => `<li><strong>${text(item.question)}</strong><p>${text(item.answer)}</p></li>`)
          .join("")}</ul>
</section>`
      : "";

  const safeHeroImage = draft.heroImage ? normalizeDukkanHeroImage(draft.heroImage) : null;
  const safeLocation = draft.location ? normalizeDukkanLocation(draft.location) : null;
  const safeEmail = draft.email ? normalizeDukkanEmail(draft.email) : null;
  const plainAddress = safeLocation && !isDukkanGoogleMapsUrl(safeLocation) ? safeLocation : null;
  const mapsHref = resolveDukkanMapsHref(draft);

  const heroMedia = safeHeroImage
    ? `<figure class="hero-media"><img src="${text(safeHeroImage)}" alt="${text(draft.businessName)}" loading="lazy" decoding="async"></figure>`
    : "";

  const emailBlock = safeEmail
    ? `<p><a class="mail" href="mailto:${text(safeEmail)}">✉️ ${text(safeEmail)}</a></p>\n`
    : "";
  const directionsBlock = `${plainAddress ? `<p>${text(plainAddress)}</p>\n` : ""}${emailBlock}<p class="actions"><a class="cta" href="${text(mapsHref)}" target="_blank" rel="noopener">📍 Yol Tarifi Al</a></p>`;

  const proHead = pro
    ? `
<meta name="robots" content="index, follow">
<meta name="theme-color" content="${hex(tone.accent)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="${text(draft.businessName)}">
<meta property="og:title" content="${text(title)}">
<meta property="og:description" content="${text(description)}">${
        safeHeroImage?.startsWith("https://")
          ? `\n<meta property="og:image" content="${text(safeHeroImage)}">`
          : ""
      }
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${text(title)}">
<meta name="twitter:description" content="${text(description)}">
${JSON_LD_OPEN}${jsonLdSafe(dukkanSchemaGraph(draft, description, faq))}</script>`
    : "";

  const css = `${BASE_CSS.replace("__PAPER__", hex(tone.paper))
    .replace("__INK__", hex(tone.ink))
    .replace("__ACCENT__", hex(tone.accent))
    .replace("__ACCENT_INK__", hex(tone.accentInk))
    .replace("__LINE__", hex(tone.line))}${tone.id === "gece" ? GECE_MAIL_CSS : ""}${pro ? PRO_CSS : ""}`;

  const mark = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true">
<rect width="64" height="64" rx="14" fill="currentColor"></rect>
<circle cx="32" cy="28" r="8" fill="none" stroke="${hex(tone.accentInk)}" stroke-width="3"></circle>
<path d="M32 40v10" stroke="${hex(tone.accentInk)}" stroke-width="3"></path>
</svg>`;

  const actions = `<p class="actions">
<a class="cta" href="${waHref}" target="_blank" rel="noopener">WhatsApp</a>
<a class="cta" href="tel:+${phone}">Hemen ara</a>
<a class="cta" href="#iletisim">${text(cta)}</a>
</p>`;

  const heroCopy = `${mark}
<p class="kicker">${text(sector.label)}</p>
<p class="place">${text(draft.place)}</p>
<h1>${text(draft.businessName)}</h1>
<p class="lead">${text(sector.lead)}</p>
${actions}`;

  const heroBlock = safeHeroImage
    ? `<section class="hero has-media">
<div class="hero-copy">
${heroCopy}
</div>
${heroMedia}
</section>`
    : `<section class="hero">
${heroCopy}
</section>`;

  const contactForm = `<form method="get" action="https://api.whatsapp.com/send" target="_blank">
<input type="hidden" name="phone" value="${phone}">
<label>Mesaj
<textarea name="text" maxlength="400">${message}</textarea>
</label>
<button type="submit">WhatsApp ile Gönder</button>
<p class="form-hint">Mesajınız hazır metin olarak işletmenin WhatsApp sohbet ekranında açılır.</p>
</form>`;

  // White-label: yalnız `basit` seviyede sade rozet; standart/kurumsal tamamen markasız.
  const signature =
    level === "basit"
      ? `<p class="credit"><a href="https://yetkin.ai" rel="noopener">yetkin.ai ile hazırlandı</a></p>`
      : "";

  const dock = `<nav class="dock">
<a class="cta" href="${waHref}" target="_blank" rel="noopener">WhatsApp</a>
<a class="cta" href="tel:+${phone}">Hemen ara</a>
</nav>
<a class="wa-fab" href="${waHref}" target="_blank" rel="noopener">WhatsApp</a>`;

  const head = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${text(title)}</title>
<meta name="description" content="${text(description)}">${proHead}
<style>
${css}
</style>
</head>`;

  if (!pro) {
    return `${head}
<body>
<main>
${heroBlock}
<h2>Hizmetler</h2>
<ul class="services">${services}</ul>
${packagesBlock}
<h2>${text(sector.heading)}</h2>
<p>${text(sector.body)}</p>
<p>${text(hoursLine)}</p>
${reviewsBlock}
${faqBlock}
<section id="iletisim">
<h2>İletişim</h2>
${directionsBlock}
${contactForm}
</section>
${signature}
</main>
${dock}
</body>
</html>`;
  }

  const steps = [
    { name: "1. Mesaj yaz", body: "WhatsApp'tan ihtiyacını kısaca yaz." },
    { name: "2. Ayrıntıyı netleştir", body: "Hizmet, zaman ve kapsam yazışmada netleşir." },
    { name: `3. ${cta}`, body: `Onayla ve ${cta.toLocaleLowerCase("tr-TR")} adımına geç.` },
  ]
    .map((step) => `<li><strong>${text(step.name)}</strong><p>${text(step.body)}</p></li>`)
    .join("");

  return `${head}
<body>
<header class="top">
<a class="brand" href="#top">${text(draft.businessName)}</a>
<nav aria-label="Bölümler">
<a href="#hakkimizda">Hakkımızda</a>
<a href="#hizmetler">Hizmetler</a>
<a href="#surec">Süreç</a>
<a href="#paketler">Paketler</a>
<a href="#yorumlar">Yorumlar</a>
<a href="#sss">SSS</a>
<a href="#iletisim">İletişim</a>
</nav>
</header>
<main class="wide" id="top">
${heroBlock}
<section id="hakkimizda">
<h2>${text(sector.heading)}</h2>
<p>${text(sector.body)}</p>
<p>${text(hoursLine)}</p>
</section>
<section id="hizmetler">
<h2>Hizmetler</h2>
<ul class="services cards">${services}</ul>
</section>
<section id="surec">
<h2>Nasıl çalışırız?</h2>
<ol class="steps">${steps}</ol>
</section>
${packagesBlock}
${reviewsBlock}
${faqBlock}
<section id="iletisim">
<h2>İletişim</h2>
<p>${text(draft.place)}</p>
${directionsBlock}
${contactForm}
</section>
</main>
${dock}
</body>
</html>`;
}

export function buildDukkanPack(draft: DukkanDraft): {
  html: string;
  guide: string;
  zip: Uint8Array;
  zipFilename: typeof DUKKAN_ZIP_FILENAME;
} {
  const html = renderDukkanHtml(draft);
  const guide = dukkanPublishGuide(draft);
  return {
    html,
    guide,
    zip: buildDukkanZip(html, guide, dukkanExtraFiles(draft)),
    zipFilename: DUKKAN_ZIP_FILENAME,
  };
}
