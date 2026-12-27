import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { ACADEMY_COURSE_TITLES, ACADEMY_CANON_SKU_SLUGS } from "@/lib/academy/course-titles";
import { FREELANCER_PUBLIC_SURFACE_LOCKED } from "@/lib/kernel/compliance/circuit-breakers";
import {
  careerStampContractHref,
  careerStampCourseHref,
  careerStampPublicHref,
} from "@/lib/career/stamp-surface";
import { buildCareerVisaScopeBoard } from "@/lib/career/visa-scope-board";
import type { CareerVisaStampRecord } from "@/lib/career/types";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const MUSEUM_ROUTE_NOISE = ["zihinsel-prova", "cv-analiz", "cv-builder"];
const MUSEUM_ROUTE_DIRS = [
  "app/career/swot",
  "app/career/zihinsel-prova",
  "app/career/cv-analiz",
  "app/career/cv-builder",
  "app/career/prova",
];

const DEAD_CAREER_TOOLS = [
  "components/career/career-tools-section.tsx",
  "components/career/swot-radar-card.tsx",
  "components/career/interview-practice-card.tsx",
  "components/career/premium-report-modal.tsx",
  "components/career/career-compass-panel.tsx",
  "components/career/growth-mini-badges.tsx",
  "lib/career/swot-radar.ts",
  "lib/career/interview-practice.ts",
  "lib/career/premium-report.ts",
  "lib/career/compass.ts",
  "lib/career/growth.ts",
  "lib/career/atelier.ts",
  "components/career/talent-radar.tsx",
  "components/career/swot-panel.tsx",
  "components/career/career-blueprint.tsx",
  "components/career/badge-vitrine.tsx",
  "components/career/career-coach.tsx",
  "components/career/interview-drill.tsx",
];

const LIVE_LEDGER = [
  "components/career/visa-ledger.tsx",
  "components/career/visa-scope-board.tsx",
  "components/career/employer-gateway.tsx",
  "components/career/seal-share-guides.tsx",
  "components/career/public-talent-board.tsx",
];

function stamp(
  partial: Partial<CareerVisaStampRecord> &
    Pick<CareerVisaStampRecord, "sourceKind" | "title"> & { courseSlug?: string | null },
): CareerVisaStampRecord & { courseSlug?: string | null } {
  const issuedAt = partial.issuedAt ?? new Date("2026-08-01T12:00:00.000Z");
  return {
    id: partial.id ?? "stamp_1",
    userId: partial.userId ?? "user_1",
    sourceKind: partial.sourceKind,
    sourceId: partial.sourceId ?? "src_1",
    moduleId: partial.moduleId ?? (partial.sourceKind === "FREELANCER_RELEASE" ? "freelancer" : "academy"),
    title: partial.title,
    visaKey: partial.visaKey ?? "visa:1",
    issuedAt,
    createdAt: partial.createdAt ?? issuedAt,
    certificateHash: partial.certificateHash ?? null,
    courseSlug: partial.courseSlug,
  };
}

