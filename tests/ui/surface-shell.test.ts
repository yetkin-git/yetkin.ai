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

  it("tezgâh SurfaceShell seçer; oturumlu kariyer AppShell basar, misafir SurfaceShell kalır", () => {
    const tezgah = readSrc("app/tezgah/layout.tsx");
    expect(tezgah).toContain("SurfaceShell");
    expect(tezgah).not.toContain("<AppShell");
    expect(tezgah).toContain("LegalColophonStrip");

    const careerLayout = readSrc("app/career/layout.tsx");
    expect(careerLayout).toContain("SurfaceShell");
    expect(careerLayout).not.toContain("<AppShell");
    expect(careerLayout).toContain("LegalColophonStrip");
    expect(careerLayout).toContain("getSession");

    const careerPage = readSrc("app/career/page.tsx");
    expect(careerPage).toContain("<AppShell>");
    expect(careerPage).toContain("SignedInCareerPage");
    expect(careerPage).toContain("PublicCareerPanel");
    expect(careerPage).toContain("LegalColophonStrip");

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
