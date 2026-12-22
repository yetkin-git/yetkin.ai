/**
 * BYO-POS CRUD + kamu vitrin checkout.
 * Yetkin cüzdanı, lisans köprüsü ve abonelik ödeme yollarına tutar yazılmaz.
 */

import "server-only";

import { createHash, randomUUID } from "node:crypto";
import {
  assertCommerceFeature,
  normalizeCommercePlan,
  planGateFailure,
} from "@/lib/commerce/plan-gates";
import { enforcePlanFeature, readStoreLicenseActive } from "@/lib/commerce/plan-guard";
import {
  applyCoupon,
  normalizeCouponCode,
  type CouponFloorInput,
  type CouponLineInput,
} from "@/lib/commerce/storefront-coupon";
import { slaDeadline } from "@/lib/commerce/fulfillment-rules";
import {
  isStorePosProvider,
  maskedPosCredential,
  openStorePosCredential,
  sealStorePosCredential,
  type StorePosProvider,
} from "@/lib/commerce/storefront-pos/seal";
import { requestSellerPaytrToken } from "@/lib/commerce/storefront-pos/paytr-merchant";
import {
  minorToIyzicoPrice,
  requestSellerIyzicoCheckout,
} from "@/lib/commerce/storefront-pos/iyzico-merchant";
import { CommerceCredentialSealError } from "@/lib/commerce/credential-seal";
import { commerceFail, type CommerceResult } from "@/lib/commerce/types";
import { getPrisma } from "@/lib/kernel/db";
import { resolvePaytrCheckoutUserIp } from "@/lib/kernel/payments/paytr/checkout";
import { normalizeTrMobilePhone } from "@/lib/kernel/identity/billing-info";

const MISSING = "Mağaza bulunamadı.";

export type StorefrontCheckoutDeps = {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  now?: () => Date;
};

function appOrigin(env: NodeJS.ProcessEnv): string {
  const raw = env.NEXT_PUBLIC_APP_URL?.trim() || "https://yetkin.ai";
  return raw.replace(/\/$/, "");
}

async function requireOwnedStore(userId: string, storeId: string) {
  return getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: { id: true, planCode: true, ownerUserId: true, slug: true },
  });
}

export async function getStorePosCredential(
  userId: string,
  storeId: string,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const row = await getPrisma().commerceStorePosCredential.findUnique({ where: { storeId } });
  return {
    ok: true,
    data: {
      credential: row
        ? maskedPosCredential({
            provider: row.provider,
            merchantIdHint: row.merchantIdHint,
            status: row.status,
            lastError: row.lastError,
            updatedAt: row.updatedAt,
          })
        : null,
    },
  };
}

export async function putStorePosCredential(
  userId: string,
  storeId: string,
  raw: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CommerceResult<Record<string, unknown>>> {
  const denied = await enforcePlanFeature(userId, storeId, "byoPos");
  if (denied) {
    return denied;
  }
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "POS gövdesi geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  if (!isStorePosProvider(body.provider)) {
    return commerceFail(422, "POS sağlayıcı PAYTR veya IYZICO olmalı.");
  }
  const sealed = sealStorePosCredential(storeId, body.provider, body, env);
  if (!sealed.ok) {
    return commerceFail(422, sealed.error);
  }
  const row = await getPrisma().commerceStorePosCredential.upsert({
    where: { storeId },
    create: {
      storeId,
      provider: body.provider,
      merchantIdHint: sealed.value.merchantIdHint,
      merchantIdSeal: sealed.value.merchantIdSeal,
      apiKeySeal: sealed.value.apiKeySeal,
      apiSecretSeal: sealed.value.apiSecretSeal,
      saltSeal: sealed.value.saltSeal,
      status: "CONNECTED",
      lastError: "",
    },
    update: {
      provider: body.provider,
      merchantIdHint: sealed.value.merchantIdHint,
      merchantIdSeal: sealed.value.merchantIdSeal,
      apiKeySeal: sealed.value.apiKeySeal,
      apiSecretSeal: sealed.value.apiSecretSeal,
      saltSeal: sealed.value.saltSeal,
      status: "CONNECTED",
      lastError: "",
    },
  });
  return {
    ok: true,
    data: {
      credential: maskedPosCredential({
        provider: row.provider,
        merchantIdHint: row.merchantIdHint,
        status: row.status,
        lastError: row.lastError,
        updatedAt: row.updatedAt,
      }),
    },
  };
}

