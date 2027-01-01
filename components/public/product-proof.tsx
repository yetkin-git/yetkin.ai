import Image from "next/image";
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import {
  PRODUCT_PROOF_ITEMS,
  PRODUCT_PROOF_SAMPLE_LABEL,
  type ProductProofItem,
} from "@/lib/copy/product-proof";

export function ProductProofFigure({
  item,
  className,
}: {
  item: ProductProofItem;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "overflow-hidden rounded-[var(--radius-card)] border border-slate-200 bg-white shadow-sm",
        className,
      )}
      data-product-proof-item={item.id}
    >
      <div className="border-b border-slate-200 bg-slate-100 p-2">
        <Image
          src={item.image}
          alt={item.alt}
          width={item.width}
          height={item.height}
          sizes="(min-width: 1024px) 31vw, (min-width: 640px) 46vw, calc(100vw - 3rem)"
          className="h-auto w-full rounded-lg bg-white"
        />
      </div>
      <figcaption className="p-4">
        <span
          className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200"
          data-product-proof-sample-label=""
        >
          {PRODUCT_PROOF_SAMPLE_LABEL}
        </span>
        <h3 className="mt-3 text-base font-semibold text-[var(--foreground)]">{item.title}</h3>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{item.note}</p>
        <Link
          href={item.href}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--safir-deep)] underline-offset-4 hover:underline"
        >
          {item.cta}
        </Link>
      </figcaption>
    </figure>
  );
}

/** Ana sayfa vitrini — üç gerçek arayüz çıktısı, müşteri/ciro iddiası yok. */
export function ProductProofGallery() {
  return (
    <section
      className="relative mt-8 min-h-0"
      aria-labelledby="home-product-proof-heading"
      data-product-proof-gallery=""
    >
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
        Gerçek arayüz kanıtı
      </p>
      <h2
        id="home-product-proof-heading"
        className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--foreground)] sm:text-2xl"
      >
        Ürünü soyut vaatle değil çalışan ekranıyla gör
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
        Aşağıdaki görüntüler yerel arayüzde genel örnek girdilerle üretilen gerçek çıktı ekranlarıdır;
        canlı müşteri, ciro veya mağaza verisi içermez.
      </p>
      <ul className="mt-5 grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
        {PRODUCT_PROOF_ITEMS.map((item) => (
          <li key={item.id}>
            <ProductProofFigure item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
