import { notFound } from "next/navigation";
import { ChannelDesk } from "@/components/commerce/channel-desk";
import { CommerceDown } from "@/components/commerce/commerce-down";
import { CommerceFrame } from "@/components/commerce/commerce-frame";
import { cockpitHref } from "@/components/commerce/href";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader } from "@/components/ui/page-header";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { loadOwnerChannel, loadOwnerProducts, loadOwnerStore } from "@/lib/commerce/cockpit-load";
import { commerceOsHref } from "@/lib/commerce/os-rules";
import { requirePageSession } from "@/lib/kernel/auth/session";

export default async function MagazamChannelsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const session = await requirePageSession();
  const { storeId } = await params;
  const store = await loadOwnerStore(session.id, storeId);
  if (store.kind === "missing") {
    notFound();
  }
  if (store.kind === "down") {
    return (
      <CommerceFrame>
        <CommerceDown />
      </CommerceFrame>
    );
  }
  const [products, trendyol, hepsiburada] = await Promise.all([
    loadOwnerProducts(session.id, storeId),
    loadOwnerChannel(session.id, storeId, "TRENDYOL"),
    loadOwnerChannel(session.id, storeId, "HEPSIBURADA"),
  ]);
  if (products.kind === "missing" || trendyol.kind === "missing" || hepsiburada.kind === "missing") {
    notFound();
  }
  if (products.kind === "down" || trendyol.kind === "down" || hepsiburada.kind === "down") {
    return (
      <CommerceFrame storeId={store.value.id}>
        <CommerceDown />
      </CommerceFrame>
    );
  }
  const copy = SEN_VOICE.magazam;
  const variants = products.value.flatMap((product) =>
    product.variants.map((variant) => ({
      id: variant.id,
      label: `${product.title} · ${variant.sku}`,
      mappable: variant.status === "ACTIVE" && Boolean(variant.barcode) && variant.amountMinor != null,
    })),
  );
  const channelsOsHref = commerceOsHref({ tab: "kanallar", storeId: store.value.id });
  const opsHref = commerceOsHref({ tab: "siparis", storeId: store.value.id });

  return (
    <CommerceFrame storeId={store.value.id}>
      <PageHeader eyebrow={copy.eyebrow} title={copy.channelsTitle} description={copy.channelsDescription} />
      <section
        className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-muted)] p-4"
        data-channels-os-bridge=""
        aria-labelledby="channels-os-bridge-title"
      >
        <p id="channels-os-bridge-title" className="text-sm font-semibold">
          {copy.channelsOsBridgeTitle}
        </p>
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{copy.channelsOsBridgeBody}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <LinkButton href={cockpitHref(channelsOsHref)} size="sm">
            {copy.channelsOsBridgeCta}
          </LinkButton>
          <LinkButton href={cockpitHref(opsHref)} size="sm" variant="outline">
            {copy.channelsOrdersBridgeCta}
          </LinkButton>
        </div>
      </section>
      <section
        className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-muted)] p-4"
        aria-labelledby="channels-os-only-title"
      >
        <p id="channels-os-only-title" className="text-sm font-semibold">
          {copy.channelsOsOnlyTitle}
        </p>
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{copy.channelsOsOnlyBody}</p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-sm font-semibold">Amazon TR</p>
            <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
              SP-API kimliği ve sipariş/stok eşitlemesi Operasyon OS kanallar sekmesinde.
            </p>
            <LinkButton href={cockpitHref(channelsOsHref)} size="sm" variant="outline" className="mt-2">
              {copy.channelsOsOnlyCta}
            </LinkButton>
          </li>
          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-sm font-semibold">N11</p>
            <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
              API anahtarı ve ilan eşitlemesi Operasyon OS kanallar sekmesinde.
            </p>
            <LinkButton href={cockpitHref(channelsOsHref)} size="sm" variant="outline" className="mt-2">
              {copy.channelsOsOnlyCta}
            </LinkButton>
          </li>
        </ul>
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChannelDesk
          storeId={store.value.id}
          channel="TRENDYOL"
          title={copy.trendyol}
          credential={trendyol.value.credential}
          listings={trendyol.value.listings}
          variants={variants}
        />
        <ChannelDesk
          storeId={store.value.id}
          channel="HEPSIBURADA"
          title={copy.hepsiburada}
          credential={hepsiburada.value.credential}
          listings={hepsiburada.value.listings}
          variants={variants}
        />
      </div>
    </CommerceFrame>
  );
}
