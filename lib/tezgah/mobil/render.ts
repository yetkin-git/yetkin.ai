import { DUKKAN_CTA_LABEL, dukkanSectorById, dukkanToneById } from "@/lib/tezgah/dukkan/copy";
import { escapeHtml } from "@/lib/tezgah/dukkan/escape";
import { fitPlainWindow, inspectDukkanSeals } from "@/lib/tezgah/dukkan/render";
import { TEZGAH_DELIVERY_SIGNATURE } from "@/lib/tezgah/delivery-signature";
import {
  MOBIL_GUIDE_FILENAME,
  MOBIL_ICON_192,
  MOBIL_ICON_512,
  MOBIL_MANIFEST_FILENAME,
  MOBIL_STRUCTURAL_SEALS,
  MOBIL_SW_FILENAME,
  MOBIL_ZIP_FILENAME,
  type MobilSealId,
} from "@/lib/tezgah/mobil/copy";
import { buildMobilIconPng } from "@/lib/tezgah/mobil/icon";
import type { MobilDraft } from "@/lib/tezgah/mobil/schema";
import { buildStoreZip, type ZipFile } from "@/lib/tezgah/pro/zip";
import { parseHomepageHtml } from "@/lib/tezgah/tetkik/parse-html";
import { TETKIK_HTML_BUDGET_BYTES } from "@/lib/tezgah/tetkik/rubric";

const HEX = /^#[0-9a-f]{6}$/i;

function hex(value: string): string {
  if (!HEX.test(value)) {
    throw new Error("Mobil vitrin rengi pencere dışında.");
  }
  return value;
}

function text(value: string): string {
  return escapeHtml(value);
}

export type MobilSealResult = {
  id: MobilSealId;
  label: string;
  passed: boolean;
};

/** Ana ekran adı: 12 karakteri aşmaz. Harf, rakam ve boşluktan kurulur. */
export function mobilShortName(businessName: string): string {
  const clean = businessName.replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (clean.length >= 1 && clean.length <= 12) {
    return clean;
  }
  const first = (clean.split(" ")[0] ?? "").slice(0, 12);
  return first || "Vitrin";
}

function mobilCopy(draft: MobilDraft) {
  const sector = dukkanSectorById(draft.sector);
  return {
    sector,
    title: fitPlainWindow(draft.businessName, sector.title, 10, 60),
    description: fitPlainWindow(`${draft.businessName}, ${draft.place}`, sector.description, 50, 160),
  };
}

/** Web uygulama bildirimi. JSON dosyasıdır; HTML'e gömülmez. */
export function buildMobilManifest(draft: MobilDraft): string {
  const tone = dukkanToneById(draft.tone);
  const { description } = mobilCopy(draft);
  const name = draft.businessName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 45);
  const icon = (size: 192 | 512, purpose: "any" | "maskable") => ({
    src: size === 192 ? MOBIL_ICON_192 : MOBIL_ICON_512,
    sizes: `${size}x${size}`,
    type: "image/png",
    purpose,
  });
  const manifest = {
    name,
    short_name: mobilShortName(draft.businessName),
    description,
    lang: "tr",
    dir: "ltr",
    start_url: "./index.html",
    scope: "./",
    display: "standalone",
    orientation: "portrait",
    background_color: hex(tone.paper),
    theme_color: hex(tone.accent),
    categories: ["business"],
    icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** Manifest yapısı: ad, kısa ad, bağımsız ekran, başlangıç adresi ve 192/512 PNG simgesi. */
export function inspectMobilManifest(manifestJson: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestJson);
  } catch {
    return false;
  }
  if (!parsed || typeof parsed !== "object") {
    return false;
  }
  const row = parsed as {
    name?: unknown;
    short_name?: unknown;
    start_url?: unknown;
    display?: unknown;
    icons?: unknown;
  };
  if (
    typeof row.name !== "string" ||
    row.name.length < 1 ||
    typeof row.short_name !== "string" ||
    row.short_name.length < 1 ||
    row.short_name.length > 12 ||
    typeof row.start_url !== "string" ||
    row.display !== "standalone" ||
    !Array.isArray(row.icons)
  ) {
    return false;
  }
  const sizes = row.icons.flatMap((icon) =>
    icon && typeof icon === "object" && (icon as { type?: unknown }).type === "image/png"
      ? [String((icon as { sizes?: unknown }).sizes)]
      : [],
  );
  return sizes.includes("192x192") && sizes.includes("512x512");
}

