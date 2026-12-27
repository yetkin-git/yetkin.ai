"use client";

import { useEffect } from "react";

export function CommercePlanAnchorScroll() {
  useEffect(() => {
    if (window.location.hash !== "#eticaret-planlar") {
      return;
    }
    const correct = () => {
      const target = document.getElementById("eticaret-planlar");
      if (!target) {
        return;
      }
      const margin = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - margin);
      if (Math.abs(window.scrollY - top) > 2) {
        window.scrollTo({ top, left: 0, behavior: "auto" });
      }
    };
    const frame = window.requestAnimationFrame(correct);
    const timers = [150, 600].map((delay) => window.setTimeout(correct, delay));
    return () => {
      window.cancelAnimationFrame(frame);
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  return null;
}
