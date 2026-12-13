import type { Metadata } from "next";
import { headers } from "next/headers";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { StorefrontBuyButton } from "@/components/commerce/storefront-buy-button";
import { StorefrontCouponField } from "@/components/commerce/storefront-coupon-field";
import { StorefrontOrderLink } from "@/components/commerce/storefront-order-link";
import {
  StorefrontPixelBootstrap,
  StorefrontPurchaseSignal,
} from "@/components/commerce/storefront-pixel-bootstrap";
import { loadPublicStorefrontPixels } from "@/lib/commerce/storefront-growth-service";
import { loadPublicStorefront } from "@/lib/commerce/storefront-load";
import {
  loadPublicStorefrontPosAvailability,
  loadVerifiedStorefrontPurchase,
} from "@/lib/commerce/storefront-pos/checkout";
import { formatTryMinor } from "@/lib/commerce/storefront";
import { hasAnyActivePixel } from "@/lib/commerce/storefront-pixels";
import { pageMetadata } from "@/lib/copy/seo";
import { EDGE_NONCE_HEADER } from "@/lib/kernel/security/edge-guard";

/**
 * H9: var olmayan vitrin adresi **HTTP 200** ile ince sayfa basıyordu ve
 * `generateMetadata` `robots` yazmıyordu; Google'a giden eski paylaşım linki
 * indekslenebilir ölü sayfa üretiyordu.
 *
 * `notFound()` çağırmak burada bilinçli olarak **tercih edilmedi**: vitrin yayına
 * alınana kadar paylaşılmış bir adres, satıcının müşterisine 404 göstermek yerine
 * "henüz açılmadı" diyen tek kart basmalı. Onun yerine `robots: noindex, nofollow`
 * basılır — sayfa kullanıcıya yararlı kalır, arama motoruna girmez.
 */
const UNPUBLISHED_ROBOTS: Metadata["robots"] = { index: false, follow: false };

function StorefrontExit() {
  return (
    <div className="mt-4 flex flex-wrap gap-3">
      <LinkButton href="/" variant="outline" size="sm">
        Ana sayfaya dön
      </LinkButton>
      <LinkButton href="/tezgah" variant="secondary" size="sm">
        Tezgâha dön
      </LinkButton>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const view = await loadPublicStorefront(slug);
  const base = pageMetadata({
    title: view ? view.name : "Mağaza",
    description: view ? `${view.name} vitrini` : "Bu adreste açık bir vitrin yok.",
    path: `/magaza/${slug}`,
  });
  if (!view) {
    // H9: soft-404 indekslenmesini engelle.
    return { ...base, robots: UNPUBLISHED_ROBOTS };
  }
  return base;
}

export default async function MagazaPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ odeme?: string; siparis?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const view = await loadPublicStorefront(slug);
  if (!view) {
    return (
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-16">
        <h1 className="text-3xl font-semibold tracking-tight">Mağaza</h1>
        <Card className="mt-6">
          <p>Bu adreste açık bir vitrin yok. Vitrin, mağaza yayına alınınca burada durur.</p>
          <StorefrontExit />
        </Card>
      </main>
    );
  }

  const [pixels, posAvailable, verifiedPurchase] = await Promise.all([
    loadPublicStorefrontPixels(view.storeId),
    loadPublicStorefrontPosAvailability(view.storeId),
    query.odeme === "ok" && query.siparis
      ? loadVerifiedStorefrontPurchase({ storeId: view.storeId, orderId: query.siparis })
      : Promise.resolve(null),
  ]);
  const requestHeaders = await headers();
  const nonce = requestHeaders.get(EDGE_NONCE_HEADER) ?? undefined;
  const active = {
    ga4MeasurementId: pixels?.ga4MeasurementId ?? null,
    metaPixelId: pixels?.metaPixelId ?? null,
    tiktokPixelId: pixels?.tiktokPixelId ?? null,
  };
  const showPixels = Boolean(pixels?.enabled) && hasAnyActivePixel(active);

  return (
    <main className="mx-auto max-w-3xl px-6 pb-20 pt-16">
      {showPixels ? (
        <StorefrontPixelBootstrap
          ga4MeasurementId={active.ga4MeasurementId}
          metaPixelId={active.metaPixelId}
          tiktokPixelId={active.tiktokPixelId}
          nonce={nonce}
        />
      ) : null}
      {verifiedPurchase && showPixels ? (
        <StorefrontPurchaseSignal
          transactionId={verifiedPurchase.orderId}
          valueMinor={verifiedPurchase.totalMinor}
        />
      ) : null}
      <h1 className="text-3xl font-semibold tracking-tight">{view.name}</h1>
      {verifiedPurchase ? (
        <p className="mt-3 text-sm text-[var(--emerald)]">
          Ödemen alındı. Sipariş hazırlanıyor.
        </p>
      ) : null}
      {view.lines.length === 0 ? (
        <Card className="mt-6">
          <p>Rafta henüz satılabilir ürün yok. Fiyatı ve stoğu açılan ürün burada görünür.</p>
          <StorefrontExit />
        </Card>
      ) : (
        <>
          <ul className="mt-6 space-y-4">
            {view.lines.map((line) => (
              <li key={line.variantId}>
                <Card>
                  <h2 className="text-xl font-semibold">{line.title}</h2>
                  <p className="mt-2 text-sm text-neutral-600">{line.category}</p>
                  <p className="mt-3">{line.description}</p>
                  <p className="mt-3 font-medium">
                    {line.sku} · {formatTryMinor(line.amountMinor)} · Satılabilir {line.sellableQty}
                  </p>
                  {line.orderUrl ? (
                    <StorefrontOrderLink href={line.orderUrl}>WhatsApp ile sipariş</StorefrontOrderLink>
                  ) : null}
                  {posAvailable ? (
                    <StorefrontBuyButton
                      slug={view.slug}
                      line={{
                        variantId: line.variantId,
                        title: line.title,
                        amountMinor: line.amountMinor,
                      }}
                    />
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
          <StorefrontCouponField
            slug={view.slug}
            lines={view.lines.map((line) => ({ variantId: line.variantId, qty: 1 }))}
          />
        </>
      )}
    </main>
  );
}
