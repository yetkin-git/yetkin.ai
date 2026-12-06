"use client";

import { useState } from "react";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { readFormSnapshot } from "@/lib/tezgah/form-snapshot";
import {
  isTezgahDeskTool,
  tezgahDeskHref,
  tezgahToolById,
  type TezgahDeskToolId,
} from "@/lib/tezgah/catalog";
import { dukkanEcommerceHref } from "@/lib/tezgah/dukkan/bridges";
import { proposalHibeAnalysisHref, proposalKurumsalScreeningHref } from "@/lib/tezgah/proposal/bridges";
import { saasBuilderEcommerceHref } from "@/lib/tezgah/pro/saas-builder-bridges";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

type ArchiveRow = {
  id: string;
  toolKey: string;
  title: string;
  inputSummary?: string;
};

export function ArchiveWorkOrder({
  item,
  signedIn,
  onOpenTool,
  onReplay,
}: {
  item: ArchiveRow;
  signedIn: boolean;
  onOpenTool: (toolId: TezgahDeskToolId) => void;
  onReplay: (toolId: TezgahDeskToolId, values: Record<string, string>) => void;
}) {
  const [note, setNote] = useState("");
  if (!isTezgahDeskTool(item.toolKey)) {
    return null;
  }
  const toolId = item.toolKey;
  const fields = readFormSnapshot(item.inputSummary ?? "") ?? {};

  async function replay() {
    setNote("");
    let summary = item.inputSummary ?? "";
    if (!readFormSnapshot(summary) && signedIn && !item.id.startsWith("local:")) {
      try {
        const response = await fetch(
          `/api/tezgah/outputs/${encodeURIComponent(item.id)}`,
          withRailApiVersion({ method: "GET" }),
        );
        const body = (await response.json()) as { data?: { inputSummary?: string } };
        if (response.ok && typeof body.data?.inputSummary === "string") {
          summary = body.data.inputSummary;
        }
      } catch {
        setNote("Girdiler okunamadı. Aracı boş açıyorum.");
      }
    }
    const parsed = readFormSnapshot(summary);
    if (parsed) {
      onReplay(toolId, parsed);
      return;
    }
    const textarea = tezgahToolById(toolId)?.fields.find((field) => field.kind === "textarea");
    if (textarea && summary.trim()) {
      onReplay(toolId, { [textarea.name]: summary.trim().slice(0, 2000) });
      return;
    }
    onOpenTool(toolId);
  }

  const panel = (path: string) => (signedIn ? path : buildCitizenRegisterHref(path)) as Route;
  const bench = (id: TezgahDeskToolId) => tezgahDeskHref(id, "") as Route;

  return (
    <div className="mt-2 flex flex-wrap gap-2" data-archive-work-order="">
      <Button type="button" size="sm" variant="outline" data-archive-open-tool="" onClick={() => onOpenTool(toolId)}>
        Bu aracı aç
      </Button>
      <Button type="button" size="sm" variant="secondary" data-archive-replay="" onClick={() => void replay()}>
        Aynı girdilerle yeniden üret
      </Button>
      {toolId === "ecommerce" ? (
        <LinkButton href={panel("/panel/e-ticaret?sekme=havuz")} size="sm" variant="success">
          E-Ticaret havuzuna git
        </LinkButton>
      ) : null}
      {toolId === "proposal" ? (
        <>
          <LinkButton
            href={proposalHibeAnalysisHref({
              expertise: fields.expertise ?? item.title,
              jobPost: fields.jobPost ?? item.title,
            })}
            size="sm"
            variant="success"
          >
            Bu proje kapsamıyla hibe ara
          </LinkButton>
          <LinkButton
            href={proposalKurumsalScreeningHref({
              expertise: fields.expertise ?? "",
              jobPost: fields.jobPost ?? item.title,
              signedIn,
            })}
            size="sm"
            variant="outline"
            data-proposal-kurumsal=""
          >
            Bu kapsam için eleme kriteri öner
          </LinkButton>
        </>
      ) : null}
      {toolId === "dukkan" || toolId === "mobil" || toolId === "saas-builder" ? (
        <LinkButton
          href={toolId === "dukkan" ? dukkanEcommerceHref(signedIn) : saasBuilderEcommerceHref(signedIn)}
          size="sm"
          variant="outline"
        >
          E-Ticaret mağazasını aç
        </LinkButton>
      ) : null}
      {toolId === "dukkan" || toolId === "mobil" || toolId === "studio-photo" || toolId === "pazaryeri" || toolId === "tetkik" ? (
        <LinkButton href={bench("reklam")} size="sm" variant="outline">
          Reklam metnine aktar
        </LinkButton>
      ) : null}
      {toolId === "reklam" || toolId === "pazaryeri" || toolId === "technical-drawing" ? (
        <LinkButton href={bench("studio-photo")} size="sm" variant="outline">
          Görsel stüdyoya aktar
        </LinkButton>
      ) : null}
      {toolId === "reklam" || toolId === "saas-builder" || toolId === "tetkik" ? (
        <LinkButton href={bench("dukkan")} size="sm" variant="outline">
          Web site oluşturucuya aktar
        </LinkButton>
      ) : null}
      {toolId === "studio-photo" || toolId === "technical-drawing" ? (
        <LinkButton href={bench("pazaryeri")} size="sm" variant="outline">
          Ürün listesine aktar
        </LinkButton>
      ) : null}
      {note ? <p className="basis-full text-xs text-[var(--muted)]">{note}</p> : null}
    </div>
  );
}
