/**
 * Giden ödeme çağrısında beyan edilebilir genel IP doğrulaması.
 * PayTR canlı çekimi loopback, RFC1918, link-local veya ULA adresle açılmaz.
 * Değer loglanmaz; yalnız sınıf (`missing`, `private`, ...) raporlanır.
 */

import { isIP } from "node:net";

export type PublicIpRejectReason =
  | "missing"
  | "invalid"
  | "loopback"
  | "private"
  | "link_local"
  | "ula";

type Ipv4Octets = [number, number, number, number];
type Ipv6Hextets = [number, number, number, number, number, number, number, number];

export type PublicIpCheck =
  | { ok: true; ip: string; reasonOrNull: null }
  | { ok: false; reason: PublicIpRejectReason; reasonOrNull: PublicIpRejectReason };

function parseIpv4Octets(value: string): Ipv4Octets | null {
  if (isIP(value) !== 4) {
    return null;
  }
  return value.split(".").map((part) => Number.parseInt(part, 10)) as Ipv4Octets;
}

function ipv4RejectReason(octets: readonly number[]): PublicIpRejectReason | null {
  const [first = 0, second = 0] = octets;
  if (first === 0 || first === 127) {
    return "loopback";
  }
  if (first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168)) {
    return "private";
  }
  if (first === 169 && second === 254) {
    return "link_local";
  }
  return null;
}

function parseHextetPart(part: string): number[] | null {
  if (!part) {
    return [];
  }
  const groups = part.split(":");
  if (groups.some((group) => group.length === 0)) {
    return null;
  }
  const parsed: number[] = [];
  for (const [index, group] of groups.entries()) {
    if (group.includes(".")) {
      if (index !== groups.length - 1) {
        return null;
      }
      const octets = parseIpv4Octets(group);
      if (!octets) {
        return null;
      }
      parsed.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      continue;
    }
    if (!/^[0-9a-f]{1,4}$/u.test(group)) {
      return null;
    }
    parsed.push(Number.parseInt(group, 16));
  }
  return parsed;
}

function expandIpv6Hextets(value: string): Ipv6Hextets | null {
  const halves = value.split("::");
  if (halves.length > 2) {
    return null;
  }
  if (halves.length === 1) {
    const groups = parseHextetPart(value);
    return groups && groups.length === 8 ? (groups as Ipv6Hextets) : null;
  }
  const left = parseHextetPart(halves[0] ?? "");
  const right = parseHextetPart(halves[1] ?? "");
  if (!left || !right || left.length + right.length > 7) {
    return null;
  }
  const compressed = Array.from({ length: 8 - left.length - right.length }, () => 0);
  return [...left, ...compressed, ...right] as Ipv6Hextets;
}

function ipv6RejectReason(hextets: Ipv6Hextets): PublicIpRejectReason | null {
  const mappedIpv4 =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0xffff
      ? [
          hextets[6] >> 8,
          hextets[6] & 0xff,
          hextets[7] >> 8,
          hextets[7] & 0xff,
        ]
      : null;
  if (mappedIpv4) {
    return ipv4RejectReason(mappedIpv4);
  }
  if (hextets.every((hextet) => hextet === 0) || (hextets.slice(0, 7).every((hextet) => hextet === 0) && hextets[7] === 1)) {
    return "loopback";
  }
  const first = hextets[0] ?? 0;
  if (first >= 0xfc00 && first <= 0xfdff) {
    return "ula";
  }
  if (first >= 0xfe80 && first <= 0xfebf) {
    return "link_local";
  }
  return null;
}

function normalizeCandidate(raw: string | null | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return trimmed.slice(1, -1).toLowerCase();
  }
  return trimmed.toLowerCase();
}

/** `localhost` ve IPv4/IPv6 loopback/unspecified biçimleri; ayrı sınıf kapılarında ortak. */
export function isLoopbackIpAddress(raw: string | null | undefined): boolean {
  return inspectPublicIp(raw).reasonOrNull === "loopback";
}

/** PayTR beyanı için yalnız genel unicast kabul edilir. Adresin kendisi döndürülür ama loglanmaz. */
export function inspectPublicIp(raw: string | null | undefined): PublicIpCheck {
  const candidate = normalizeCandidate(raw);
  if (!candidate) {
    return { ok: false, reason: "missing", reasonOrNull: "missing" };
  }
  if (candidate === "localhost") {
    return { ok: false, reason: "loopback", reasonOrNull: "loopback" };
  }
  const version = isIP(candidate);
  if (version === 4) {
    const octets = parseIpv4Octets(candidate);
    const reason = octets ? ipv4RejectReason(octets) : "invalid";
    if (reason) {
      return { ok: false, reason, reasonOrNull: reason };
    }
    return { ok: true, ip: candidate, reasonOrNull: null };
  }
  if (version === 6) {
    const hextets = expandIpv6Hextets(candidate);
    if (!hextets) {
      return { ok: false, reason: "invalid", reasonOrNull: "invalid" };
    }
    const reason = ipv6RejectReason(hextets);
    if (reason) {
      return { ok: false, reason, reasonOrNull: reason };
    }
    return { ok: true, ip: candidate, reasonOrNull: null };
  }
  return { ok: false, reason: "invalid", reasonOrNull: "invalid" };
}
