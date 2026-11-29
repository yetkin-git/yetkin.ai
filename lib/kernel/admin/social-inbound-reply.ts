/**
 * Gelen kutu yanıtının platforma yazımı.
 * Yalnız elle onay sonrası çağrılır. Anahtar yoksa ağa çıkılmaz.
 */

import { createHmac } from "node:crypto";
import {
  SOCIAL_X_TWEET_LIMIT,
  xWeightedLength,
  type SocialPlatform,
} from "@/lib/kernel/admin/social-desk";
import type { SocialCredentials } from "@/lib/kernel/admin/social-env";
import { buildOAuth1Authorization, type SocialFetch } from "@/lib/kernel/admin/social-publish";

const GRAPH = "https://graph.facebook.com/v21.0";
const X_TWEETS = "https://api.twitter.com/2/tweets";

export type SocialInboundReplyInput = {
  platform: SocialPlatform;
  /** `meta:fb:…` / `meta:ig:…` / `x:mention:…` biçimli tekil kimlik. */
  externalId: string;
  parentExternalId: string | null;
  draft: string;
};

export type SocialInboundReplyOutcome = {
  ok: boolean;
  attempted: boolean;
  reason: string;
  externalReplyId: string | null;
};

export async function publishSocialInboundReply(
  input: SocialInboundReplyInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch = fetch,
): Promise<SocialInboundReplyOutcome> {
  const draft = input.draft.trim();
  if (draft.length < 2) {
    return { ok: false, attempted: false, reason: "Yanıt taslağı boş.", externalReplyId: null };
  }
  if (input.platform === "X") {
    return replyOnX(input, creds, fetchImpl, draft);
  }
  if (input.platform === "FACEBOOK" || input.platform === "INSTAGRAM") {
    return replyOnMeta(input, creds, fetchImpl, draft);
  }
  return {
    ok: false,
    attempted: false,
    reason: `${input.platform}: Gelen yanıta platform yazımı yok.`,
    externalReplyId: null,
  };
}

async function replyOnX(
  input: SocialInboundReplyInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
  draft: string,
): Promise<SocialInboundReplyOutcome> {
  const key = creds.xApiKey;
  const secret = creds.xApiSecret;
  const token = creds.xAccessToken;
  const tokenSecret = creds.xAccessTokenSecret;
  if (!key || !secret || !token || !tokenSecret) {
    return {
      ok: false,
      attempted: false,
      reason: "X: Anahtar Eksik (X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET).",
      externalReplyId: null,
    };
  }
  const tweetId = stripPrefix(input.parentExternalId ?? "", "x:mention:") || stripPrefix(input.externalId, "x:mention:");
  if (!tweetId) {
    return { ok: false, attempted: false, reason: "X: Yanıtlanacak mention kimliği yok.", externalReplyId: null };
  }
  // Sessiz `slice` bağlantıyı ortadan keser ve kırık link yayınlar. Uzun yanıt reddedilir.
  if (xWeightedLength(draft) > SOCIAL_X_TWEET_LIMIT) {
    return {
      ok: false,
      attempted: false,
      reason: `X yanıtı ${SOCIAL_X_TWEET_LIMIT} ağırlıklı karakteri aşıyor. Kısaltın; kırpılmış bağlantı gönderilmez.`,
      externalReplyId: null,
    };
  }
  const secrets = [key, secret, token, tokenSecret];
  try {
    const payload = { text: draft, reply: { in_reply_to_tweet_id: tweetId } };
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
      return {
        ok: false,
        attempted: true,
        reason: `X ${response.status}: ${scrub(raw || "Platform hata ayrıntısı vermedi.", secrets)}`,
        externalReplyId: null,
      };
    }
    const id = readDataId(raw);
    if (!id) {
      return {
        ok: false,
        attempted: true,
        reason: "X kimlik döndürmedi. Gönderildi sayılmaz.",
        externalReplyId: null,
      };
    }
    return { ok: true, attempted: true, reason: "", externalReplyId: id };
  } catch {
    return {
      ok: false,
      attempted: true,
      reason: "X yanıt çağrısı tamamlanamadı.",
      externalReplyId: null,
    };
  }
}

async function replyOnMeta(
  input: SocialInboundReplyInput,
  creds: SocialCredentials,
  fetchImpl: SocialFetch,
  draft: string,
): Promise<SocialInboundReplyOutcome> {
  const pageToken = creds.metaPageAccessToken;
  if (!pageToken) {
    return {
      ok: false,
      attempted: false,
      reason: "Meta: Anahtar Eksik (META_PAGE_ACCESS_TOKEN).",
      externalReplyId: null,
    };
  }
  if (draft.length > 2000) {
    return {
      ok: false,
      attempted: false,
      reason: "Meta yanıtı 2000 karakteri aşıyor. Kısaltın; kırpılmış metin gönderilmez.",
      externalReplyId: null,
    };
  }
  const commentId =
    stripPrefix(input.externalId, "meta:fb:") ||
    stripPrefix(input.externalId, "meta:ig:") ||
    input.parentExternalId;
  if (!commentId) {
    return {
      ok: false,
      attempted: false,
      reason: "Meta: Yanıtlanacak yorum kimliği yok.",
      externalReplyId: null,
    };
  }
  const endpoint =
    input.platform === "INSTAGRAM"
      ? `${GRAPH}/${encodeURIComponent(commentId)}/replies`
      : `${GRAPH}/${encodeURIComponent(commentId)}/comments`;
  const body = new URLSearchParams();
  body.set("message", draft);
  if (creds.metaAppSecret) {
    body.set("appsecret_proof", createHmac("sha256", creds.metaAppSecret).update(pageToken).digest("hex"));
  }
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${pageToken}` },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const raw = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        attempted: true,
        reason: `Meta ${response.status}: ${scrub(raw || "Platform hata ayrıntısı vermedi.", [pageToken, commentId])}`,
        externalReplyId: null,
      };
    }
    const id = readJsonId(raw);
    if (!id) {
      return {
        ok: false,
        attempted: true,
        reason: "Meta kimlik döndürmedi. Gönderildi sayılmaz.",
        externalReplyId: null,
      };
    }
    return { ok: true, attempted: true, reason: "", externalReplyId: id };
  } catch {
    return {
      ok: false,
      attempted: true,
      reason: "Meta yanıt çağrısı tamamlanamadı.",
      externalReplyId: null,
    };
  }
}

function stripPrefix(value: string, prefix: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith(prefix)) {
    return trimmed.slice(prefix.length);
  }
  return trimmed;
}

function readDataId(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as { data?: { id?: unknown } };
    return typeof parsed.data?.id === "string" && parsed.data.id.trim() ? parsed.data.id.trim() : null;
  } catch {
    return null;
  }
}

function readJsonId(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as { id?: unknown };
    return typeof parsed.id === "string" && parsed.id.trim() ? parsed.id.trim() : null;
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
    try {
      text = text.split(encodeURIComponent(secret)).join("[gizli]");
    } catch {
      // ignore
    }
  }
  return text.slice(0, 240);
}
