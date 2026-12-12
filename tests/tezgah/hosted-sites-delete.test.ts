import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({
  row: {
    id: "hs1",
    slug: "ornek",
    userId: "u1",
  } as { id: string; slug: string; userId: string } | null,
  deletedIds: [] as string[],
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    hostedSite: {
      findFirst: async ({ where }: { where: { slug: string; userId: string } }) =>
        mocks.row && where.slug === mocks.row.slug && where.userId === mocks.row.userId
          ? { id: mocks.row.id, slug: mocks.row.slug }
          : null,
      delete: async ({ where }: { where: { id: string } }) => {
        mocks.deletedIds.push(where.id);
        if (mocks.row?.id === where.id) {
          mocks.row = null;
        }
        return { id: where.id };
      },
    },
  }),
}));

import { deleteHostedSite } from "@/lib/tezgah/hosting/delete";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

describe("hosted site delete — kalıcı silme", () => {
  beforeEach(() => {
    mocks.row = { id: "hs1", slug: "ornek", userId: "u1" };
    mocks.deletedIds = [];
  });

  it("rota oturum + sahiplik mühürlüdür", () => {
    const route = read("app/api/tezgah/dukkan/delete/route.ts");
    expect(route).toContain('export const auth = "session" as const;');
    expect(route).toContain("requireSession(request)");
    expect(route).toContain("tezgahHostingUser");
    expect(route).toContain("deleteHostedSite");
    expect(read("lib/tezgah/hosting/delete.ts")).toContain(
      "where: { slug: input.slug, userId: input.userId }",
    );
    expect(ROUTE_AUTH_MAP["/api/tezgah/dukkan/delete"]).toBe("session");
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.method === "POST" && row.path === "/api/tezgah/dukkan/delete",
      ),
    ).toBe(true);
  });

  it("panel iki adımlı silme onayı ve delete API bağını taşır", () => {
    const panel = read("components/tezgah/hosted-sites-panel.tsx");
    expect(panel).toContain("Siteyi Sil");
    expect(panel).toContain(
      "Bu site ve yayını kalıcı olarak silinecek. Devam etmek istiyor musun?",
    );
    expect(panel).toContain("Evet, Kalıcı Sil");
    expect(panel).toContain("Vazgeç");
    expect(panel).toContain("/api/tezgah/dukkan/delete");
    expect(panel).toContain("data-hosted-site-delete");
    expect(panel).toContain("data-hosted-site-delete-confirm");
    expect(panel).toContain("data-hosted-site-deleted-notice");
  });

  it("Siteyi Sil yalnız yayından kaldırılmış sitelerde görünür; onay durumu live/status ile temizlenir", () => {
    const panel = read("components/tezgah/hosted-sites-panel.tsx");
    expect(panel).toContain("{!live && !confirmDelete ? (");
    expect(panel).toContain("{!live && confirmDelete ? (");
    expect(panel).toContain("setConfirmDelete(false)");
    // Yayındayken silme butonu gösterilmez; canlı aç + yayından kaldır kalır.
    const deleteGateIdx = panel.indexOf("{!live && !confirmDelete ? (");
    const liveOpenIdx = panel.indexOf("Canlı siteyi aç");
    const unpublishIdx = panel.indexOf("Yayından Kaldır");
    expect(deleteGateIdx).toBeGreaterThan(-1);
    expect(liveOpenIdx).toBeGreaterThan(-1);
    expect(unpublishIdx).toBeGreaterThan(-1);
    expect(deleteGateIdx).toBeGreaterThan(unpublishIdx);
  });

  it("sahip satırı kalıcı siler; slug serbest kalır; başkasının sitesi 404", async () => {
    const deleted = await deleteHostedSite({ userId: "u1", slug: "ornek" });
    expect(deleted).toEqual({ ok: true, slug: "ornek", deleted: true });
    expect(mocks.deletedIds).toEqual(["hs1"]);
    expect(mocks.row).toBeNull();

    expect(await deleteHostedSite({ userId: "u1", slug: "ornek" })).toMatchObject({
      ok: false,
      status: 404,
    });

    mocks.row = { id: "hs2", slug: "ornek", userId: "u1" };
    expect(await deleteHostedSite({ userId: "u2", slug: "ornek" })).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(mocks.deletedIds).toEqual(["hs1"]);

    expect(await deleteHostedSite({ userId: "u1", slug: "ab" })).toMatchObject({
      ok: false,
      status: 404,
    });
  });
});
