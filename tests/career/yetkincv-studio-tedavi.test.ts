import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TALENT_DIRECTORY_K_MIN } from "@/lib/career/k-anonymity";
import { CAREER_DIRECTORY_LISTING_NOTE } from "@/lib/career/talent-directory";
import { CAREER_SEN } from "@/lib/copy/sen-voice/career";
import { workflowModule } from "@/lib/rehber/workflows";

const ROOT = process.cwd();

function src(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("YetkinCV stüdyo tedavisi — hunisi, koç ve dürüst yüzey", () => {
  it("70+ kartında yayın CTA'sı ve k=5 notu /career üzerinde durur", () => {
    expect(TALENT_DIRECTORY_K_MIN).toBe(5);
    const card = src("components/career/yetkincv-card.tsx");
    expect(card).toContain("YetkinCvPublicationCta");
    expect(card).toContain("ProofShareBar");
    expect(card).toContain("CAREER_DIRECTORY_LISTING_NOTE");
    expect(card).not.toContain("Kartını Vitrine Taşı");
    expect(src("components/career/merit-seal-band.tsx")).toContain("ProofShareBar");
    expect(src("components/career/merit-seal-band.tsx")).toContain("sharePath");
    expect(src("app/career/page.tsx")).toContain("publicationAmountMinor");
    expect(src("app/career/page.tsx")).toContain("sharePath={yetkinCard?.published");
  });

  it("misafir hero test başlatır, doğrulama ikincildir", () => {
    expect(CAREER_SEN.publicRoom.title).toBe("YetkinCV — Yapay Zekâ CV Stüdyosu ve Doğrulanmış Yetkinlik Kartı");
    expect(CAREER_SEN.publicRoom.examCta).toBe("Ücretsiz Yetkinlik Testini Başlat");
    expect(CAREER_SEN.publicRoom.examHref).toBe("/login?next=%2Fcareer%23yetkincv");
    expect(CAREER_SEN.publicRoom.verifyCta).toBe("Kariyer Kartı doğrulamasını aç");
    const panel = src("components/career/public-career-panel.tsx");
    expect(panel).toContain("copy.examCta");
    expect(panel).toContain("copy.verifyCta");
  });

  it("CV editörü deneyim eğitim dil ve bağ alanlarını kaydeder", () => {
    const editor = src("components/career/career-cv-editor.tsx");
    expect(editor).toContain("Deneyim");
    expect(editor).toContain("Eğitim");
    expect(editor).toContain("Diller");
    expect(editor).toContain("Portföy bağları");
    expect(editor).toContain("experiences: cv.experiences");
    expect(src("components/career/ai-career-studio.tsx")).toContain("careerCvFromCoachText");
  });

  it("rehber süresi vaka sayısı ve süre sınırıyla hizalıdır", () => {
    expect(workflowModule("career")?.steps[0]?.duration).toBe(
      "8 vaka sorusu · ~15 dk (45 dk süre sınırı)",
    );
  });

  it("k-anonimlik notu kişisel doğrulama bağını vitrinden ayırır", () => {
    expect(CAREER_DIRECTORY_LISTING_NOTE).toContain("en az 5");
    expect(CAREER_DIRECTORY_LISTING_NOTE).toContain("kişisel doğrulama linkin anında aktiftir");
  });
});