/**
 * Yapısal mühür — sahte Lighthouse / hız skoru yoktur.
 * Dört ortak mühür Web Site Oluşturucu ile aynı kuraldan geçer; alt çubuk ve manifest mührü bu istasyona özgüdür.
 */
export function inspectMobilSeals(html: string, manifestJson: string): MobilSealResult[] {
  const shared = new Map(inspectDukkanSeals(html).map((seal) => [seal.id as string, seal.passed]));
  const parsed = parseHomepageHtml(html);
  const tabbar = /<nav class="tabbar"[^>]*>([\s\S]*?)<\/nav>/i.exec(html);
  const tabbarLinks = tabbar ? (tabbar[1]?.match(/<a\b/gi) ?? []).length : 0;
  const manifestLinked =
    /<link rel="manifest" href="manifest\.json">/i.test(html) &&
    /<meta name="theme-color" content="#[0-9a-f]{6}">/i.test(html) &&
    /<link rel="apple-touch-icon" href="icons\/icon-192\.png">/i.test(html) &&
    /<meta name="apple-mobile-web-app-capable" content="yes">/i.test(html);
  const byId: Record<MobilSealId, boolean> = {
    viewport: shared.get("viewport") === true,
    xss: shared.get("xss") === true,
    conversion: shared.get("conversion") === true && parsed.cta,
    tabbar: tabbarLinks >= 4,
    manifest: manifestLinked && inspectMobilManifest(manifestJson),
    seo: shared.get("seo") === true,
  };
  return MOBIL_STRUCTURAL_SEALS.map((seal) => ({ id: seal.id, label: seal.label, passed: byId[seal.id] }));
}

export function inspectMobilDelivery(
  html: string,
  manifestJson: string,
): { ok: true; htmlBytes: number; seals: MobilSealResult[] } | { ok: false } {
  const htmlBytes = new TextEncoder().encode(html).length;
  if (htmlBytes <= 0 || htmlBytes >= TETKIK_HTML_BUDGET_BYTES) {
    return { ok: false };
  }
  const seals = inspectMobilSeals(html, manifestJson);
  if (seals.some((seal) => !seal.passed)) {
    return { ok: false };
  }
  return { ok: true, htmlBytes, seals };
}

const ICON_PATHS = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
} as const;

function icon(path: keyof typeof ICON_PATHS): string {
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[path]}"></path></svg>`;
}

