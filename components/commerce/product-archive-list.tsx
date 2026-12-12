"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { commerceMutate } from "@/components/commerce/api";
import { cockpitHref } from "@/components/commerce/href";
import { CommerceStatusBadge } from "@/components/commerce/status-badge";
import { Button } from "@/components/ui/button";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import type { CockpitProduct } from "@/lib/commerce/cockpit-types";
import { formatMinor } from "@/lib/kernel/money/format";

type ListProduct = Pick<
  CockpitProduct,
  "id" | "title" | "status" | "source" | "variants"
>;

export function ProductArchiveList({
  storeId,
  products,
}: {
  storeId: string;
  products: readonly ListProduct[];
}) {
  const copy = SEN_VOICE.magazam;
  const router = useRouter();
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const archivableIds = products.filter((product) => product.status !== "ARCHIVED").map((product) => product.id);
  const allArchivableSelected =
    archivableIds.length > 0 && archivableIds.every((id) => selected.has(id));

  function toggle(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(archivableIds) : new Set());
  }

  async function archiveSelected() {
    if (pending) {
      return;
    }
    const ids = [...selected].filter((id) => {
      const product = products.find((row) => row.id === id);
      return product != null && product.status !== "ARCHIVED";
    });
    if (ids.length === 0) {
      setError(selected.size > 0 ? copy.bulkArchiveNone : copy.bulkArchiveEmpty);
      setNotice("");
      return;
    }
    if (!window.confirm(copy.bulkArchiveConfirm(ids.length))) {
      return;
    }
    setPending(true);
    setError("");
    setNotice("");
    let ok = 0;
    let fail = 0;
    for (const productId of ids) {
      const result = await commerceMutate(
        `/api/commerce/stores/${storeId}/products/${productId}`,
        "PATCH",
        { status: "ARCHIVED" },
      );
      if (result.ok) {
        ok += 1;
      } else {
        fail += 1;
      }
    }
    setPending(false);
    if (fail === 0) {
      setNotice(copy.bulkArchiveDone(ok));
      setSelected(new Set());
    } else if (ok === 0) {
      setError(copy.bulkArchivePartial(ok, fail));
    } else {
      setNotice(copy.bulkArchivePartial(ok, fail));
      setSelected(new Set());
    }
    router.refresh();
  }

  return (
    <div className="grid gap-3" data-product-archive-list="">
      <p
        className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs leading-5 text-[var(--muted)]"
        data-archive-policy=""
      >
        {copy.archiveNote}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <input
            type="checkbox"
            checked={allArchivableSelected}
            disabled={archivableIds.length === 0 || pending}
            onChange={(event) => toggleAll(event.target.checked)}
            data-archive-select-all=""
          />
          Tümünü seç
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending || selected.size === 0}
          onClick={() => void archiveSelected()}
          data-bulk-archive-action=""
        >
          {pending ? copy.saving : copy.bulkArchive}
        </Button>
      </div>
      {error ? (
        <p className="text-sm text-[var(--rose)]" role="alert" data-bulk-archive-error="">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="text-sm text-[var(--emerald)]" role="status" data-bulk-archive-done="">
          {notice}
        </p>
      ) : null}
      <ul className="grid gap-3">
        {products.map((product) => {
          const archived = product.status === "ARCHIVED";
          return (
            <li key={product.id} className="flex gap-3 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <label className="flex shrink-0 items-start pt-1">
                <input
                  type="checkbox"
                  checked={selected.has(product.id)}
                  disabled={archived || pending}
                  onChange={(event) => toggle(product.id, event.target.checked)}
                  aria-label={`${product.title} seç`}
                  data-archive-select=""
                />
              </label>
              <Link
                href={cockpitHref(`/magazam/${storeId}/urunler/${product.id}`)}
                className="min-w-0 flex-1"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{product.title}</span>
                  <CommerceStatusBadge group="product" value={product.status} />
                  <CommerceStatusBadge group="source" value={product.source} />
                </span>
                <span className="mt-2 grid gap-1 text-sm text-[var(--muted)]">
                  {product.variants.map((variant) => (
                    <span key={variant.id}>
                      {variant.sku}
                      {" · "}
                      {variant.amountMinor == null ? "—" : formatMinor(variant.amountMinor, "TRY")}
                      {" · "}
                      {copy.sellable} {variant.sellableQty}
                      {" · "}
                      {copy.status.variant[variant.status]}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
