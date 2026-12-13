"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { formatTryMinor } from "@/lib/commerce/storefront";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";

type QuoteLine = { variantId: string; qty: number };

type QuoteResult = {
  quote: {
    code: string;
    subtotalMinor: number;
    discountMinor: number;
    totalMinor: number;
    floorClamped: boolean;
    stockMutated: boolean;
  };
};

export function StorefrontCouponField({
  slug,
  lines,
}: {
  slug: string;
  lines: readonly QuoteLine[];
}) {
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [quote, setQuote] = useState<QuoteResult["quote"] | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || lines.length === 0) {
      return;
    }
    setPending(true);
    setError("");
    setQuote(null);
    try {
      const response = await fetch(
        `/api/commerce/storefront/${encodeURIComponent(slug)}/quote`,
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code: code.trim(), lines }),
        }),
      );
      const parsed = parseRailClientJson<QuoteResult>(await response.json().catch(() => null));
      if (!parsed.ok) {
        setError(parsed.error);
        setPending(false);
        return;
      }
      setQuote(parsed.data.quote);
    } catch {
      setError("Bağlantı kurulamadı. Yeniden dene.");
    }
    setPending(false);
  }

  return (
    <section className="mt-8 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4" data-storefront-coupon="">
      <h2 className="text-base font-semibold">İndirim kodu</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Kodu yaz; fiyat önizlemesi stok düşürmez.</p>
      <form onSubmit={onSubmit} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="grid flex-1 gap-1.5 text-sm font-medium">
          Kupon
          <input
            name="coupon"
            value={code}
            maxLength={32}
            onChange={(event) => setCode(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <Button type="submit" disabled={pending || code.trim().length < 2}>
          {pending ? "Hesaplanıyor…" : "Uygula"}
        </Button>
      </form>
      {error ? <p className="mt-3 text-sm text-[var(--danger)]">{error}</p> : null}
      {quote ? (
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[var(--muted)]">Ara toplam</dt>
            <dd className="font-medium">{formatTryMinor(quote.subtotalMinor)}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">İndirim ({quote.code})</dt>
            <dd className="font-medium">−{formatTryMinor(quote.discountMinor)}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Toplam</dt>
            <dd className="font-medium">{formatTryMinor(quote.totalMinor)}</dd>
          </div>
          {quote.floorClamped ? (
            <p className="sm:col-span-3 text-[var(--muted)]">
              İndirim taban fiyat kilidine göre sınırlandı.
            </p>
          ) : null}
        </dl>
      ) : null}
    </section>
  );
}
