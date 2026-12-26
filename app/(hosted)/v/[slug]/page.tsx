import type { Metadata } from "next";
import { buildHostedSiteJsonLd } from "@/lib/tezgah/hosting/json-ld";
import { loadPublicHostedSite } from "@/lib/tezgah/hosting/store";
import { isHostedSiteLive } from "@/lib/tezgah/hosting/site-gate";
import { parseSiteMeta } from "@/lib/tezgah/hosting/site-meta";
import { serializeJsonLd } from "@/lib/copy/json-ld";

/**
 * Barındırılan site: `yetkin.ai/v/[slug]` ve doğrulanmış özel alan adı (kenar yeniden yazar).
 *
 * Çerçevesiz: bu sayfa `(hosted)` rota grubundadır. `(public)` kabuğu (üst menü
 * `PublicTopBar`, alt bilgi `LegalSiteFooter`) **yüklenmez**; müşteri vitrini bağımsız bir
 * web sitesi olarak render edilir. Yalnız kök kabuk (çerez rızası, ölçüm) kalır.
 *
 * Yayın kapısı: yalnız `status === "active"` **ve** `subscriptionEndsAt > now()` iken
 * `publishedHtml` basılır. Her istekte zaman okunur (`force-dynamic`); abonelik bittiği
 * an site kapanır. Süresi dolmuş, pasif, askıdaki veya var olmayan adres aynı temiz
 * «yayında değil» ekranını görür (varlık sızdırılmaz) ve arama motoruna girmez.
 *
 * Güvenli render: HTML kum havuzlu iframe `srcDoc` içindedir. `allow-scripts` ve
 * `allow-same-origin` **yoktur**; betik çalışmaz, çerez ve oturum okunamaz.
 * Yalnız dış bağlantı ve WhatsApp formu için `allow-popups` / `allow-forms` açıktır
 * (Tezgâh önizlemesiyle aynı küme). Platform çerçevesini örtmek için katman tam ekrandır.
 *
 * SEO: `generateMetadata` + üst katmanda JSON-LD (`site_meta`). Yapılandırılmış veri
 * iframe dışında basılır; sandbox gövde güvenliği bozulmaz.
 */
export const dynamic = "force-dynamic";

const SITE_SANDBOX = "allow-popups allow-popups-to-escape-sandbox allow-forms";
const NOINDEX: Metadata["robots"] = { index: false, follow: false };

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const site = await loadPublicHostedSite(slug);
  if (site === null || site === "unknown" || !isHostedSiteLive(site)) {
    return { title: "Site yayında değil", robots: NOINDEX };
  }
  const meta = parseSiteMeta(site.siteMeta);
  return {
    title: { absolute: meta.title ?? meta.businessName ?? "Site" },
    ...(meta.description ? { description: meta.description } : {}),
    robots: { index: true, follow: true },
  };
}

function NotLiveScreen() {
  return (
    <main
      className="fixed inset-0 z-[60] flex items-center justify-center bg-white px-6 text-center"
      data-hosted-site="not-live"
    >
      <div className="max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          Bu site şu anda yayında değil
        </h1>
        <p className="mt-3 text-neutral-600">
          Adres geçici olarak kapalı. Lütfen daha sonra tekrar dene.
        </p>
      </div>
    </main>
  );
}

export default async function HostedSitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const site = await loadPublicHostedSite(slug);
  if (site === null || site === "unknown" || !isHostedSiteLive(site)) {
    return <NotLiveScreen />;
  }
  const meta = parseSiteMeta(site.siteMeta);
  const jsonLd = buildHostedSiteJsonLd(meta, slug);
  return (
    <main className="fixed inset-0 z-[60] bg-white" data-hosted-site="live">
      <script
        type="application/ld+json"
        data-hosted-site-jsonld=""
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <iframe
        title={meta.title ?? meta.businessName ?? "Site"}
        sandbox={SITE_SANDBOX}
        referrerPolicy="no-referrer"
        srcDoc={site.publishedHtml ?? ""}
        className="h-full w-full border-0"
      />
    </main>
  );
}
