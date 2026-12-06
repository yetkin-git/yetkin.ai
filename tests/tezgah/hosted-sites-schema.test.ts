import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  POSTGREST_WRITE_POLICY_FORBIDDEN,
  RLS_FORCE_TABLES,
} from "@/lib/kernel/security/rls-policy-registry";

const ROOT = process.cwd();

function readMigration(): string {
  const dir = join(ROOT, "prisma", "migrations");
  const name = readdirSync(dir).find((entry) => entry.endsWith("_hosted_sites"));
  if (!name) {
    throw new Error("hosted_sites migration eksik");
  }
  return readFileSync(join(dir, name, "migration.sql"), "utf8");
}

const schema = readFileSync(join(ROOT, "prisma", "schema", "tezgah.prisma"), "utf8");
const kernel = readFileSync(join(ROOT, "prisma", "schema", "kernel.prisma"), "utf8");

describe("Faz 2 — hosted_sites şeması", () => {
  it("Prisma modeli sahiplik, slug ve özel alan adı kolonlarını taşır", () => {
    const model = schema.match(/model HostedSite \{[\s\S]*?@@map\("hosted_sites"\)\s*\}/)?.[0] ?? "";
    expect(model).not.toBe("");
    expect(model).toMatch(/userId\s+String\s+@map\("user_id"\)/);
    expect(model).toMatch(/slug\s+String\s+@unique/);
    expect(model).toMatch(/customDomain\s+String\?\s+@unique\s+@map\("custom_domain"\)/);
    expect(model).toMatch(/domainVerified\s+Boolean\s+@default\(false\)\s+@map\("domain_verified"\)/);
    expect(model).toMatch(/onDelete: Cascade/);
    expect(kernel).toMatch(/hostedSites\s+HostedSite\[\]/);
  });

  it("migration slug, alan adı ve doğrulama kısıtlarını koyar", () => {
    const sql = readMigration();
    expect(sql).toContain('CREATE TABLE "hosted_sites"');
    expect(sql).toContain('CREATE UNIQUE INDEX "hosted_sites_slug_key"');
    expect(sql).toContain('CREATE UNIQUE INDEX "hosted_sites_custom_domain_key"');
    expect(sql).toMatch(/"tool_key" IN \('dukkan', 'mobil'\)/);
    expect(sql).toContain("hosted_sites_slug_shape");
    expect(sql).toContain("hosted_sites_custom_domain_shape");
    expect(sql).toContain("hosted_sites_domain_verified_needs_domain");
    expect(sql).toMatch(/!~ '\(\^\|\\\.\)yetkin\\\.ai\$'/);
  });

  it("FORCE RLS açıktır; owner SELECT tek kaynaktan gelir; PostgREST yazma politikası yoktur", () => {
    const sql = readMigration();
    expect(sql).toContain('ALTER TABLE "hosted_sites" ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('ALTER TABLE "hosted_sites" FORCE ROW LEVEL SECURITY');
    expect(sql).toContain("yetkin_seal_rls_policies_for_table('hosted_sites')");
    expect(sql).not.toMatch(/FOR INSERT/);
    expect(sql).not.toMatch(/FOR UPDATE/);
    expect(sql).not.toMatch(/FOR DELETE/);
    expect(POSTGREST_WRITE_POLICY_FORBIDDEN).toBe(true);
  });

  it("FORCE RLS sicili hosted_sites tablosunu içerir", () => {
    expect(RLS_FORCE_TABLES).toContain("hosted_sites");
  });

  it("slug ve alan adı biçim ifadeleri beklenen değerleri ayırır", () => {
    const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    expect(slug.test("ornek-isletme")).toBe(true);
    expect(slug.test("Ornek")).toBe(false);
    expect(slug.test("-a")).toBe(false);
    expect(slug.test("a--b")).toBe(false);

    const host = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
    expect(host.test("ornekisletme.com")).toBe(true);
    expect(host.test("www.ornekisletme.com.tr")).toBe(true);
    expect(host.test("ornek isletme.com")).toBe(false);
    expect(host.test("-ornek.com")).toBe(false);
    expect(host.test("localhost")).toBe(false);
  });
});
