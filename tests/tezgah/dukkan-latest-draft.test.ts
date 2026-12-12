import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DUKKAN_LATEST_DRAFT_KEY,
  dukkanDraftCardTitle,
  dukkanDraftPublishableHtml,
  slugifyDukkanBusinessName,
} from "@/lib/tezgah/dukkan/latest-draft";
import { markTemplatePreview, stripTemplatePreviewMark } from "@/lib/tezgah/template-preview";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("dukkan latest draft — kalıcı önizleme / Sitelerim köprüsü", () => {
  it("anahtar ve kart başlığı sabitlenir", () => {
    expect(DUKKAN_LATEST_DRAFT_KEY).toBe("yetkin_dukkan_latest_draft");
    expect(dukkanDraftCardTitle("Ege Ambalaj ve Koli")).toBe(
      "Yayına Hazır Son Taslak (Ege Ambalaj ve Koli)",
    );
    expect(slugifyDukkanBusinessName("Ege Ambalaj ve Koli")).toBe("ege-ambalaj-ve-koli");
  });

  it("filigranlı önizlemeyi yayınlanabilir HTML'e çevirir", () => {
    const clean = "<!doctype html><html><body><h1>Vitrin</h1></body></html>";
    const marked = markTemplatePreview(clean);
    expect(dukkanDraftPublishableHtml({ html: null, previewHtml: marked })).toBe(
      stripTemplatePreviewMark(marked),
    );
    expect(dukkanDraftPublishableHtml({ html: clean, previewHtml: marked })).toBe(clean);
  });

  it("workbench üretince taslağı yazar ve mount'ta geri yükler", () => {
    const workbench = readSrc("components/tezgah/workbench.tsx");
    expect(workbench).toContain("writeDukkanLatestDraft");
    expect(workbench).toContain("readDukkanLatestDraft");
    expect(workbench).toContain("persistDukkanLatestDraft");
  });

  it("Sitelerim geri dönüş ve son taslak kartı taşır", () => {
    const page = readSrc("app/tezgah/sitelerim/page.tsx");
    const panel = readSrc("components/tezgah/hosted-sites-panel.tsx");
    expect(page).toContain("← Web Site Oluşturucuya Dön");
    expect(page).toContain("/tezgah?tool=dukkan");
    expect(panel).toContain("data-dukkan-latest-draft-card");
    expect(panel).toContain("Tek tıkla siteye ekle");
    expect(panel).toContain("yetkin.ai/v/ege-ambalaj-ve-koli");
    expect(panel).toContain("Bağlantı uzantısı (slug)");
    expect(panel).toContain(
      "1) Siteye ekle → 2) Sitelerim listesinde görünür → 3) /v/[slug] yayını, özel alan adı ve sohbetle",
    );
    expect(panel).toContain("readDukkanLatestDraft");
  });

  it("üst çubuk Sitelerim rozeti anlaşılır metin taşır", () => {
    const chrome = readSrc("components/tezgah/focused-chrome.tsx");
    expect(chrome).toContain("Yayındaki Sitelerim");
    expect(chrome).toContain('title="Yayına aldığın vitrinleri yönet ve güncelle"');
  });
});
