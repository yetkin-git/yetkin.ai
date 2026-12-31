/**
 * Yayın/otonomi öncesi bağlantı sağlığı.
 * Süresiz/bozuk jetonlarda ağa yayın çağrısı yapılmaz; durum BLOCKED olur.
 *
 * Masa kartı denetimi iki frenlidir (SM-04/SM-05):
 * - Kapalı kanal şalterinde canlı health isteği **atılmaz** (`skipped_disabled`).
 * - Açık kanallarda 10 dakikalık bellek cache'i vardır; yalnız açık kullanıcı
 *   aksiyonu ("Bağlantıyı doğrula") `force` ile cache'i bypass eder.
 */

import { createHash } from "node:crypto";
import type {
  SocialConnectionHealth,
  SocialConnectionHealthStatus,
  SocialPlatform,
} from "@/lib/kernel/admin/social-desk";
import type { SocialCredentials } from "@/lib/kernel/admin/social-env";
import { linkedInVersionRejectedReason, sanitizeLinkedInApiVersion } from "@/lib/kernel/admin/social-env";
import type { SocialSwitches } from "@/lib/kernel/admin/social-policy";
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
  | { ok: true; attempted: true; note?: string }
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

/** Kart health cache ömrü: 10 dakika. Açık aksiyon (doğrula) bypass eder. */
export const SOCIAL_HEALTH_CACHE_TTL_MS = 10 * 60 * 1000;

type HealthCacheEntry = { at: number; value: SocialConnectionHealthStatus };

/**
 * Süreç-içi kısa cache: masa açılışında aynı anahtarlarla tekrarlanan canlı
 * health isteklerini keser. Sunucusuz ortamda instans başına düşer — küresel
 * rate limit yerine tur başına israf kesicidir.
 */
const healthCache = new Map<string, HealthCacheEntry>();

/** Sır materyali cache anahtarına girmez; yalnız kısa parmak izi. */
function healthCacheKey(platform: SocialPlatform, creds: SocialCredentials): string {
  const material = [
    platform,
    creds.linkedinAccessToken ?? "",
    creds.linkedinOrganizationId ?? "",
    creds.metaPageId ?? "",
    creds.metaPageAccessToken ?? "",
    creds.xAccessToken ?? "",
  ].join("|");
  return createHash("sha256").update(material).digest("hex").slice(0, 24);
}

/** Platformun kart denetimi için kanal şalteri açık mı? (META → IG + FB) */
function channelEnabledFor(platform: SocialPlatform, switches: SocialSwitches): boolean {
  if (platform === "LINKEDIN") {
    return switches.channels.LINKEDIN;
  }
  if (platform === "X") {
    return switches.channels.X;
  }
  return switches.channels.META;
}

export type VerifySocialConnectionsOptions = {
  /**
   * Panel şalterleri. Verildiğinde kapalı kanalda ağa hiç çıkılmaz;
   * kart `skipped_disabled` gösterir.
   */
  switches?: SocialSwitches;
  /** Açık kullanıcı aksiyonu ("Bağlantıyı doğrula"): cache bypass, canlı kontrol. */
  force?: boolean;
};

/** Masa kartları için üç platform sağlık özeti (eksik anahtarda ağ yok). */
export async function verifySocialConnections(
  creds: SocialCredentials,
  fetchImpl: SocialFetch = fetch,
  options: VerifySocialConnectionsOptions = {},
): Promise<SocialConnectionHealth> {
  const [linkedin, meta, x] = await Promise.all([
    verifyForCard("LINKEDIN", creds, fetchImpl, options),
    verifyForCard("FACEBOOK", creds, fetchImpl, options),
    verifyForCard("X", creds, fetchImpl, options),
  ]);
  return { linkedin, meta, x };
}

async function verifyForCard(
  platform: SocialPlatform,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
  options: VerifySocialConnectionsOptions,
): Promise<SocialConnectionHealthStatus> {
  // Kapalı kanalda canlı health isteği atılmaz (SM-05).
  if (options.switches && !channelEnabledFor(platform, options.switches)) {
    return { ok: null, reason: "skipped_disabled" };
  }
  const cacheKey = healthCacheKey(platform, creds);
  if (!options.force) {
    const hit = healthCache.get(cacheKey);
    if (hit && Date.now() - hit.at < SOCIAL_HEALTH_CACHE_TTL_MS) {
      return hit.value;
    }
  }
  const outcome = await verifyConnection(platform, creds, fetchImpl);
  let value: SocialConnectionHealthStatus;
  if (!outcome.attempted) {
    value = { ok: null, reason: "skipped" };
  } else if (outcome.ok) {
    value = outcome.note ? { ok: true, note: outcome.note } : { ok: true };
  } else {
    value = { ok: false, reason: outcome.reason };
  }
  healthCache.set(cacheKey, { at: Date.now(), value });
  return value;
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
      // Hedef organizasyon eşleşmesi (SM-18): jeton canlı olsa bile hedef org
      // yetki listesinde yoksa yayın 403'e koşar — burada dürüstçe yakalanır.
      const raw = await response.text();
      const orgUrn = org.startsWith("urn:") ? org : `urn:li:organization:${org}`;
      if (!organizationAclsInclude(raw, orgUrn)) {
        return {
          ok: false,
          attempted: true,
          reason:
            "LinkedIn jetonu geçerli ama hedef organizasyon sayfası yetki listesinde yok. LINKEDIN_ORGANIZATION_ID yanlış ya da jeton bu sayfada yetkili değil; yayın denenmez.",
        };
      }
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

/** `organizationAcls` gövdesinde hedef org URN'i var mı? Bozuk gövde fail-closed. */
export function organizationAclsInclude(raw: string, orgUrn: string): boolean {
  try {
    const json = JSON.parse(raw) as { elements?: Array<{ organization?: unknown }> };
    if (!Array.isArray(json.elements) || json.elements.length === 0) {
      return false;
    }
    return json.elements.some((element) => element?.organization === orgUrn);
  } catch {
    return false;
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
    // Tek istekte iki bilgi: sayfa kimliği + bağlı Instagram işletme hesabı.
    // IG bağlantısı yoksa sayfa sağlıklıdır ama Instagram satırları yayınlanamaz —
    // kart net uyarı taşır (SM-17).
    const url = `${GRAPH}/${encodeURIComponent(pageId)}?fields=id,instagram_business_account`;
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${pageToken}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (response.ok) {
      const raw = await response.text();
      const hasIg = metaHasInstagramBusinessAccount(raw);
      const note = hasIg
        ? undefined
        : "Instagram işletme hesabı bu sayfaya bağlı görünmüyor; Instagram satırları yayınlanamaz.";
      return note ? { ok: true, attempted: true, note } : { ok: true, attempted: true };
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

/** Sayfa yanıtında `instagram_business_account.id` var mı? Bozuk gövde: uyarı yok. */
export function metaHasInstagramBusinessAccount(raw: string): boolean {
  try {
    const json = JSON.parse(raw) as { instagram_business_account?: { id?: unknown } };
    return typeof json.instagram_business_account?.id === "string";
  } catch {
    return true;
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
