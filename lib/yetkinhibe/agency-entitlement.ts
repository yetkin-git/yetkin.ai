import "server-only";

import { getPrisma } from "@/lib/kernel/db";

export const HIBE_AGENCY_PACKAGE_REQUIRED_ERROR =
  "Aktif YetkinHibe Ajans Paketi gerekli. Müşteri portföyü ve uyum matrisi için önce paketi aç.";

export async function hasActiveHibeAgencyPackage(userId: string): Promise<boolean> {
  try {
    const row = await getPrisma().hibeAgencyPackage.findUnique({
      where: { userId },
      select: { status: true },
    });
    return row?.status === "ACTIVE";
  } catch {
    return false;
  }
}