export async function deleteStorePosCredential(
  userId: string,
  storeId: string,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const existing = await getPrisma().commerceStorePosCredential.findUnique({
    where: { storeId },
    select: { storeId: true },
  });
  if (!existing) {
    return commerceFail(404, "POS kaydı bulunamadı.");
  }
  await getPrisma().commerceStorePosCredential.delete({ where: { storeId } });
  return { ok: true, data: { removed: true } };
}

function parseCheckoutLines(raw: unknown): Array<{ variantId: string; qty: number }> | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 40) {
    return null;
  }
  const lines: Array<{ variantId: string; qty: number }> = [];
  for (const item of raw) {
    if (item == null || typeof item !== "object" || Array.isArray(item)) {
      return null;
    }
    const row = item as Record<string, unknown>;
    if (typeof row.variantId !== "string" || row.variantId.length < 1) {
      return null;
    }
    const qty = typeof row.qty === "number" ? row.qty : Number(row.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return null;
    }
    lines.push({ variantId: row.variantId, qty });
  }
  return lines;
}

function textField(value: unknown, max: number): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().slice(0, max);
}

function merchantOidFromKey(idempotencyKey: string): string {
  const digest = createHash("sha256").update(`byo-pos:${idempotencyKey}`).digest("hex").slice(0, 24);
  return `BYO${digest}`.toUpperCase();
}

/**
 * Kamu checkout. Stok düşmez; fulfillment NEW + satıcı POS iframe/form.
 * Platform PayTR / cüzdan / abonelik yazılmaz.
 */
