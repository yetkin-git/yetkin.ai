"use client";

/**
 * Kamu yüzeyi ortak tıklama ölçümü. Sunucu bileşenlerindeki bağlantılar yalnız
 * `data-sem-*` işareti taşır; PII veya ham href buraya yazılmaz. Lead attribution
 * varsa yalnız rastgele lead kimliği + araç kaynağı eklenir.
 */

import { useEffect } from "react";
import { readPublicLeadAttribution } from "@/lib/kernel/public-lead-attribution";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";

function leadAttributionDetail(): Record<string, string> {
  const attribution = readPublicLeadAttribution();
  if (!attribution) return {};
  return {
    lead_id: attribution.leadId,
    lead_source: attribution.source,
  };
}

export function PublicSemClickTracker() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[data-sem-kind]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const { semKind, semSurface, semTarget, semItem, semIntent } = anchor.dataset;
      const surface = semSurface || "unknown";
      if (semKind === "commerce") {
        emitSemConversion("commerceCtaClick", {
          surface,
          item_id: semItem || "commerce:unknown",
          intent: semIntent || "unknown",
          ...leadAttributionDetail(),
        });
        return;
      }
      if (semKind === "pilot") {
        emitSemConversion("pilotCtaClick", {
          surface,
          target: semTarget || "contact_form",
          ...leadAttributionDetail(),
        });
        return;
      }
      if (semKind === "whatsapp") {
        emitSemConversion("whatsappClick", {
          surface,
          target: semTarget || "support_whatsapp",
          ...leadAttributionDetail(),
        });
      }
    }

    document.addEventListener("click", onClick, { passive: true });
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
