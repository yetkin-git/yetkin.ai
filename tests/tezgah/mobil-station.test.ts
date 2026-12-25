import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";
import { findPublishedHopId } from "@/lib/kernel/http/api-route-census";
import { isLlmMutationPath } from "@/lib/kernel/security/http-rate-limit";
import { TEZGAH_TOOLS, tezgahPoolForTool, tezgahToolHref } from "@/lib/tezgah/catalog";
import { TEZGAH_DESK_GROUPS } from "@/lib/tezgah/desk-groups";
import { inspectHostedHtml } from "@/lib/tezgah/hosting/html-guard";
import { TEZGAH_EXAMPLES } from "@/lib/tezgah/examples";
import { generateMobilPage } from "@/lib/tezgah/mobil/engine";
import {
  MOBIL_FILENAME,
  MOBIL_GUIDE_FILENAME,
  MOBIL_ICON_192,
  MOBIL_ICON_512,
  MOBIL_MANIFEST_FILENAME,
  MOBIL_STRUCTURAL_SEALS,
  MOBIL_SW_FILENAME,
  MOBIL_TOOL_LABEL,
  MOBIL_ZIP_FILENAME,
} from "@/lib/tezgah/mobil/copy";
import { mobilWebsiteHandoffHref } from "@/lib/tezgah/mobil/bridges";
import { buildMobilIconPng } from "@/lib/tezgah/mobil/icon";
import {
  buildMobilManifest,
  buildMobilPack,
  inspectMobilDelivery,
  inspectMobilManifest,
  mobilShortName,
  renderMobilHtml,
} from "@/lib/tezgah/mobil/render";
import {
  mobilGenerateRequestSchema,
  readMobilDraft,
  type MobilGenerateRequest,
} from "@/lib/tezgah/mobil/schema";
import { crc32, readStoreZipEntries } from "@/lib/tezgah/pro/zip";
import { peekTezgahQuota, resetTezgahQuotaForTests } from "@/lib/tezgah/quota";
import { isMarkedTemplatePreview } from "@/lib/tezgah/template-preview";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const BASE: MobilGenerateRequest = {
  businessName: "Karaoğlu Fırın",
  sector: "restoran",
  place: "Kadıköy, İstanbul",
  whatsapp: "0532 111 22 33",
  services: "Taze ekmek\nPoğaça\nSimit",
  hours: "Hafta içi 08:00–20:00",
  tone: "sicak",
};

function draft(overrides: Partial<MobilGenerateRequest> = {}) {
  const read = readMobilDraft({ ...BASE, ...overrides });
  if (!read) {
    throw new Error("örnek mobil vitrin okunamadı");
  }
  return read;
}

