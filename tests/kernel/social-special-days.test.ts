import { describe, expect, it } from "vitest";
import {
  composeSpecialDayPackage,
  socialSwitchView,
} from "@/lib/kernel/admin/social-desk";
import { resolveSocialSwitches } from "@/lib/kernel/admin/social-policy";
import {
  buildSpecialDayPromptBlock,
  listActiveSpecialDays,
  listUpcomingSpecialDays,
  nthWeekdayOfMonth,
  parseSpecialDaySeal,
  pickPrimarySpecialDay,
  SOCIAL_SPECIAL_DAY_DEFINITIONS,
  socialTrtDateKey,
  specialDaySeal,
} from "@/lib/kernel/admin/social-special-days";

/** TRT gününü UTC Date'e çevir (öğle TRT ≈ 09:00 UTC). */
function trtNoon(ymd: string): Date {
  const parts = ymd.split("-").map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  return new Date(Date.UTC(y, m - 1, d, 9, 0, 0));
}

describe("Türkiye özel gün takvimi", () => {
  it("sabit bayramlar TRT gününde aktif olur", () => {
    expect(listActiveSpecialDays(trtNoon("2026-04-23")).map((d) => d.id)).toContain(
      "national-sovereignty-children",
    );
    expect(listActiveSpecialDays(trtNoon("2026-10-29")).map((d) => d.id)).toContain("republic-day");
    expect(listActiveSpecialDays(trtNoon("2026-11-10")).map((d) => d.id)).toEqual([
      "ataturk-memorial",
    ]);
    expect(listActiveSpecialDays(trtNoon("2026-11-10"))[0]?.tone).toBe("commemoration");
  });

  it("Orman Haftası ve Polis Haftası aralıklarını kapsar", () => {
    expect(listActiveSpecialDays(trtNoon("2026-03-21")).map((d) => d.id)).toContain("forest-week");
    expect(listActiveSpecialDays(trtNoon("2026-03-26")).map((d) => d.id)).toContain("forest-week");
    expect(listActiveSpecialDays(trtNoon("2026-03-27")).map((d) => d.id)).not.toContain(
      "forest-week",
    );
    expect(listActiveSpecialDays(trtNoon("2026-04-10")).map((d) => d.id)).toContain("police-week");
  });

  it("Anneler Günü Mayıs 2. Pazar, Babalar Günü Haziran 3. Pazar", () => {
    // 2026: 10 Mayıs, 21 Haziran
    expect(nthWeekdayOfMonth(2026, 5, 2, 0)).toBe("2026-05-10");
    expect(nthWeekdayOfMonth(2026, 6, 3, 0)).toBe("2026-06-21");
    expect(listActiveSpecialDays(trtNoon("2026-05-10")).map((d) => d.id)).toContain("mothers-day");
    expect(listActiveSpecialDays(trtNoon("2026-06-21")).map((d) => d.id)).toContain("fathers-day");
    // 2027: 9 Mayıs, 20 Haziran
    expect(nthWeekdayOfMonth(2027, 5, 2, 0)).toBe("2027-05-09");
    expect(nthWeekdayOfMonth(2027, 6, 3, 0)).toBe("2027-06-20");
  });

  it("Ramazan ve Kurban 2026–2030 eşlemesini çözer", () => {
    expect(listActiveSpecialDays(trtNoon("2026-03-20")).map((d) => d.id)).toContain(
      "ramadan-bayram",
    );
    expect(listActiveSpecialDays(trtNoon("2026-03-22")).map((d) => d.id)).toContain(
      "ramadan-bayram",
    );
    expect(listActiveSpecialDays(trtNoon("2026-05-27")).map((d) => d.id)).toContain("kurban-bayram");
    expect(listActiveSpecialDays(trtNoon("2030-02-05")).map((d) => d.id)).toContain(
      "ramadan-bayram",
    );
    expect(listActiveSpecialDays(trtNoon("2030-04-14")).map((d) => d.id)).toContain("kurban-bayram");
  });

  it("yaklaşan listesi bugünü ve pencereyi kapsar; mükerrer id yok", () => {
    const upcoming = listUpcomingSpecialDays(trtNoon("2026-11-01"), 40);
    expect(upcoming.some((d) => d.id === "ataturk-memorial" && d.date === "2026-11-10")).toBe(
      true,
    );
    expect(upcoming.some((d) => d.id === "teachers-day")).toBe(true);
    const keys = upcoming.map((d) => `${d.id}:${d.date}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("birincil seçim anmayı kutlamanın önüne alır", () => {
    // 10 Kasım yalnız anma — commemoration.
    const memorial = pickPrimarySpecialDay(trtNoon("2026-11-10"));
    expect(memorial?.id).toBe("ataturk-memorial");
    expect(memorial?.tone).toBe("commemoration");
  });

  it("katalog tone ve promptGuide taşır; mühür parse edilir", () => {
    expect(SOCIAL_SPECIAL_DAY_DEFINITIONS.length).toBeGreaterThanOrEqual(15);
    for (const def of SOCIAL_SPECIAL_DAY_DEFINITIONS) {
      expect(def.promptGuide.length).toBeGreaterThan(20);
      expect(["celebration", "commemoration", "awareness"]).toContain(def.tone);
    }
    expect(specialDaySeal("teachers-day")).toBe("özel-gün:teachers-day");
    expect(parseSpecialDaySeal("görsel özel-gün:teachers-day")).toBe("teachers-day");
    expect(parseSpecialDaySeal("mühür yok")).toBeNull();
  });

  it("şablon paketi link ve mühür taşır; siyasi vaat yok", () => {
    const day = pickPrimarySpecialDay(trtNoon("2026-10-29"));
    expect(day).not.toBeNull();
    const drafts = composeSpecialDayPackage(day!);
    expect(drafts).toHaveLength(4);
    for (const draft of drafts) {
      expect(draft.body).toContain("https://yetkin.ai");
      expect(draft.imagePrompt).toContain("özel-gün:republic-day");
      expect(draft.module).toBe("AI_TEZGAH");
    }
    expect(buildSpecialDayPromptBlock(day!)).toMatch(/siyasi/i);
  });

  it("TRT tarih anahtarı UTC kaymasını düzeltir", () => {
    // 29 Ekim 2026 22:00 UTC = 30 Ekim 01:00 TRT
    expect(socialTrtDateKey(new Date("2026-10-29T22:00:00.000Z"))).toBe("2026-10-30");
    // 29 Ekim 2026 20:00 UTC = 29 Ekim 23:00 TRT
    expect(socialTrtDateKey(new Date("2026-10-29T20:00:00.000Z"))).toBe("2026-10-29");
  });

  it("şalter görünümü specialDaysEnabled taşır", () => {
    const view = socialSwitchView(
      resolveSocialSwitches({
        autopublishEnabled: false,
        metaEnabled: true,
        linkedinEnabled: true,
        xEnabled: true,
        geminiAutoReplyEnabled: false,
        autoReplyConfidenceFloor: 80,
        specialDaysEnabled: false,
      }),
    );
    expect(view.specialDaysEnabled).toBe(false);
  });
});
