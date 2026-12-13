import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  TEZGAH_FAIL_MESSAGE,
  TEZGAH_GUEST_QUOTA_MESSAGE,
  TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
} from "@/lib/tezgah/catalog";
import { DUKKAN_FILENAME, DUKKAN_ZIP_FILENAME } from "@/lib/tezgah/dukkan/copy";
import { generateDukkanPage } from "@/lib/tezgah/dukkan/engine";
import { buildDukkanPack, renderDukkanHtml } from "@/lib/tezgah/dukkan/render";
import {
  describeDukkanPackagesIssue,
  dukkanGenerateRequestSchema,
  formatDukkanGenerateError,
  normalizeDukkanWhatsapp,
  parseDukkanServices,
  readDukkanDraft,
  type DukkanGenerateRequest,
} from "@/lib/tezgah/dukkan/schema";
import { resetTezgahEntitlementReadersForTests, setTezgahEntitlementReadersForTests } from "@/lib/tezgah/paid-lane";
import { peekTezgahQuota, resetTezgahQuotaForTests } from "@/lib/tezgah/quota";
import { isMarkedTemplatePreview } from "@/lib/tezgah/template-preview";

const NOW = new Date("2026-11-14T12:00:00+03:00");

const REQUEST: DukkanGenerateRequest = {
  businessName: "Karaoğlu Fırın",
  sector: "restoran",
  level: "basit",
  place: "Kadıköy",
  whatsapp: "5321112233",
  services: "Taze ekmek\nPoğaça\nSimit",
  tone: "dogal",
  packages: "",
  hours: "",
  faq: "",
  reviews: "",
};

const DOWNLOAD: DukkanGenerateRequest = { ...REQUEST, delivery: "download" };

