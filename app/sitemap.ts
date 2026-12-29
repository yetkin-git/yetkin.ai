import type { MetadataRoute } from "next";
import { GLOSSARY_TERMS, glossaryPath } from "@/lib/copy/glossary";
import { guidePath, PUBLIC_GUIDES } from "@/lib/copy/guides";
import {
  CANONICAL_SITE_ORIGIN,
  isRobotsDisallowedPath,
  SITEMAP_STATIC_PATHS,
  sitemapRoutePolicy,
} from "@/lib/copy/seo";
import {
  readPublicArticleCopyLastModified,
  readSitemapLastModified,
} from "@/lib/copy/sitemap-lastmod";
import { loadTalentDirectoryListed } from "@/lib/career/talent-directory-load";
import { TALENT_DIRECTORY_PATH } from "@/lib/career/talent-directory";
import { listPublicStorefrontSlugs } from "@/lib/commerce/storefront-sitemap";
import { listSitemapKurumsalJobSlugs } from "@/lib/sales/kurumsal-screening-load";

/**
 * Google Search Console `<loc>` yalnız `https://yetkin.ai`.
 * `NEXT_PUBLIC_APP_URL` (vercel.app, www, staging) site haritasına yazılmaz;
 * o kökenler apexe yönlenir ve «Yönlendirmeli sayfa» üretir.
 */
function absoluteSiteUrl(path: string): string {
  return path === "/" ? CANONICAL_SITE_ORIGIN : new URL(path, `${CANONICAL_SITE_ORIGIN}/`).href;
}

function sitemapEntry(
  path: string,
  lastModified: Date,
  images?: readonly string[],
): MetadataRoute.Sitemap[number] {
  const policy = sitemapRoutePolicy(path);
  return {
    url: absoluteSiteUrl(path),
    lastModified,
    changeFrequency: policy.changeFrequency,
    priority: policy.priority,
    ...(images && images.length > 0 ? { images: [...images] } : {}),
  };
}

function staticSitemapEntries(lastModified: Date): MetadataRoute.Sitemap {
  // `/hakkimizda` ve `/iletisim` artık `SITEMAP_STATIC_PATHS` içinde açık kayıttır;
  // footer bağı koparsa iki sayfa site haritasından düşmez (Faz 2 SEO tedavisi).
  // `/legal/junior-veli` ana vitrin sitemap'inden çıkarıldı (V2 Halka 6): sayfa
  // `/junior` akışının parçası olarak ayrı alan adına taşınacak.
  const uniqueStatic = [...new Set(SITEMAP_STATIC_PATHS)];
  return uniqueStatic.map((path) => sitemapEntry(path, lastModified));
}

/**
 * Kamuya açık e-ticaret vitrinleri (`/magaza/[slug]`).
 * `listPublicStorefrontSlugs` hata durumunda güvenli boş dizi döner; site haritası
 * üretimi bu yüzden düşmez. Kural filtresi (`isRobotsDisallowedPath`) aşağıdaki
 * ortak döngüde zaten uygulanır.
 */
async function storefrontSitemapEntries(lastModified: Date): Promise<MetadataRoute.Sitemap> {
  const slugs = await listPublicStorefrontSlugs();
  return slugs.map((slug) => sitemapEntry(`/magaza/${slug}`, lastModified));
}

/**
 * Kurumsal kamu ilanları. Yalnız aktif + süresi geçmemiş + `verifiedEmployerAt != null`.
 * Doğrulanmamış işveren noindex kalır ve site haritasına asla girmez (F1.3 / K-03).
 */
async function kurumsalJobSitemapEntries(
  fallbackLastModified: Date,
): Promise<MetadataRoute.Sitemap> {
  const rows = await listSitemapKurumsalJobSlugs();
  return [
    // Doğrulanmış açık ilan yoksa `/ilan` boş dükkândır: sitemap'e yazılmaz.
    ...(rows.length > 0 ? [sitemapEntry("/ilan", fallbackLastModified)] : []),
    ...rows.map((row) => sitemapEntry(`/ilan/${row.slug}`, row.updatedAt)),
  ];
}

/** Yetenek dizini k-eşiğini aşmadıkça noindex kalır ve site haritasına yazılmaz. */
async function talentDirectorySitemapEntries(lastModified: Date): Promise<MetadataRoute.Sitemap> {
  return (await loadTalentDirectoryListed()) ? [sitemapEntry(TALENT_DIRECTORY_PATH, lastModified)] : [];
}

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // `lastmod` istek anı değil. İçerik dosyasının UTC günü; taban editöryal mühür.
  const lastModified = readSitemapLastModified();
  try {
    const staticEntries = staticSitemapEntries(lastModified);
    const courseEntries: MetadataRoute.Sitemap = [];
    const storefrontEntries = await storefrontSitemapEntries(lastModified);
    const kurumsalEntries = await kurumsalJobSitemapEntries(lastModified);
    const talentEntries = await talentDirectorySitemapEntries(lastModified);
    const glossaryLastModified = readPublicArticleCopyLastModified("glossary");
    const guideLastModified = readPublicArticleCopyLastModified("guides");
    const editorialEntries = [
      ...GLOSSARY_TERMS.map((term) => sitemapEntry(glossaryPath(term.slug), glossaryLastModified)),
      ...PUBLIC_GUIDES.map((guide) => sitemapEntry(guidePath(guide.slug), guideLastModified)),
    ];
    const seen = new Set<string>();
    const merged: MetadataRoute.Sitemap = [];
    for (const entry of [
      ...staticEntries,
      ...courseEntries,
      ...talentEntries,
      ...editorialEntries,
      ...storefrontEntries,
      ...kurumsalEntries,
    ]) {
      if (seen.has(entry.url)) {
        continue;
      }
      const pathname = new URL(entry.url).pathname;
      if (isRobotsDisallowedPath(pathname === "" ? "/" : pathname)) {
        continue;
      }
      seen.add(entry.url);
      merged.push(entry);
    }
    return merged;
  } catch {
    return staticSitemapEntries(lastModified);
  }
}
