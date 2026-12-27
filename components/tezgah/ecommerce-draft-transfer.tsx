"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { commerceMutate } from "@/components/commerce/api";
import { liraInputToMinor } from "@/components/commerce/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkButton } from "@/components/ui/link-button";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { tezgahToolAnchorPath } from "@/lib/tezgah/catalog";

const POOL_HREF = "/panel/e-ticaret?sekme=havuz" as Route;
const GUEST_HREF = buildCitizenRegisterHref(tezgahToolAnchorPath("ecommerce")) as Route;
const TRANSFER_LABEL = "E-Ticaret Havuzuma Aktar →";
const GUEST_LABEL = "Hesap aç, kartı aktar";

function readOnHand(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const qty = Number(text);
  if (!Number.isInteger(qty) || qty < 0 || qty > 1_000_000) {
    return null;
  }
  return qty;
}

export function EcommerceDraftTransfer({
  signedIn,
  markdown,
  title,
  category,
}: {
  signedIn: boolean;
  markdown: string;
  title: string;
  category: string;
}) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");

  async function transfer() {
    if (busy.current) {
      return;
    }
    const amountMinor = liraInputToMinor(price);
    const onHandQty = readOnHand(stock);
    if (amountMinor === "invalid" || amountMinor == null || amountMinor < 1) {
      setError("Hedef satış fiyatını TL olarak yaz. Ürün fiyatsız aktarılmaz.");
      return;
    }
    if (onHandQty == null) {
      setError("Başlangıç stoğunu 0 veya daha büyük bir tam sayı olarak yaz.");
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const result = await commerceMutate<Record<string, unknown>>(
        "/api/commerce/os",
        "POST",
        {
          action: "pool",
          markdown,
          title,
          category,
          amountMinor,
          onHandQty,
        },
        true,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(POOL_HREF);
    } catch {
      setError("Aktarma tamamlanamadı.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (!signedIn) {
    return (
      <LinkButton href={GUEST_HREF} variant="primary" data-ecommerce-draft-transfer="">
        {GUEST_LABEL}
      </LinkButton>
    );
  }

  return (
    <div className="flex w-full flex-wrap items-end gap-2" data-ecommerce-draft-transfer="">
      <label className="text-sm font-medium text-[var(--foreground)]">
        Hedef satış fiyatı (TL)
        <Input
          value={price}
          inputMode="decimal"
          placeholder="1499,00"
          onChange={(event) => setPrice(event.target.value)}
          data-ecommerce-price=""
        />
      </label>
      <label className="text-sm font-medium text-[var(--foreground)]">
        Başlangıç stoğu
        <Input
          value={stock}
          inputMode="numeric"
          placeholder="25"
          onChange={(event) => setStock(event.target.value)}
          data-ecommerce-stock=""
        />
      </label>
      <Button type="button" variant="primary" onClick={() => void transfer()} disabled={pending}>
        {pending ? "Aktarılıyor" : TRANSFER_LABEL}
      </Button>
      {error ? <p className="basis-full text-sm text-[var(--rose)]">{error}</p> : null}
    </div>
  );
}