describe("8. istasyon — Mobil Vitrin (PWA) Oluşturucu", () => {
  it("katalog, masa grubu, vitrin adresi ve kota havuzu kilitlidir", () => {
    expect(MOBIL_TOOL_LABEL).toBe("Mobil Vitrin (PWA) Oluşturucu");
    const tool = TEZGAH_TOOLS.find((item) => item.id === "mobil");
    expect(tool?.label).toBe("Mobil Vitrin (PWA) Oluşturucu");
    expect(tool?.fileStem).toBe("mobil-vitrin");
    expect(tool?.cta).toBeNull();
    expect(tool?.fields.map((field) => field.name)).toEqual([
      "businessName",
      "sector",
      "place",
      "whatsapp",
      "services",
      "hours",
      "tone",
    ]);
    expect(tool?.blurb).toContain("alt navigasyon");
    expect(tool?.blurb).toContain("WhatsApp");
    expect(tool?.blurb).toContain("ana ekrana eklenebilir");
    expect(tool?.blurb).toContain("manifest.json");
    expect(tezgahToolHref("mobil")).toBe("/tezgah?tool=mobil");
    expect(tezgahPoolForTool("mobil")).toBe("free_template");
    expect(TEZGAH_DESK_GROUPS.flatMap((group) => group.tools)).toContain("mobil");
    expect(TEZGAH_EXAMPLES.mobil.whatsapp).toBe("05320000000");
    expect(mobilGenerateRequestSchema.safeParse({ ...BASE, ...TEZGAH_EXAMPLES.mobil }).success).toBe(true);
  });

  it("rota public web-only'dir; v1 hop ve cüzdan yazımı yoktur", () => {
    expect(ROUTE_AUTH_MAP["/api/tezgah/mobil/generate"]).toBe("public");
    expect(
      WEB_ONLY_WRITE_ROUTES.some((row) => row.method === "POST" && row.path === "/api/tezgah/mobil/generate"),
    ).toBe(true);
    expect(findPublishedHopId("POST", "/api/tezgah/mobil/generate")).toBeNull();
    expect(isLlmMutationPath("/api/tezgah/mobil/generate")).toBe(true);
    const route = readSrc("app/api/tezgah/mobil/generate/route.ts");
    expect(route).toContain("recordSignedTezgahOutput");
    expect(route).toContain('toolKey: "mobil"');
    expect(route).toContain("manifest");
    expect(route).toContain("zipBase64");
    const engine = readSrc("lib/tezgah/mobil/engine.ts");
    for (const forbidden of ["invokeLlm", "getPrisma", "amountMinor", "consumeTezgahQuota", "refundTezgahQuota"]) {
      expect(engine).not.toContain(forbidden);
    }
  });

  it("alt çubuk, tek tıkla WhatsApp/arama ve manifest bağı sayfada durur; betik yoktur", () => {
    const html = renderMobilHtml(draft());
    expect(html).toContain('<nav class="tabbar"');
    const tabbar = /<nav class="tabbar"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
    expect((tabbar.match(/<a\b/g) ?? []).length).toBe(5);
    expect(html).toContain("https://wa.me/905321112233");
    expect(html).toContain("tel:+905321112233");
    expect(html).toContain('action="https://api.whatsapp.com/send"');
    expect(inspectHostedHtml(html).ok).toBe(true);
    expect(html).toContain('<link rel="manifest" href="manifest.json">');
    expect(html).toContain('<meta name="theme-color" content="#c45c26">');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(html).toContain('<link rel="apple-touch-icon" href="icons/icon-192.png">');
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain("Yol tarifi");
    expect(html).not.toMatch(/<script|javascript\s*:|<img\b/i);
    expect(html).not.toMatch(/100\s*\/\s*100|Lighthouse/);
  });

  it("manifest standalone, kısa ad ve 192/512 PNG simgesi taşır", () => {
    const manifest = JSON.parse(buildMobilManifest(draft())) as {
      name: string;
      short_name: string;
      display: string;
      start_url: string;
      theme_color: string;
      background_color: string;
      icons: { src: string; sizes: string; type: string; purpose: string }[];
    };
    expect(manifest.name).toBe("Karaoğlu Fırın");
    expect(manifest.short_name).toBe("Karaoğlu");
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("./index.html");
    expect(manifest.theme_color).toBe("#c45c26");
    expect(manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`)).toEqual([
      "192x192:any",
      "512x512:any",
      "192x192:maskable",
      "512x512:maskable",
    ]);
    expect(manifest.icons.every((icon) => icon.type === "image/png")).toBe(true);
    expect(manifest.icons.map((icon) => icon.src)).toContain(MOBIL_ICON_192);
    expect(manifest.icons.map((icon) => icon.src)).toContain(MOBIL_ICON_512);
    expect(inspectMobilManifest(buildMobilManifest(draft()))).toBe(true);
    expect(inspectMobilManifest("{}")).toBe(false);
    expect(inspectMobilManifest("bozuk")).toBe(false);
    expect(mobilShortName("Karaoğlu Fırın ve Pastanesi")).toBe("Karaoğlu");
    expect(mobilShortName("Fırın")).toBe("Fırın");
    expect(mobilShortName("Süpercalifragilistik")).toBe("Süpercalifra");
    expect(mobilShortName("<b>A</b>")).toBe("b A b");
    expect(mobilShortName("!!!")).toBe("Vitrin");
  });

  it("simge geçerli bir PNG'dir ve her çağrıda aynı baytı verir", () => {
    const png = buildMobilIconPng(192, "#c45c26", "#fffaf6");
    expect([...png.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(view.getUint32(16)).toBe(192);
    expect(view.getUint32(20)).toBe(192);
    // IHDR CRC doğrulanır.
    expect(view.getUint32(29)).toBe(crc32(png.slice(12, 29)));
    expect(new TextDecoder().decode(png.slice(png.length - 8, png.length - 4))).toBe("IEND");
    expect(buildMobilIconPng(192, "#c45c26", "#fffaf6")).toEqual(png);
    expect(buildMobilIconPng(512, "#c45c26", "#fffaf6").length).toBeLessThan(60_000);
    expect(() => buildMobilIconPng(8, "#c45c26", "#fffaf6")).toThrow();
    expect(() => buildMobilIconPng(192, "kırmızı", "#fffaf6")).toThrow();
  });

  it("zip paketi html, manifest, simgeler, sw.js ve rehberi taşır", () => {
    const pack = buildMobilPack(draft());
    expect(pack.zipFilename).toBe(MOBIL_ZIP_FILENAME);
    expect(MOBIL_ZIP_FILENAME).toBe("mobil-vitrin.zip");
    expect(MOBIL_FILENAME).toBe("mobil-vitrin.html");
    const entries = readStoreZipEntries(pack.zip);
    expect(entries.map((entry) => entry.name)).toEqual([
      "index.html",
      MOBIL_MANIFEST_FILENAME,
      MOBIL_ICON_192,
      MOBIL_ICON_512,
      MOBIL_SW_FILENAME,
      MOBIL_GUIDE_FILENAME,
    ]);
    const png = entries.find((entry) => entry.name === MOBIL_ICON_512)?.data;
    expect(png?.[1]).toBe(0x50);
    const guide = new TextDecoder().decode(entries.find((entry) => entry.name === MOBIL_GUIDE_FILENAME)?.data);
    expect(guide).toContain("https");
    expect(guide).toContain("Ana Ekrana Ekle");
    expect(guide).toContain("serviceWorker");
    const sw = new TextDecoder().decode(entries.find((entry) => entry.name === MOBIL_SW_FILENAME)?.data);
    expect(sw).toContain("caches.open");
    // Sayfa betik taşımaz; kayıt satırı yalnız rehberdedir.
    expect(pack.html).not.toContain("serviceWorker");
  });

  it("enjekte edilmiş girdi kaçışlanır; mühürler geçer", () => {
    const html = renderMobilHtml(
      draft({
        businessName: `"><script>alert(1)</script>`,
        place: "javascript:alert(1)",
        services: ['" onmouseover="alert(1)', "<img src=x onerror=alert(1)>", "javascript:alert(1)"].join("\n"),
        hours: `"><img src=x onerror=alert(1)>`,
      }),
    );
    const pack = buildMobilPack(
      draft({ businessName: `"><script>alert(1)</script>`, place: "javascript:alert(1)" }),
    );
    expect(inspectMobilDelivery(html, buildMobilManifest(draft())).ok).toBe(true);
    expect(inspectMobilDelivery(pack.html, pack.manifest).ok).toBe(true);
    expect(html).not.toMatch(/<script|javascript\s*:|<img\b/i);
    expect(html).not.toMatch(/<[^>]*\son[a-z0-9]+\s*=/i);
    expect(html).toContain("&lt;script&gt;");
  });

  it("motor yedi mührü doğrular; bozuk sayfa, manifest ve betik reddedilir; kota düşmez", async () => {
    expect(MOBIL_STRUCTURAL_SEALS.map((seal) => seal.label)).toEqual([
      "Mobil Uyumlu (Viewport)",
      "Sıfır Script / XSS Korumalı",
      "WhatsApp & Telefon Aksiyonları",
      "Alt Navigasyon Çubuğu",
      "manifest.json & Ana Ekrana Ekle",
      "Semantik Başlık Yapısı",
    ]);
    resetTezgahQuotaForTests();
    const ok = await generateMobilPage({
      actorId: "guest:mobil-engine",
      guest: true,
      request: mobilGenerateRequestSchema.parse({ ...BASE, delivery: "download" }),
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) {
      return;
    }
    expect(ok.delivery).toBe("full");
    expect(ok.seals).toHaveLength(6);
    expect(ok.seals.every((seal) => seal.passed)).toBe(true);
    expect(ok.filename).toBe(MOBIL_FILENAME);
    expect(ok.zipFilename).toBe(MOBIL_ZIP_FILENAME);
    expect(ok.zipBase64?.length ?? 0).toBeGreaterThan(100);
    expect(ok.manifest).toContain('"display"');
    // İndirme ortak havuzdan bir hak yedi (misafir günlük 3); sahte 1/1 sayaç yoktur.
    expect(ok.remaining).toBe(2);
    expect(ok.limit).toBe(3);
    expect("score" in ok).toBe(false);

    const good = buildMobilPack(draft());
    const withoutTabbar = good.html.replace(/<nav class="tabbar"[\s\S]*?<\/nav>/, "");
    const withoutManifest = good.html.replace('<link rel="manifest" href="manifest.json">', "");
    expect(inspectMobilDelivery(withoutTabbar, good.manifest).ok).toBe(false);
    expect(inspectMobilDelivery(withoutManifest, good.manifest).ok).toBe(false);
    expect(inspectMobilDelivery(good.html, "{}").ok).toBe(false);
    expect(inspectMobilDelivery(`${good.html}<script>alert(1)</script>`, good.manifest).ok).toBe(false);
    expect(inspectMobilDelivery(`${good.html}<!--${"x".repeat(520 * 1024)}-->`, good.manifest).ok).toBe(false);

    const download = mobilGenerateRequestSchema.parse({ ...BASE, delivery: "download" });
    const poisoned = await generateMobilPage(
      { actorId: "guest:mobil-poison", guest: true, request: download },
      { renderPack: () => ({ ...good, html: `${good.html}<script>alert(1)</script>` }) },
    );
    expect(poisoned).toMatchObject({ ok: false, status: 503, remaining: 3 });
    const thrown = await generateMobilPage(
      { actorId: "guest:mobil-throw", guest: true, request: download },
      {
        renderPack: () => {
          throw new Error("basım");
        },
      },
    );
    expect(thrown).toMatchObject({ ok: false, status: 503, remaining: 3 });
    const invalid = await generateMobilPage({
      actorId: "guest:mobil-invalid",
      guest: true,
      request: { ...download, whatsapp: "0212 000 00 00" },
    });
    expect(invalid).toMatchObject({ ok: false, status: 400, remaining: 3 });
    expect(await peekTezgahQuota("guest:mobil-poison", true, new Date(), "lite")).toMatchObject({ used: 0 });
    expect(mobilGenerateRequestSchema.safeParse({ ...BASE, level: "pro" }).success).toBe(false);
  });

  it("kapı: önizleme ücretsiz ve filigranlı; indirme hak düşer; hak bitince tam paket verilmez", async () => {
    resetTezgahQuotaForTests();
    const actorId = "guest:mobil-gate";
    const now = new Date("2026-11-14T12:00:00+03:00");
    const preview = await generateMobilPage(
      { actorId, guest: true, request: mobilGenerateRequestSchema.parse(BASE) },
      { now: () => now },
    );
    expect(preview.ok).toBe(true);
    if (!preview.ok) {
      return;
    }
    expect(preview.delivery).toBe("preview");
    expect(preview.lane).toBe("preview");
    expect(preview.html).toBeNull();
    expect(preview.manifest).toBeNull();
    expect(preview.zipBase64).toBeNull();
    expect(isMarkedTemplatePreview(preview.previewHtml)).toBe(true);
    expect(preview.previewHtml).toContain('<nav class="tabbar"');
    expect(await peekTezgahQuota(actorId, true, now, "lite")).toMatchObject({ used: 0, remaining: 3 });

    const download = mobilGenerateRequestSchema.parse({ ...BASE, delivery: "download" });
    for (let index = 0; index < 3; index += 1) {
      const full = await generateMobilPage({ actorId, guest: true, request: download }, { now: () => now });
      expect(full).toMatchObject({ ok: true, delivery: "full", remaining: 2 - index });
      if (full.ok) {
        expect(isMarkedTemplatePreview(full.html ?? "")).toBe(false);
      }
    }
    const blocked = await generateMobilPage({ actorId, guest: true, request: download }, { now: () => now });
    expect(blocked).toMatchObject({ ok: false, status: 429, remaining: 0 });
    // Hak bitse de önizleme ücretsiz sürer.
    expect(
      await generateMobilPage(
        { actorId, guest: true, request: mobilGenerateRequestSchema.parse(BASE) },
        { now: () => now },
      ),
    ).toMatchObject({ ok: true, delivery: "preview" });
  });

  it("workbench ve önizleme: telefon çerçevesi, manifest önizlemesi, ZIP ve köprüler", () => {
    const workbench = readSrc("components/tezgah/workbench.tsx");
    expect(workbench).toContain("/api/tezgah/mobil/generate");
    expect(workbench).toContain("Mobil Vitrini Üret");
    expect(workbench).toContain("MobilPreview");
    expect(workbench).toContain("isMobilPayload");
    const preview = readSrc("components/tezgah/mobil-preview.tsx");
    expect(preview).toContain("data-mobil-preview");
    expect(preview).toContain("data-mobil-phone");
    expect(preview).toContain("data-mobil-manifest");
    expect(preview).toContain("data-mobil-zip");
    expect(preview).toContain("allow-popups allow-popups-to-escape-sandbox allow-forms");
    expect(preview).not.toContain("allow-scripts");
    expect(preview).toContain("srcDoc");
    expect(preview).toContain("MOBIL_MANIFEST_FILENAME");
    expect(preview).toContain("data-mobil-website-handoff");
    expect(preview).toContain("Sitelerime Ekle ve Yayına Hazırla");
    expect(preview).toContain("ShareLinkQr");
    expect(preview).toContain("slugifyDukkanBusinessName");
    expect(preview).toContain("data-mobil-publish");
    expect(preview).toContain('href="/tezgah/sitelerim"');
    expect(preview).not.toContain("100 / 100");

    const href = mobilWebsiteHandoffHref({
      businessName: "Karaoğlu Fırın",
      sector: "restoran",
      place: "Kadıköy",
      whatsapp: "0532 111 22 33",
      services: ["Taze ekmek", "Poğaça", "Simit"],
    });
    expect(href).toContain("tool=dukkan");
    expect(href).toContain("businessName=");
    expect(href).toContain("whatsapp=");

    const portfolio = readSrc("components/tezgah/output-portfolio.tsx");
    expect(portfolio).toContain('toolKey === "mobil"');
  });
});