describe("web site oluşturucu motoru — ticari kapı", () => {
  beforeEach(() => {
    resetTezgahQuotaForTests();
  });
  afterEach(() => {
    resetTezgahEntitlementReadersForTests();
  });

  it("üç numara biçimini 90… yapar; sabit hat ve eksik hizmeti reddeder", () => {
    expect(normalizeDukkanWhatsapp("0532 111 22 33")).toBe("905321112233");
    expect(normalizeDukkanWhatsapp("5321112233")).toBe("905321112233");
    expect(normalizeDukkanWhatsapp("+90 532 111 22 33")).toBe("905321112233");
    expect(normalizeDukkanWhatsapp("0212 111 22 33")).toBeNull();
    expect(parseDukkanServices("Ekmek\n\nPoğaça\nSimit")).toEqual(["Ekmek", "Poğaça", "Simit"]);
    expect(parseDukkanServices("Ekmek\nPoğaça")).toBeNull();
  });

  it("eski istemcinin `pro` seviyesi `kurumsal` olur; delivery varsayılanı önizlemedir", () => {
    const legacy = dukkanGenerateRequestSchema.safeParse({ ...REQUEST, level: "pro", delivery: undefined });
    expect(legacy.success).toBe(true);
    if (legacy.success) {
      expect(legacy.data.level).toBe("kurumsal");
      expect(legacy.data.delivery).toBe("preview");
    }
    expect(dukkanGenerateRequestSchema.safeParse({ ...REQUEST, delivery: "zip" }).success).toBe(false);
  });

  it("Basit önizleme ücretsizdir: hak düşmez, temiz HTML/ZIP verilmez, önizleme filigranlıdır", async () => {
    const actorId = "guest:dukkan-preview";
    for (let index = 0; index < 5; index += 1) {
      const page = await generateDukkanPage(
        { actorId, guest: true, request: REQUEST },
        { now: () => NOW },
      );
      expect(page.ok).toBe(true);
      if (!page.ok) {
        return;
      }
      expect(page.delivery).toBe("preview");
      expect(page.lane).toBe("preview");
      expect(page.html).toBeNull();
      expect(page.zipBase64).toBeNull();
      expect(page.guide).toBeNull();
      expect(page.seals.every((seal) => seal.passed)).toBe(true);
      expect(page.filename).toBe(DUKKAN_FILENAME);
      expect(page.zipFilename).toBe(DUKKAN_ZIP_FILENAME);
      expect(isMarkedTemplatePreview(page.previewHtml)).toBe(true);
      expect(page.previewHtml).toContain("https://wa.me/905321112233");
      expect(page.previewHtml).not.toMatch(/100\s*\/\s*100/);
      // Sahte "1/1" sayacı yok: gerçek ortak havuz okunur (misafir günlük 3).
      expect(page.remaining).toBe(3);
    }
    expect(await peekTezgahQuota(actorId, true, NOW, "lite")).toMatchObject({ remaining: 3, used: 0 });
  });

  it("Basit indirme sunucuda hak düşer; hak bitince tam çıktı verilmez", async () => {
    const actorId = "guest:dukkan-download";
    for (let index = 0; index < 3; index += 1) {
      const page = await generateDukkanPage(
        { actorId, guest: true, request: DOWNLOAD },
        { now: () => NOW },
      );
      expect(page.ok).toBe(true);
      if (!page.ok) {
        return;
      }
      expect(page.delivery).toBe("full");
      expect(page.lane).toBe("free");
      expect(page.html).toContain("https://wa.me/905321112233");
      expect(page.zipBase64?.length ?? 0).toBeGreaterThan(20);
      expect(page.guide).toContain("Yayınlama Rehberi");
      expect(isMarkedTemplatePreview(page.html ?? "")).toBe(false);
      expect(page.remaining).toBe(2 - index);
    }
    const blocked = await generateDukkanPage(
      { actorId, guest: true, request: DOWNLOAD },
      { now: () => NOW },
    );
    expect(blocked).toMatchObject({
      ok: false,
      status: 429,
      error: TEZGAH_GUEST_QUOTA_MESSAGE,
      remaining: 0,
    });
    if (!blocked.ok) {
      expect((blocked as Record<string, unknown>).html).toBeUndefined();
    }
    // Hak bitse de ücretsiz önizleme sürer.
    const preview = await generateDukkanPage(
      { actorId, guest: true, request: REQUEST },
      { now: () => NOW },
    );
    expect(preview).toMatchObject({ ok: true, delivery: "preview" });
  });

  it("Basit indirme aynı Idempotency-Key ile iki kez sayılmaz", async () => {
    const actorId = "user-dukkan-idem";
    const key = "11111111-1111-4111-8111-111111111111";
    const first = await generateDukkanPage(
      { actorId, guest: false, request: DOWNLOAD, commandKey: key },
      { now: () => NOW },
    );
    const replay = await generateDukkanPage(
      { actorId, guest: false, request: DOWNLOAD, commandKey: key },
      { now: () => NOW },
    );
    expect(first.ok && replay.ok).toBe(true);
    expect(await peekTezgahQuota(actorId, false, NOW, "lite")).toMatchObject({ used: 1 });
  });

  it("Standart ve Kurumsal: filigranlı önizleme ücretsizdir; indirme satın alma ister", async () => {
    for (const level of ["standart", "kurumsal"] as const) {
      const preview = await generateDukkanPage(
        { actorId: "guest:dukkan-paid", guest: true, request: { ...REQUEST, level, delivery: "preview" } },
        { now: () => NOW },
      );
      expect(preview.ok, level).toBe(true);
      if (preview.ok) {
        expect(preview.delivery).toBe("preview");
        expect(preview.html).toBeNull();
        expect(preview.zipBase64).toBeNull();
        expect(isMarkedTemplatePreview(preview.previewHtml)).toBe(true);
      }
      const download = await generateDukkanPage(
        { actorId: "guest:dukkan-paid", guest: true, request: { ...REQUEST, level, delivery: "download" } },
        { now: () => NOW },
      );
      expect(download).toMatchObject({
        ok: false,
        status: 402,
        error: TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
      });
    }
    expect(await peekTezgahQuota("guest:dukkan-paid", true, NOW, "lite")).toMatchObject({ used: 0 });
  });

  it("Standart ve Kurumsal: ücretsiz üye hakkı indirme kapısını açmaz ve ücretsiz havuzdan düşmez", async () => {
    const actorId = "user-dukkan-free-member";
    for (const level of ["standart", "kurumsal"] as const) {
      const result = await generateDukkanPage(
        {
          actorId,
          guest: false,
          request: { ...REQUEST, level, delivery: "download" },
          commandKey: "22222222-2222-4222-8222-222222222222",
        },
        { now: () => NOW },
      );
      expect(result).toMatchObject({ ok: false, status: 402, error: TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE });
    }
    expect(await peekTezgahQuota(actorId, false, NOW, "lite")).toMatchObject({ used: 0, remaining: 30 });
  });

  it("Standart ve Kurumsal: Pro penceresi doğrulanınca tam teslimat verir ve Pro satırından düşer", async () => {
    const actorId = "user-dukkan-pro";
    setTezgahEntitlementReadersForTests({ proActive: async () => true });
    for (const level of ["standart", "kurumsal"] as const) {
      const result = await generateDukkanPage(
        { actorId, guest: false, request: { ...REQUEST, level, delivery: "download" } },
        { now: () => NOW },
      );
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      expect(result.delivery).toBe("full");
      expect(result.lane).toBe("pro");
      expect(result.level).toBe(level);
      expect(result.html).toBeTruthy();
      expect(result.zipBase64).toBeTruthy();
    }
    // Pro satırı iki hak yedi; ücretsiz ay satırı dokunulmaz.
    const peek = await peekTezgahQuota(actorId, false, NOW, "lite");
    expect(peek.lane).toBe("pro");
    expect(peek.used).toBe(2);
    resetTezgahEntitlementReadersForTests();
    expect(await peekTezgahQuota(actorId, false, NOW, "lite")).toMatchObject({ lane: "free", used: 0 });
  });

  it("Standart: kredi hattı Idempotency-Key ister; anahtarsız istek reddedilir", async () => {
    const actorId = "user-dukkan-credit";
    setTezgahEntitlementReadersForTests({
      credits: async () => ({ remaining: 5, unitMinor: 1_000 }),
      catalogAmount: async () => 10_000,
    });
    const result = await generateDukkanPage(
      { actorId, guest: false, request: { ...REQUEST, level: "standart", delivery: "download" } },
      { now: () => NOW },
    );
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(await peekTezgahQuota(actorId, false, NOW, "lite")).toMatchObject({ used: 0 });
  });

  it("bozuk mühür üretimi reddeder; hak düşmez", async () => {
    const fresh = "guest:dukkan-refund";
    const broken = await generateDukkanPage(
      { actorId: fresh, guest: true, request: DOWNLOAD },
      {
        now: () => NOW,
        renderPack: () => ({
          html: "<html><title>yok</title></html>",
          guide: "",
          zip: new Uint8Array([1]),
          zipFilename: DUKKAN_ZIP_FILENAME,
        }),
      },
    );
    expect(broken).toMatchObject({ ok: false, status: 503, error: TEZGAH_FAIL_MESSAGE, remaining: 3 });

    const built = readDukkanDraft(REQUEST);
    expect(built).not.toBeNull();
    if (!built) {
      return;
    }
    const clean = renderDukkanHtml(built);
    const poisoned = await generateDukkanPage(
      { actorId: fresh, guest: true, request: DOWNLOAD },
      {
        now: () => NOW,
        renderPack: () => ({
          html: `${clean}<script>alert(1)</script>`,
          guide: "",
          zip: new Uint8Array([1]),
          zipFilename: DUKKAN_ZIP_FILENAME,
        }),
      },
    );
    expect(poisoned).toMatchObject({ ok: false, status: 503, error: TEZGAH_FAIL_MESSAGE, remaining: 3 });

    const oversized = await generateDukkanPage(
      { actorId: fresh, guest: true, request: DOWNLOAD },
      {
        now: () => NOW,
        renderPack: () => ({
          html: `${clean}<!--${"x".repeat(520 * 1024)}-->`,
          guide: "",
          zip: new Uint8Array([1]),
          zipFilename: DUKKAN_ZIP_FILENAME,
        }),
      },
    );
    expect(oversized).toMatchObject({ ok: false, status: 503, remaining: 3 });

    const thrown = await generateDukkanPage(
      { actorId: fresh, guest: true, request: DOWNLOAD },
      {
        now: () => NOW,
        renderPack: () => {
          throw new Error("basım");
        },
      },
    );
    expect(thrown).toMatchObject({ ok: false, status: 503, remaining: 3 });

    const invalid = await generateDukkanPage(
      { actorId: fresh, guest: true, request: { ...DOWNLOAD, whatsapp: "0212 000 00 00" } },
      { now: () => NOW },
    );
    expect(invalid).toMatchObject({ ok: false, status: 400, remaining: 3 });

    const pipe = await generateDukkanPage(
      {
        actorId: fresh,
        guest: true,
        request: { ...REQUEST, level: "standart", packages: "Teklif al\nİkinci satır | eksik" },
      },
      { now: () => NOW },
    );
    expect(pipe).toMatchObject({ ok: false, status: 400 });
    if (!pipe.ok) {
      expect(pipe.error).toContain("Satır 1");
      expect(pipe.error).toContain("3 bölüm");
    }
    expect(describeDukkanPackagesIssue("Teklif al")).toContain("Satır 1");
    const parsedPipe = dukkanGenerateRequestSchema.safeParse({
      ...REQUEST,
      level: "standart",
      packages: "Ad | Kapsam",
    });
    expect(parsedPipe.success).toBe(false);
    if (!parsedPipe.success) {
      expect(formatDukkanGenerateError(parsedPipe.error)).toContain("Satır 1");
    }
    expect(await peekTezgahQuota(fresh, true, NOW, "lite")).toMatchObject({ used: 0 });

    const again = await generateDukkanPage(
      { actorId: fresh, guest: true, request: DOWNLOAD },
      { now: () => NOW },
    );
    expect(again.ok).toBe(true);
    if (again.ok) {
      expect(again.remaining).toBe(2);
      expect(buildDukkanPack(built).zip.length).toBeGreaterThan(100);
    }
  });
});
