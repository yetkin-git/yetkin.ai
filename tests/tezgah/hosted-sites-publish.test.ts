import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import {
  attachDomainToVercel,
  verifyDomainDns,
  type DnsLookup,
} from "@/lib/tezgah/hosting/domain";
import {
  isPlatformHost,
  normalizeCustomDomain,
} from "@/lib/tezgah/hosting/custom-domain";
import { inspectHostedHtml } from "@/lib/tezgah/hosting/html-guard";
import {
  isHostedSiteLive,
  isHostedSiteSlug,
  isReservedHostedSiteSlug,
} from "@/lib/tezgah/hosting/site-gate";
import { extractSiteMetaFromHtml, parseSiteMeta } from "@/lib/tezgah/hosting/site-meta";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const NOW = new Date("2026-12-07T10:00:00.000Z");
const FUTURE = new Date("2026-12-08T10:00:00.000Z");
const PAST = new Date("2026-12-06T10:00:00.000Z");

describe("Faz 2 — yayın şeması", () => {
  const schema = read("prisma/schema/tezgah.prisma");
  const model = schema.match(/model HostedSite \{[\s\S]*?@@map\("hosted_sites"\)\s*\}/)?.[0] ?? "";

  it("Prisma modeli yeni yayın kolonlarını taşır", () => {
    expect(model).toMatch(/tier\s+String\s+@default\("basit"\)\s+@map\("tier"\)|tier\s+String\s+@default\("basit"\)/);
    expect(model).toMatch(/status\s+String\s+@default\("draft"\)/);
    expect(model).toMatch(/publishedHtml\s+String\?\s+@map\("published_html"\)\s+@db\.Text/);
    expect(model).toMatch(/draftHtml\s+String\?\s+@map\("draft_html"\)\s+@db\.Text/);
    expect(model).toMatch(/siteMeta\s+Json\?\s+@map\("site_meta"\)/);
    expect(model).toMatch(/subscriptionEndsAt\s+DateTime\?\s+@map\("subscription_ends_at"\)/);
    expect(model).toMatch(/revisionQuotaRemaining\s+Int\s+@default\(0\)\s+@map\("revision_quota_remaining"\)/);
  });

  it("migration kolonları ve kısıtları ekler; RLS politikası eklemez", () => {
    const dir = join(ROOT, "prisma", "migrations");
    const name = readdirSync(dir).find((entry) => entry.endsWith("_hosted_sites_publish"));
    expect(name).toBeTruthy();
    const sql = readFileSync(join(dir, name ?? "", "migration.sql"), "utf8");
    for (const column of [
      "tier",
      "status",
      "published_html",
      "draft_html",
      "site_meta",
      "subscription_ends_at",
      "revision_quota_remaining",
    ]) {
      expect(sql).toContain(`"${column}"`);
    }
    expect(sql).toMatch(/"tier" IN \('basit', 'standart', 'kurumsal'\)/);
    expect(sql).toMatch(/"status" IN \('draft', 'active', 'suspended'\)/);
    expect(sql).toContain("hosted_sites_revision_quota_non_negative");
    expect(sql).not.toMatch(/CREATE POLICY|FOR INSERT|FOR UPDATE|FOR DELETE/);
  });
});

