"use client";

import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";
import { SEN_VOICE } from "@/lib/copy/sen-voice";

export async function commerceRead<T extends Record<string, unknown>>(
  url: string,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, withRailApiVersion({ method: "GET" }));
    const parsed = parseRailClientJson<T>(await response.json().catch(() => null));
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, error: SEN_VOICE.magazam.network };
  }
}

export async function commerceMutate<T extends Record<string, unknown>>(
  url: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: Record<string, unknown>,
  idempotent: boolean | string = false,
): Promise<{ ok: true; data: T } | { ok: false; error: string; status?: number; headers?: Headers }> {
  const headers = new Headers();
  if (body) {
    headers.set("content-type", "application/json");
  }
  if (idempotent) {
    headers.set("Idempotency-Key", typeof idempotent === "string" ? idempotent : crypto.randomUUID());
  }
  try {
    const response = await fetch(
      url,
      withRailApiVersion({
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
    const parsed = parseRailClientJson<T>(await response.json().catch(() => null));
    if (!parsed.ok) {
      return { ok: false, error: parsed.error, status: response.status, headers: response.headers };
    }
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, error: SEN_VOICE.magazam.network };
  }
}
