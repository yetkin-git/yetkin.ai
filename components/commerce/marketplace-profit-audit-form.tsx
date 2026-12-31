"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import type { Route } from "next";
import { CalculatorCrossLinks } from "@/components/commerce/calculator-cross-links";
import { LeadCaptureInline } from "@/components/public/lead-capture-inline";
import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { LinkButton } from "@/components/ui/link-button";
import {
  COMMISSION_PRESET_NOTE,
  CONTRIBUTION_MARGIN_LABEL,
  CONTRIBUTION_PROFIT_CTA,
  CONTRIBUTION_PROFIT_NOTE,
  MARKETPLACES,
  PROFIT_AUDIT_CATEGORIES,
  auditMarketplaceProfit,
  profitAuditCargoPrefill,
  profitAuditCategoryLabel,
  suggestCommissionPercent,
  type MarketplaceProfitAuditOk,
} from "@/lib/commerce/marketplace-profit-audit";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { TRIAL_HEADLINE } from "@/lib/pricing/trial-copy";

const INITIAL_MARKETPLACE = MARKETPLACES[0].id;
const INITIAL_CATEGORY = "genel";

const FIELD =
  "grid gap-1.5 text-sm font-medium text-slate-800";

export function MarketplaceProfitAuditForm({
  commerceHref,
  saveLine,
}: {
  commerceHref: Route;
  saveLine: string;
}) {
  const searchParams = useSearchParams();
  const [marketplace, setMarketplace] = useState<string>(INITIAL_MARKETPLACE);
  const [productName, setProductName] = useState("");
  const [categoryId, setCategoryId] = useState<string>(INITIAL_CATEGORY);
  const [saleRaw, setSaleRaw] = useState("");
  const [costRaw, setCostRaw] = useState("");
  const [cargoRaw, setCargoRaw] = useState(() => profitAuditCargoPrefill(searchParams.get("cargo")));
  const [commissionRaw, setCommissionRaw] = useState(
    String(suggestCommissionPercent(INITIAL_MARKETPLACE, INITIAL_CATEGORY) ?? ""),
  );
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<MarketplaceProfitAuditOk | null>(null);
  const [copied, setCopied] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = auditMarketplaceProfit({
      marketplace,
      productName,
      category: profitAuditCategoryLabel(categoryId),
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
    emitSemConversion("freeToolResult", {
      tool: "profit-audit",
      marketplace: next.audit.marketplace,
    });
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

  const suggested = suggestCommissionPercent(marketplace, categoryId);

  function selectMarketplace(nextMarketplace: string) {
    setMarketplace(nextMarketplace);
    const nextRate = suggestCommissionPercent(nextMarketplace, categoryId);
    if (nextRate != null) {
      setCommissionRaw(String(nextRate));
    }
  }

  function selectCategory(nextCategory: string) {
    setCategoryId(nextCategory);
    const nextRate = suggestCommissionPercent(marketplace, nextCategory);
    if (nextRate != null) {
      setCommissionRaw(String(nextRate));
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
            onChange={(event) => selectMarketplace(event.target.value)}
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
          <select
            name="category"
            value={categoryId}
            data-commission-category=""
            onChange={(event) => selectCategory(event.target.value)}
            className={INPUT_SURFACE_CLASS}
          >
            {PROFIT_AUDIT_CATEGORIES.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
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
          {suggested != null ? (
            <span className="text-xs font-normal leading-5 text-slate-500" data-commission-preset="">
              {COMMISSION_PRESET_NOTE} Öneri %{suggested}.
            </span>
          ) : null}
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
            <div className="rounded-xl bg-slate-50 px-4 py-3 sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {output.audit.netLabel}
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.netAmountLabel}</dd>
              <p className="mt-2 text-sm leading-6 text-slate-600">{CONTRIBUTION_PROFIT_NOTE}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {CONTRIBUTION_MARGIN_LABEL}
              </dt>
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

          <CalculatorCrossLinks current="profit" />

          <LeadCaptureInline
            source="profit-audit"
            context={{
              marketplace: output.audit.marketplace,
              commissionMinor: output.audit.commissionMinor,
              netMinor: output.audit.netMinor,
              marginBps: output.audit.marginBps,
              breakEvenMinor: output.audit.breakEvenMinor,
            }}
          />

          <aside className="rounded-2xl bg-slate-950 px-5 py-5 text-white">
            <p className="text-base font-semibold leading-7">{saveLine}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton href={commerceHref} size="lg">
                {CONTRIBUTION_PROFIT_CTA}
              </LinkButton>
              <p className="basis-full text-sm leading-6 text-slate-200">
                İlk ay tanışma fiyatı hakkın varsa: {TRIAL_HEADLINE}. Sonrasında onayladığın aylık ücret geçerli.
              </p>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
