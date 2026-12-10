"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type FeedbackState = "idle" | "needs_work" | "submitting" | "submitted";

export function TezgahOutputFeedbackBar({
  tool,
  outputKey,
  outputId,
}: {
  tool: string;
  outputKey?: string;
  outputId?: string | null;
}) {
  const [state, setState] = useState<FeedbackState>("idle");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setState("idle");
    setNote("");
    setError("");
  }, [tool, outputKey]);

  async function submitFeedback(rating: "helpful" | "needs_work", feedbackNote?: string) {
    setState("submitting");
    setError("");
    try {
      const response = await fetch("/api/tezgah/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool,
          rating,
          ...(feedbackNote && feedbackNote.trim() ? { note: feedbackNote.trim() } : {}),
          ...(outputId ? { outputId } : {}),
        }),
      });
      if (!response.ok) {
        setError("Geri bildirim gönderilemedi, lütfen tekrar deneyin.");
        setState(rating === "needs_work" ? "needs_work" : "idle");
        return;
      }
      setState("submitted");
    } catch {
      setError("Bağlantı hatası oluştu, lütfen tekrar deneyin.");
      setState(rating === "needs_work" ? "needs_work" : "idle");
    }
  }

  if (state === "submitted") {
    return (
      <div
        data-tezgah-feedback=""
        data-tezgah-feedback-thanks=""
        className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-sm text-emerald-900 print:hidden"
      >
        <span>Geri bildiriminiz kaydedildi, teşekkürler</span>
      </div>
    );
  }

  return (
    <div
      data-tezgah-feedback=""
      className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-2.5 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--foreground)]">
          Bu çıktı işinize yaradı mı?
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={state === "submitting"}
            data-tezgah-feedback-up=""
            onClick={() => void submitFeedback("helpful")}
          >
            👍 İşime yaradı
          </Button>
          <Button
            type="button"
            variant={state === "needs_work" ? "secondary" : "outline"}
            size="sm"
            disabled={state === "submitting"}
            data-tezgah-feedback-down=""
            onClick={() => setState("needs_work")}
          >
            👎 Eksik var
          </Button>
        </div>
      </div>

      {state === "needs_work" ? (
        <form
          className="mt-2.5 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitFeedback("needs_work", note);
          }}
        >
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={280}
            placeholder="Neyi iyileştirelim? (kısa not, isteğe bağlı)"
            className="min-w-[220px] flex-1 bg-white"
            data-tezgah-feedback-note=""
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            data-tezgah-feedback-submit=""
          >
            Gönder
          </Button>
        </form>
      ) : null}

      {error ? (
        <p className="mt-2 text-xs text-[var(--rose)]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
