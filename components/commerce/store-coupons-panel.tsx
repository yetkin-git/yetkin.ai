"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { commerceMutate, commerceRead } from "@/components/commerce/api";
import { Button } from "@/components/ui/button";
import { Input, INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CouponRow = {
  id: string;
  code: string;
  type: "PERCENT_BPS" | "FIXED_MINOR";
  value: number;
  minSubtotalMinor: number;
  maxRedemptions: number | null;
  redeemedCount: number;
  startsAt: string;
  endsAt: string | null;
  active: boolean;
  respectFloor: boolean;
};

type CouponsPayload = { coupons: CouponRow[] };

function valueLabel(row: CouponRow): string {
  if (row.type === "PERCENT_BPS") {
    const pct = row.value / 100;
    return `%${Number.isInteger(pct) ? pct : pct.toFixed(2).replace(".", ",")}`;
  }
  const lira = (row.value / 100).toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `₺${lira}`;
}

export function StoreCouponsPanel({ storeId }: { storeId: string }) {
  const router = useRouter();
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState<"PERCENT_BPS" | "FIXED_MINOR">("PERCENT_BPS");
  const [valueRaw, setValueRaw] = useState("10");
  const [respectFloor, setRespectFloor] = useState(true);

  async function refresh() {
    const result = await commerceRead<CouponsPayload>(`/api/commerce/stores/${storeId}/coupons`);
    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }
    setCoupons(result.data.coupons);
    setLoading(false);
    setError("");
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- storeId değişince yenile
  }, [storeId]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const numeric = Number(valueRaw.replace(",", "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("İndirim değeri geçersiz.");
      return;
    }
    const value = type === "PERCENT_BPS" ? Math.round(numeric * 100) : Math.round(numeric * 100);
    setPending(true);
    setError("");
    const result = await commerceMutate(
      `/api/commerce/stores/${storeId}/coupons`,
      "POST",
      {
        code,
        type,
        value,
        startsAt: new Date().toISOString(),
        active: true,
        respectFloor,
      },
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCode("");
    await refresh();
    router.refresh();
  }

  async function toggleActive(row: CouponRow) {
    const result = await commerceMutate(
      `/api/commerce/stores/${storeId}/coupons/${row.id}`,
      "PATCH",
      { active: !row.active },
      true,
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await refresh();
  }

  async function remove(row: CouponRow) {
    if (!window.confirm(`${row.code} kuponunu sil?`)) {
      return;
    }
    const result = await commerceMutate(
      `/api/commerce/stores/${storeId}/coupons/${row.id}`,
      "DELETE",
      undefined,
      true,
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await refresh();
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Kuponlar yükleniyor…</p>;
  }

  return (
    <div className="grid gap-4" data-store-coupons="">
      <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="coupon-code">Kod</Label>
          <Input
            id="coupon-code"
            value={code}
            maxLength={32}
            onChange={(event) => setCode(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="coupon-type">Tip</Label>
          <select
            id="coupon-type"
            value={type}
            onChange={(event) => setType(event.target.value as "PERCENT_BPS" | "FIXED_MINOR")}
            className={INPUT_SURFACE_CLASS}
          >
            <option value="PERCENT_BPS">Yüzde</option>
            <option value="FIXED_MINOR">Sabit ₺</option>
          </select>
        </div>
        <div>
          <Label htmlFor="coupon-value">{type === "PERCENT_BPS" ? "Yüzde" : "Tutar (₺)"}</Label>
          <Input
            id="coupon-value"
            value={valueRaw}
            onChange={(event) => setValueRaw(event.target.value)}
            required
          />
        </div>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
          <input
            type="checkbox"
            checked={respectFloor}
            onChange={(event) => setRespectFloor(event.target.checked)}
          />
          Taban fiyat kilidine uy
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending || code.trim().length < 2}>
            {pending ? "Ekleniyor…" : "Kupon ekle"}
          </Button>
        </div>
      </form>
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      {coupons.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Henüz kupon yok.</p>
      ) : (
        <ul className="grid gap-2">
          {coupons.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
            >
              <span className="font-medium">
                {row.code} · {valueLabel(row)}
                {!row.active ? " · kapalı" : ""}
                {row.respectFloor ? " · taban kilitli" : ""}
              </span>
              <span className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void toggleActive(row)}>
                  {row.active ? "Kapat" : "Aç"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => void remove(row)}>
                  Sil
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
