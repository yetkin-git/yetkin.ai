"use client";

import { useEffect } from "react";

export function HashAnchorScroll({ targetId }: { targetId: string }) {
  useEffect(() => {
    const hash = `#${targetId}`;
    let frame = 0;
    let timers: number[] = [];

    const cancelScheduled = () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      timers = [];
    };

    const correct = () => {
      if (window.location.hash !== hash) {
        return;
      }
      const target = document.getElementById(targetId);
      if (!target) {
        return;
      }
      const margin = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - margin);
      if (Math.abs(window.scrollY - top) > 2) {
        window.scrollTo({ top, left: 0, behavior: "auto" });
      }
    };

    const schedule = () => {
      cancelScheduled();
      frame = window.requestAnimationFrame(correct);
      timers = [150, 600].map((delay) => window.setTimeout(correct, delay));
    };

    schedule();
    window.addEventListener("hashchange", schedule);
    return () => {
      cancelScheduled();
      window.removeEventListener("hashchange", schedule);
    };
  }, [targetId]);

  return null;
}
