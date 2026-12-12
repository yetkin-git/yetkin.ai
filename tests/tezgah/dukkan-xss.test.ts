import { describe, expect, it } from "vitest";
import { DUKKAN_FILENAME } from "@/lib/tezgah/dukkan/copy";
import { generateDukkanPage } from "@/lib/tezgah/dukkan/engine";
import { inspectDukkanDelivery, renderDukkanHtml } from "@/lib/tezgah/dukkan/render";
import {
  dukkanGenerateRequestSchema,
  readDukkanDraft,
  type DukkanGenerateRequest,
} from "@/lib/tezgah/dukkan/schema";

const REQUEST: DukkanGenerateRequest = {
  businessName: `"><script>alert(1)</script>`,
  sector: "klinik",
  level: "standart",
  place: "javascript:alert(1)",
  whatsapp: "0 (532) 111-22-33",
  services: ['" onmouseover="alert(1)', "<img src=x onerror=alert(1)>", "javascript:alert(1)"].join("\n"),
  tone: "gece",
  packages: `<script>x</script> | onerror=alert(1) | 10 TL`,
  hours: `"><img src=x onerror=alert(1)>`,
  faq: `Soru <script> | Cevap onerror=alert(1)`,
  reviews: `<script>x</script> | javascript:alert(1) onerror=alert(2)`,
};

describe("dijital dükkan kaçışı", () => {
  it("enjekte edilmiş girdi kaçışlanır; sahte 100 skoru yoktur", () => {
    const parsed = dukkanGenerateRequestSchema.parse(REQUEST);
    const built = readDukkanDraft(parsed);
    expect(built?.whatsapp).toBe("905321112233");
    if (!built) {
      return;
    }
    const html = renderDukkanHtml(built);
    const inspected = inspectDukkanDelivery(html);
    expect(inspected.ok).toBe(true);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/javascript\s*:/i);
    expect(html).not.toMatch(/<[^>]*\son[a-z0-9]+\s*=/i);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("javascript&#58;");
    expect(html).toContain("onerror&#61;");
    expect(html).toContain("https://wa.me/905321112233");
    expect(html).not.toMatch(/<img\b/i);
    expect(html).not.toMatch(/100\s*\/\s*100/);
  });

  it("motor aynı sayfayı teslim eder", async () => {
    const result = await generateDukkanPage(
      { actorId: "guest:dukkan-xss", guest: true, request: { ...REQUEST, level: "basit", delivery: "download" } },
      { now: () => new Date("2026-11-14T12:00:00+03:00") },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.seals.every((seal) => seal.passed)).toBe(true);
    expect(result.filename).toBe(DUKKAN_FILENAME);
    expect(result.html).not.toMatch(/<script/i);
    expect(result.html).not.toMatch(/javascript\s*:/i);
    expect(result.remaining).toBe(2);
    expect(result.previewHtml).not.toMatch(/<script/i);
  });

  it("heroImage ve location alanları XSS'e karşı sıkı doğrulanır; güvenli görsel ve harita bağlantısı basılır", () => {
    expect(
      dukkanGenerateRequestSchema.safeParse({ ...REQUEST, heroImage: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(
      dukkanGenerateRequestSchema.safeParse({
        ...REQUEST,
        heroImage: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      }).success,
    ).toBe(false);
    expect(
      dukkanGenerateRequestSchema.safeParse({ ...REQUEST, location: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(
      dukkanGenerateRequestSchema.safeParse({ ...REQUEST, location: "http://evil.example/maps" }).success,
    ).toBe(false);

    const safeReq: DukkanGenerateRequest = {
      businessName: "Karaoğlu Fırın",
      sector: "restoran",
      level: "kurumsal",
      place: "Kadıköy, İstanbul",
      whatsapp: "0532 111 22 33",
      services: "Taze ekmek\nPoğaça\nSimit",
      tone: "dogal",
      packages: "",
      hours: "",
      faq: "",
      reviews: "",
      heroImage: "https://cdn.example.com/vitrin.jpg",
      location: "https://maps.app.goo.gl/abc123",
    };
    const parsed = dukkanGenerateRequestSchema.parse(safeReq);
    const draft = readDukkanDraft(parsed);
    expect(draft?.heroImage).toBe("https://cdn.example.com/vitrin.jpg");
    expect(draft?.location).toBe("https://maps.app.goo.gl/abc123");
    if (!draft) return;
    const html = renderDukkanHtml(draft);
    expect(inspectDukkanDelivery(html, "kurumsal").ok).toBe(true);
    expect(html).toContain('<img src="https://cdn.example.com/vitrin.jpg"');
    expect(html).toContain('href="https://maps.app.goo.gl/abc123"');
    expect(html).toContain("📍 Yol Tarifi Al");

    const autoMapDraft = readDukkanDraft(
      dukkanGenerateRequestSchema.parse({ ...safeReq, heroImage: "", location: "" }),
    );
    expect(autoMapDraft?.location).toBeNull();
    if (!autoMapDraft) return;
    const autoHtml = renderDukkanHtml(autoMapDraft);
    expect(autoHtml).toContain("https://www.google.com/maps/search/?api=1&amp;query=");
    expect(autoHtml).toContain("📍 Yol Tarifi Al");
  });
});
