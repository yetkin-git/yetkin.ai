import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readStyleBundle } from "../helpers/style-bundle";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("amiral performans mühürleri — Gzip / cache / istek", () => {
  it("next.config Gzip ve immutable Cache-Control basar", () => {
    const config = readSrc("next.config.ts");
    expect(config).toContain("compress: true");
    expect(config).toContain("poweredByHeader: false");
    expect(config).not.toContain('key: "Content-Encoding"');
    expect(config).not.toContain('source: "/_next/static/:path*"');
    expect(config).not.toContain('source: "/_next/image/:path*"');
    expect(config).toContain('source: "/icon.svg"');
    expect(config).toContain('source: "/apple-icon.png"');
    expect(config).toContain('source: "/favicon.ico"');
    expect(config).toContain("minimumCacheTTL: 31536000");
    expect(config).toContain("public, max-age=31536000, immutable");
    expect(config).toContain("/:all*(ico|png|jpg|jpeg|gif|webp|avif|svg|woff|woff2|ttf|otf|mp3|mp4)");
    expect(config).toContain("/media/academy/audio/:path*");
    expect(config).toContain("/academy/cinema/:path*");
  });

  it("kenar matcher statik gövdeyi worker dışına alır", () => {
    const proxy = readSrc("proxy.ts");
    expect(proxy).toContain("favicon.ico|media/");
    expect(proxy).toContain("academy/cinema/");
    expect(proxy).toContain("/media/academy/audio/:path*");
    expect(proxy).toContain("icon.svg|apple-icon.png");
    expect(proxy).toContain("ico|png|jpg|jpeg|gif|webp|avif|svg|woff|woff2|ttf|otf|mp3|mp4|wav|webm");
  });

  it("TTFB: Frankfurt kökeni, nonce connection, çerezsiz Auth atlanır", () => {
    expect(readSrc("vercel.json")).toContain('"regions"');
    expect(readSrc("vercel.json")).toContain('"fra1"');
    expect(readSrc("app/layout.tsx")).toContain("connection()");
    expect(readSrc("app/layout.tsx")).not.toMatch(/export const preferredRegion/);
    expect(readSrc("instrumentation.ts")).not.toContain("@/lib/kernel/db");
    expect(readSrc("lib/kernel/auth/require-session.ts")).toContain(
      "hasSupabaseAuthCookieHint(incoming.list)",
    );
    expect(readSrc("proxy.ts")).toContain(
      "v1 || !hasSupabaseAuthCookieHint(request.cookies.getAll())",
    );
    const config = readSrc("next.config.ts");
    expect(config).toContain("./generated/prisma/**");
    expect(config).not.toContain("publicHtmlPrismaTraceExcludes");
    expect(config).toContain("./node_modules/@prisma/adapter-pg/**");
    expect(config).toContain("./lib/academy/production-seal-manifest.ts");
    expect(config).toContain("./public/media/**/*");
    expect(config).toContain("./public/academy/cinema/**/*");
    expect(config).toContain("./media-bake/**/*");
    expect(config).toContain('"/_middleware"');
    expect(readSrc(".vercelignore")).toContain("media-bake/");
    expect(readSrc(".vercelignore")).toContain(".tmp/");
    expect(readSrc(".vercelignore")).toContain("public/media/**/*.wav");
    expect(readSrc(".vercelignore")).toContain("public/media/junior/audio/");
    expect(readSrc(".vercelignore")).toContain("public/media/junior/covers/");
    expect(readSrc(".vercelignore")).toContain("public/media/junior/warmup/");
    expect(readSrc(".gitignore")).toContain("public/media/junior/audio/");
    expect(readSrc("lib/academy/production-seal-disk.ts")).toContain("turbopackIgnore: true");
    expect(readSrc("lib/academy/production-seal-disk.ts")).not.toContain(
      "join(process.cwd(), relativePath)",
    );
    expect(readSrc("package.json")).toContain("generate:production-seal-manifest");
  });

  it("kamu yasal nav prefetch basmaz; mailto Cloudflare decode tetiklemez", () => {
    const footer = readSrc("components/legal/legal-site-footer.tsx");
    const strip = readSrc("components/legal/legal-colophon-strip.tsx");
    expect(footer).toContain("prefetch={false}");
    expect(strip).toContain("prefetch={false}");
    expect(footer).not.toContain("mailto:");
    expect(strip).not.toContain("mailto:");
    expect(readSrc("components/legal/legal-section-articles.tsx")).toContain(
      'LEGAL_SUPPORT_MAILTO.replace("@", "%40")',
    );
    expect(readSrc("lib/copy/json-ld.ts")).toContain("u0040");
    expect(readStyleBundle()).toContain('"Segoe UI"');
    expect(readStyleBundle()).not.toContain("@font-face");
    expect(readSrc("app/layout.tsx")).not.toContain("next/font");
  });
});