describe("Faz 2 — yayın kapısı (isHostedSiteLive)", () => {
  const base = { status: "active", publishedHtml: "<html></html>", subscriptionEndsAt: FUTURE };

  it("aktif + abonelik geleceğinde yayındadır", () => {
    expect(isHostedSiteLive(base, NOW)).toBe(true);
  });

  it("süresi dolmuş, bitiş anı, pasif, askıdaki, boş HTML veya bitişsiz site yayında değildir", () => {
    expect(isHostedSiteLive({ ...base, subscriptionEndsAt: PAST }, NOW)).toBe(false);
    expect(isHostedSiteLive({ ...base, subscriptionEndsAt: NOW }, NOW)).toBe(false);
    expect(isHostedSiteLive({ ...base, subscriptionEndsAt: null }, NOW)).toBe(false);
    expect(isHostedSiteLive({ ...base, status: "draft" }, NOW)).toBe(false);
    expect(isHostedSiteLive({ ...base, status: "suspended" }, NOW)).toBe(false);
    expect(isHostedSiteLive({ ...base, publishedHtml: null }, NOW)).toBe(false);
    expect(isHostedSiteLive({ ...base, publishedHtml: "" }, NOW)).toBe(false);
  });

  it("slug biçimi ve ayrılmış adresler", () => {
    expect(isHostedSiteSlug("ornek-isletme")).toBe(true);
    expect(isHostedSiteSlug("ab")).toBe(false);
    expect(isHostedSiteSlug("Ornek")).toBe(false);
    expect(isHostedSiteSlug("a--b")).toBe(false);
    expect(isHostedSiteSlug("a".repeat(49))).toBe(false);
    expect(isReservedHostedSiteSlug("admin")).toBe(true);
    expect(isReservedHostedSiteSlug("ornek-isletme")).toBe(false);
  });
});

describe("Faz 2 — yayın HTML kapısı", () => {
  const page = '<!doctype html><html><head><title>x</title></head><body><h1>Merhaba</h1></body></html>';

  it("temiz sayfayı kabul eder; JSON-LD veri bloğuna izin verir", () => {
    expect(inspectHostedHtml(page).ok).toBe(true);
    const ld = page.replace(
      "</head>",
      '<script type="application/ld+json">{"@type":"LocalBusiness"}</script></head>',
    );
    expect(inspectHostedHtml(ld).ok).toBe(true);
  });

  it("betik, olay özniteliği, javascript:, çerçeve ve boş içeriği reddeder", () => {
    expect(inspectHostedHtml("").ok).toBe(false);
    expect(inspectHostedHtml("düz metin").ok).toBe(false);
    expect(inspectHostedHtml(page.replace("<h1>", "<script>alert(1)</script><h1>")).ok).toBe(false);
    expect(inspectHostedHtml(page.replace("<h1>", '<h1 onclick="x()">')).ok).toBe(false);
    expect(inspectHostedHtml(page.replace("<h1>", '<a href="javascript:x()">a</a><h1>')).ok).toBe(false);
    expect(inspectHostedHtml(page.replace("<h1>", '<iframe src="https://x.test"></iframe><h1>')).ok).toBe(false);
    expect(inspectHostedHtml(page.replace("<head>", '<head><base href="https://x.test/">')).ok).toBe(false);
    expect(inspectHostedHtml(`${page}${"a".repeat(500_000)}`).ok).toBe(false);
  });

  it("meta refresh yönlendirmesini öznitelik sırası ve yazım biçiminden bağımsız reddeder", () => {
    const normal = page.replace(
      "<head>",
      '<head><meta http-equiv="refresh" content="0;url=https://kotu.example">',
    );
    const reversed = page.replace(
      "<head>",
      "<head><meta content=\"0;url=https://kotu.example\" http-equiv='refresh'>",
    );
    const unquotedUpper = page.replace(
      "<head>",
      '<head><meta content="0;url=https://kotu.example" HTTP-EQUIV=refresh>',
    );
    expect(inspectHostedHtml(normal).ok).toBe(false);
    expect(inspectHostedHtml(reversed).ok).toBe(false);
    expect(inspectHostedHtml(unquotedUpper).ok).toBe(false);
  });

  it("harici form action hedefini reddeder; parçalı/göreli ve izinli WhatsApp hedefini korur", () => {
    const external = page.replace(
      "<h1>",
      '<form method="post" action="https://kotu.example/topla"><button>gönder</button></form><h1>',
    );
    const protocolRelative = page.replace(
      "<h1>",
      '<form action="//kotu.example/topla"><button>gönder</button></form><h1>',
    );
    const encoded = page.replace(
      "<h1>",
      '<form action="https&#58;//kotu.example/topla"><button>gönder</button></form><h1>',
    );
    expect(inspectHostedHtml(external).ok).toBe(false);
    expect(inspectHostedHtml(protocolRelative).ok).toBe(false);
    expect(inspectHostedHtml(encoded).ok).toBe(false);

    const fragment = page.replace("<h1>", '<form action="#randevu"><button>gönder</button></form><h1>');
    const relative = page.replace("<h1>", '<form action="/randevu"><button>gönder</button></form><h1>');
    const whatsapp = page.replace(
      "<h1>",
      '<form method="get" action="https://api.whatsapp.com/send" target="_blank"><button>gönder</button></form><h1>',
    );
    expect(inspectHostedHtml(fragment).ok).toBe(true);
    expect(inspectHostedHtml(relative).ok).toBe(true);
    expect(inspectHostedHtml(whatsapp).ok).toBe(true);
  });

  it("site_meta HTML'den düz metin çıkarır; bozuk meta boş döner", () => {
    const meta = extractSiteMetaFromHtml(
      '<title>Ahmet &amp; Oğul Lokantası</title><meta name="description" content="Taze ve sıcak.">',
    );
    expect(meta).toEqual({ title: "Ahmet & Oğul Lokantası", description: "Taze ve sıcak." });
    expect(parseSiteMeta({ title: 5 })).toEqual({});
    expect(parseSiteMeta({ title: "A", bilinmeyen: 1 })).toEqual({});
    expect(parseSiteMeta({ title: "A" })).toEqual({ title: "A" });
  });
});

