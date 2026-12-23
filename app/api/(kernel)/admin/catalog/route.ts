import { revalidateTag } from "next/cache";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { jsonFromUnknown } from "@/lib/kernel/http/json";
import { runCatalogPatch } from "@/lib/kernel/admin/catalog-write";
import { createPrismaCatalogWriteStore } from "@/lib/kernel/admin/prisma-catalog-write";
import { PRICING_VITRINE_CACHE_TAG } from "@/lib/kernel/pricing/catalog";

export const auth = "admin" as const;

export async function PATCH(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    const response = await runCatalogPatch({
      session,
      body,
      getStore: createPrismaCatalogWriteStore,
    });
    // Faz 3 / tedavi §1: fiyat değiştiği an kamu vitrini tazelensin.
    // Yalnız başarılı yazım düşürür; hatalı gövde cache'i boşuna yenilemez.
    if (response.status === 200) {
      revalidateTag(PRICING_VITRINE_CACHE_TAG, "max");
    }
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
