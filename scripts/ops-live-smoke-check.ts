#!/usr/bin/env tsx
/**
 * Yayın sonrası canlı duman kontrolü. Yazma yok; çerez ve gövde sırları yazdırılmaz.
 *
 *   npx tsx scripts/ops-live-smoke-check.ts
 *   npx tsx scripts/ops-live-smoke-check.ts --base https://yetkin.ai
 *
 * Kontroller:
 *   GET /            → 200
 *   GET /tezgah      → 200, oturum duvarına yönlenmez
 *   GET /claim/test-token → 404 (veya 200), Referrer-Policy: no-referrer, GA4 betiği ve CSP kaynağı yok
 */

const DEFAULT_BASE = "https://yetkin.ai";
const TIMEOUT_MS = 20_000;
/** Geçersiz test belirteci için beklenen durumlar: 404 (bulunamadı) veya 200. */
const CLAIM_EXPECTED_STATUSES: readonly number[] = [200, 404];

type Check = { name: string; ok: boolean; detail: string };

function baseUrl(): string {
  const flag = process.argv.find((arg) => arg.startsWith("--base="));
  const raw = flag ? flag.slice("--base=".length) : process.env.SMOKE_BASE_URL || DEFAULT_BASE;
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Smoke tabanı yalnız http veya https olabilir.");
  }
  url.pathname = "/";
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/u, "");
}

async function request(url: string, redirect: RequestRedirect): Promise<Response> {
  return fetch(url, {
    method: "GET",
    redirect,
    headers: { accept: "text/html" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function header(response: Response, name: string): string {
  return response.headers.get(name)?.trim() ?? "";
}

function hasGaSurface(value: string): boolean {
  return /google-analytics\.com|googletagmanager\.com|googletagmanager|gtag\/js|gtag\s*\(/iu.test(value);
}

async function checkHome(base: string): Promise<Check> {
  const response = await request(`${base}/`, "follow");
  const finalPath = new URL(response.url).pathname;
  const ok = response.status === 200 && (finalPath === "/" || finalPath === "");
  return {
    name: "ana sayfa",
    ok,
    detail: `GET / → ${response.status} ${finalPath || "/"}`,
  };
}

async function checkTezgah(base: string): Promise<Check> {
  const response = await request(`${base}/tezgah`, "manual");
  const location = header(response, "location");
  const redirected = response.status >= 300 && response.status < 400;
  const loginWall = /\/login(?:\/|$|\?)/u.test(location);
  const ok = response.status === 200 && !redirected && !loginWall;
  return {
    name: "tezgah misafir",
    ok,
    detail: redirected
      ? `GET /tezgah → ${response.status} location=${location || "(yok)"}`
      : `GET /tezgah → ${response.status}`,
  };
}

async function checkClaim(base: string): Promise<Check> {
  const response = await request(`${base}/claim/test-token`, "manual");
  const referrer = header(response, "referrer-policy").toLowerCase();
  const csp = header(response, "content-security-policy");
  const statusOk = CLAIM_EXPECTED_STATUSES.includes(response.status);
  const body = statusOk ? await response.text() : "";
  const isolated = referrer === "no-referrer" && !hasGaSurface(csp) && !hasGaSurface(body);
  const ok = statusOk && isolated;
  const gaps: string[] = [];
  if (!statusOk) gaps.push(`status=${response.status}`);
  if (referrer !== "no-referrer") gaps.push(`referrer-policy=${referrer || "(yok)"}`);
  if (hasGaSurface(csp)) gaps.push("csp içinde GA kaynağı");
  if (hasGaSurface(body)) gaps.push("gövde içinde GA betiği");
  return {
    name: "claim GA izolasyonu",
    ok,
    detail: gaps.length === 0
      ? `GET /claim/test-token → ${response.status}, no-referrer, GA yüzeyi yok`
      : `GET /claim/test-token → ${gaps.join("; ")}`,
  };
}

async function main(): Promise<void> {
  const base = baseUrl();
  const checks = [
    await checkHome(base),
    await checkTezgah(base),
    await checkClaim(base),
  ];
  console.log(`ops:live-smoke-check — ${base}`);
  for (const check of checks) {
    console.log(`${check.ok ? "OK" : "FAIL"}\t${check.name}\t${check.detail}`);
  }
  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0) {
    console.log(`ops:live-smoke-check BAŞARISIZ: ${failed.length} kontrol.`);
    process.exit(1);
  }
  console.log("ops:live-smoke-check OK — yazma yok.");
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ops:live-smoke-check BAŞARISIZ: ${message}`);
  process.exit(1);
});
