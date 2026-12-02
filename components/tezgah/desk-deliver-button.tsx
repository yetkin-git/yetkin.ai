"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

/** Çalışma odası görevini teslim edilmiş olarak kapatır. */
export function DeskDeliverButton({
  taskId,
  tool,
  filename,
  summary,
  body,
}: {
  taskId: string;
  tool: "pazaryeri" | "reklam";
  filename: string;
  summary: string;
  body: string;
}) {
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");

  async function deliver() {
    if (!taskId || pending) {
      return;
    }
    setPending(true);
    setNote("");
    try {
      const response = await fetch(
        "/api/career/desk",
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            taskId,
            delivery: {
              tool,
              filename,
              summary: summary.slice(0, 500),
              body: body.slice(0, 20000),
            },
          }),
        }),
      );
      const payload = (await response.json()) as { ok?: boolean; error?: string; data?: { replayed?: boolean } };
      if (!response.ok || payload.ok === false) {
        setNote(typeof payload.error === "string" ? payload.error : "Teslimat yazılamadı.");
        return;
      }
      setNote(payload.data?.replayed ? "Teslimat çalışma odasında duruyor." : "Teslimat çalışma odasına yazıldı.");
    } catch {
      setNote("Bağlantı kurulamadı.");
    } finally {
      setPending(false);
    }
  }

  if (!taskId) {
    return null;
  }

  return (
    <>
      <Button type="button" data-pro-deliver="" disabled={pending} onClick={() => void deliver()}>
        {pending ? "Yazılıyor" : "Teslimat Olarak Ekle"}
      </Button>
      {note ? <p className="mt-3 w-full text-sm text-[var(--foreground)]">{note}</p> : null}
    </>
  );
}