/** Telefon çerçevesinde tek sütun, alt navigasyon çubuklu mobil vitrin. Betik yoktur. */
export function renderMobilHtml(draft: MobilDraft): string {
  if (!/^905\d{9}$/.test(draft.whatsapp)) {
    throw new Error("Mobil vitrin numarası pencere dışında.");
  }
  if (draft.services.length < 3 || draft.services.length > 5) {
    throw new Error("Mobil vitrin hizmet listesi pencere dışında.");
  }
  const tone = dukkanToneById(draft.tone);
  const { sector, title, description } = mobilCopy(draft);
  const phone = draft.whatsapp;
  const waHref = `https://wa.me/${phone}`;
  const cta = DUKKAN_CTA_LABEL[sector.cta];
  const hoursLine = draft.hours ?? sector.hours;
  const message = text(`Merhaba, ${draft.businessName} için yazıyorum.`);
  const mapsHref = `https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${draft.businessName} ${draft.place}`)}`;
  const services = draft.services.map((service) => `<li>${text(service)}</li>`).join("");

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${text(title)}</title>
<meta name="description" content="${text(description)}">
<meta name="theme-color" content="${hex(tone.accent)}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${text(mobilShortName(draft.businessName))}">
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="icons/icon-192.png">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<style>
:root{--paper:${hex(tone.paper)};--ink:${hex(tone.ink)};--accent:${hex(tone.accent)};--accent-ink:${hex(tone.accentInk)};--line:${hex(tone.line)}}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;font-family:"Segoe UI",system-ui,sans-serif;background:var(--paper);color:var(--ink);line-height:1.5;-webkit-tap-highlight-color:transparent}
.bar,main,.tabbar{max-width:30rem;margin:0 auto}
.bar{position:sticky;top:0;z-index:2;display:flex;align-items:baseline;justify-content:space-between;gap:0.5rem;padding:calc(0.75rem + env(safe-area-inset-top)) 1.1rem 0.75rem;background:var(--accent);color:var(--accent-ink)}
.bar strong{font-size:1.05rem}
.bar span{font-size:0.8rem;opacity:0.85}
main{padding:1.1rem 1.1rem calc(6rem + env(safe-area-inset-bottom))}
section[id]{scroll-margin-top:4rem}
.kicker{margin:0;font-size:0.75rem;letter-spacing:0.08em;text-transform:uppercase}
h1{margin:0.3rem 0 0;font-size:1.7rem;line-height:1.15}
.lead{margin:0.6rem 0 0}
h2{margin:1.75rem 0 0.6rem;font-size:1.15rem}
p{margin:0.5rem 0 0}
.quick{display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;margin:1rem 0 0}
.quick a{display:flex;align-items:center;justify-content:center;min-height:3.25rem;padding:0.6rem;border-radius:1rem;background:var(--accent);color:var(--accent-ink);font-weight:700;text-align:center;text-decoration:none}
.quick a.alt{background:transparent;color:var(--ink);border:1px solid var(--line)}
ul{list-style:none;padding:0;margin:0;display:grid;gap:0.5rem}
li{padding:0.8rem 0.95rem;border:1px solid var(--line);border-radius:0.9rem}
form{display:grid;gap:0.6rem;margin-top:0.6rem}
textarea{width:100%;min-height:5.5rem;padding:0.7rem;border:1px solid var(--line);border-radius:0.9rem;background:var(--paper);color:var(--ink);font:inherit}
button{background:var(--accent);color:var(--accent-ink);border:0;border-radius:999px;padding:0.8rem 1rem;font:inherit;font-weight:700;cursor:pointer}
.sign{font-size:0.8rem}
.sign a{color:var(--ink)}
.tabbar{position:fixed;left:0;right:0;bottom:0;display:grid;grid-template-columns:repeat(5,1fr);background:var(--paper);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
.tabbar a{display:flex;flex-direction:column;align-items:center;gap:0.15rem;padding:0.5rem 0.2rem;color:var(--ink);font-size:0.7rem;font-weight:600;text-decoration:none}
.tabbar a:active{color:var(--accent)}
</style>
</head>
<body>
<header class="bar"><strong>${text(draft.businessName)}</strong><span>${text(draft.place)}</span></header>
<main id="ana">
<section>
<p class="kicker">${text(sector.label)}</p>
<h1>${text(draft.businessName)}</h1>
<p class="lead">${text(sector.lead)}</p>
<p class="quick">
<a href="${waHref}" target="_blank" rel="noopener">WhatsApp</a>
<a href="tel:+${phone}">Hemen ara</a>
<a class="alt" href="${mapsHref}" target="_blank" rel="noopener">Yol tarifi</a>
<a class="alt" href="${waHref}" target="_blank" rel="noopener">${text(cta)}</a>
</p>
</section>
<section id="hizmetler">
<h2>Hizmetler</h2>
<ul>${services}</ul>
</section>
<section id="bilgi">
<h2>${text(sector.heading)}</h2>
<p>${text(sector.body)}</p>
<p>${text(hoursLine)}</p>
</section>
<section id="iletisim">
<h2>İletişim</h2>
<form method="get" action="https://api.whatsapp.com/send" target="_blank">
<input type="hidden" name="phone" value="${phone}">
<label>Mesaj
<textarea name="text" maxlength="400">${message}</textarea>
</label>
<button type="submit">Mesaj gönder</button>
</form>
<p class="sign"><a href="https://yetkin.ai/tezgah">${text(TEZGAH_DELIVERY_SIGNATURE)}</a></p>
</section>
</main>
<nav class="tabbar" aria-label="Uygulama menüsü">
<a href="#ana">${icon("home")}Ana sayfa</a>
<a href="#hizmetler">${icon("list")}Hizmetler</a>
<a href="${waHref}" target="_blank" rel="noopener">${icon("chat")}WhatsApp</a>
<a href="tel:+${phone}">${icon("phone")}Ara</a>
<a href="#iletisim">${icon("mail")}İletişim</a>
</nav>
</body>
</html>`;
}