describe("kariyer kanıt portföyü yüzeyi", () => {
  it("vize defteri ve teklif kapısı basar; koç/SWOT/radar sökülüdür", () => {
    expect(existsSync(join(ROOT, "components/career/visa-ledger.tsx"))).toBe(true);
    expect(existsSync(join(ROOT, "components/career/visa-scope-board.tsx"))).toBe(true);
    for (const file of DEAD_CAREER_TOOLS) {
      expect(existsSync(join(ROOT, file)), file).toBe(false);
    }
    for (const file of LIVE_LEDGER) {
      expect(existsSync(join(ROOT, file)), file).toBe(true);
    }
    const page = readSrc("app/career/page.tsx");
    const ledger = readSrc("components/career/visa-ledger.tsx");
    const copy = readSrc("lib/copy/sen-voice/career.ts");
    expect(page).toContain("MeritSealBand");
    expect(page).toContain("AiCareerStudio");
    expect(page).not.toContain("VisaLedger");
    expect(page).not.toContain("VisaScopeBoard");
    expect(page).not.toContain("EmployerGateway");
    expect(page).toContain("SealShareGuides");
    expect(page).toContain("copy.publicTalentCta");
    expect(page).toContain("PASSPORT_SURFACE_PATH");
    expect(page).toContain("YetkinCvStation");
    expect(page).toContain("FREELANCER_STAMP_SURFACE_PATH");
    expect(page).toContain("copy.passportCta");
    expect(page).toContain('"/vize"');
    expect(page).toContain("copy.freelancerBoardCta");
    expect(page).not.toContain("/academy/dogrula");
    expect(page).not.toContain('"/academy/certificates"');
    expect(SEN_VOICE.career.passportCta).toBe("Uzmanlık Portföyü");
    expect(SEN_VOICE.career.certificatesCta).toBe("Sertifikalarım");
    expect(SEN_VOICE.career.freelancerBoardCta).toBe("Freelancer İlan Panosu");
    expect(page).not.toContain("TalentRadar");
    expect(page).not.toContain("SwotPanel");
    expect(page).not.toContain("CareerBlueprintPanel");
    expect(page).not.toContain("BadgeVitrine");
    expect(page).not.toContain("CareerCoach");
    expect(page).not.toContain("projectCareerAtelier");
    expect(page).not.toContain("CareerCompassPanel");
    expect(page).not.toContain("CareerToolsSection");
    expect(page).toContain("SEN_VOICE");
    expect(page).not.toContain("PortfolioList");
    expect(copy).toContain("footnoteVerifyCta");
    expect(copy).toContain("openCourseCta");
    expect(copy).toContain("openContractCta");
    expect(copy).toContain("Başvuru hakkı");
    expect(copy).toContain("Doğrulanmış Rozet");
    expect(copy).toContain("YetkinCV Onaylı Yetenek Rozeti");
    expect(copy).not.toContain("Doğrulanmış Freelancer Rozeti");
    expect(copy).toContain("Başvuru açık");
    expect(copy).toContain("Doğrulanmış İşveren Ağına Görünürlük");
    expect(copy).toContain("Paylaşılabilir Özgeçmiş Bağlantısı");
    expect(copy).toContain("Proje Kanıt Dosyası");
    expect(copy).toContain("CV'ne Doğrulama Bağı Ekle");
    expect(copy).toContain("LinkedIn Yetkinlik Onayına Bağla");
    expect(copy).not.toContain('"Onaylı"');
    expect(copy).not.toContain("Vize-ilan tabelası");
    expect(copy).not.toContain("örnek düzen");
    expect(copy).not.toContain("premiumModal");
    expect(copy).not.toContain("mülakat koçu");
    expect(copy).not.toContain("SWOT");
    expect(ledger).toContain("certificateHash");
    expect(ledger).toContain("openCourseCta");
    expect(ledger).toContain("openContractCta");
    expect(ledger).toContain("VisaWaxSeal");
    expect(ledger).toContain("VisaPageFrame");
    expect(ledger).toContain('id="career-visa"');
    expect(ledger).toContain("CertificateShareActions");
    expect(ledger).toContain("careerStampPublicHref");
    expect(ledger).not.toContain("issueCareerVisaStamp");
    expect(SEN_VOICE.career.ledgerTitle).toBe("YetkinCV Onaylı Yetenek Rozeti");
    expect(SEN_VOICE.career.proofsTitle).toBe("YetkinCV Onaylı Yetenek Rozeti");
    expect(SEN_VOICE.career.title).toBe("Kariyer");
    expect(SEN_VOICE.career.description).toBe("YetkinCV testi, doğrulanmış rozet, Kariyer Kartı ve açık ilanlar");
    expect(SEN_VOICE.career.verifyCta).toBe("Sertifikayı doğrula");
    expect(SEN_VOICE.career.sealed).toBe("Doğrulanmış Rozet");
    expect(SEN_VOICE.career.sealed).not.toBe("Onaylı");
    expect(SEN_VOICE.career.ledger.eyebrow).toBe("YetkinCV Onaylı Yetenek Rozeti");
    expect(SEN_VOICE.career.scope.eyebrow).toBe("Başvuru hakkı");
    expect(SEN_VOICE.career.scope.title).toBe("Başvuru hakkı");
    expect(SEN_VOICE.career.scope.open).toBe("Başvuru açık");
    expect(SEN_VOICE.career.scope.closed).toBe("Başvuru kapalı");
    expect(SEN_VOICE.career.scope.held).toBe("Sınav tamam");
    expect(SEN_VOICE.career.scope.examGate).toBe("8 soruluk test, eşik 70");
    expect(copy).not.toContain("Belge yok");
    expect(copy).not.toContain("Belgen var");
    expect(copy).toContain("Sınav tamam");
    expect(copy).toContain("8 soruluk test, eşik 70");
    expect(SEN_VOICE.career.scope.lead).toBe(
      "70 ve üzeri puan rozet üretir. Vitrinde görünmek için yayın ücreti ve en az 5 kişilik anonimlik eşiği gerekir.",
    );
    expect(ledger).not.toContain('href="/freelancer"');
    for (const noise of MUSEUM_ROUTE_NOISE) {
      expect(page.toLowerCase()).not.toContain(noise);
      expect(ledger.toLowerCase()).not.toContain(noise);
    }
    for (const dir of MUSEUM_ROUTE_DIRS) {
      expect(existsSync(join(ROOT, dir))).toBe(false);
    }
    expect(existsSync(join(ROOT, "app/career/error.tsx"))).toBe(true);
    expect(readSrc("app/career/error.tsx")).toContain("retry");
    expect(readSrc("app/career/error.tsx")).toContain("/career");
    expect(page).not.toContain('href="/career/swot"');
    expect(page).not.toContain("yetkin.ai");
  });

  it("liyakat defteri damga → Akademi dersi; kilitliyken sözleşme href'i basılmaz", () => {
    expect(Object.keys(ACADEMY_COURSE_TITLES)).toEqual([...ACADEMY_CANON_SKU_SLUGS]);

    const academyStamp = stamp({
      sourceKind: "ACADEMY_CERTIFICATE",
      title: "Örnek Kurs",
      sourceId: "cert_1",
      courseSlug: "sample-course",
    });
    expect(careerStampCourseHref(academyStamp)).toBe("/career");
    expect(careerStampContractHref(academyStamp)).toBeNull();
    expect(careerStampPublicHref(academyStamp)).toBe("/vize/stamp_1");

    const releaseStamp = stamp({
      sourceKind: "FREELANCER_RELEASE",
      title: "Teslim",
      sourceId: "contract_abc",
    });
    expect(FREELANCER_PUBLIC_SURFACE_LOCKED).toBe(true);
    expect(careerStampContractHref(releaseStamp)).toBeNull();
    expect(careerStampCourseHref(releaseStamp)).toBeNull();
  });

  it("ilan kapısı damgayı ihtiyaç yoluna bağlar; vize elle basılmaz", () => {
    const doors = buildCareerVisaScopeBoard([]);
    expect(doors.length).toBe(5);
    expect(
      doors.every((door) => door.open === false),
    ).toBe(true);
    expect(doors.every((door) => door.courses.length === 1)).toBe(true);

    const held = buildCareerVisaScopeBoard(
      [
        stamp({
          sourceKind: "ACADEMY_CERTIFICATE",
          title: ACADEMY_COURSE_TITLES["03_social_media_ai"],
          courseSlug: "03_social_media_ai",
        }),
      ],
      [{ visaStampId: "stamp_1" }],
    );
    const uxDoor = held.find((door) => door.pathwayId === "logo-gorsel-sosyal-medya");
    expect(uxDoor?.open).toBe(true);
    expect(uxDoor?.courses.some((course) => course.slug === "03_social_media_ai" && course.held)).toBe(true);
    expect(uxDoor?.publicTalentHref).toBe("/vize/stamp_1");
    expect(uxDoor?.benefits.find((row) => row.id === "employer-network")?.held).toBe(true);
    expect(uxDoor?.benefits.find((row) => row.id === "sealed-cv")?.href).toBe("/vize/stamp_1");
    expect(uxDoor?.benefits.find((row) => row.id === "project-proof")?.held).toBe(true);
  });
});
