"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { commerceMutate, commerceRead } from "@/components/commerce/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PosPayload = {
  credential: {
    provider: "PAYTR" | "IYZICO";
    merchantIdHint: string;
    status: string;
    lastError: string;
    updatedAt: string;
  } | null;
};

export function StorePosForm({ storeId }: { storeId: string }) {
  const router = useRouter();
  const [provider, setProvider] = useState<"PAYTR" | "IYZICO">("PAYTR");
  const [merchantId, setMerchantId] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [salt, setSalt] = useState("");
  const [existing, setExisting] = useState<PosPayload["credential"]>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await commerceRead<PosPayload>(`/api/commerce/stores/${storeId}/pos`);
      if (cancelled) {
        return;
      }
      setLoading(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setExisting(result.data.credential);
      if (result.data.credential) {
        setProvider(result.data.credential.provider);
      }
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
    const body: Record<string, unknown> = {
      provider,
      merchantId: merchantId.trim(),
      apiKey: apiKey.trim(),
    };
    if (provider === "IYZICO") {
      body.apiSecret = apiSecret.trim();
    }
    if (provider === "PAYTR") {
      body.salt = salt.trim();
    }
    const result = await commerceMutate(`/api/commerce/stores/${storeId}/pos`, "PUT", body, true);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const data = result.data as PosPayload;
    setExisting(data.credential);
    setMerchantId("");
    setApiKey("");
    setApiSecret("");
    setSalt("");
    setNotice("POS anahtarları mühürlendi. Düz anahtar saklanmaz.");
    router.refresh();
  }

  async function remove() {
    if (pending) {
      return;
    }
    setPending(true);
    setError("");
    setNotice("");
    const result = await commerceMutate(`/api/commerce/stores/${storeId}/pos`, "DELETE", undefined, true);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setExisting(null);
    setNotice("POS bağlantısı kaldırıldı.");
    router.refresh();
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">POS ayarları yükleniyor…</p>;
  }

  return (
    <div className="grid gap-4" data-store-pos="">
      <p className="text-sm text-[var(--muted)]">
        Kendi PayTR veya iyzico hesabını bağla. Tahsilat Yetkin kasasına değil, senin merchant
        hesabına gider. Anahtarlar mühürlenir; GET yalnız son 4 haneyi döner.
      </p>
      {existing ? (
        <p className="text-sm">
          Bağlı: {existing.provider} · …{existing.merchantIdHint} · {existing.status}
          {existing.lastError ? ` · ${existing.lastError}` : ""}
        </p>
      ) : (
        <p className="text-sm text-[var(--muted)]">Henüz POS bağlı değil. Büyüme planı gerekir.</p>
      )}
      <div>
        <Label htmlFor="pos-provider">Sağlayıcı</Label>
        <select
          id="pos-provider"
          className="mt-1.5 w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
          value={provider}
          onChange={(event) => setProvider(event.target.value as "PAYTR" | "IYZICO")}
        >
          <option value="PAYTR">PayTR</option>
          <option value="IYZICO">iyzico</option>
        </select>
      </div>
      <div>
        <Label htmlFor="pos-merchant">{provider === "PAYTR" ? "Merchant ID" : "Merchant / konuşma ID"}</Label>
        <Input
          id="pos-merchant"
          value={merchantId}
          maxLength={64}
          autoComplete="off"
          onChange={(event) => setMerchantId(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="pos-key">{provider === "PAYTR" ? "Merchant Key" : "API Key"}</Label>
        <Input
          id="pos-key"
          type="password"
          value={apiKey}
          maxLength={256}
          autoComplete="off"
          onChange={(event) => setApiKey(event.target.value)}
        />
      </div>
      {provider === "IYZICO" ? (
        <div>
          <Label htmlFor="pos-secret">Secret Key</Label>
          <Input
            id="pos-secret"
            type="password"
            value={apiSecret}
            maxLength={256}
            autoComplete="off"
            onChange={(event) => setApiSecret(event.target.value)}
          />
        </div>
      ) : (
        <div>
          <Label htmlFor="pos-salt">Merchant Salt</Label>
          <Input
            id="pos-salt"
            type="password"
            value={salt}
            maxLength={256}
            autoComplete="off"
            onChange={(event) => setSalt(event.target.value)}
          />
        </div>
      )}
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      {notice ? <p className="text-sm text-[var(--emerald)]">{notice}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending} onClick={() => void save()}>
          {pending ? "Kaydediliyor…" : "POS’u bağla"}
        </Button>
        {existing ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => void remove()}>
            Bağlantıyı kaldır
          </Button>
        ) : null}
      </div>
    </div>
  );
}
