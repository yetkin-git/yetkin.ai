"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { commerceMutate } from "@/components/commerce/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import type { CockpitStore } from "@/lib/commerce/cockpit-types";

function classifyStoreError(message: string): "slug_conflict" | "slug_format" | "other" {
  if (message.includes("başka bir mağazada")) {
    return "slug_conflict";
  }
  if (message.includes("küçük harf") || message.includes("tek tire")) {
    return "slug_format";
  }
  return "other";
}

export function StoreIdentityForm({ store }: { store: CockpitStore }) {
  const copy = SEN_VOICE.magazam;
  const router = useRouter();
  const [name, setName] = useState(store.name);
  const [slug, setSlug] = useState(store.slug);
  const [whatsapp, setWhatsapp] = useState(store.whatsappE164 ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save(status?: "ACTIVE" | "DRAFT") {
    if (pending) {
      return;
    }
    if (status === "DRAFT" && store.status === "ACTIVE") {
      const ok = window.confirm(copy.softCloseConfirm);
      if (!ok) {
        return;
      }
    }
    setPending(true);
    setError("");
    setNotice("");
    const body: Record<string, unknown> = {
      name: name.trim(),
      slug: slug.trim(),
      whatsappE164: whatsapp.trim(),
    };
    if (status) {
      body.status = status;
    }
    const result = await commerceMutate(`/api/commerce/stores/${store.id}`, "PATCH", body);
    setPending(false);
    if (!result.ok) {
      const kind = classifyStoreError(result.error);
      if (kind === "slug_conflict") {
        setError(`${result.error} ${copy.slugConflictHint}`);
      } else if (kind === "slug_format") {
        setError(`${result.error} ${copy.slugFormatHint}`);
      } else {
        setError(result.error);
      }
      return;
    }
    if (status === "DRAFT" && store.status === "ACTIVE") {
      setNotice(copy.softCloseDone);
    }
    router.refresh();
  }

  return (
    <div className="grid gap-4" data-store-identity="">
      <div>
        <Label htmlFor="identity-name">{copy.name}</Label>
        <Input id="identity-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
      </div>
      <div>
        <Label htmlFor="identity-slug">{copy.slug}</Label>
        <Input id="identity-slug" value={slug} maxLength={48} onChange={(event) => setSlug(event.target.value)} />
        <p className="mt-1 text-xs text-[var(--muted)]">{copy.slugHint}</p>
      </div>
      <div>
        <Label htmlFor="identity-whatsapp">{copy.whatsapp}</Label>
        <Input
          id="identity-whatsapp"
          value={whatsapp}
          inputMode="tel"
          placeholder="905xxxxxxxxx"
          onChange={(event) => setWhatsapp(event.target.value)}
        />
        <p className="mt-1 text-xs text-[var(--muted)]">{copy.whatsappHint}</p>
      </div>
      <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs leading-5 text-[var(--muted)]" data-soft-close-policy="">
        {copy.softCloseNote}
      </p>
      {error ? (
        <p className="text-sm text-[var(--rose)]" role="alert" data-store-identity-error="">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="text-sm text-[var(--emerald)]" role="status" data-soft-close-done="">
          {notice}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void save()} disabled={pending}>
          {pending ? copy.saving : copy.save}
        </Button>
        {store.status === "DRAFT" ? (
          <Button type="button" onClick={() => void save("ACTIVE")} disabled={pending}>
            {copy.activate}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => void save("DRAFT")}
            disabled={pending}
            data-soft-close-action=""
          >
            {copy.pause}
          </Button>
        )}
      </div>
    </div>
  );
}
