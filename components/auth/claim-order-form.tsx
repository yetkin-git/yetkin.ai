"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CITIZEN_PASSWORD_MIN_LENGTH, PASSWORD_RESET_PATH } from "@/lib/kernel/auth/password";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

/**
 * Faz 3 / §4.1 — `/claim/[token]` şifre belirleme formu.
 *
 * Tezgâh'a yalnız sipariş teslimi sunucuda doğrulanınca geçilir.
 */
export function ClaimOrderForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const longEnough = password.length >= CITIZEN_PASSWORD_MIN_LENGTH;
  const matches = password.length > 0 && password === confirm;
  const ready = longEnough && matches && !pending;

  async function submit() {
    if (!ready) {
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(
        "/api/auth/claim-order",
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, password }),
        }),
      );
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        data?: { deliveryVerified?: boolean; proActivated?: boolean; walletCredited?: boolean };
      } | null;
      if (!response.ok || body?.ok !== true || body.data?.deliveryVerified !== true ||
          body.data.proActivated !== true || body.data.walletCredited !== true) {
        setError(typeof body?.error === "string" ? body.error : "Erişim doğrulanamadı. Aynı bağlantıyla tekrar dene.");
        return;
      }
      router.push("/tezgah");
      router.refresh();
    } catch {
      setError("Bağlantı kurulamadı. Yeniden dene.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="space-y-3"
      data-claim-order-form=""
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Label>
        E-posta
        <Input value={email} readOnly disabled autoComplete="username" />
      </Label>
      <Label>
        Şifre
        <Input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          minLength={CITIZEN_PASSWORD_MIN_LENGTH}
          maxLength={256}
          required
        />
        <span className="mt-1 block text-[11px] font-normal text-[var(--muted)]">
          En az {CITIZEN_PASSWORD_MIN_LENGTH} karakter. Bu e-postayla hesabın varsa mevcut şifreni kullan.
        </span>
      </Label>
      <Label>
        Şifreyi doğrula
        <Input
          type="password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          autoComplete="new-password"
          maxLength={256}
          required
        />
      </Label>
      {confirm.length > 0 && !matches ? (
        <p className="text-sm text-[var(--rose)]">Şifreler eşleşmiyor.</p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-[var(--rose)]">{error}</p> : null}
      <Button type="submit" disabled={!ready}>
        {pending ? "Sipariş bağlanıyor" : "Siparişimi bağla ve Tezgâh'a geç"}
      </Button>
      <Link href={PASSWORD_RESET_PATH} className="block text-xs underline">
        Mevcut hesabımın şifresini unuttum
      </Link>
    </form>
  );
}
