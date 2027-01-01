import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCT_PROOF_ITEMS, PRODUCT_PROOF_SAMPLE_LABEL } from "@/lib/copy/product-proof";
import { LEGAL_ACTIVITY_SCOPE_BODY } from "@/lib/copy/legal-launch";
import { PLATFORM_DISCOVERY_LINKS } from "@/lib/copy/platform-discovery";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function webpSize(buffer: Buffer): { width: number; height: number } {
  if (buffer.subarray(0, 4).toString("ascii") !== "RIFF" || buffer.subarray(8, 12).toString("ascii") !== "WEBP") {
    throw new Error("WebP RIFF başlığı yok");
  }
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const kind = buffer.subarray(offset, offset + 4).toString("ascii");
    const size = buffer.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (kind === "VP8X") {
      return {
        width: 1 + buffer.readUIntLE(data + 4, 3),
        height: 1 + buffer.readUIntLE(data + 7, 3),
      };
    }
    if (kind === "VP8 ") {
      return {
        width: buffer.readUInt16LE(data + 6) & 0x3fff,
        height: buffer.readUInt16LE(data + 8) & 0x3fff,
      };
    }
    if (kind === "VP8L") {
      const bits = buffer.readUInt32LE(data + 1);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    offset = data + size + (size % 2);
  }
  throw new Error("WebP boyut parçası bulunamadı");
}

describe("UX-01 ürün kanıtı görselleri", () => {
  it("üç görsel public altında vardır; next/image ölçüleri dosyanın gerçek ölçüsüyle aynıdır", () => {
    expect(PRODUCT_PROOF_ITEMS.map((item) => item.id)).toEqual(["commerce", "tezgah", "hibe"]);
    for (const item of PRODUCT_PROOF_ITEMS) {
      const file = join(ROOT, "public", item.image.replace(/^\//u, ""));
      expect(existsSync(file), item.image).toBe(true);
      const buffer = readFileSync(file);
      expect(webpSize(buffer), item.image).toEqual({ width: item.width, height: item.height });
      expect(statSync(file).size, item.image).toBeLessThan(100_000);
      expect(item.alt).toContain("Örnek");
    }
  });

  it("ana sayfa vitrini ve e-ticaret kurulum şeridi örnek etiketiyle bağlanır; lazy kalır", () => {
    const home = readSrc("app/(public)/page.tsx");
    const gallery = readSrc("components/public/product-proof.tsx");
    const strip = readSrc("components/commerce/panel-preview-strip.tsx");
    expect(home).toContain("<ProductProofGallery />");
    expect(home).toContain("fallback={<HomeSocialProofStrip lines={[]} />}");
    expect(gallery).toContain("data-product-proof-gallery");
    expect(gallery).toContain("data-product-proof-sample-label");
    expect(PRODUCT_PROOF_SAMPLE_LABEL).toBe("Örnek veriyle gösterim");
    expect(gallery).toContain("{PRODUCT_PROOF_SAMPLE_LABEL}");
    expect(gallery).toContain("width={item.width}");
    expect(gallery).toContain("height={item.height}");
    expect(gallery).not.toContain("priority");
    expect(strip).toContain('productProofById("commerce")');
    expect(strip).toContain("compact ? null :");
  });
});

describe("UX-04/UX-05 hakkimizda ve adlandırma yüzeyi", () => {
  it("/hakkimizda ürün ve ilkelerle açılır; hukuki çerçeve sayfanın alt bölümünde kalır", () => {
    const page = readSrc("app/(public)/hakkimizda/page.tsx");
    const productsAt = page.indexOf('title="Sunulan araçlar"');
    const principlesAt = page.indexOf("LEGAL_HONESTY_PRINCIPLES.title");
    const legalAt = page.indexOf("Künye ve Yasal Çerçeve");
    const honestyAt = page.indexOf("<LegalHonestyCard />");
    const storyAt = page.indexOf('title="Platform hikâyesi"');
    expect(productsAt).toBeGreaterThan(-1);
    expect(principlesAt).toBeGreaterThan(productsAt);
    expect(legalAt).toBeGreaterThan(principlesAt);
    expect(honestyAt).toBeGreaterThan(legalAt);
    expect(storyAt).toBeGreaterThan(legalAt);
  });

  it("kanonik dış adlar kilitlenir: Yetkin Commerce, Tezgâh ve Web Site Analizi", () => {
    const publicCopy = readSrc("lib/copy/sen-voice/public.ts");
    const pricing = readSrc("app/(public)/fiyatlandirma/page.tsx");
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    const freeQuota = readSrc("lib/copy/free-quota.ts");
    const guides = readSrc("lib/copy/guides.ts");
    const glossary = readSrc("lib/copy/glossary.ts");
    const llms = readSrc("app/llms.txt/route.ts");
    const tetkikMeta = readSrc("app/(public)/tetkik/[hash]/page.tsx");
    const catalog = readSrc("lib/tezgah/catalog.ts");
    const commercePage = readSrc("app/(public)/e-ticaret/page.tsx");
    expect(publicCopy).not.toContain("AI Tezgâh");
    expect(pricing).not.toContain("AI Tezgâh");
    expect(vitrine).not.toContain("AI Tezgâh");
    expect(pricing).not.toContain("Web Site Analizi (tetkik)");
    expect(vitrine).not.toContain("Web Site Analizi (tetkik)");
    for (const source of [publicCopy, pricing, freeQuota, guides, glossary, llms, tetkikMeta, catalog]) {
      expect(source).not.toContain("web site analizi");
      expect(source).not.toContain("Web site analizi");
      expect(source).not.toContain("Site analizi");
      expect(source).not.toContain("site analizi");
    }
    expect(vitrine).toContain('title: "Yetkin Commerce"');
    expect(commercePage).toContain('name: "Yetkin Commerce"');
    expect(llms).toContain("- **Yetkin Commerce**");
    expect(llms).not.toContain("- **E-Ticaret İşletme**");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).toContain("Yetkin Commerce (E-Ticaret İşletme Lisansı)");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).not.toContain("E-Ticaret OS");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).not.toContain("YetkinHibe OS");
    expect(PLATFORM_DISCOVERY_LINKS.find((link) => link.href === "/rehber")?.title).toBe(
      "Kurulum ve uygulama rehberleri",
    );
    expect(PLATFORM_DISCOVERY_LINKS.find((link) => link.href === "/tetkik")?.label).toBe("Web Site Analizi");
  });
});

