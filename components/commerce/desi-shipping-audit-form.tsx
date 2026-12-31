"use client";

import { useState, type FormEvent } from "react";
import type { Route } from "next";
import {
  CalculatorCrossLinks,
  profitCalculatorHref,
} from "@/components/commerce/calculator-cross-links";
import { LeadCaptureInline } from "@/components/public/lead-capture-inline";
import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { LinkButton } from "@/components/ui/link-button";
import {
  DESI_SHIPPING_CTA,
  DESI_SHIPPING_FORMULA_LINE,
  auditDesiShipping,
  type DesiShippingAuditOk,
} from "@/lib/commerce/desi-shipping-audit";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { TRIAL_HEADLINE } from "@/lib/pricing/trial-copy";

const FIELD = "grid gap-1.5 text-sm font-medium text-slate-800";

export function DesiShippingAuditForm({
  commerceHref,
  saveLine,
}: {
  commerceHref: Route;
  saveLine: string;
}) {
  const [lengthRaw, setLengthRaw] = useState("");
  const [widthRaw, setWidthRaw] = useState("");
  const [heightRaw, setHeightRaw] = useState("");
  const [weightRaw, setWeightRaw] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<DesiShippingAuditOk | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = auditDesiShipping({
      lengthRaw,
      widthRaw,
      heightRaw,
      weightRaw,
    });
    if (!next.ok) {
      setOutput(null);
      setError(next.message);
      return;
    }
    setError(null);
    setOutput(next);
    emitSemConversion("freeToolResult", { tool: "desi-audit" });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <label className={FIELD}>
          En (cm)
          <input
            name="length"
            value={lengthRaw}
            onChange={(event) => setLengthRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
        </label>
        <label className={FIELD}>
          Boy (cm)
          <input
            name="width"
            value={widthRaw}
            onChange={(event) => setWidthRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
        </label>
        <label className={FIELD}>
          Yükseklik (cm)
          <input
            name="height"
            value={heightRaw}
            onChange={(event) => setHeightRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
        </label>
        <label className={FIELD}>
          Gerçek ağırlık (kg)
          <input
            name="weight"
            value={weightRaw}
            onChange={(event) => setWeightRaw(event.target.value)}
            className={INPUT_SURFACE_CLASS}
            inputMode="decimal"
            autoComplete="off"
          />
          <span className="text-xs font-normal text-slate-500">
            Bilmiyorsan 0 yaz; hacimsel desi kullanılır.
          </span>
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" size="lg">
            Desi ve kargoyu gör
          </Button>
        </div>
      </form>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {output ? (
        <div className="space-y-4" data-desi-shipping-audit-result="">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Faturalanan desi
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.desiLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Tahmini kargo
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">{output.audit.cargoLabel}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3 sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Hacim
              </dt>
              <dd className="mt-1 text-lg font-semibold text-slate-950">
                {output.audit.volumeCm3.toLocaleString("tr-TR")} cm³
              </dd>
            </div>
          </dl>
          <p className="text-sm leading-6 text-slate-600">{DESI_SHIPPING_FORMULA_LINE}</p>
          <CalculatorCrossLinks current="desi" profitHref={profitCalculatorHref(output.audit.cargoMinor)} />
          <LeadCaptureInline
            source="desi-audit"
            context={{
              lengthCm: output.audit.lengthCm,
              widthCm: output.audit.widthCm,
              heightCm: output.audit.heightCm,
              weightKg: output.audit.weightKg,
              volumeCm3: output.audit.volumeCm3,
              billableDesi: output.audit.billableDesi,
              cargoMinor: output.audit.cargoMinor,
            }}
          />
          <aside className="rounded-2xl bg-slate-950 px-5 py-5 text-white">
            <p className="text-base font-semibold leading-7">{saveLine}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton href={commerceHref} size="lg">
                {DESI_SHIPPING_CTA}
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
