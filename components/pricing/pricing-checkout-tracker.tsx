"use client";

/**
 * Fiyatlandırma sayfası huni ölçümü (4.4).
 *
 * `pricing_view`: sayfa görüntülendi (bir kez, görünür olduğunda).
 * `pricing_cta_click`: vitrin kartındaki bir sonraki adıma tıklandı.
 *
 * Tıklama tutar veya kasa oturumu bildirmez; kartların kimliği ve niyeti sunucuda belirlenir.
 */

import { useEffect } from "react";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";

export function PricingCheckoutTracker() {
  useEffect(() => {
    const cards = document.querySelectorAll("a[data-pricing-cta][data-pricing-intent]");
    emitSemConversion("pricingView", { itemCount: cards.length });

    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest("a[data-pricing-cta][data-pricing-intent]");
      if (!(anchor instanceof HTMLAnchorElement)) {
        return;
      }
      const { pricingCta: itemId, pricingIntent: intent } = anchor.dataset;
      if (!itemId || !intent) return;
      emitSemConversion("pricingCtaClick", { item_id: itemId, intent });
    }

    // Pasif dinleyici: kaydırma/tıklama gecikmesi doğmaz.
    document.addEventListener("click", onClick, { passive: true });
    return () => {
      document.removeEventListener("click", onClick);
    };
  }, []);

  return null;
}