describe("BUG-04 dokunma hedefleri kaynak mühürleri", () => {
  it("kamu CTA ve araç seçim kontrolleri 44px hedef sınıfını taşır", () => {
    const home = readSrc("app/(public)/page.tsx");
    const pricing = readSrc("app/(public)/fiyatlandirma/page.tsx");
    const login = readSrc("components/auth/login-form.tsx");
    const google = readSrc("components/auth/google-continue-button.tsx");
    const guest = readSrc("components/tezgah/guest-checkout-card.tsx");
    const workbench = readSrc("components/tezgah/workbench.tsx");
    const focused = readSrc("components/tezgah/focused-chrome.tsx");

    expect(home).not.toContain("inline-flex min-h-6 items-center");
    expect(home.match(/inline-flex min-h-11 items-center/gu)?.length).toBe(5);
    expect(pricing.match(/href=\{href\}\n\s+size="lg"\n\s+variant=\{planned/gu)?.length).toBe(3);
    expect(login).toContain('<Button type="submit" size="lg"');
    expect(google).toContain('size="lg"');
    expect(guest).toContain('variant="success" size="lg"');
    expect(workbench.match(/inline-flex min-h-11 shrink-0 items-center gap-1\.5/gu)?.length).toBe(2);
    expect(workbench).toContain("overflow-x-auto pb-1 sm:flex-wrap");
    expect(focused.match(/inline-flex min-h-11 items-center/gu)?.length).toBeGreaterThanOrEqual(3);
  });
});
