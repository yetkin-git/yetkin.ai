import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveSurfaceMode } from "@/lib/ui/surface-mode";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("Kabuk tutarlılığı — /tezgah ve /career vitrin kabuğu", () => {
  it("misafir her zaman vitrin; oturumlu varsayılan panel, çerezle vitrin", () => {
    expect(resolveSurfaceMode(undefined, false)).toBe("vitrin");
    expect(resolveSurfaceMode("panel", false)).toBe("vitrin");
    expect(resolveSurfaceMode(undefined, true)).toBe("panel");
    expect(resolveSurfaceMode("panel", true)).toBe("panel");
    expect(resolveSurfaceMode("vitrin", true)).toBe("vitrin");
    expect(resolveSurfaceMode("bozuk", true)).toBe("panel");
  });

  it("tezgâh ve kariyer yerleşimi doğrudan AppShell basmaz; SurfaceShell seçer", () => {
    for (const layout of ["app/tezgah/layout.tsx", "app/career/layout.tsx"]) {
      const src = readSrc(layout);
      expect(src, layout).toContain("SurfaceShell");
      expect(src, layout).not.toContain("<AppShell");
      expect(src, layout).toContain("LegalColophonStrip");
    }
    const shell = readSrc("components/shell/surface-shell.tsx");
    expect(shell).toContain("PublicTopBar");
    expect(shell).toContain("AppShell");
    expect(shell).toContain("resolveSurfaceMode");
  });

  it("dashboard her zaman panel kabuğudur; kip işaretçileri iki kabukta da vardır", () => {
    expect(readSrc("app/dashboard/layout.tsx")).toContain("app-shell-layout");
    expect(readSrc("components/shell/shell-chrome.tsx")).toContain('<SurfaceModeMarker mode="panel"');
    expect(readSrc("components/public/public-top-bar.tsx")).toContain('<SurfaceModeMarker mode="vitrin"');
  });

  it("vitrin üst menüsü yazdırmada gizlenir", () => {
    expect(readSrc("app/globals.css")).toContain("[data-public-top-bar]");
  });
});