export async function checkoutStorefrontBySlug(
  slug: string,
  raw: unknown,
  request: Request,
  idempotencyKey: string,
  deps: StorefrontCheckoutDeps = {},
): Promise<CommerceResult<Record<string, unknown>>> {
  const env = deps.env ?? process.env;
  const now = deps.now?.() ?? new Date();
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const draftLines = parseCheckoutLines(body.lines);
  if (!draftLines) {
    return commerceFail(422, "Satır listesi geçersiz.");
  }

  const customerName = textField(body.customerName, 120);
  const customerPhoneRaw = textField(body.customerPhone, 20);
  const customerPhone = normalizeTrMobilePhone(customerPhoneRaw) ?? customerPhoneRaw;
  const shippingAddress = textField(body.shippingAddress, 500);
  const email = textField(body.email, 160).toLowerCase();
  const buyerCity = textField(body.city, 80);
  const buyerIdentity = textField(body.identityNumber, 20).replace(/\s+/g, "");
  if (buyerIdentity && !/^\d{10,11}$/.test(buyerIdentity)) {
    return commerceFail(422, "Kimlik numarası 10 veya 11 haneli olmalı.");
  }
  if (!customerName || customerName.length < 2) {
    return commerceFail(422, "Alıcı adı yaz.");
  }
  if (!customerPhone || customerPhone.length < 10) {
    return commerceFail(422, "Geçerli cep telefonu yaz.");
  }
  if (!shippingAddress || shippingAddress.length < 8) {
    return commerceFail(422, "Teslimat adresi yaz.");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return commerceFail(422, "Geçerli e-posta yaz.");
  }

  const couponCodeRaw = typeof body.code === "string" ? body.code : "";
  const couponCode = couponCodeRaw.trim() ? normalizeCouponCode(couponCodeRaw) : "";

  const store = await getPrisma().commerceStore.findUnique({
    where: { slug },
    select: { id: true, status: true, planCode: true, ownerUserId: true, slug: true, name: true },
  });
  if (!store || store.status !== "ACTIVE") {
    return commerceFail(404, "Vitrin bulunamadı.");
  }

  const plan = normalizeCommercePlan(store.planCode);
  const gate = assertCommerceFeature(plan, "byoPos");
  if (!gate.ok) {
    return planGateFailure(gate);
  }
  const licensed = await readStoreLicenseActive(store.id, now);
  if (!licensed) {
    return commerceFail(403, "Bu vitrinde kart tahsilatı için satıcının açık lisansı gerekir.");
  }

  const pos = await getPrisma().commerceStorePosCredential.findUnique({ where: { storeId: store.id } });
  if (!pos || pos.status !== "CONNECTED") {
    return commerceFail(409, "Satıcı POS bağlantısı yok.");
  }
  // iyzico checkout formu alıcı şehri ve kimlik numarasını zorunlu tutar; uydurma değer gönderilmez.
  if (pos.provider === "IYZICO" && (buyerCity.length < 2 || !buyerIdentity)) {
    return commerceFail(422, "iyzico ödemesi için teslimat şehri ve kimlik numarası (TCKN/VKN) gerekli.");
  }

  const variantIds = [...new Set(draftLines.map((line) => line.variantId))];
  const variants = await getPrisma().commerceVariant.findMany({
    where: {
      storeId: store.id,
      id: { in: variantIds },
      status: "ACTIVE",
      product: { status: "ACTIVE" },
    },
    select: {
      id: true,
      sku: true,
      amountMinor: true,
      onHandQty: true,
      safetyBuffer: true,
      product: { select: { id: true, title: true, category: true } },
      channelPriceRules: {
        where: { channel: "OWN_STORE" },
        select: { manualFloorMinor: true },
        take: 1,
      },
    },
  });
  if (variants.length !== variantIds.length) {
    return commerceFail(422, "Satırdaki ürün vitrinde yok.");
  }

  const floors: CouponFloorInput[] = [];
  const priceLines: CouponLineInput[] = [];
  const fulfillmentItems: Array<{ sku: string; title: string; variant: string; quantity: number }> = [];
  const basket: Array<{ name: string; amountMinor: number; quantity: number; variantId: string; sku: string }> =
    [];

  for (const draft of draftLines) {
    const row = variants.find((v) => v.id === draft.variantId);
    if (!row || row.amountMinor == null) {
      return commerceFail(422, "Satır fiyatı eksik.");
    }
    const sellable = Math.max(0, row.onHandQty - row.safetyBuffer);
    if (draft.qty > sellable) {
      return commerceFail(422, "Stok yetersiz.");
    }
    const floor = row.channelPriceRules[0]?.manualFloorMinor;
    if (floor != null && Number.isInteger(floor) && floor >= 0) {
      floors.push({ variantId: row.id, manualFloorMinor: floor });
    }
    priceLines.push({ variantId: row.id, qty: draft.qty, unitPriceMinor: row.amountMinor });
    fulfillmentItems.push({
      sku: row.sku,
      title: row.product.title,
      variant: row.sku,
      quantity: draft.qty,
    });
    basket.push({
      name: row.product.title.slice(0, 100),
      amountMinor: row.amountMinor,
      quantity: draft.qty,
      variantId: row.id,
      sku: row.sku,
    });
  }

  let totalMinor = priceLines.reduce((sum, line) => sum + line.unitPriceMinor * line.qty, 0);
  let discountMinor = 0;
  let appliedCode: string | null = null;

  if (couponCode) {
    const coupon = await getPrisma().commerceStoreCoupon.findUnique({
      where: { storeId_code: { storeId: store.id, code: couponCode } },
    });
    if (!coupon) {
      return commerceFail(404, "Kupon bulunamadı.");
    }
    const applied = applyCoupon({
      lines: priceLines,
      floors,
      coupon: {
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        minSubtotalMinor: coupon.minSubtotalMinor,
        maxRedemptions: coupon.maxRedemptions,
        redeemedCount: coupon.redeemedCount,
        startsAt: coupon.startsAt,
        endsAt: coupon.endsAt,
        active: coupon.active,
        respectFloor: coupon.respectFloor,
      },
      now,
    });
    if (!applied.ok) {
      return commerceFail(422, applied.error);
    }
    totalMinor = applied.totalMinor;
    discountMinor = applied.discountMinor;
    appliedCode = applied.code;
  } else {
    // Kupon yoksa da taban kilidi: birim fiyat floor altına inemez (sunucu fiyatı).
    for (const line of priceLines) {
      const floor = floors.find((f) => f.variantId === line.variantId)?.manualFloorMinor;
      if (floor != null && line.unitPriceMinor < floor) {
        return commerceFail(422, "Satış fiyatı taban kilidinin altında.");
      }
    }
  }

  if (totalMinor < 100) {
    return commerceFail(422, "Ödeme tutarı çok düşük.");
  }

  const externalOrderNo = merchantOidFromKey(idempotencyKey);
  const prisma = getPrisma();
  const existing = await prisma.commerceFulfillmentOrder.findUnique({
    where: {
      storeId_channel_externalOrderNo: {
        storeId: store.id,
        channel: "OWN_STORE",
        externalOrderNo,
      },
    },
    select: { id: true, status: true, totalMinor: true },
  });
  if (existing && existing.status !== "NEW") {
    return commerceFail(409, "Bu sipariş zaten işlendi.");
  }

  let orderId = existing?.id;
  if (!existing) {
    orderId = randomUUID();
    await prisma.commerceFulfillmentOrder.create({
      data: {
        id: orderId,
        storeId: store.id,
        channel: "OWN_STORE",
        externalOrderNo,
        customerName,
        customerPhone,
        shippingAddress,
        cargoCompany: "Kendi siten",
        cargoTrackingCode: "",
        itemsJson: fulfillmentItems,
        totalMinor,
        status: "NEW",
        slaDeadlineAt: slaDeadline(now),
      },
    });
  } else if (existing.totalMinor !== totalMinor) {
    await prisma.commerceFulfillmentOrder.update({
      where: { id: existing.id },
      data: {
        customerName,
        customerPhone,
        shippingAddress,
        itemsJson: fulfillmentItems,
        totalMinor,
      },
    });
  }

  let opened;
  try {
    opened = openStorePosCredential(store.id, pos.provider as StorePosProvider, pos, env);
  } catch (error) {
    if (error instanceof CommerceCredentialSealError) {
      return commerceFail(422, "Kimlik kasası kapalı.");
    }
    throw error;
  }

  const origin = appOrigin(env);
  const okUrl = `${origin}/magaza/${encodeURIComponent(store.slug)}?odeme=ok&siparis=${encodeURIComponent(orderId!)}`;
  const failUrl = `${origin}/magaza/${encodeURIComponent(store.slug)}?odeme=iptal&siparis=${encodeURIComponent(orderId!)}`;
  const userIp = resolvePaytrCheckoutUserIp(request.headers);

  if (opened.provider === "PAYTR") {
    const token = await requestSellerPaytrToken(
      {
        credentials: {
          merchantId: opened.merchantId,
          merchantKey: opened.apiKey,
          merchantSalt: opened.salt,
          testMode: env.NODE_ENV !== "production",
        },
        merchantOid: externalOrderNo,
        userIp,
        email,
        paymentAmountMinor: totalMinor,
        userName: customerName,
        userPhone: customerPhone,
        userAddress: shippingAddress,
        merchantOkUrl: okUrl,
        merchantFailUrl: failUrl,
        userBasket: basket.map((row) => ({
          name: row.name,
          amountMinor: row.amountMinor,
          quantity: row.quantity,
        })),
      },
      deps.fetchImpl,
    );
    if (!token.ok) {
      await prisma.commerceStorePosCredential.update({
        where: { storeId: store.id },
        data: { lastError: token.message.slice(0, 500), status: "ERROR" },
      });
      return commerceFail(422, "Ödeme formu açılamadı.");
    }
    return {
      ok: true,
      data: {
        checkout: {
          provider: "PAYTR",
          orderId: orderId!,
          externalOrderNo,
          totalMinor,
          discountMinor,
          couponCode: appliedCode,
          iframeUrl: token.iframeUrl,
          token: token.token,
          paymentPageUrl: null,
          stockMutated: false,
          platformWalletTouched: false,
        },
      },
    };
  }

  const price = minorToIyzicoPrice(totalMinor);
  const nameParts = customerName.split(/\s+/);
  const firstName = nameParts[0] ?? customerName;
  const surname = nameParts.slice(1).join(" ") || firstName;
  const iyzico = await requestSellerIyzicoCheckout(
    {
      credentials: {
        apiKey: opened.apiKey,
        secretKey: opened.apiSecret,
        merchantId: opened.merchantId,
        sandbox: env.NODE_ENV !== "production",
      },
      conversationId: externalOrderNo,
      price,
      paidPrice: price,
      basketId: orderId!,
      callbackUrl: okUrl,
      buyer: {
        id: orderId!,
        name: firstName.slice(0, 50),
        surname: surname.slice(0, 50),
        email,
        gsmNumber: customerPhone.startsWith("+") ? customerPhone : `+${customerPhone}`,
        identityNumber: buyerIdentity,
        registrationAddress: shippingAddress.slice(0, 200),
        city: buyerCity,
        country: "Turkey",
        ip: userIp,
      },
      shippingAddress: {
        contactName: customerName.slice(0, 80),
        city: buyerCity,
        country: "Turkey",
        address: shippingAddress.slice(0, 200),
      },
      billingAddress: {
        contactName: customerName.slice(0, 80),
        city: buyerCity,
        country: "Turkey",
        address: shippingAddress.slice(0, 200),
      },
      basketItems: basket.map((row) => ({
        id: row.variantId.slice(0, 64),
        name: row.name.slice(0, 100),
        category: "Genel",
        itemType: "PHYSICAL" as const,
        price: minorToIyzicoPrice(row.amountMinor * row.quantity),
      })),
    },
    deps.fetchImpl,
  );
  if (!iyzico.ok) {
    await prisma.commerceStorePosCredential.update({
      where: { storeId: store.id },
      data: { lastError: iyzico.message.slice(0, 500), status: "ERROR" },
    });
    return commerceFail(422, "Ödeme formu açılamadı.");
  }
  return {
    ok: true,
    data: {
      checkout: {
        provider: "IYZICO",
        orderId: orderId!,
        externalOrderNo,
        totalMinor,
        discountMinor,
        couponCode: appliedCode,
        iframeUrl: null,
        token: iyzico.token,
        paymentPageUrl: iyzico.paymentPageUrl,
        stockMutated: false,
        platformWalletTouched: false,
      },
    },
  };
}

