import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../../proxy";
import {
  isProtectedCitizenPath,
  isProtectedWritePath,
  PROTECTED_WRITE_PATHS,
} from "@/lib/kernel/security/edge-guard";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function request(path: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"));
}

describe("dikey yazma kenar yüzeyi", () => {
  it("yazma kabuklarını korur; akademi katalog ve açık ilan kamu kalır", () => {
    expect(PROTECTED_WRITE_PATHS).toContain("/freelancer/new");
    expect(PROTECTED_WRITE_PATHS).toContain("/freelancer/contracts");
    expect(PROTECTED_WRITE_PATHS).not.toContain("/studio");
    expect(PROTECTED_WRITE_PATHS).not.toContain("/junior/ebeveyn");
    expect(PROTECTED_WRITE_PATHS).not.toContain("/pazaryeri/tezgah");
    expect(PROTECTED_WRITE_PATHS).not.toContain("/yetkinilan/tezgah");
    expect(PROTECTED_WRITE_PATHS).not.toContain("/devlabs/projeler");
    expect(isProtectedWritePath("/freelancer/new")).toBe(true);
    expect(isProtectedWritePath("/studio")).toBe(false);
    expect(isProtectedWritePath("/freelancer")).toBe(false);
    expect(isProtectedWritePath("/academy")).toBe(false);
    expect(isProtectedCitizenPath("/academy/python-temel/oyna")).toBe(true);
    expect(isProtectedCitizenPath("/academy/01_office_ai/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/02_ecommerce_ai/oyna")).toBe(false);
    expect(isProtectedWritePath("/devlabs/projeler/abc")).toBe(false);
    expect(isProtectedWritePath("/devlabs")).toBe(false);
  });

  it("oturumsuz canlı yazma /login 307; donmuş oda ve kapalı akademi 410", async () => {
    for (const path of [
      "/studio",
      "/junior/ebeveyn",
      "/pazaryeri/tezgah",
      "/yetkinilan/tezgah",
      "/arena/yeni",
      "/devlabs/projeler/e2e",
      "/freelancer",
      "/freelancer/new",
      "/freelancer/jobs/fj_1",
    ]) {
      const response = await proxy(request(path));
      expect(response.status, path).toBe(410);
    }
    // F1.1 — `kurumsal` canlı B2B yüzeyidir, 410 almaz. Var olmayan alt yol ise
    // 410 değil **404** olmalıdır: canlı odanın adres kapısı soft 404 üretmez.
    expect((await proxy(request("/kurumsal/ilan/yeni"))).status).toBe(404);
    expect((await proxy(request("/kurumsal/olmayan-sayfa"))).status).toBe(404);
    expect((await proxy(request("/academy"))).status).toBe(410);
    expect((await proxy(request("/academy/dogrula"))).status).toBe(410);
    expect((await proxy(request("/academy/python-temel/oyna"))).status).toBe(410);
    expect((await proxy(request("/academy/01_office_ai/oyna"))).status).toBe(410);
    expect((await proxy(request("/academy/certificates"))).status).toBe(410);
    expect((await proxy(request("/career"))).status).toBe(200);
    expect((await proxy(request("/kurumsal"))).status).toBe(200);
    expect((await proxy(request("/kurumsal/ilanlar"))).status).toBe(307);
    expect((await proxy(request("/dashboard"))).status).toBe(200);
  });

  it("yazma sayfaları requirePageSession bağlar; CSP PayTR frame-src taşır", () => {
    expect(readSrc("app/freelancer/new/page.tsx")).toContain("requirePageSession");
    expect(readSrc("app/(kernel)/kurumsal/ilanlar/page.tsx")).toContain("requirePageSession");
    expect(readSrc("archived/app/studio/page.tsx")).toContain("FrozenRoomGonePage");
    expect(readSrc("archived/app/junior/ebeveyn/page.tsx")).toContain("FrozenRoomGonePage");
    expect(readSrc("archived/app/pazaryeri/tezgah/page.tsx")).toContain("FrozenRoomGonePage");
    expect(readSrc("archived/app/devlabs/projeler/[id]/page.tsx")).toContain("FrozenRoomGonePage");
    // Akademi oynatıcısı arşivde; oturum kalkanı oradaki kopyada da bağlar.
    expect(readSrc("archived/academy/app/[slug]/oyna/page.tsx")).toContain("requirePageSession");
    const csp = readSrc("lib/kernel/security/edge-guard.ts");
    expect(csp).toContain("edgeCspFrameSrcDirective(pathname)");
    expect(csp).toContain("EDGE_CSP_FRAME_SRC_BASE");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("style-src 'self' 'nonce-");
  });
});
