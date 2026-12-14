import type { SiteMeta } from "@/lib/tezgah/hosting/site-meta";

/**
 * Kamu vitrin sayfasının üst HTML katmanına basılacak LocalBusiness JSON-LD.
 * iframe `srcDoc` dışında tutulur; arama motoru görünürlüğü için üst sayfada kalır.
 * Kullanıcı HTML'i gömülmez — yalnız `site_meta` düz metin alanları.
 */
export function buildHostedSiteJsonLd(
  meta: SiteMeta,
  slug: string,
): Record<string, unknown> {
  const name = (meta.title ?? meta.businessName ?? slug).trim() || slug;
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name,
    url: `https://yetkin.ai/v/${slug}`,
  };
  if (meta.description) {
    data.description = meta.description;
  }
  if (meta.place) {
    data.address = {
      "@type": "PostalAddress",
      addressLocality: meta.place,
      addressCountry: "TR",
    };
  }
  if (meta.phone) {
    data.telephone = meta.phone;
  }
  return data;
}