/** Vitrinde BYO-POS açık mı (CONNECTED + plan + lisans). */
export async function loadPublicStorefrontPosAvailability(storeId: string): Promise<boolean> {
  const store = await getPrisma().commerceStore.findUnique({
    where: { id: storeId },
    select: { planCode: true },
  });
  if (!store) {
    return false;
  }
  if (!assertCommerceFeature(normalizeCommercePlan(store.planCode), "byoPos").ok) {
    return false;
  }
  if (!(await readStoreLicenseActive(storeId))) {
    return false;
  }
  const pos = await getPrisma().commerceStorePosCredential.findUnique({
    where: { storeId },
    select: { status: true },
  });
  return pos?.status === "CONNECTED";
}

/** Dönüş URL doğrulaması: PREPARED veya üstü sipariş Purchase pikseli için. */
export async function loadVerifiedStorefrontPurchase(input: {
  storeId: string;
  orderId: string;
}): Promise<{ orderId: string; totalMinor: number; status: string } | null> {
  const order = await getPrisma().commerceFulfillmentOrder.findFirst({
    where: {
      id: input.orderId,
      storeId: input.storeId,
      channel: "OWN_STORE",
      status: { in: ["PREPARED", "SHIPPED", "DELIVERED"] },
    },
    select: { id: true, totalMinor: true, status: true },
  });
  if (!order) {
    return null;
  }
  return { orderId: order.id, totalMinor: order.totalMinor, status: order.status };
}
