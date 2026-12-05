"use client";

import { useState, type FormEvent } from "react";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { LinkButton } from "@/components/ui/link-button";
import {
  MARKETPLACES,
  auditMarketplaceProfit,
  type MarketplaceProfitAuditOk,
} from "@/lib/commerce/marketplace-profit-audit";

const FIELD =
  "grid gap-1.5 text-sm font-medium text-slate-800";

export function MarketplaceProfitAuditForm({
  registerHref,
  commerceHref,
  saveLine,
}: {
  registerHref: Route;
  commerceHref: Route;
  saveLine: string;
}) {
  const [marketplace, setMarketplace] = useState<string>(MARKETPLACES[0].id);
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("");
  const [saleRaw, setSaleRaw] = useState("");
  const [costRaw, setCostRaw] = useState("");
  const [cargoRaw, setCargoRaw] = useState("");
  const [commissionRaw, setCommissionRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<MarketplaceProfitAuditOk | null>(null);
  const [copied, setCopied] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = auditMarketplaceProfit({
      marketplace,
      productName,
      category,
      saleRaw,
      costRaw,
      cargoRaw,
      commissionRaw,
    });
    if (!next.ok) {
      setOutput(null);
      setCopied(false);
      setError(next.message);
      return;
    }
    setError(null);
    setCopied(false);
    setOutput(next);
  }

  async function copyDraft() {
    if (!output) {
      return;
    }
    const text = [output.card.title, "", ...output.card.bullets.map((line) => `- ${line}`)].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <label className={FIELD}>
          Pazaryeri
          <select
            name="marketplace"
            value={marketplace}
            onChange={(event) => setMarketplace(event.target.value)}
            className={INPUT_SURFACE_CLASS}
          >
            {MARKETPLACES.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          Ürün adı
          <input
            name="productName"
            value={productName}
            onChange={(event) => setProductName(event.target.value)}
            placeholder="Pamuklu bebek battaniyesi"
            autoComplete="off"
            className={INPUT_SURFACE_CLASS}
          />
        </label>
        <label className={`${FIELD} sm:col-span-2`}>
          Kategori
          <input
            name="category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Anne ve Bebek > Battaniye"
            autoComplete="off"
            className={INPUT_SURFACE_CLASS}
          />
        </label>
        <label className={FIELD}>
          Satış fiyatı (KDV dahil)
          <input
            name="salePrice"
            inputMode="decimal"
            value={saleRaw}
            onChange={(event) => setSaleRaw(event.target.value)}
            placeholder="249,90"
            className={INPUT_SURFACE_CLASS}
          />
        </label>
        <label className={FIELD}>
          Ürün alış maliyeti
          <input
            name="cost"
            inputMode="decimal"
            value={costRaw}
            onChange={(event) => setCostRaw(event.target.value)}
            placeholder="120"
            className={INPUT_SURFACE_CLASS}
          />
        </label>
        <label className={FIELD}>
          Kargo / desi gideri
          <input
            name="cargo"
            inputMode="decimal"
            value={cargoRaw}
            onChange={(event) => setCargoRaw(event.target.value)}
            placeholder="35"
            className={INPUT_SURFACE_CLASS}
          />
        </label>
        <label className={FIELD}>
          Komisyon oranı (%)
          <input
            name="commission"
            inputMode="decimal"
            value={commissionRaw}
            onChange={(event) => setCommissionRaw(event.target.value)}
            placeholder="18"
            className={INPUT_SURFACE_CLASS}
          />
        </label>
        {error ? (
          <p role="alert" className="sm:col-span-2 text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit" size="lg">
            Kârı ve kart taslağını gör
          </Button>
        </div>
      </form>

      {output ? (
        <div className="space-y-4" data-profit-audit-result="">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {output.audit.marketplaceLabel} komisyon kesintisi
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.commissionLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {output.audit.netLabel}
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.netAmountLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Net kâr marjı</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.marginLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Başabaş satış fiyatı
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.breakEvenLabel}</dd>
            </div>
          </dl>

          <section className="rounded-xl border border-slate-200 bg-white px-4 py-4" aria-labelledby="kart-taslak">
            <h2 id="kart-taslak" className="text-base font-semibold text-slate-950">
              Ürün kartı taslağı
            </h2>
            <p className="mt-3 text-base font-semibold text-slate-950">{output.card.title}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
              {output.card.bullets.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={() => void copyDraft()}>
                {copied ? "Taslak kopyalandı" : "Taslağı kopyala"}
              </Button>
              <LinkButton href={output.card.tezgahHref as Route} variant="ghost">
                Aynı girdilerle Tezgâh’ta tam kartı üret
              </LinkButton>
            </div>
          </section>

          <aside className="rounded-2xl bg-slate-950 px-5 py-5 text-white">
            <p className="text-base font-semibold leading-7">{saveLine}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton href={registerHref} size="lg">
                30 gün ücretsiz dene
              </LinkButton>
              <LinkButton href={commerceHref} variant="outline" size="lg" className="!bg-white">
                Mağaza panelini gör
              </LinkButton>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