describe("Faz 2 — özel alan adı", () => {
  it("alan adını kanonikleştirir; platform ve geçersiz girdiyi reddeder", () => {
    expect(normalizeCustomDomain(" Ornekisletme.COM. ")).toBe("ornekisletme.com");
    expect(normalizeCustomDomain("www.ornek.com.tr")).toBe("www.ornek.com.tr");
    for (const bad of [
      "yetkin.ai",
      "site.yetkin.ai",
      "ornek.vercel.app",
      "localhost",
      "127.0.0.1",
      "https://ornek.com",
      "ornek.com/yol",
      "ornek.com:8080",
      "ornek isletme.com",
      "-ornek.com",
      "",
    ]) {
      expect(normalizeCustomDomain(bad)).toBeNull();
    }
  });

  it("platform hostları kenarda sorgulanmaz", () => {
    expect(isPlatformHost("yetkin.ai")).toBe(true);
    expect(isPlatformHost("www.yetkin.ai")).toBe(true);
    expect(isPlatformHost("localhost")).toBe(true);
    expect(isPlatformHost("ornekisletme.com")).toBe(false);
  });

  const targets = { cname: "cname.vercel-dns.com", a: "76.76.21.21" };
  const lookup = (cname: string[], a: string[]): DnsLookup => ({
    resolveCname: async () => cname,
    resolve4: async () => a,
  });

  it("CNAME veya A hedefi eşleşince doğrular; aksi halde doğrulamaz", async () => {
    expect(await verifyDomainDns("x.com", targets, lookup(["CNAME.vercel-dns.com."], []))).toEqual({
      verified: true,
      method: "cname",
    });
    expect(await verifyDomainDns("x.com", targets, lookup([], ["76.76.21.21"]))).toEqual({
      verified: true,
      method: "a",
    });
    const miss = await verifyDomainDns("x.com", targets, lookup(["baska.example."], ["1.2.3.4"]));
    expect(miss.verified).toBe(false);
  });

  it("DNS hatası istisna fırlatmaz", async () => {
    const failing: DnsLookup = {
      resolveCname: async () => {
        throw new Error("ENOTFOUND");
      },
      resolve4: async () => {
        throw new Error("ENOTFOUND");
      },
    };
    expect((await verifyDomainDns("x.com", targets, failing)).verified).toBe(false);
  });

  it("Vercel anahtarı yoksa çağrı yapılmaz; varsa projeye eklenir", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 })) as unknown as typeof fetch;
    expect(await attachDomainToVercel("x.com", {}, fetchImpl)).toEqual({ attempted: false });
    expect(fetchImpl).not.toHaveBeenCalled();

    const ok = await attachDomainToVercel(
      "x.com",
      { VERCEL_API_TOKEN: "t", VERCEL_PROJECT_ID: "prj", VERCEL_TEAM_ID: "team" },
      fetchImpl,
    );
    expect(ok).toEqual({ attempted: true, ok: true });
    const call = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [URL, RequestInit];
    expect(call[0].toString()).toBe("https://api.vercel.com/v10/projects/prj/domains?teamId=team");
    expect(JSON.parse(String(call[1].body))).toEqual({ name: "x.com" });
  });

  it("Vercel hataları sızdırmadan sonuca çevrilir", async () => {
    const env = { VERCEL_API_TOKEN: "gizli-token", VERCEL_PROJECT_ID: "prj" };
    const inUse = (async () =>
      new Response(JSON.stringify({ error: { code: "domain_already_in_use" } }), {
        status: 409,
      })) as unknown as typeof fetch;
    const result = await attachDomainToVercel("x.com", env, inUse);
    expect(result).toMatchObject({ attempted: true, ok: false });
    expect(JSON.stringify(result)).not.toContain("gizli-token");

    const down = (async () => {
      throw new Error("ağ yok");
    }) as unknown as typeof fetch;
    expect(await attachDomainToVercel("x.com", env, down)).toMatchObject({ attempted: true, ok: false });
  });
});

