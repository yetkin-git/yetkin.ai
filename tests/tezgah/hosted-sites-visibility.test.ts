import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({
  row: {
    id: "hs1",
    slug: "ornek",
    userId: "u1",
    status: "active",
    publishedHtml: "<html><body>ok</body></html>" as string | null,
    subscriptionEndsAt: new Date("2026-12-20T10:00:00.000Z") as Date | null,
  },
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    hostedSite: {
      findFirst: async ({ where }: { where: { slug: string; userId: string } }) =>
        where.slug === mocks.row.slug && where.userId === mocks.row.userId
          ? {
              id: mocks.row.id,
              slug: mocks.row.slug,
              status: mocks.row.status,
              publishedHtml: mocks.row.publishedHtml,
              subscriptionEndsAt: mocks.row.subscriptionEndsAt,
            }
          : null,
      update: async ({ data }: { data: { status: string } }) => {
        mocks.row.status = data.status;
        return {
          slug: mocks.row.slug,
          status: mocks.row.status,
          publishedHtml: mocks.row.publishedHtml,
          subscriptionEndsAt: mocks.row.subscriptionEndsAt,
        };
      },
    },
  }),
}));

import { isHostedSiteLive } from "@/lib/tezgah/hosting/site-gate";
import { setHostedSiteVisibility } from "@/lib/tezgah/hosting/visibility";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const NOW = new Date("2026-12-12T10:00:00.000Z");
const FUTURE = new Date("2026-12-20T10:00:00.000Z");
const PAST = new Date("2026-12-01T10:00:00.000Z");

describe("hosted site visibility — Yayından Kaldır / Tekrar Yayına Al", () => {
  beforeEach(() => {
    mocks.row.status = "active";
    mocks.row.publishedHtml = "<html><body>ok</body></html>";
    mocks.row.subscriptionEndsAt = FUTURE;
  });

  it("rota oturum + sahiplik mühürlüdür", () => {
    const route = read("app/api/tezgah/dukkan/visibility/route.ts");
    expect(route).toContain('export const auth = "session" as const;');
    expect(route).toContain("requireSession(request)");
    expect(route).toContain("setHostedSiteVisibility");
    expect(read("lib/tezgah/hosting/visibility.ts")).toContain(
      "where: { slug: input.slug, userId: input.userId }",
    );
  });

  it("panel canlı aç + yayından kaldır / tekrar yayına al aksiyonlarını taşır", () => {
    const panel = read("components/tezgah/hosted-sites-panel.tsx");
    expect(panel).toContain("Canlı siteyi aç");
    expect(panel).toContain("Yayından Kaldır");
    expect(panel).toContain("Tekrar Yayına Al");
    expect(panel).toContain("Yayında Değil");
    expect(panel).toContain("/api/tezgah/dukkan/visibility");
    expect(panel).toContain("data-hosted-visibility-toggle");
    expect(panel).toContain("Site kotası");
    // Silme yalnız pasif (Yayında Değil) kartta; yayındayken yalnız aç + kaldır.
    expect(panel).toContain("{!live && !confirmDelete ? (");
    expect(panel).toContain("Siteyi Sil");
  });

  it("active→draft yayını kapatır; draft→active abonelik varken açar", async () => {
    const unpublish = await setHostedSiteVisibility(
      { userId: "u1", slug: "ornek", published: false },
      NOW,
    );
    expect(unpublish).toEqual({
      ok: true,
      slug: "ornek",
      status: "draft",
      live: false,
      published: false,
    });
    expect(isHostedSiteLive(mocks.row, NOW)).toBe(false);

    const republish = await setHostedSiteVisibility(
      { userId: "u1", slug: "ornek", published: true },
      NOW,
    );
    expect(republish).toEqual({
      ok: true,
      slug: "ornek",
      status: "active",
      live: true,
      published: true,
    });
    expect(isHostedSiteLive(mocks.row, NOW)).toBe(true);

    expect(
      await setHostedSiteVisibility({ userId: "u2", slug: "ornek", published: false }, NOW),
    ).toMatchObject({ ok: false, status: 404 });

    mocks.row.subscriptionEndsAt = PAST;
    mocks.row.status = "draft";
    expect(
      await setHostedSiteVisibility({ userId: "u1", slug: "ornek", published: true }, NOW),
    ).toMatchObject({ ok: false, status: 403 });

    mocks.row.status = "suspended";
    mocks.row.subscriptionEndsAt = FUTURE;
    expect(
      await setHostedSiteVisibility({ userId: "u1", slug: "ornek", published: false }, NOW),
    ).toMatchObject({ ok: false, status: 403 });
  });
});

describe("hosted site publish — mükerrer / kota", () => {
  it("kota ve aynı kaynak mesajları publish katmanında sabittir", () => {
    const publish = read("lib/tezgah/hosting/publish.ts");
    expect(publish).toContain("HOSTED_SITE_MAX_PER_USER");
    expect(publish).toContain("Site kotası doldu");
    expect(publish).toContain("Bu işletme için zaten bir site var");
    expect(publish).toContain("updatedExisting");
    expect(publish).toContain("existingSlug");
  });
});
