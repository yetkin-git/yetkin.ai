import { createHmac, randomBytes } from "node:crypto";
import type { SocialPlatform } from "@/lib/kernel/admin/social-desk";
import { publishTextIssue, splitXFlood } from "@/lib/kernel/admin/social-desk";
import type { SocialCredentials } from "@/lib/kernel/admin/social-env";
import { linkedInVersionRejectedReason, sanitizeLinkedInApiVersion } from "@/lib/kernel/admin/social-env";

const GRAPH = "https://graph.facebook.com/v21.0";
const LINKEDIN_POSTS = "https://api.linkedin.com/rest/posts";
const X_TWEETS = "https://api.twitter.com/2/tweets";

/** Instagram kap yoklaması: 5 tur × 1.5 s ≈ 6 s. */
export const IG_CONTAINER_POLL_ATTEMPTS = 5;
export const IG_CONTAINER_POLL_DELAY_MS = 1500;

export type SocialFetch = typeof fetch;

export type SocialPublishSleep = (ms: number) => Promise<void>;

export type SocialPublishOptions = {
  sleep?: SocialPublishSleep;
  igPollDelayMs?: number;
};

export type SocialPublishInput = {
  platform: SocialPlatform;
  title: string;
  body: string;
  imageUrl: string | null;
  targetUrl: string;
  /** X flood devamı: daha önce canlıya giden tweet kimlikleri (virgülle). */
  existingExternalPostIds?: string | null;
};

export type SocialPublishOutcome = {
  ok: boolean;
  attempted: boolean;
  /** X flood'un bir kısmı canlıda; yeniden denemede yalnız eksikler atılır. */
  partial: boolean;
  /** Platform 429 / Retry-After — kuyruk RETRY durumuna çekilir. */
  rateLimited: boolean;
  retryAfterMs: number | null;
  reason: string;
  externalPostId: string | null;
};

function failOutcome(input: {
  attempted: boolean;
  reason: string;
  externalPostId?: string | null;
  partial?: boolean;
  rateLimited?: boolean;
  retryAfterMs?: number | null;
}): SocialPublishOutcome {
  return {
    ok: false,
    attempted: input.attempted,
    partial: input.partial ?? false,
    rateLimited: input.rateLimited ?? false,
    retryAfterMs: input.retryAfterMs ?? null,
    reason: input.reason,
    externalPostId: input.externalPostId ?? null,
  };
}

function okOutcome(externalPostId: string): SocialPublishOutcome {
  return {
    ok: true,
    attempted: true,
    partial: false,
    rateLimited: false,
    retryAfterMs: null,
    reason: "",
    externalPostId,
  };
}

type MetaPage = {
  pageId: string;
  pageToken: string;
  igUserId: string | null;
};

export async function publishSocialDraft(
  draft: SocialPublishInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch = fetch,
  options: SocialPublishOptions = {},
): Promise<SocialPublishOutcome> {
  const issue = publishTextIssue(draft.platform, draft.body);
  if (issue) {
    return failOutcome({ attempted: false, reason: issue });
  }
  if (draft.platform === "LINKEDIN") {
    return publishLinkedIn(draft, creds, fetchImpl);
  }
  if (draft.platform === "X") {
    return publishX(draft, creds, fetchImpl);
  }
  if (draft.platform === "INSTAGRAM" && !draft.imageUrl) {
    return failOutcome({
      attempted: false,
      reason: "Instagram görsel URL ister. Görselsiz paylaşım yazılmaz.",
    });
  }
  return publishMeta(draft, creds, fetchImpl, options);
}

export function buildOAuth1Authorization(input: {
  method: "GET" | "POST";
  url: string;
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
  nonce?: string;
  timestamp?: string;
}): string {
  const nonce = input.nonce ?? randomBytes(16).toString("hex");
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000).toString();
  const oauth: Record<string, string> = {
    oauth_consumer_key: input.consumerKey,
    oauth_nonce: nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: timestamp,
    oauth_token: input.token,
    oauth_version: "1.0",
  };
  const paramString = Object.keys(oauth)
    .sort()
    .map((key) => `${rfc3986(key)}=${rfc3986(oauth[key]!)}`)
    .join("&");
  const base = `${input.method}&${rfc3986(input.url)}&${rfc3986(paramString)}`;
  const signingKey = `${rfc3986(input.consumerSecret)}&${rfc3986(input.tokenSecret)}`;
  const signature = createHmac("sha1", signingKey).update(base).digest("base64");
  const header: Record<string, string> = { ...oauth, oauth_signature: signature };
  const rendered = Object.keys(header)
    .sort()
    .map((key) => `${rfc3986(key)}="${rfc3986(header[key]!)}"`)
    .join(", ");
  return `OAuth ${rendered}`;
}

