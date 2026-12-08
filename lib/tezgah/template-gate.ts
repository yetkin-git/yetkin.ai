import "server-only";

import { recordTezgahAdminBypass } from "@/lib/tezgah/admin-bypass";
import { tezgahRequestHash } from "@/lib/tezgah/paid-lane";
import {
  consumeTezgahPaidOnlySlot,
  consumeTezgahQuota,
  refundTezgahQuota,
  settleTezgahSlot,
  type TezgahQuotaIdentity,
  type TezgahQuotaSnapshot,
} from "@/lib/tezgah/quota";
import { TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE } from "@/lib/tezgah/catalog";

/**
 * Şablon araçlarının (Web Site Oluşturucu, Mobil Vitrin) sunucu tarafı hak/kredi kapısı.
 *
 * - `download`: tam HTML/ZIP teslimatı. Ortak `lite` havuzundan düşer (misafir günlük, üye aylık,
 *   Pro penceresi, tekil kredi). Basit seviye ve Mobil Vitrin bu kapıyı kullanır.
 * - `paid`: yalnız satın alınmış hat (Pro penceresi veya tekil kredi). Ücretsiz hak kapıyı açmaz.
 *   Standart ve Kurumsal seviye üretim ve önizleme dahil bu kapıdan geçer.
 *
 * Sıra: önce şablon basılıp mühürler doğrulanır, sonra hak düşülür, en son kredi hattı defter
 * satırına yazılır. Böylece basılamayan sayfa hak yemez.
 */

export type TemplateGateMode = "download" | "paid";

export type TemplateGateOpen =
  | { ok: true; slot: TezgahQuotaSnapshot }
  | { ok: false; error: string; status: 400 | 402 | 429; remaining: number; limit: number };

export async function openTemplateGate(input: {
  actorId: string;
  guest: boolean;
  now: Date;
  mode: TemplateGateMode;
  request: unknown;
  commandKey?: string | null;
  email?: string | null;
  emailConfirmedAt?: string | null;
}): Promise<TemplateGateOpen> {
  const command =
    input.commandKey != null && input.commandKey.length > 0
      ? { key: input.commandKey, requestHash: tezgahRequestHash(input.request) }
      : null;
  const identity: TezgahQuotaIdentity = {
    email: input.email,
    emailConfirmedAt: input.emailConfirmedAt,
  };
  const slot =
    input.mode === "paid"
      ? await consumeTezgahPaidOnlySlot(
          input.actorId,
          input.guest,
          input.now,
          command,
          "lite",
          TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
          identity,
        )
      : await consumeTezgahQuota(input.actorId, input.guest, input.now, command, "lite", identity);
  if (!slot.allowed) {
    return {
      ok: false,
      error: slot.error ?? TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
      status: slot.status ?? (input.mode === "paid" ? 402 : 429),
      remaining: 0,
      limit: slot.limit,
    };
  }
  if (slot.lane === "admin") {
    recordTezgahAdminBypass({
      userId: input.actorId,
      action: input.mode === "paid" ? "template.paid" : "template.download",
    });
  }
  return { ok: true, slot };
}

/** Kredi hattında başarıdan sonra DEBIT yazar. Başarısızsa hak/rezerv geri bırakılır. */
export async function settleTemplateGate(input: {
  actorId: string;
  guest: boolean;
  now: Date;
  slot: TezgahQuotaSnapshot;
  request: unknown;
  commandKey?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string; status: 402 }> {
  const paid = await settleTezgahSlot(input.actorId, input.slot);
  if (paid.ok) {
    return paid;
  }
  await refundTezgahQuota(input.actorId, input.guest, input.now, input.slot.lane, input.slot.poolKey, {
    hold: input.slot.hold,
    command:
      input.commandKey != null && input.commandKey.length > 0
        ? { key: input.commandKey, requestHash: tezgahRequestHash(input.request) }
        : null,
  });
  return paid;
}
