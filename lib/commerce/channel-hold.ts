import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import type { OsChannelKind } from "@/lib/commerce/os-rules";

/**
 * Acil fren kapısı. `sales_channels.status = 'PAUSED'` olan kanala giden
 * stok/fiyat itmesi yapılmaz; kimlik mühürleri yerinde kalır ve tek tıkla
 * CONNECTED'e dönülür. Tablo okuması başarısız olursa **itme kapalı** sayılır:
 * frenin sessizce açık kalması kabul edilemez.
 */
export async function channelSyncPaused(
  storeId: string,
  kind: OsChannelKind,
): Promise<boolean> {
  try {
    const row = await getPrisma().salesChannel.findUnique({
      where: { storeId_kind: { storeId, kind } },
      select: { status: true },
    });
    return row?.status === "PAUSED";
  } catch {
    return true;
  }
}
