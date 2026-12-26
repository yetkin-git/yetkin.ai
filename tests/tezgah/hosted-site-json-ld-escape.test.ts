import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { serializeJsonLd } from "@/lib/copy/json-ld";
import { buildHostedSiteJsonLd } from "@/lib/tezgah/hosting/json-ld";
import { parseSiteMeta, siteMetaSchema } from "@/lib/tezgah/hosting/site-meta";

const PAYLOAD = "</script><script>alert(1)</script>";
const STRIPPED = "/scriptscriptalert(1)/script";
const ROOT = process.cwd();

describe("hosted site JSON-LD HTML enjeksiyonu", () => {
  it("serializeJsonLd `<` karakterini kaçışlar; </script> kapanışı çıkmaz", () => {
    const html = serializeJsonLd(
      buildHostedSiteJsonLd(
        { title: PAYLOAD, description: PAYLOAD, place: PAYLOAD, phone: PAYLOAD },
        "demo-site",
      ),
    );
    expect(html).not.toMatch(/<\/?script/iu);
    expect(html).toContain("\\u003c/script>");
  });

  it("site_meta şeması < ve > karakterlerini ayıklar; okuma meta'yı düşürmez", () => {
    expect(siteMetaSchema.parse({ title: PAYLOAD }).title).toBe(STRIPPED);
    expect(parseSiteMeta({ title: PAYLOAD, description: "a<b>c" })).toEqual({
      title: STRIPPED,
      description: "abc",
    });
  });

  it("hosted sayfa JSON-LD'yi serializeJsonLd ile basar; JSON.stringify kullanmaz", () => {
    const page = readFileSync(join(ROOT, "app/(hosted)/v/[slug]/page.tsx"), "utf8");
    expect(page).toContain("serializeJsonLd(jsonLd)");
    expect(page).not.toContain("JSON.stringify(jsonLd)");
  });
});
