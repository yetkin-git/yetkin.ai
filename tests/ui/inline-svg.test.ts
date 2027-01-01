import { describe, expect, it } from "vitest";
import { isSafeGeneratedInlineSvg, safeGeneratedInlineSvg } from "@/lib/ui/inline-svg";
import { academyQrSvg } from "@/lib/academy/qr-matrix";
import { renderCode128Svg } from "@/lib/commerce/barcode-svg";

describe("üretici SVG beyaz listesi", () => {
  it("gerçek QR ve barkod çıktısını kabul eder", () => {
    expect(isSafeGeneratedInlineSvg(academyQrSvg("https://yetkin.ai/vize/hash"))).toBe(true);
    expect(isSafeGeneratedInlineSvg(renderCode128Svg("YK-12345"))).toBe(true);
  });

  it.each([
    "<svg><script>alert(1)</script></svg>",
    "<svg><foreignObject><div>x</div></foreignObject></svg>",
    "<svg onload=\"alert(1)\"><rect width=\"1\" height=\"1\"/></svg>",
    "<svg><a href=\"javascript:alert(1)\" /></svg>",
    "<svg><text>metin</text></svg>",
  ])("tehlikeli veya beyaz liste dışı çıktıyı düşürür: %s", (svg) => {
    expect(isSafeGeneratedInlineSvg(svg)).toBe(false);
    expect(safeGeneratedInlineSvg(svg)).toBeNull();
  });

  it("script kaçışlı attribute enjeksiyonunu düşürür", () => {
    const evil = academyQrSvg("https://yetkin.ai", {
      dark: '#000" onload="alert(1)',
    });
    expect(safeGeneratedInlineSvg(evil)).toBeNull();
  });
});