/** Çevrimdışı önbellek. Betik sayfaya eklenmez; kayıt satırı rehberde, yayıncının kararıdır. */
export const MOBIL_SERVICE_WORKER = `const CACHE = "mobil-vitrin-v1";
const FILES = ["./", "./index.html", "./${MOBIL_MANIFEST_FILENAME}", "./${MOBIL_ICON_192}", "./${MOBIL_ICON_512}"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }
  event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)));
});
`;

export function mobilPublishGuide(draft: MobilDraft): string {
  const sector = dukkanSectorById(draft.sector);
  return `# Yayınlama Rehberi — Telefona Eklenebilen Vitrin

Bu paket **${draft.businessName}** için ana ekrana eklenebilir mobil vitrindir (${sector.label}). Teknik PWA bildirimi ve simgeleri pakete dahildir.

## Dosyalar

- \`index.html\` — mobil vitrin (alt navigasyon çubuğu, WhatsApp ve arama aksiyonları; çalışan betik yok)
- \`${MOBIL_MANIFEST_FILENAME}\` — web uygulama bildirimi (ad, renkler, bağımsız ekran, simgeler)
- \`${MOBIL_ICON_192}\` ve \`${MOBIL_ICON_512}\` — ana ekran simgeleri
- \`${MOBIL_SW_FILENAME}\` — isteğe bağlı çevrimdışı önbellek (aşağıya bak)
- \`${MOBIL_GUIDE_FILENAME}\` — bu rehber

## Nasıl yayınlanır?

1. Dosyaların hepsini (\`icons/\` klasörüyle birlikte) aynı dizine, bir statik hosta yükle: Netlify Drop, Cloudflare Pages veya GitHub Pages.
2. Adresi **https** ile aç. Ana ekrana ekleme yalnız güvenli adreste çalışır.
3. Android Chrome: menüden «Ana ekrana ekle» / «Uygulamayı yükle». iPhone Safari: Paylaş → «Ana Ekrana Ekle».
4. Ana ekrandan açılınca adres çubuğu olmadan tam ekran görünür.

## Çevrimdışı önbellek (isteğe bağlı)

\`${MOBIL_SW_FILENAME}\` dosyası sayfayı çevrimdışı açar. Etkinleştirmek için \`index.html\` içindeki \`</body>\` etiketinden önce şu satırı eklersin:

\`\`\`html
<script>if("serviceWorker" in navigator){navigator.serviceWorker.register("${MOBIL_SW_FILENAME}")}</script>
\`\`\`

Bu satır sayfaya betik ekler; araç bu yüzden varsayılan pakete koymaz. Eklersen yapısal «Sıfır Script» onayı artık geçerli olmaz.

## Güvenlik

Üretilen HTML içinde \`<script>\` yoktur. \`javascript:\` ve \`on*=\` olay öznitelikleri nötralize edilir. Önizleme iframe'i betik çalıştırmaz. Sahte hız skoru yoktur.

— ${TEZGAH_DELIVERY_SIGNATURE}
`;
}

export function buildMobilZip(draft: MobilDraft, html: string, manifest: string, guide: string): Uint8Array {
  const tone = dukkanToneById(draft.tone);
  const files: ZipFile[] = [
    { name: "index.html", text: html },
    { name: MOBIL_MANIFEST_FILENAME, text: manifest },
    { name: MOBIL_ICON_192, bytes: buildMobilIconPng(192, hex(tone.accent), hex(tone.accentInk)) },
    { name: MOBIL_ICON_512, bytes: buildMobilIconPng(512, hex(tone.accent), hex(tone.accentInk)) },
    { name: MOBIL_SW_FILENAME, text: MOBIL_SERVICE_WORKER },
    { name: MOBIL_GUIDE_FILENAME, text: guide },
  ];
  return buildStoreZip(files);
}

export function buildMobilPack(draft: MobilDraft): {
  html: string;
  manifest: string;
  guide: string;
  zip: Uint8Array;
  zipFilename: typeof MOBIL_ZIP_FILENAME;
} {
  const html = renderMobilHtml(draft);
  const manifest = buildMobilManifest(draft);
  const guide = mobilPublishGuide(draft);
  return {
    html,
    manifest,
    guide,
    zip: buildMobilZip(draft, html, manifest, guide),
    zipFilename: MOBIL_ZIP_FILENAME,
  };
}