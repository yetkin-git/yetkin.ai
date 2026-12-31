"use client";

import { useState, type FormEvent } from "react";
import type { Route } from "next";
import { CalculatorCrossLinks } from "@/components/commerce/calculator-cross-links";
import { LeadCaptureInline } from "@/components/public/lead-capture-inline";
import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { LinkButton } from "@/components/ui/link-button";
import {
  POS_FEE_CTA,
  POS_FEE_FORMULA_LINE,
  POS_FEE_PRESET_NOTE,
  POS_PROVIDERS,
  auditPosFee,
  suggestPosFixedTl,
  suggestPosRatePercent,
  type PosFeeAuditOk,
} from "@/lib/commerce/pos-fee-audit";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { TRIAL_HEADLINE } from "@/lib/pricing/trial-copy";

const INITIAL_PROVIDER = POS_PROVIDERS[0].id;

const FIELD = "grid gap-1.5 text-sm font-medium text-slate-800";

export function PosFeeAuditForm({
  commerceHref,
  saveLine,
}: {
  commerceHref: Route;
  saveLine: string;
}) {
  const [provider, setProvider] = useState<string>(INITIAL_PROVIDER);
  const [amountRaw, setAmountRaw] = useState("");
  const [rateRaw, setRateRaw] = useState(String(suggestPosRatePercent(INITIAL_PROVIDER) ?? ""));
  const [fixedRaw, setFixedRaw] = useState(String(suggestPosFixedTl(INITIAL_PROVIDER) ?? "0"));
  const [installmentsRaw, setInstallmentsRaw] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PosFeeAuditOk | null>(null);

  function selectProvider(next: string) {
    setProvider(next);
    const rate = suggestPosRatePercent(next);
    if (rate != null) {
      setRateRaw(String(rate));
    }
    const fixed = suggestPosFixedTl(next);
    if (fixed != null) {
      setFixedRaw(String(fixed));
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = auditPosFee({
      provider,
      amountRaw,
      rateRaw,
      fixedRaw,
      installmentsRaw,
    });
    if (!next.ok) {
      setOutput(null);
      setError(next.message);
      return;
    }
    setError(null);
    setOutput(next);
    emitSemConversion("freeToolResult", {
      tool: "pos-audit",
      provider: next.audit.provider,
    });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <label className={FIELD}>
          Sanal POS
          <select
            name="provider"
            value={provider}
            onChange={(event) => selectProvider(event.target.value)}
            className={INPUT_SURFACE_CLASS}
          >
            {POS_PROVIDERS.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          Satış tutarı (TL)
          <input
            name="amount"
            value={amountRaw}
            onChange={(event) => setAmountRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
        </label>
        <label className={FIELD}>
          Komisyon oranı (%)
          <input
            name="rate"
            value={rateRaw}
            onChange={(event) => setRateRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
          <span className="text-xs font-normal text-slate-500">{POS_FEE_PRESET_NOTE}</span>
        </label>
        <label className={FIELD}>
          Sabit işlem ücreti (TL)
          <input
            name="fixed"
            value={fixedRaw}
            onChange={(event) => setFixedRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
        </label>
        <label className={FIELD}>
          Taksit sayısı
          <input
            name="installments"
            value={installmentsRaw}
            onChange={(event) => setInstallmentsRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="numeric"
            autoComplete="off"
          />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" size="lg">
            Net tahsilatı gör
          </Button>
        </div>
      </form>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {output ? (
        <div className="space-y-4" data-pos-fee-audit-result="">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {output.audit.providerLabel} kesinti
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.feeLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Net tahsilat
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.netLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Efektif maliyet
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">
                {output.audit.effectiveCostLabel}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Brüt satış
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.grossLabel}</dd>
            </div>
          </dl>
          <p className="text-sm leading-6 text-slate-600">{POS_FEE_FORMULA_LINE}</p>
          <CalculatorCrossLinks current="pos" />
          <LeadCaptureInline
            source="pos-audit"
            context={{
              provider: output.audit.provider,
              grossMinor: output.audit.grossMinor,
              totalFeeMinor: output.audit.totalFeeMinor,
              netMinor: output.audit.netMinor,
              effectiveCostBps: output.audit.effectiveCostBps,
            }}
          />
          <aside className="rounded-2xl bg-slate-950 px-5 py-5 text-white">
            <p className="text-base font-semibold leading-7">{saveLine}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton href={commerceHref} size="lg">
                {POS_FEE_CTA}
              </LinkButton>
              <p className="basis-full text-sm leading-6 text-slate-200">
                İlk ay tanışma fiyatı hakkın varsa: {TRIAL_HEADLINE}.
              </p>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
