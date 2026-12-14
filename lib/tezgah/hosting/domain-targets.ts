/**
 * DNS hedef sabitleri — istemci ve sunucu ortak.
 * Ağ / `node:dns` bağımlılığı yoktur; doğrulama `domain.ts` içindedir.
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
