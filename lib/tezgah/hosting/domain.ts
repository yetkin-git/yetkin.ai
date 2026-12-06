import { Resolver } from "node:dns/promises";

/**
 * Özel alan adı: biçim, DNS doğrulaması ve (varsa) Vercel Domains API.
 * Saf yardımcılar + enjekte edilebilir ağ bağımlılıkları (testte ağ yoktur).
 * `domainVerified` yalnız `verifyDomainDns` başarılı olunca yazılır.
 */

export const DEFAULT_DOMAIN_CNAME_TARGET = "cname.vercel-dns.com";
export const DEFAULT_DOMAIN_A_TARGET = "76.76.21.21";

export type DomainDnsTargets = {
  cname: string;
  a: string;
};

export function domainDnsTargets(env: NodeJS.ProcessEnv = process.env): DomainDnsTargets {
  return {
    cname: env.TEZGAH_DOMAIN_CNAME_TARGET?.trim().toLowerCase() || DEFAULT_DOMAIN_CNAME_TARGET,
    a: env.TEZGAH_DOMAIN_A_TARGET?.trim() || DEFAULT_DOMAIN_A_TARGET,
  };
}

export type DnsLookup = {
  resolveCname(host: string): Promise<string[]>;
  resolve4(host: string): Promise<string[]>;
};

function defaultDnsLookup(): DnsLookup {
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  return {
    resolveCname: (host) => resolver.resolveCname(host),
    resolve4: (host) => resolver.resolve4(host),
  };
}

export type DomainDnsVerdict =
  | { verified: true; method: "cname" | "a" }
  | { verified: false; found: { cname: string[]; a: string[] } };

function normalizeHost(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, "");
}

/**
 * CNAME hedefi eşleşirse veya A kaydı beklenen adrese işaret ederse doğrulanır.
 * DNS hatası (NXDOMAIN, ENODATA, zaman aşımı) "doğrulanmadı"dır; istisna fırlatmaz.
 */
export async function verifyDomainDns(
  domain: string,
  targets: DomainDnsTargets = domainDnsTargets(),
  lookup: DnsLookup = defaultDnsLookup(),
): Promise<DomainDnsVerdict> {
  const cname = await lookup.resolveCname(domain).catch(() => [] as string[]);
  const a = await lookup.resolve4(domain).catch(() => [] as string[]);
  const wantedCname = normalizeHost(targets.cname);
  if (cname.some((record) => normalizeHost(record) === wantedCname)) {
    return { verified: true, method: "cname" };
  }
  if (a.some((record) => record.trim() === targets.a)) {
    return { verified: true, method: "a" };
  }
  return { verified: false, found: { cname, a } };
}

export type VercelDomainResult =
  | { attempted: false }
  | { attempted: true; ok: true }
  | { attempted: true; ok: false; error: string };

/** `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` (isteğe bağlı) okunur. */
export type VercelDomainEnv = Record<string, string | undefined>;

/**
 * Vercel proje anahtarları tanımlıysa alan adını projeye ekler.
 * Anahtar yoksa çağrı yapılmaz (`attempted: false`). Zaten ekliyse (409) başarıdır.
 * Token yanıta veya günlüğe yazılmaz.
 */
export async function attachDomainToVercel(
  domain: string,
  env: VercelDomainEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<VercelDomainResult> {
  const token = env.VERCEL_API_TOKEN?.trim();
  const projectId = env.VERCEL_PROJECT_ID?.trim();
  if (!token || !projectId) {
    return { attempted: false };
  }
  const team = env.VERCEL_TEAM_ID?.trim();
  const url = new URL(`https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/domains`);
  if (team) {
    url.searchParams.set("teamId", team);
  }
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: domain }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      return { attempted: true, ok: true };
    }
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: string };
    } | null;
    const code = payload?.error?.code;
    if (response.status === 409 && code === "domain_already_in_use") {
      return { attempted: true, ok: false, error: "Alan adı başka bir projede kullanılıyor." };
    }
    if (response.status === 409) {
      // Aynı projede zaten ekli.
      return { attempted: true, ok: true };
    }
    return { attempted: true, ok: false, error: "Alan adı barındırma sağlayıcısına eklenemedi." };
  } catch {
    return { attempted: true, ok: false, error: "Barındırma sağlayıcısına ulaşılamadı." };
  }
}
