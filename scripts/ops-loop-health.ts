/**
 * Canlı loop script'leri için daraltılmış health sonrası PayTR sicil kontrolü.
 * Kamu /api/health artık bileşen basmaz; uzak hedefte ayrıntı yalnız Super Admin
 * Bearer oturumuyla /api/admin/health üzerinden okunur. Loopback hedefinde aynı
 * process env'i, eski public checks.payments ile aynı üçlüyü doğrular.
 */

import { createClient } from "@supabase/supabase-js";
import { readServiceEnvChecks } from "@/lib/kernel/health/probe";
import { flattenRailV1Record } from "./rail-v1-ops-json";

export const LOOP_ADMIN_EMAIL_ENV = "E2E_SUPER_ADMIN_EMAIL";
export const LOOP_ADMIN_PASSWORD_ENV = "E2E_SUPER_ADMIN_PASSWORD";

type Fail = (message: string) => never;

function isLoopbackBase(base: string): boolean {
  try {
    const hostname = new URL(base).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

function paytrTripleConfiguredLocally(): boolean {
  return readServiceEnvChecks(process.env).payments === "configured";
}

async function readAdminHealthPayments(base: string, fail: Fail): Promise<string | null> {
  const email = process.env[LOOP_ADMIN_EMAIL_ENV]?.trim() ?? "";
  const password = process.env[LOOP_ADMIN_PASSWORD_ENV]?.trim() ?? "";
  if (!email || !password) {
    return null;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anon) {
    fail(`${LOOP_ADMIN_EMAIL_ENV} verildi ama NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY yok.`);
  }
  const auth = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signed = await auth.auth.signInWithPassword({ email, password });
  const token = signed.data.session?.access_token ?? "";
  if (signed.error || !token) {
    fail(`Super Admin sağlık oturumu açılamadı: ${signed.error?.message ?? "oturum yok"}`);
  }
  const response = await fetch(`${base}/api/admin/health`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  const body = flattenRailV1Record((await response.json().catch(() => ({}))) as Record<string, unknown>);
  if (response.status !== 200) {
    fail(`/api/admin/health HTTP ${response.status} — Super Admin env veya yetki yanlış.`);
  }
  const checks = body.checks;
  if (!checks || typeof checks !== "object" || Array.isArray(checks)) {
    fail("/api/admin/health checks alanı okunamadı.");
  }
  const row = checks as Record<string, unknown>;
  console.log(
    `→ admin health db=${String(row.db ?? "?")} auth=${String(row.supabaseAuth ?? "?")} payments=${String(row.payments ?? "?")} inngest=${String(row.inngest ?? "?")}`,
  );
  return typeof row.payments === "string" ? row.payments : null;
}

/** Eski public `checks.payments=configured` kapısının güvenli karşılığı. */
export async function assertLoopPaymentsRegistry(base: string, fail: Fail): Promise<void> {
  const remote = await readAdminHealthPayments(base, fail);
  if (remote !== null) {
    if (remote !== "configured") {
      fail(`admin health payments=${remote} — PayTR üçlüsü eksik; sahte CREDIT yok.`);
    }
    return;
  }

  if (isLoopbackBase(base)) {
    if (!paytrTripleConfiguredLocally()) {
      fail("PayTR üçlüsü eksik: PAYTR_MERCHANT_ID, PAYTR_MERCHANT_KEY ve PAYTR_MERCHANT_SALT zorunlu; sahte CREDIT yok.");
    }
    console.log("→ payments registry configured (loopback env; kamu health bileşen basmaz)");
    return;
  }

  fail(
    `Kamu /api/health bileşen ayrıntısı basmaz. Uzak hedef için ${LOOP_ADMIN_EMAIL_ENV}/${LOOP_ADMIN_PASSWORD_ENV} ile Super Admin health doğrulaması gerekir.`,
  );
}
