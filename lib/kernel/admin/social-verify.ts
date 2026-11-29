/**
 * Yayın/otonomi öncesi bağlantı sağlığı.
 * Süresiz/bozuk jetonlarda ağa yayın çağrısı yapılmaz; durum BLOCKED olur.
 */

import type {
  SocialConnectionHealth,
  SocialConnectionHealthStatus,
  SocialPlatform,
} from "@/lib/kernel/admin/social-desk";
import type { SocialCredentials } from "@/lib/kernel/admin/social-env";
import { linkedInVersionRejectedReason, sanitizeLinkedInApiVersion } from "@/lib/kernel/admin/social-env";
import { buildOAuth1Authorization, type SocialFetch } from "@/lib/kernel/admin/social-publish";

const GRAPH = "https://graph.facebook.com/v21.0";
/**
 * Sağlık denetimi ucu. Kaynak adı `organizationAcls`'tir.
 * Eski ad `organizationalEntityAcls` **emekliye ayrıldı**: canlı ölçümde (2026-11-29)
 * her sürümde `426 NONEXISTENT_VERSION` döndürüyor, yani doğru ayla bile Linkedin
 * hattını `BLOCKED`'a düşürüyordu. 426'yı sürüm hatası sanmamak için ad sabittir.
 */
const LINKEDIN_ACLS = "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee";
const X_ME = "https://api.twitter.com/2/users/me";

export type SocialVerifyOutcome =
  | { ok: true; attempted: true }
  | { ok: false; attempted: boolean; reason: string };

export async function verifyConnection(
  platform: SocialPlatform,
  creds: SocialCredentials,
  fetchImpl: SocialFetch = fetch,
): Promise<SocialVerifyOutcome> {
  if (platform === "LINKEDIN") {
    return verifyLinkedIn(creds, fetchImpl);
  }
  if (platform === "X") {
    return verifyX(creds, fetchImpl);
  }
  return verifyMeta(creds, fetchImpl);
}

/** Masa kartları için üç platform sağlık özeti (eksik anahtarda ağ yok). */
export async function verifySocialConnections(
  creds: SocialCredentials,
  fetchImpl: SocialFetch = fetch,
): Promise<SocialConnectionHealth> {
  const [linkedin, meta, x] = await Promise.all([
    verifyForCard("LINKEDIN", creds, fetchImpl),
    verifyForCard("FACEBOOK", creds, fetchImpl),
    verifyForCard("X", creds, fetchImpl),
  ]);
  return { linkedin, meta, x };
}

async function verifyForCard(
  platform: SocialPlatform,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<SocialConnectionHealthStatus> {
  const outcome = await verifyConnection(platform, creds, fetchImpl);
  if (!outcome.attempted) {
    return { ok: null, reason: "skipped" };
  }
  if (outcome.ok) {
    return { ok: true };
  }
  return { ok: false, reason: outcome.reason };
}

async function verifyLinkedIn(
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<SocialVerifyOutcome> {
  const token = creds.linkedinAccessToken;
  const org = creds.linkedinOrganizationId;
  if (!token || !org) {
    return {
      ok: false,
      attempted: false,
      reason: "LinkedIn: Anahtar Eksik (LINKEDIN_ACCESS_TOKEN, LINKEDIN_ORGANIZATION_ID).",
    };
  }
  try {
    const linkedinVersion = sanitizeLinkedInApiVersion(creds.linkedinApiVersion);
    const response = await fetchImpl(LINKEDIN_ACLS, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Restli-Protocol-Version": "2.0.0",
        "LinkedIn-Version": linkedinVersion,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (response.ok) {
      return { ok: true, attempted: true };
    }
    if (response.status === 426) {
      return {
        ok: false,
        attempted: true,
        reason: linkedInVersionRejectedReason(linkedinVersion),
      };
    }
    const raw = await response.text();
    return {
      ok: false,
      attempted: true,
      reason: humanizeAuthFailure("LinkedIn", response.status, scrub(raw, [token, org])),
    };
  } catch {
    return {
      ok: false,
      attempted: true,
      reason: "LinkedIn sağlık denetimi tamamlanamadı. Yayın denenmez.",
    };
  }
}

async function verifyX(
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<SocialVerifyOutcome> {
  const key = creds.xApiKey;
  const secret = creds.xApiSecret;
  const token = creds.xAccessToken;
  const tokenSecret = creds.xAccessTokenSecret;
  if (!key || !secret || !token || !tokenSecret) {
    return {
      ok: false,
      attempted: false,
      reason: "X: Anahtar Eksik (X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET).",
    };
  }
  const secrets = [key, secret, token, tokenSecret];
  try {
    const authorization = buildOAuth1Authorization({
      method: "GET",
      url: X_ME,
      consumerKey: key,
      consumerSecret: secret,
      token,
      tokenSecret,
    });
    const response = await fetchImpl(X_ME, {
      method: "GET",
      headers: { Authorization: authorization },
      signal: AbortSignal.timeout(12_000),
    });
    if (response.ok) {
      return { ok: true, attempted: true };
    }
    const raw = await response.text();
    return {
      ok: false,
      attempted: true,
      reason: humanizeAuthFailure("X", response.status, scrub(raw, secrets)),
    };
  } catch {
    return {
      ok: false,
      attempted: true,
      reason: "X sağlık denetimi tamamlanamadı. Yayın denenmez.",
    };
  }
}

async function verifyMeta(
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<SocialVerifyOutcome> {
  const pageId = creds.metaPageId;
  const pageToken = creds.metaPageAccessToken;
  if (!pageId || !pageToken) {
    return {
      ok: false,
      attempted: false,
      reason: "Meta: Anahtar Eksik (META_PAGE_ID, META_PAGE_ACCESS_TOKEN).",
    };
  }
  try {
    const url = `${GRAPH}/${encodeURIComponent(pageId)}?fields=id`;
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${pageToken}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (response.ok) {
      return { ok: true, attempted: true };
    }
    const raw = await response.text();
    return {
      ok: false,
      attempted: true,
      reason: humanizeAuthFailure("Meta", response.status, scrub(raw, [pageToken, pageId])),
    };
  } catch {
    return {
      ok: false,
      attempted: true,
      reason: "Meta sağlık denetimi tamamlanamadı. Yayın denenmez.",
    };
  }
}

function humanizeAuthFailure(platform: string, status: number, detail: string): string {
  if (status === 401) {
    return `${platform} jetonu geçersiz veya süresi dolmuş. Yayın denenmez.`;
  }
  if (status === 403) {
    // 401 jetonun kendisi ölü; 403 jeton canlı ama **kapsam** yok (LinkedIn: ACCESS_DENIED).
    // İkisini aynı metne indirmek operatörü boşuna jeton rotasyonuna gönderiyordu.
    return `${platform} jetonu geçerli ama yetkisi yok (403 ACCESS_DENIED). Gerekli OAuth kapsamlarıyla yeniden yetkilendirin; yayın denenmez.`;
  }
  const clipped = detail.slice(0, 180).trim();
  return clipped
    ? `${platform} sağlık ${status}: ${clipped}`
    : `${platform} sağlık ${status}. Yayın denenmez.`;
}

function scrub(raw: string, secrets: string[]): string {
  let out = raw;
  for (const secret of secrets) {
    if (!secret || secret.length < 4) {
      continue;
    }
    out = out.split(secret).join("[gizli]");
    try {
      out = out.split(encodeURIComponent(secret)).join("[gizli]");
    } catch {
      // ignore
    }
  }
  return out;
}
