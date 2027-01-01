import { probeRuntimeReadiness } from "@/lib/kernel/health/runtime-probe";
import { buildV1FailBody, buildV1OkBody } from "@/lib/kernel/http/api-v1";
import { REQUEST_ID_HEADER, resolveRequestId } from "@/lib/kernel/http/request-id";
import { v1EnvelopeHeaders } from "@/lib/kernel/http/unversioned-sunset";
import { logEvent } from "@/lib/kernel/observability/log";
import { NextResponse } from "next/server";

export const auth = "public" as const;

const PUBLIC_HEALTH_UNREADY = "Omurga hazır değil.";

/**
 * Kamu readiness yüzeyi kasıtlı olarak dar tutulur.
 * Bileşen/env ayrıntısı (`db`, `supabaseAuth`, `inngest`, `payments`) yalnız
 * kimlik doğrulamalı `/api/admin/health` altındadır; bu uç yalnız durum ve HTTP kodu verir.
 */
export async function GET(request: Request) {
  const requestId = resolveRequestId(request);
  const result = await probeRuntimeReadiness();

  logEvent({
    level: result.statusCode === 200 ? "info" : "warn",
    event: "health.probe",
    requestId,
    status: result.statusCode,
    db: result.body.checks.db,
    route: "/api/health",
  });

  const headers = {
    [REQUEST_ID_HEADER]: requestId,
    "cache-control": "no-store",
    ...v1EnvelopeHeaders(),
  };

  if (result.statusCode >= 200 && result.statusCode < 300) {
    return NextResponse.json(buildV1OkBody({ status: "ok" }, requestId), {
      status: result.statusCode,
      headers,
    });
  }
  return NextResponse.json(buildV1FailBody(PUBLIC_HEALTH_UNREADY, requestId), {
    status: result.statusCode,
    headers,
  });
}
