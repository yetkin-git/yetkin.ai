import { describe, expect, it } from "vitest";
import {
  inferKurumsalVerticalFromText,
  suggestKurumsalCriteria,
} from "@/lib/sales/kurumsal-criteria-suggest";
import { bandFromPersistedStatus } from "@/lib/sales/kurumsal-screening";

describe("kurumsal 5. halka — kriter önerisi ve kalıcı bant", () => {
  it("hibe metni GRANT uzmanlığına düşer", () => {
    expect(inferKurumsalVerticalFromText("Teşvik ve proje uzmanı KOSGEB dosyası")).toBe("GRANT");
  });

  it("öneri 3 yetkinlik ve %100 ağırlık üretir", () => {
    const skills = [
      { key: "siparis", label: "Sipariş operasyonu" },
      { key: "stok", label: "Stok planı" },
      { key: "iade", label: "İade süreci" },
      { key: "reklam", label: "Reklam bütçesi" },
    ];
    const suggested = suggestKurumsalCriteria(skills, "Sipariş ve stok planı, iade dahil");
    expect(suggested.keys).toEqual(["stok", "siparis", "iade"]);
    const total = suggested.keys.reduce((sum, key) => sum + Number(suggested.weights[key]), 0);
    expect(total).toBe(100);
    expect(suggested.weights).toEqual({ stok: "50", siparis: "30", iade: "20" });
  });

  it("80 satırlık dilim kısa listeyi uydurmaz; bant kalıcı durumdan gelir", () => {
    expect(bandFromPersistedStatus("SHORTLISTED", 91, 70)).toBe("SHORTLISTED");
    expect(bandFromPersistedStatus("REJECTED", 40, 70)).toBe("BELOW_THRESHOLD");
    expect(bandFromPersistedStatus("TESTED", 88, 70)).toBe("QUALIFIED_NOT_SHORTLISTED");
    expect(bandFromPersistedStatus("PENDING_TEST", null, 70)).toBe("PENDING_TEST");
  });
});
