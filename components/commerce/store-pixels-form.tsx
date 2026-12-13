"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { commerceMutate, commerceRead } from "@/components/commerce/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PixelsPayload = {
  pixels: {
    ga4MeasurementId: string;
    metaPixelId: string;
    tiktokPixelId: string;
    enabled: boolean;
    updatedAt: string | null;
  };
};

export function StorePixelsForm({ storeId }: { storeId: string }) {
  const router = useRouter();
  const [ga4, setGa4] = useState("");
  const [meta, setMeta] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await commerceRead<PixelsPayload>(`/api/commerce/stores/${storeId}/pixels`);
      if (cancelled) {
        return;
      }
      setLoading(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setGa4(result.data.pixels.ga4MeasurementId);
      setMeta(result.data.pixels.metaPixelId);
      setTiktok(result.data.pixels.tiktokPixelId);
      setEnabled(result.data.pixels.enabled);
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  async function save() {
    if (pending) {
      return;
    }
    setPending(true);
    setError("");
    setNotice("");
    const result = await commerceMutate(
      `/api/commerce/stores/${storeId}/pixels`,
      "PATCH",
      {
        ga4MeasurementId: ga4.trim(),
        metaPixelId: meta.trim(),
        tiktokPixelId: tiktok.trim(),
        enabled,
      },
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Piksel ayarları kaydedildi.");
    router.refresh();
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Piksel ayarları yükleniyor…</p>;
  }

  return (
    <div className="grid gap-4" data-store-pixels="">
      <p className="text-sm text-[var(--muted)]">
        Yalnız ölçüm kimliği. Gizli token yazılmaz. Kapalıyken vitrinde script basılmaz.
      </p>
      <div>
        <Label htmlFor="pixel-ga4">GA4 Measurement ID</Label>
        <Input
          id="pixel-ga4"
          value={ga4}
          maxLength={32}
          placeholder="G-XXXXXXXX"
          onChange={(event) => setGa4(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="pixel-meta">Meta Pixel ID</Label>
        <Input
          id="pixel-meta"
          value={meta}
          maxLength={32}
          placeholder="1234567890"
          onChange={(event) => setMeta(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="pixel-tiktok">TikTok Pixel ID</Label>
        <Input
          id="pixel-tiktok"
          value={tiktok}
          maxLength={32}
          placeholder="1234567890"
          onChange={(event) => setTiktok(event.target.value)}
        />
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        Vitrinde pikselleri yükle
      </label>
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      {notice ? <p className="text-sm text-[var(--emerald)]">{notice}</p> : null}
      <Button type="button" onClick={() => void save()} disabled={pending}>
        {pending ? "Kaydediliyor…" : "Pikselleri kaydet"}
      </Button>
    </div>
  );
}