export function parseExternalPostIds(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** X flood kimlikleri virgülle birleşir; şema `VarChar(500)` ile hizalı. */
export const SOCIAL_EXTERNAL_POST_ID_MAX = 500;

export function joinExternalPostIds(ids: readonly string[]): string {
  const joined = ids.join(",");
  // Kesme yalnız şema tavanında (eski daha kısa tavan flood kimliğini ortadan kesiyordu).
  return joined.length <= SOCIAL_EXTERNAL_POST_ID_MAX
    ? joined
    : joined.slice(0, SOCIAL_EXTERNAL_POST_ID_MAX);
}

async function publishLinkedIn(
  draft: SocialPublishInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<SocialPublishOutcome> {
  const token = creds.linkedinAccessToken;
  const org = creds.linkedinOrganizationId;
  if (!token || !org) {
    return failOutcome({
      attempted: false,
      reason: "LinkedIn: Anahtar Eksik (LINKEDIN_ACCESS_TOKEN, LINKEDIN_ORGANIZATION_ID).",
    });
  }
  const author = org.startsWith("urn:li:") ? org : `urn:li:organization:${org}`;
  const payload: Record<string, unknown> = {
    author,
    commentary: draft.body,
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
    content: {
      article: {
        source: draft.targetUrl,
        title: draft.title.slice(0, 200),
      },
    },
  };
  const linkedinVersion = sanitizeLinkedInApiVersion(creds.linkedinApiVersion);
  const response = await fetchImpl(LINKEDIN_POSTS, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": linkedinVersion,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  const secrets = [token, org];
  if (response.status === 426) {
    return failOutcome({
      attempted: true,
      reason: linkedInVersionRejectedReason(linkedinVersion),
    });
  }
  if (!response.ok) {
    return platformHttpFailure({
      platform: "LinkedIn",
      status: response.status,
      raw: text,
      secrets,
      retryAfter: response.headers.get("Retry-After"),
    });
  }
  const headerId = response.headers.get("x-restli-id");
  const bodyId = readJsonId(text);
  const externalPostId = headerId || bodyId;
  if (!externalPostId) {
    return failOutcome({
      attempted: true,
      reason: "LinkedIn kimlik döndürmedi. Yayınlandı sayılmaz.",
    });
  }
  return okOutcome(externalPostId);
}

async function publishX(
  draft: SocialPublishInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<SocialPublishOutcome> {
  const key = creds.xApiKey;
  const secret = creds.xApiSecret;
  const token = creds.xAccessToken;
  const tokenSecret = creds.xAccessTokenSecret;
  if (!key || !secret || !token || !tokenSecret) {
    return failOutcome({
      attempted: false,
      reason: "X: Anahtar Eksik (X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET).",
    });
  }
  const secrets = [key, secret, token, tokenSecret];
  const parts = splitXFlood(draft.body);
  const ids = parseExternalPostIds(draft.existingExternalPostIds);
  if (ids.length > parts.length) {
    return failOutcome({
      attempted: false,
      reason: "X: Kayıtlı kimlik sayısı flood parçalarından fazla. Metni veya kimliği düzelt.",
      externalPostId: joinExternalPostIds(ids),
    });
  }
  let previous: string | null = ids[ids.length - 1] ?? null;
  for (let index = ids.length; index < parts.length; index += 1) {
    const text = parts[index]!;
    const payload: Record<string, unknown> = { text };
    if (previous) {
      payload.reply = { in_reply_to_tweet_id: previous };
    }
    const response = await fetchImpl(X_TWEETS, {
      method: "POST",
      headers: {
        Authorization: buildOAuth1Authorization({
          method: "POST",
          url: X_TWEETS,
          consumerKey: key,
          consumerSecret: secret,
          token,
          tokenSecret,
        }),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const raw = await response.text();
    if (!response.ok) {
      const rateLimited = response.status === 429;
      const retryAfterMs = rateLimited
        ? (parseRetryAfterMs(response.headers.get("Retry-After")) ?? defaultBackoffMs(1))
        : null;
      const platformReason = `X ${response.status}: ${scrub(raw || "Platform hata ayrıntısı vermedi.", secrets)}`;
      const joined = joinExternalPostIds(ids);
      if (ids.length > 0) {
        return failOutcome({
          attempted: true,
          partial: true,
          rateLimited,
          retryAfterMs,
          reason: `X kısmi yayın (${joined}). ${platformReason}`,
          externalPostId: joined,
        });
      }
      return failOutcome({
        attempted: true,
        rateLimited,
        retryAfterMs,
        reason: platformReason,
      });
    }
    const id = readDataId(raw);
    if (!id) {
      const joined = joinExternalPostIds(ids);
      if (ids.length > 0) {
        return failOutcome({
          attempted: true,
          partial: true,
          reason: `X kısmi yayın (${joined}). Kimlik dönmedi; kalan parçalar atılmadı.`,
          externalPostId: joined,
        });
      }
      return failOutcome({
        attempted: true,
        reason: "X kimlik döndürmedi. Yayınlandı sayılmaz.",
      });
    }
    ids.push(id);
    previous = id;
  }
  return okOutcome(joinExternalPostIds(ids));
}

async function publishMeta(
  draft: SocialPublishInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
  options: SocialPublishOptions,
): Promise<SocialPublishOutcome> {
  const resolved = await resolveMetaPage(creds, fetchImpl);
  if (!resolved.ok) {
    return resolved.outcome;
  }
  const page = resolved.page;
  const secrets = [page.pageToken, creds.metaAdsAccessToken, creds.metaAppSecret].filter(
    (value): value is string => Boolean(value),
  );
  if (draft.platform === "FACEBOOK") {
    const response = await fetchImpl(`${GRAPH}/${encodeURIComponent(page.pageId)}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: graphBody(
        { message: draft.body, link: draft.targetUrl },
        page.pageToken,
        creds.metaAppSecret,
      ),
      signal: AbortSignal.timeout(15_000),
    });
    const raw = await response.text();
    if (!response.ok) {
      return platformHttpFailure({
        platform: "Facebook",
        status: response.status,
        raw,
        secrets,
        retryAfter: response.headers.get("Retry-After"),
      });
    }
    const id = readJsonId(raw);
    if (!id) {
      return failOutcome({
        attempted: true,
        reason: "Facebook kimlik döndürmedi. Yayınlandı sayılmaz.",
      });
    }
    return okOutcome(id);
  }
  const igUserId = page.igUserId;
  if (!igUserId) {
    return failOutcome({
      attempted: true,
      reason: "Instagram işletme hesabı bulunamadı. META_INSTAGRAM_USER_ID yok.",
    });
  }
  if (!draft.imageUrl) {
    return failOutcome({
      attempted: true,
      reason: "Instagram görsel URL ister. Görselsiz paylaşım yazılmaz.",
    });
  }
  const container = await fetchImpl(`${GRAPH}/${encodeURIComponent(igUserId)}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: graphBody(
      { image_url: draft.imageUrl, caption: draft.body },
      page.pageToken,
      creds.metaAppSecret,
    ),
    signal: AbortSignal.timeout(15_000),
  });
  const containerRaw = await container.text();
  if (!container.ok) {
    return platformHttpFailure({
      platform: "Instagram",
      status: container.status,
      raw: containerRaw || "Kap oluşturulamadı.",
      secrets,
      retryAfter: container.headers.get("Retry-After"),
    });
  }
  const creationId = readJsonId(containerRaw);
  if (!creationId) {
    return failOutcome({
      attempted: true,
      reason: "Instagram kap kimliği dönmedi. Yayınlandı sayılmaz.",
    });
  }
  const ready = await containerReady(creationId, page.pageToken, creds.metaAppSecret, fetchImpl, options);
  if (!ready.ok) {
    return failOutcome({
      attempted: true,
      rateLimited: ready.rateLimited ?? false,
      retryAfterMs: ready.retryAfterMs ?? null,
      reason: ready.reason,
    });
  }
  const published = await fetchImpl(`${GRAPH}/${encodeURIComponent(igUserId)}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: graphBody({ creation_id: creationId }, page.pageToken, creds.metaAppSecret),
    signal: AbortSignal.timeout(15_000),
  });
  const publishedRaw = await published.text();
  if (!published.ok) {
    return platformHttpFailure({
      platform: "Instagram",
      status: published.status,
      raw: publishedRaw || "Yayın kimliği dönmedi.",
      secrets,
      retryAfter: published.headers.get("Retry-After"),
    });
  }
  const id = readJsonId(publishedRaw);
  if (!id) {
    return failOutcome({
      attempted: true,
      reason: "Instagram yayın kimliği dönmedi. Yayınlandı sayılmaz.",
    });
  }
  return okOutcome(id);
}

async function resolveMetaPage(
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
): Promise<{ ok: true; page: MetaPage } | { ok: false; outcome: SocialPublishOutcome }> {
  if (creds.metaPageId && creds.metaPageAccessToken) {
    return {
      ok: true,
      page: {
        pageId: creds.metaPageId,
        pageToken: creds.metaPageAccessToken,
        igUserId: creds.metaInstagramUserId,
      },
    };
  }
  if (!creds.metaAdsAccessToken) {
    return {
      ok: false,
      outcome: failOutcome({
        attempted: false,
        reason:
          "Meta: Anahtar Eksik (META_PAGE_ID, META_PAGE_ACCESS_TOKEN, META_INSTAGRAM_USER_ID). META_ADS_ACCESS_TOKEN de yok.",
      }),
    };
  }
  const proof = creds.metaAppSecret
    ? `&appsecret_proof=${appSecretProof(creds.metaAppSecret, creds.metaAdsAccessToken)}`
    : "";
  const response = await fetchImpl(
    `${GRAPH}/me/accounts?fields=id,access_token,instagram_business_account{id}&limit=3${proof}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${creds.metaAdsAccessToken}` },
      signal: AbortSignal.timeout(15_000),
    },
  );
  const raw = await response.text();
  const secrets = [creds.metaAdsAccessToken, creds.metaAppSecret].filter((value): value is string => Boolean(value));
  if (!response.ok) {
    return {
      ok: false,
      outcome: platformHttpFailure({
        platform: "Meta",
        status: response.status,
        raw: raw || "Sayfa listesi alınamadı.",
        secrets,
        retryAfter: response.headers.get("Retry-After"),
      }),
    };
  }
  const page = readFirstPage(raw);
  if (!page) {
    return {
      ok: false,
      outcome: failOutcome({
        attempted: true,
        reason: "Meta reklam anahtarı sayfa döndürmedi. Organik yayın yazılmaz.",
      }),
    };
  }
  secrets.push(page.pageToken);
  return {
    ok: true,
    page: {
      pageId: page.pageId,
      pageToken: page.pageToken,
      igUserId: creds.metaInstagramUserId ?? page.igUserId,
    },
  };
}

async function containerReady(
  creationId: string,
  token: string,
  appSecret: string | null,
  fetchImpl: SocialFetch,
  options: SocialPublishOptions,
): Promise<
  | { ok: true }
  | { ok: false; reason: string; rateLimited?: boolean; retryAfterMs?: number | null }
> {
  const proof = appSecret ? `&appsecret_proof=${appSecretProof(appSecret, token)}` : "";
  const sleepImpl = options.sleep ?? defaultSleep;
  const delayMs = options.igPollDelayMs ?? IG_CONTAINER_POLL_DELAY_MS;
  let lastStatus: string | null = null;
  let rateLimitRetries = 0;
  const maxRateLimitRetries = 3;
  let lastRetryAfterMs: number | null = null;

  for (let attempt = 0; attempt < IG_CONTAINER_POLL_ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      await sleepImpl(delayMs);
    }
    const response = await fetchImpl(
      `${GRAPH}/${encodeURIComponent(creationId)}?fields=status_code${proof}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      },
    );

    if (response.status === 429) {
      rateLimitRetries += 1;
      lastRetryAfterMs =
        parseRetryAfterMs(response.headers.get("Retry-After")) ?? defaultBackoffMs(rateLimitRetries);
      if (rateLimitRetries > maxRateLimitRetries) {
        return {
          ok: false,
          rateLimited: true,
          retryAfterMs: lastRetryAfterMs,
          reason: "Instagram kap durumu 429: hız tavanı aşıldı. Yayınlandı sayılmaz.",
        };
      }
      await sleepImpl(lastRetryAfterMs);
      attempt -= 1;
      continue;
    }

    const raw = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        reason: `Instagram kap durumu ${response.status}: ${scrub(raw, [token])}`,
      };
    }

    const status = readStatusCode(raw);
    lastStatus = status;
    if (status === "FINISHED" || status === "PUBLISHED") {
      return { ok: true };
    }
    if (status === "ERROR" || status === "EXPIRED") {
      return { ok: false, reason: `Instagram kabı ${status}. Yayınlandı sayılmaz.` };
    }
    if (status === "IN_PROGRESS") {
      continue;
    }
    return {
      ok: false,
      reason: `Instagram kabı bilinmeyen durum: ${status ?? "yok"}. Yayınlandı sayılmaz.`,
    };
  }

  return {
    ok: false,
    reason: `Instagram kabı hazır değil (${IG_CONTAINER_POLL_ATTEMPTS} yoklama, son: ${lastStatus ?? "yok"}). Yayınlandı sayılmaz.`,
  };
}

export function parseRetryAfterMs(raw: string | null): number | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (/^\d+$/u.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isFinite(seconds) || seconds < 0) {
      return null;
    }
    return Math.min(Math.floor(seconds * 1000), 60_000);
  }
  const when = Date.parse(trimmed);
  if (!Number.isFinite(when)) {
    return null;
  }
  return Math.min(Math.max(when - Date.now(), 0), 60_000);
}

export function defaultBackoffMs(attempt: number): number {
  const safe = Math.max(1, Math.min(attempt, 6));
  return Math.min(60_000, 1000 * 2 ** (safe - 1));
}

function platformHttpFailure(input: {
  platform: string;
  status: number;
  raw: string;
  secrets: string[];
  retryAfter: string | null;
}): SocialPublishOutcome {
  const rateLimited = input.status === 429;
  return failOutcome({
    attempted: true,
    rateLimited,
    retryAfterMs: rateLimited
      ? (parseRetryAfterMs(input.retryAfter) ?? defaultBackoffMs(1))
      : null,
    reason: `${input.platform} ${input.status}: ${scrub(input.raw || "Platform hata ayrıntısı vermedi.", input.secrets)}`,
  });
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function graphBody(fields: Record<string, string>, token: string, appSecret: string | null): string {
  const params = new URLSearchParams(fields);
  params.set("access_token", token);
  if (appSecret) {
    params.set("appsecret_proof", appSecretProof(appSecret, token));
  }
  return params.toString();
}

function appSecretProof(appSecret: string, token: string): string {
  return createHmac("sha256", appSecret).update(token).digest("hex");
}

function readJsonId(raw: string): string | null {
  try {
    const json = JSON.parse(raw) as { id?: unknown };
    return typeof json.id === "string" && json.id.trim() ? json.id.trim() : null;
  } catch {
    return null;
  }
}

function readDataId(raw: string): string | null {
  try {
    const json = JSON.parse(raw) as { data?: { id?: unknown } };
    const id = json.data?.id;
    return typeof id === "string" && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

function readStatusCode(raw: string): string | null {
  try {
    const json = JSON.parse(raw) as { status_code?: unknown };
    return typeof json.status_code === "string" ? json.status_code : null;
  } catch {
    return null;
  }
}

function readFirstPage(raw: string): { pageId: string; pageToken: string; igUserId: string | null } | null {
  try {
    const json = JSON.parse(raw) as {
      data?: Array<{
        id?: unknown;
        access_token?: unknown;
        instagram_business_account?: { id?: unknown };
      }>;
    };
    const first = json.data?.[0];
    if (!first || typeof first.id !== "string" || typeof first.access_token !== "string") {
      return null;
    }
    const ig = first.instagram_business_account?.id;
    return {
      pageId: first.id,
      pageToken: first.access_token,
      igUserId: typeof ig === "string" && ig ? ig : null,
    };
  } catch {
    return null;
  }
}

function scrub(raw: string, secrets: string[]): string {
  let text = raw.replace(/\s+/gu, " ").trim();
  for (const secret of secrets) {
    if (secret.length < 6) {
      continue;
    }
    text = text.split(secret).join("[gizli]");
    text = text.split(encodeURIComponent(secret)).join("[gizli]");
  }
  return text.slice(0, 420) || "Platform hata ayrıntısı vermedi.";
}

function rfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}
