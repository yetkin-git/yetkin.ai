import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PILOT_BODY } from "@/lib/copy/pilot-program";
import { buildPilotQualifiedMessage } from "@/lib/kernel/support/pilot-qualification";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("pilot teklifi ve nitelendirme formu", () => {
  it("pilot gövdesi kanal, kapsam, dönüş süresi ve geri bildirim beklentisini somut yazar", () => {
    expect(PILOT_BODY).toContain("Trendyol");
    expect(PILOT_BODY).toContain("Hepsiburada");
    expect(PILOT_BODY).toContain("Amazon TR");
    expect(PILOT_BODY).toContain("N11");
    expect(PILOT_BODY).toContain("ilk 20 ürünün net kâr ve başabaş analizini ücretsiz");
    expect(PILOT_BODY).toContain("1 iş günü");
    expect(PILOT_BODY).toContain("3 iş günü içinde planlamayı hedefleriz");
    expect(PILOT_BODY).toContain("iki kısa geri bildirim görüşmesi");
    expect(PILOT_BODY).toContain("yalnız ayrıca izin verirsen");
    expect(PILOT_BODY).not.toContain("kontenjan");
    expect(PILOT_BODY).not.toMatch(/İlk \d+|son \d+|\b\d+ kişi\b/i);
  });

  it("nitelendirme özeti mesajın başına temiz etiketlerle yazılır", () => {
    const built = buildPilotQualifiedMessage({
      message: "Merhaba, pilota başvurmak istiyorum.",
      storeUrl: "https://www.trendyol.com/magaza/ornek",
      marketplace: "trendyol",
      skuBand: "51-200",
      orderVolumeBand: "201-1000",
    });
    expect(built.startsWith("Pilot nitelendirme özeti\nMağaza URL: https://www.trendyol.com/magaza/ornek")).toBe(true);
    expect(built).toContain("Pazaryeri: Trendyol");
    expect(built).toContain("SKU sayısı: 51–200");
    expect(built).toContain("Aylık sipariş: 201–1.000");
    expect(built.endsWith("\n\nMerhaba, pilota başvurmak istiyorum.")).toBe(true);
  });

  it("boş veya bilinmeyen seçenekler özet üretmez; metin tek satıra temizlenir", () => {
    expect(buildPilotQualifiedMessage({ message: "Serbest metin" })).toBe("Serbest metin");
    const built = buildPilotQualifiedMessage({
      message: "Serbest metin",
      storeUrl: "https://example.com/a\n\nb",
      marketplace: "bilinmeyen",
      skuBand: "bilinmeyen",
      orderVolumeBand: "bilinmeyen",
    });
    expect(built).toContain("Mağaza URL: https://example.com/ab");
    expect(built).not.toContain("bilinmeyen");

    const credentialless = buildPilotQualifiedMessage({
      message: "Serbest metin",
      storeUrl: "https://user:secret@example.com/magaza",
    });
    expect(credentialless).toContain("Mağaza URL: https://example.com/magaza");
    expect(credentialless).not.toContain("secret");
  });

  it("form yalnız pilot sorgusunda alanları gösterir ve API gövdesini şemasız güvenli tutar", () => {
    const contact = readSrc("app/(public)/iletisim/page.tsx");
    expect(contact).toContain('rawSubject.toLowerCase() === "pilot"');
    expect(contact).toContain("showPilotFields={pilot}");

    const form = readSrc("components/public/support-contact-form.tsx");
    expect(form).toContain('name="storeUrl"');
    expect(form).toContain('name="marketplace"');
    expect(form).toContain('name="skuBand"');
    expect(form).toContain('name="orderVolumeBand"');
    expect(form).toContain("buildPilotQualifiedMessage");
    expect(form).toContain("message: outboundMessage");

    const bodyStart = form.indexOf("body: JSON.stringify({");
    const bodyEnd = form.indexOf("}),", bodyStart);
    const body = form.slice(bodyStart, bodyEnd);
    expect(body).toContain("message: outboundMessage");
    expect(body).not.toContain("storeUrl");
    expect(body).not.toContain("marketplace");
    expect(body).not.toContain("skuBand");
    expect(body).not.toContain("orderVolumeBand");
    expect(form).not.toContain('name="companyWebsite"');
  });

  it("mağaza URL alanı honeypot kimliğine bağlanmaz", () => {
    const form = readSrc("components/public/support-contact-form.tsx");
    const pilotStart = form.indexOf('data-pilot-qualification-fields=""');
    const pilotEnd = form.indexOf("</section>", pilotStart);
    const pilotBlock = form.slice(pilotStart, pilotEnd);
    expect(pilotBlock).toContain('name="storeUrl"');
    expect(pilotBlock).not.toContain('name="website"');
    expect(pilotBlock).not.toContain("companyWebsite");
  });
});
