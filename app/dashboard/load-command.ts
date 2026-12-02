import {
  commandQuotaLane,
  projectCommandCenter,
  type CommandCenterModel,
  type CommandHibeRead,
  type CommandKurumsalRead,
  type CommandQuotaRead,
  type CommandStoreRead,
} from "@/lib/dashboard/command-center";
import { readKurumsalScreeningQuota } from "@/lib/sales/kurumsal-screening-entitlement";
import type { DashboardPulse } from "@/lib/dashboard/pulse";
import { TEZGAH_FREE_MONTHLY_CREDITS, TEZGAH_TOOLS } from "@/lib/tezgah/catalog";
import { peekTezgahQuota } from "@/lib/tezgah/quota";

export type SignedInCommand = {
  pulse: DashboardPulse;
  model: CommandCenterModel;
};

const QUOTA_DOWN: CommandQuotaRead = {
  live: false,
  remaining: 0,
  limit: TEZGAH_FREE_MONTHLY_CREDITS,
  lane: "CLOSED",
};

type StoreLoad =
  | { kind: "ok"; value: readonly { status: "DRAFT" | "ACTIVE" }[] }
  | { kind: "down" }
  | { kind: "missing" };

/** Üye kotası. Hak düşmez. Okunamazsa canlı sayı basılmaz. */
export async function readMemberTezgahQuota(userId: string): Promise<CommandQuotaRead> {
  const id = userId.trim();
  if (!id) {
    return QUOTA_DOWN;
  }
  try {
    const quota = await peekTezgahQuota(id, false);
    if (quota.error) {
      return QUOTA_DOWN;
    }
    return {
      live: true,
      remaining: quota.remaining,
      limit: quota.limit,
      lane: commandQuotaLane(quota.lane),
    };
  } catch {
    return QUOTA_DOWN;
  }
}

/** Üyenin kurumsal ilan kotası. Okunamazsa kart sayı uydurmaz. */
export async function readMemberKurumsalQuota(userId: string): Promise<CommandKurumsalRead> {
  const id = userId.trim();
  if (!id) {
    return { live: false };
  }
  const snapshot = await readKurumsalScreeningQuota(id);
  if (!snapshot.ok) {
    return { live: false };
  }
  if (!snapshot.active) {
    return { live: true, active: false };
  }
  return {
    live: true,
    active: true,
    quota: snapshot.quota,
    used: snapshot.used,
    remaining: snapshot.remaining,
  };
}

/** Paralel okumaların dürüst karta dönüşü. Yazma yok. */
export function assembleSignedInCommand(input: {
  pulse: DashboardPulse;
  stores: StoreLoad;
  quota: CommandQuotaRead;
  hibe?: CommandHibeRead;
  kurumsal?: CommandKurumsalRead;
}): SignedInCommand {
  const storeRead: CommandStoreRead =
    input.stores.kind === "ok"
      ? { kind: "ok", stores: input.stores.value.map((store) => ({ status: store.status })) }
      : { kind: "down" };
  return {
    pulse: input.pulse,
    model: projectCommandCenter({
      pulse: input.pulse,
      stores: storeRead,
      quota: input.quota,
      toolCount: TEZGAH_TOOLS.length,
      hibe: input.hibe,
      kurumsal: input.kurumsal,
    }),
  };
}
