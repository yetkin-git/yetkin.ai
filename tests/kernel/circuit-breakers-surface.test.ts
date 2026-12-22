import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import {
  EIDS_PUBLIC_LISTING_LOCKED,
  FREELANCER_PUBLIC_SURFACE_LOCKED,
  FROZEN_SHELL_PAGE_ALIASES,
  FROZEN_SHELL_ROOM_IDS,
  WORKING_SHELL_NAV_ROOM_IDS,
  isFrozenShellPagePath,
  isVitrineRoomFrozen,
} from "@/lib/kernel/compliance/circuit-breakers";
import {
  FROZEN_ROOM_GONE_HEADLINE,
  renderFrozenRoomGoneHtml,
} from "@/lib/kernel/http/frozen-410-html";
import { EDGE_API_FROZEN_ROOM_ERROR } from "@/lib/kernel/security/edge-api-auth";
import { FROZEN_DISK_ROOMS, VERTICAL_ROOMS } from "@/lib/dronlar/kayit";
import { isJuniorCheckoutLocked } from "@/lib/kernel/security/junior-gate";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("üretim kilitleri ve donmuş oda yüzey mühürü", () => {
  it("EİDS, Junior ve Freelancer kamu yüzeyi kilitleri kapalı kalır", () => {
    expect(EIDS_PUBLIC_LISTING_LOCKED).toBe(true);
    expect(isJuniorCheckoutLocked()).toBe(true);
    expect(FREELANCER_PUBLIC_SURFACE_LOCKED).toBe(true);
    const src = readSrc("lib/kernel/compliance/circuit-breakers.ts");
    const gate = readSrc("lib/kernel/security/junior-gate.ts");
    expect(src).toContain("EIDS_PUBLIC_LISTING_LOCKED_ERROR");
    expect(src).not.toContain("JUNIOR_PRODUCTION_LOCKED = true");
    expect(gate).toContain("export function canEnterJunior");
    expect(src).toContain("FREELANCER_PUBLIC_SURFACE_LOCKED_ERROR");
  });

  it("kamu vitrin nav üç oda basar; freelancer sicilde durur ama menüden düşer", () => {
    expect([...WORKING_SHELL_NAV_ROOM_IDS]).toEqual(["dashboard", "career"]);
    expect(WORKING_SHELL_NAV_ROOM_IDS).toHaveLength(2);
    expect(VERTICAL_ROOMS.map((r) => r.id)).toEqual(["dashboard", "academy", "career", "freelancer"]);
  });

  it("donmuş disk odaları SSOT FROZEN_DISK_ROOMS ile hizalıdır", () => {
    expect([...FROZEN_SHELL_ROOM_IDS]).toEqual([...FROZEN_DISK_ROOMS]);
    expect(FROZEN_SHELL_ROOM_IDS).toHaveLength(6);
    expect(FROZEN_DISK_ROOMS).not.toContain("kurumsal");
  });

  it("donmuş sayfa yolları ve marka aliasları 410 yüzeyi taşır", () => {
    expect(isFrozenShellPagePath("/studio")).toBe(true);
    expect(isFrozenShellPagePath("/pazaryeri/tezgah")).toBe(true);
    expect(isFrozenShellPagePath("/yetkinilan")).toBe(true);
    expect(isFrozenShellPagePath("/dashboard")).toBe(false);
    expect(isFrozenShellPagePath("/academy")).toBe(true);
    expect(isFrozenShellPagePath("/hibe")).toBe(false);
    expect(isFrozenShellPagePath("/freelancer")).toBe(true);
    expect(isFrozenShellPagePath("/kurumsal")).toBe(false);
    expect(isFrozenShellPagePath("/kurumsal/ilanlar")).toBe(false);
    // Kurumsal canlıdır; arşiv `/kurumsal/ilan/yeni` yolu kenarda 410 üretmez.
    expect(isFrozenShellPagePath("/kurumsal/ilan/yeni")).toBe(false);
    expect(isFrozenShellPagePath("/freelancer/jobs/fj_1")).toBe(true);
    expect(isFrozenShellPagePath("/junior")).toBe(false);
    expect(isFrozenShellPagePath("/junior/ders/jr_06_mat-1")).toBe(false);
    expect(isFrozenShellPagePath("/junior/ebeveyn")).toBe(true);
    expect([...FROZEN_SHELL_PAGE_ALIASES]).toEqual(["/yetkinx", "/corporate", "/market", "/ogren"]);
    expect(isFrozenShellPagePath("/ogren")).toBe(true);
  });

  it("vitrin donu: çalışan olmayan oda + junior + kilitli freelancer kamu yüzeyi", () => {
    expect(isVitrineRoomFrozen("studio")).toBe(true);
    expect(isVitrineRoomFrozen("junior")).toBe(false);
    expect(isVitrineRoomFrozen("academy")).toBe(true);
    expect(isVitrineRoomFrozen("freelancer")).toBe(true);
  });

  it("kenar HTML/JSON 410 vatandaş dili SEN aksı ve Quiet Luxury dürüstlüğüyle hizalıdır", () => {
    expect(EDGE_API_FROZEN_ROOM_ERROR).toBe("Bu oda üretimde kapalı.");
    expect(FROZEN_ROOM_GONE_HEADLINE).toBe(EDGE_API_FROZEN_ROOM_ERROR);
    expect(PUBLIC_SEN.gone.headline).toBe("Bu sayfa şu an kullanılmıyor.");
    expect(PUBLIC_SEN.gone.description).toBe(
      "Bu bölüm şu an kapalı. E-Ticaret, YetkinHibe veya Kariyer’den devam edebilirsin.",
    );
    const html = renderFrozenRoomGoneHtml("/studio");
    expect(html).toContain(PUBLIC_SEN.gone.eyebrow);
    expect(html).toContain(PUBLIC_SEN.gone.headline);
    expect(html).toContain(PUBLIC_SEN.gone.description);
    expect(html).not.toContain("HTTP 410");
    expect(html).not.toContain("üretimde kapalı");
    expect(html).not.toContain("donmuş backlog");
    expect(html).toContain(`>${PUBLIC_SEN.gone.homeCta}<`);
    expect(html).toContain(`>${PUBLIC_SEN.gone.academyCta}<`);
    expect(readSrc("lib/kernel/http/frozen-410-html.ts")).toContain("PUBLIC_SEN.gone");
    expect(readSrc("lib/kernel/http/frozen-gone-route.ts")).toContain("EDGE_API_FROZEN_ROOM_ERROR");
  });
});
