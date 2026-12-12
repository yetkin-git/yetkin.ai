import { notFound } from "next/navigation";
import { CommerceDown } from "@/components/commerce/commerce-down";
import { CommerceFrame } from "@/components/commerce/commerce-frame";
import { ProductArchiveList } from "@/components/commerce/product-archive-list";
import { ProductCreateForm } from "@/components/commerce/product-create-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { loadOwnerProducts, loadOwnerStore } from "@/lib/commerce/cockpit-load";
import { requirePageSession } from "@/lib/kernel/auth/session";

export default async function MagazamProductsPage({ params }: { params: Promise<{ storeId: string }> }) {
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
  const products = await loadOwnerProducts(session.id, storeId);
  if (products.kind === "missing") {
    notFound();
  }
  if (products.kind === "down") {
    return (
      <CommerceFrame storeId={store.value.id}>
        <CommerceDown />
      </CommerceFrame>
    );
  }
  const copy = SEN_VOICE.magazam;

  return (
    <CommerceFrame storeId={store.value.id}>
      <PageHeader eyebrow={copy.eyebrow} title={copy.productsTitle} description={copy.productsDescription} />
      {products.value.length === 0 ? (
        <Card>
          <p>{copy.productsEmpty}</p>
        </Card>
      ) : (
        <ProductArchiveList storeId={store.value.id} products={products.value} />
      )}
      <Card title={copy.addProduct}>
        <ProductCreateForm storeId={store.value.id} storeActive={store.value.status === "ACTIVE"} />
      </Card>
    </CommerceFrame>
  );
}
