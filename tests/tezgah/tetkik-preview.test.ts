import { describe, expect, it } from "vitest";
import { extractTetkikPreviewMeta } from "@/lib/tezgah/tetkik/preview";
import { GET } from "@/app/api/tezgah/tetkik/preview/route";

describe("tetkik site preview meta extractor", () => {
  it("extracts og:title, description, favicon and og:image from HTML", () => {
    const html = `<!doctype html>
      <html>
        <head>
          <title>Fallback Başlık</title>
          <meta property="og:title" content="Kubiyogen &amp; Biyoteknoloji" />
          <meta name="description" content="Doğal çözümler ve tarımsal biyoteknoloji." />
          <meta property="og:image" content="/images/cover.png" />
          <link rel="icon" href="/assets/icon.svg" />
        </head>
        <body><h1>Merhaba</h1></body>
      </html>`;

    const meta = extractTetkikPreviewMeta(html, "https://www.kubiyogen.com.tr/");
    expect(meta.reachable).toBe(true);
    expect(meta.hostname).toBe("kubiyogen.com.tr");
    expect(meta.title).toBe("Kubiyogen & Biyoteknoloji");
    expect(meta.description).toBe("Doğal çözümler ve tarımsal biyoteknoloji.");
    expect(meta.favicon).toBe("https://www.kubiyogen.com.tr/assets/icon.svg");
    expect(meta.ogImage).toBe("https://www.kubiyogen.com.tr/images/cover.png");
  });

  it("ignores non-https og:image and falls back to /favicon.ico", () => {
    const html = `<html><head>
      <title>Örnek Site</title>
      <meta property="og:image" content="javascript:alert(1)" />
    </head></html>`;

    const meta = extractTetkikPreviewMeta(html, "https://ornek.com/sayfa");
    expect(meta.title).toBe("Örnek Site");
    expect(meta.ogImage).toBeNull();
    expect(meta.favicon).toBe("https://ornek.com/favicon.ico");
  });
});

describe("GET /api/tezgah/tetkik/preview", () => {
  it("rejects invalid and private SSRF addresses with 400", async () => {
    const badUrls = [
      "",
      "http://127.0.0.1/admin",
      "https://localhost:3000",
      "https://169.254.169.254/latest/meta-data",
      "not a domain",
    ];

    for (const url of badUrls) {
      const req = new Request(
        `http://localhost/api/tezgah/tetkik/preview?url=${encodeURIComponent(url)}`,
      );
      const res = await GET(req);
      expect(res.status).toBe(400);
    }
  });
});
