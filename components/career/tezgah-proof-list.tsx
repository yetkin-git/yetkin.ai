"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

type Proof = {
  id: string;
  title: string;
  body: string;
  bodyPublic: boolean;
};

/** Sahibin tezgâh kanıtı. Kamu gövdesi yalnız açık onayla görünür. */
export function TezgahProofList({ items }: { items: readonly Proof[] }) {
  const [rows, setRows] = useState(items);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(item: Proof) {
    setPendingId(item.id);
    setError(null);
    try {
      const response = await fetch(
        "/api/career/portfolio",
        withRailApiVersion({
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify({ portfolioItemId: item.id, bodyPublic: !item.bodyPublic }),
        }),
      );
      const parsed = parseRailClientJson<{ bodyPublic?: boolean }>(await response.json().catch(() => null));
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      const next = parsed.data.bodyPublic === true;
      setRows((current) => current.map((row) => (row.id === item.id ? { ...row, bodyPublic: next } : row)));
    } catch {
      setError("İşlem tamamlanamadı, yeniden dene.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--muted)]">
        Kamuya açık kartta varsayılan olarak yalnız başlık görünür. Tam metin, izin verirsen görünür.
      </p>
      <ul className="space-y-3">
        {rows.map((item) => (
          <li key={item.id} className="space-y-1">
            <p className="text-sm font-medium text-[var(--foreground)]">{item.title}</p>
            {item.body ? <p className="text-sm text-[var(--muted)]">{item.body}</p> : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pendingId === item.id}
              onClick={() => void toggle(item)}
            >
              {item.bodyPublic ? "Tam metni kamudan kaldır" : "Tam metin herkese açık olsun"}
            </Button>
          </li>
        ))}
      </ul>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </div>
  );
}
