import "server-only";

import { getPrisma } from "@/lib/kernel/db";

/**
 * `/tetkik/[id]` varlık kapısı — gerçek HTTP 404 (Faz 1 Tedavi).
 *
 * **Neden burada.** `kurumsal-job-edge-gate.ts` / `public-vize-edge-gate.ts` ile
 * aynı sebep: Next 16'da sayfa gövdesi kök `app/loading.tsx` Suspense sınırının
 * altında akar; `notFound()` çağrılsa bile durum kodu **200** kalır. Durum
 * kodunu ancak akış başlamadan `proxy` kesebilir.
 *
 * **Kapsam.** Biçim kapısı (`missingPublicSurfacePath`) yalnız 22 karakterlik
 * rapor kimliği desenini doğrular; desene uyan ama `tetkik_reports`'ta olmayan
 * id buraya düşer. Sayfanın `loadPublicTetkikReport` sorgusuyla aynı tabloya
 * bakar; RLS deny-unscoped politikası kenar prisma client'ını etkilemez
 * (servis bağlantısı). Süresi dolmuş rapor sayfada da yüklenmez — TTL temizliği
 * `cleanupExpiredTetkikReports` ile yapılır, varlık kararı değişmez.
 *
 * **Fail-open.** Veritabanı okunamazsa `"unknown"` döner ve istek sayfaya düşer;
 * sayfa dürüst gövde basar. Var olan bir raporu yanlışlıkla 404'e düşürmek,
 * geçici bir DB arızasından daha pahalıdır.
 */

/** `/tetkik/<id>` — tek segment, sondaki eğik çizgi hoş görülür. */
export const PUBLIC_TETKIK_EDGE_PATH_RE = /^\/tetkik\/([^/]+)\/?$/;

/** `public-report.ts` `HASH_PATTERN` ile aynı desen; sayfa varlık doğrulamaz, biçim doğrular. */
const TETKIK_REPORT_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export type PublicTetkikEdgeVerdict = "pass" | "missing" | "unknown";

export function publicTetkikIdFromPath(pathname: string): string | null {
  const match = PUBLIC_TETKIK_EDGE_PATH_RE.exec(pathname);
  if (!match) {
    return null;
  }
  const raw = match[1] ?? "";
  if (!raw) {
    return null;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

export async function resolvePublicTetkikEdgeVerdict(
  id: string,
): Promise<PublicTetkikEdgeVerdict> {
  const reportId = id.trim();
  // Biçim geçersizse adres hiç var olmamıştır: DB'ye gitmeden 404.
  if (!TETKIK_REPORT_ID_PATTERN.test(reportId)) {
    return "missing";
  }
  try {
    const row = await getPrisma().tetkikReport.findUnique({
      where: { id: reportId },
      select: { id: true },
    });
    return row ? "pass" : "missing";
  } catch {
    return "unknown";
  }
}
