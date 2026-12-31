import "server-only";

/**
 * Sosyal görsel üretimi — Instagram görselsiz yayınlanmaz.
 *
 * `generateImage` (rol IMAGE_GEN) → R2 nesnesi → kamu CDN adresi.
 * R2 veya sağlayıcı yoksa `null` döner; çağıran taraf yayını durdurur
 * (uydurma görsel URL yazılmaz).
 */

import { createHash } from "node:crypto";
import { generateImage, type InvokeLlmDeps } from "@/lib/kernel/ai/llm-gateway";
import { withSocialLlmHardTimeout } from "@/lib/kernel/admin/social-generate";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import { readR2MediaConfig, type R2MediaConfig, type R2MediaEnv } from "@/lib/media/r2-config";
import { resolvePublicMediaUrl } from "@/lib/media/public-url";
import { hashPayload, R2_OBJECT_CACHE_CONTROL, signR2Request } from "@/lib/media/r2-s3";

/** Instagram dikey önerir; kare 1:1 güvenli varsayılandır. */
export const SOCIAL_IMAGE_ASPECT_RATIO = "1:1";
export const SOCIAL_IMAGE_OBJECT_PREFIX = "media/social";

/**
 * `timeoutMs` (90 sn) yalnız AbortSignal kurar; SDK/undici başlık beklerken
 * takılırsa Inngest adımı platform limitine çarpar. Sert tavan `timeoutMs` +
 * pay ile Promise.race — `social-generate` `withSocialLlmHardTimeout` deseni.
 */
const SOCIAL_IMAGE_HARD_TIMEOUT_MS = 105_000;

export type SocialImageOutcome =
  | { ok: true; imageUrl: string; objectKey: string; model: string }
  | { ok: false; reason: string; attempted: boolean };

export type SocialImageDeps = InvokeLlmDeps & {
  env?: R2MediaEnv;
  /** Test enjeksiyonu: imzalı PUT. */
  putObject?: (input: {
    config: R2MediaConfig;
    objectKey: string;
    body: Buffer;
    contentType: string;
  }) => Promise<boolean>;
  generateImageImpl?: typeof generateImage;
};

function r2EnvFromProcess(): R2MediaEnv {
  return {
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_ENDPOINT: process.env.R2_ENDPOINT,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    NEXT_PUBLIC_MEDIA_BASE_URL: process.env.NEXT_PUBLIC_MEDIA_BASE_URL,
  };
}

/** R2 anahtarları eksikse fırlatmaz, `null` döner (görsel hattı sessizce kapanır). */
export function readOptionalR2Config(env: R2MediaEnv = r2EnvFromProcess()): R2MediaConfig | null {
  try {
    return readR2MediaConfig(env);
  } catch {
    return null;
  }
}

export function socialImageObjectKey(prompt: string, mimeType: string): string {
  const digest = createHash("sha256")
    .update(prompt.trim())
    .update("|")
    .update(mimeType.trim())
    .digest("hex")
    .slice(0, 40);
  return `${SOCIAL_IMAGE_OBJECT_PREFIX}/${digest}.${extensionForMime(mimeType)}`;
}

export async function generateSocialImage(
  input: {
    prompt: string;
    /**
     * Ölçüm kimliği — hız tavanı ve fatura kaydı bu kimliğe yazılır.
     * `null` geçerli: sistem/otonom üretimde kullanıcı FK'si yoktur; kullanım
     * `user_id = null` ile yine kayda düşer. Sahte kimlik (`social-desk`) FK
     * ihlaliyle kayıt kaybettiriyordu (SM-11).
     */
    actorId: string | null;
    aspectRatio?: string;
  },
  deps: SocialImageDeps = {},
): Promise<SocialImageOutcome> {
  const prompt = input.prompt.trim();
  if (prompt.length < 8) {
    return { ok: false, attempted: false, reason: "Görsel açıklaması yok. Görselsiz Instagram yayını yazılmaz." };
  }
  const config = readOptionalR2Config(deps.env ?? r2EnvFromProcess());
  if (!config) {
    return {
      ok: false,
      attempted: false,
      reason: "Görsel kovası yapılandırılmamış (R2_* / NEXT_PUBLIC_MEDIA_BASE_URL). Instagram görseli üretilemez.",
    };
  }
  const generate = deps.generateImageImpl ?? generateImage;
  let image;
  try {
    image = await withSocialLlmHardTimeout(
      generate(
    {
      role: "IMAGE_GEN",
      prompt,
      aspectRatio: input.aspectRatio ?? SOCIAL_IMAGE_ASPECT_RATIO,
      timeoutMs: 90_000,
      maxAttempts: 1,
      rateLimit: {
        identifier: input.actorId ?? "social-image-global",
        scope: "admin-social-image",
        limit: 6,
        windowMs: 60 * 60_000,
      },
      billing: {
        userId: input.actorId,
        source: AI_TOKEN_SOURCES.SOCIAL,
        recordUsage: true,
      },
    },
    deps,
      ),
      SOCIAL_IMAGE_HARD_TIMEOUT_MS,
    );
  } catch (error) {
    if (error instanceof Error && error.message === "social-llm-hard-timeout") {
      return {
        ok: false,
        attempted: true,
        reason: "Görsel üretimi sert zaman aşımına uğradı. Instagram yayını denenmez.",
      };
    }
    throw error;
  }
  const base64 = image?.dataBase64?.trim() ?? "";
  if (!image || !base64) {
    return { ok: false, attempted: true, reason: "Görsel sağlayıcısı çıktı vermedi. Instagram yayını denenmez." };
  }
  const body = Buffer.from(base64, "base64");
  if (body.byteLength < 64) {
    return { ok: false, attempted: true, reason: "Görsel çıktısı boş. Instagram yayını denenmez." };
  }
  const mimeType = (image.mimeType || "image/png").trim() || "image/png";
  const objectKey = socialImageObjectKey(prompt, mimeType);
  const put = deps.putObject ?? putR2Object;
  const uploaded = await put({ config, objectKey, body, contentType: mimeType });
  if (!uploaded) {
    return { ok: false, attempted: true, reason: "Görsel kovaya yazılamadı. Instagram yayını denenmez." };
  }
  let imageUrl: string;
  try {
    imageUrl = resolvePublicMediaUrl(`/${objectKey}`);
  } catch {
    return { ok: false, attempted: true, reason: "Görsel kamu adresi kurulamadı." };
  }
  if (!imageUrl.startsWith("https://")) {
    return {
      ok: false,
      attempted: true,
      reason: "Görsel kamu adresi https değil. Instagram yayını denenmez.",
    };
  }
  return { ok: true, imageUrl, objectKey, model: image.model };
}

async function putR2Object(input: {
  config: R2MediaConfig;
  objectKey: string;
  body: Buffer;
  contentType: string;
}): Promise<boolean> {
  const signed = signR2Request({
    method: "PUT",
    endpoint: input.config.endpoint,
    bucket: input.config.bucket,
    objectKey: input.objectKey,
    accessKeyId: input.config.accessKeyId,
    secretAccessKey: input.config.secretAccessKey,
    payloadHash: hashPayload(input.body),
    contentType: input.contentType,
    cacheControl: R2_OBJECT_CACHE_CONTROL,
  });
  try {
    const response = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(input.body),
      signal: AbortSignal.timeout(30_000),
    });
    await response.arrayBuffer().catch(() => undefined);
    return response.ok;
  } catch {
    return false;
  }
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) {
    return "jpg";
  }
  if (mimeType.includes("webp")) {
    return "webp";
  }
  return "png";
}
