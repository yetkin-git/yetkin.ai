/**
 * Özel alan adı — saf biçim kuralları (ağ ve DB yok; kenar çalışma zamanında da güvenlidir).
 */

/** Veritabanı CHECK ifadesiyle aynı alan adı biçimi (küçük harf, en az bir nokta, alfabetik TLD). */
export const CUSTOM_DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const CUSTOM_DOMAIN_MAX = 253;

/** Kenarın hiç sorgulamadığı platform alan adları. */
const PLATFORM_HOSTS: ReadonlySet<string> = new Set(["yetkin.ai", "www.yetkin.ai", "localhost"]);

export function isPlatformHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  return PLATFORM_HOSTS.has(host) || host.endsWith(".yetkin.ai") || host.endsWith(".vercel.app");
}

/**
 * Kullanıcı girdisini kanonik alan adına çevirir; geçersizse `null`.
 * Şema, yol, port ve kimlik bilgisi içeren girdi reddedilir (URL ayrıştırması yapılmaz).
 * `yetkin.ai` ve alt alanları platformundur; kullanıcı alan adı olamaz.
 */
export function normalizeCustomDomain(input: string): string | null {
  const value = input.trim().toLowerCase().replace(/\.$/, "");
  if (value.length === 0 || value.length > CUSTOM_DOMAIN_MAX) {
    return null;
  }
  if (!CUSTOM_DOMAIN_RE.test(value)) {
    return null;
  }
  if (isPlatformHost(value)) {
    return null;
  }
  return value;
}
