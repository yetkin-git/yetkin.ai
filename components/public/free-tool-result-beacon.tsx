"use client";

import { useEffect } from "react";

import type { PublicLeadSource } from "@/lib/kernel/public-lead";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";

export function FreeToolResultBeacon({ tool }: { tool: PublicLeadSource }) {
  useEffect(() => {
    emitSemConversion("freeToolResult", { tool });
  }, [tool]);

  return null;
}
