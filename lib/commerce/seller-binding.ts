import { createHmac, randomUUID } from "node:crypto";
import { supplierIdShape } from "@/lib/commerce/channel-credentials";
import type { MarketplaceRepository, MarketplaceSellerBindingRow } from "@/lib/commerce/marketplace-repository";
import type { CommerceChannelName } from "@/lib/commerce/marketplace-types";

/**
 * Deneme suiistimali kilidi için satıcı parmak izi.
 *
 * Düz satıcı kimliği veya saltsız SHA-256 saklanmaz. Anahtar yalnız sunucudadır;
 * HMAC girdisi tam olarak `channel + ":" + normalizedSellerId` biçimindedir.
 */
export const COMMERCE_SELLER_BINDING_HMAC_ENV = "COMMERCE_SELLER_BINDING_HMAC_SECRET" as const;

export const COMMERCE_TRIAL_SELLER_BOUND_MESSAGE =
  "Bu pazaryeri satıcı hesabı başka bir ilk ay tanışma mağazasına bağlı. Aynı satıcıyla devam etmek için ilk mağazayı kullan ya da bu mağazada liste fiyatlı lisansa geç." as const;

const LAB_FALLBACK_SECRET = "commerce-seller-binding-lab-fallback-not-for-production";
const DERIVE_DOMAIN = "yetkin-commerce-marketplace-seller-binding-v1";

export class CommerceSellerBindingSecretError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommerceSellerBindingSecretError";
  }
}

/** Kimlik kanalın kendi biçimini geçmeli. Boş N11 yer tutucusu stabil kimlik değildir. */
export function stableMarketplaceSellerIdentity(
  channel: CommerceChannelName,
  sellerId: string | null | undefined,
): string | null {
  if (typeof sellerId !== "string") {
    return null;
  }
  const trimmed = sellerId.trim();
  if (!trimmed || (channel === "N11" && trimmed === "-") || !supplierIdShape(channel, trimmed)) {
    return null;
  }
  return trimmed;
}

/** Büyük/küçük harf ve yinelenen boşluk farkı kilidi atlatmasın. */
export function normalizeMarketplaceSellerId(sellerId: string): string {
  return sellerId.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

/**
 * Üretimde ayrı sır ≥32 karakterdir. Yoksa JWT sırrından domain-ayrılmış anahtar
 * türetilir; lab/testte yalnız açık etiketli yedek kullanılır. Canlıda ikisi de
 * yoksa bağlama fail-closed kapanır.
 */
export function resolveMarketplaceSellerBindingSecret(env: NodeJS.ProcessEnv = process.env): string {
  const dedicated = env[COMMERCE_SELLER_BINDING_HMAC_ENV]?.trim() ?? "";
  if (dedicated.length >= 32) {
    return dedicated;
  }
  const jwt = env.SUPABASE_JWT_SECRET?.trim() ?? "";
  if (jwt.length >= 16) {
    return createHmac("sha256", DERIVE_DOMAIN).update(jwt, "utf8").digest("hex");
  }
  if ((env.NODE_ENV ?? "").toLowerCase() !== "production") {
    return LAB_FALLBACK_SECRET;
  }
  throw new CommerceSellerBindingSecretError("Satıcı bağlama HMAC sırrı yok.");
}

export function marketplaceSellerBindingHash(
  channel: CommerceChannelName,
  sellerId: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const normalized = normalizeMarketplaceSellerId(sellerId);
  return createHmac("sha256", resolveMarketplaceSellerBindingSecret(env))
    .update(`${channel}:${normalized}`, "utf8")
    .digest("hex");
}

function bindingRow(
  channel: CommerceChannelName,
  sellerHash: string,
  storeId: string,
  now: Date,
): MarketplaceSellerBindingRow {
  return {
    id: randomUUID(),
    channel,
    sellerHash,
    firstTrialStoreId: storeId,
    firstBoundAt: now,
  };
}

async function winnerAfterConflict(
  marketplace: Pick<MarketplaceRepository, "findSellerBinding">,
  channel: CommerceChannelName,
  sellerHash: string,
): Promise<MarketplaceSellerBindingRow | null> {
  return marketplace.findSellerBinding(channel, sellerHash);
}

/**
 * TRIALING mağazada satıcıyı ilk bağlantı anında mühürler.
 * ACTIVE/PAST_DUE gibi ücretli/grace durumlarında kasıtlı olarak kayıt açmaz ve reddetmez:
 * ajans ile çoklu şirketin ücretli kullanımı kırılmaz.
 */
export async function ensureMarketplaceTrialSellerBinding(input: {
  marketplace: Pick<MarketplaceRepository, "findSellerBinding" | "insertSellerBinding">;
  channel: CommerceChannelName;
  sellerId: string | null | undefined;
  storeId: string;
  trialing: boolean;
  env?: NodeJS.ProcessEnv;
  now?: Date;
}): Promise<
  | { ok: true; bound: boolean }
  | { ok: false; status: 409 | 503; error: string }
> {
  if (!input.trialing) {
    return { ok: true, bound: false };
  }
  const sellerId = stableMarketplaceSellerIdentity(input.channel, input.sellerId);
  if (!sellerId) {
    // N11'de stabil mağaza kimliği isteğe bağlıdır; API anahtarı kimlik yerine kullanılmaz.
    return { ok: true, bound: false };
  }
  let sellerHash = "";
  try {
    sellerHash = marketplaceSellerBindingHash(input.channel, sellerId, input.env ?? process.env);
  } catch (error) {
    if (error instanceof CommerceSellerBindingSecretError) {
      return { ok: false, status: 503, error: "Satıcı bağlama kilidi şu an kullanılamıyor." };
    }
    throw error;
  }
  const existing = await input.marketplace.findSellerBinding(input.channel, sellerHash);
  if (existing) {
    return existing.firstTrialStoreId === input.storeId
      ? { ok: true, bound: true }
      : { ok: false, status: 409, error: COMMERCE_TRIAL_SELLER_BOUND_MESSAGE };
  }
  const now = input.now ?? new Date();
  const inserted = await input.marketplace.insertSellerBinding(bindingRow(input.channel, sellerHash, input.storeId, now));
  if (inserted !== "conflict") {
    return { ok: true, bound: true };
  }
  const winner = await winnerAfterConflict(input.marketplace, input.channel, sellerHash);
  if (winner?.firstTrialStoreId === input.storeId) {
    return { ok: true, bound: true };
  }
  return { ok: false, status: 409, error: COMMERCE_TRIAL_SELLER_BOUND_MESSAGE };
}