describe("Faz 2 — rotalar ve kenar", () => {
  it("yeni API rotaları oturum zorunlu ve kayıtlıdır", () => {
    for (const path of [
      "/api/tezgah/dukkan/publish",
      "/api/tezgah/dukkan/domain",
      "/api/tezgah/dukkan/visibility",
      "/api/tezgah/dukkan/delete",
      "/api/tezgah/dukkan/site-meta",
    ]) {
      expect(ROUTE_AUTH_MAP[path as keyof typeof ROUTE_AUTH_MAP]).toBe("session");
      expect(
        WEB_ONLY_WRITE_ROUTES.some((row) => row.method === "POST" && row.path === path),
      ).toBe(true);
    }
    for (const file of [
      "app/api/tezgah/dukkan/publish/route.ts",
      "app/api/tezgah/dukkan/domain/route.ts",
      "app/api/tezgah/dukkan/visibility/route.ts",
      "app/api/tezgah/dukkan/delete/route.ts",
      "app/api/tezgah/dukkan/site-meta/route.ts",
    ]) {
      const src = read(file);
      expect(src).toContain('export const auth = "session" as const;');
      expect(src).toContain("requireSession(request)");
      expect(src).toContain("tezgahHostingUser");
    }
  });

  it("kamu sayfa kum havuzlu iframe basar; allow-scripts / allow-same-origin yoktur", () => {
    const page = read("app/(hosted)/v/[slug]/page.tsx");
    expect(page).toContain("isHostedSiteLive");
    expect(page).toContain("srcDoc");
    expect(page).toContain("Bu site şu anda yayında değil");
    expect(page).toContain("application/ld+json");
    expect(page).toContain("buildHostedSiteJsonLd");
    expect(page).not.toMatch(/sandbox=\{?"[^"]*allow-scripts/);
    expect(page).not.toMatch(/SITE_SANDBOX\s*=\s*"[^"]*allow-(scripts|same-origin)/);
    // JSON-LD üst katmanda; iframe gövdesi srcDoc ile kalır (kullanıcı HTML enjekte edilmez).
    expect(page).toContain('type="application/ld+json"');
  });

  it("proxy özel alan adını /v/[slug] rotasına yeniden yazar", () => {
    const proxy = read("proxy.ts");
    expect(proxy).toContain("resolveVerifiedCustomDomainSlug");
    expect(proxy).toContain("`/v/${customDomainSlug}`");
    const edge = read("lib/tezgah/hosting/edge-domain.ts");
    expect(edge).toContain("domainVerified: true");
    expect(edge).toContain("isPlatformHost");
  });
});
