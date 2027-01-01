import type { MetadataRoute } from "next";
import { LEGAL_SITE_PATHS } from "@/lib/copy/legal-launch";
import {
  ROBOTS_ALLOW_COURSE_PATHS,
  ROBOTS_DISALLOW_PATHS,
  SITEMAP_STATIC_PATHS,
} from "@/lib/copy/seo";
import { isLiveBroadcastShutdownEnvActive } from "@/lib/kernel/http/live-broadcast-shutdown";

const CRAWL_AGENTS = ["*"] as const;

/**
 * Cloudflare Managed robots.txt'in canlıda bastığı içerik sinyali ve eğitim botu
 * engelleri uygulama kaynağına taşındı. Böylece operatör Bot Preference Sync'i
 * kapattığında iki ayrı `User-agent: *` grubu oluşmaz ve politika kaybolmaz.
 *
 * Operatör kapatma notu (deploy sonrası):
 * Cloudflare Dashboard → yetkin.ai → Security → Settings → "Bot traffic" süzgeci
 * → AI Crawler and Agent access policies → Enable Bot Preference Sync = Off → Save.
 * Bazı dashboard sürümlerinde aynı anahtar AI Crawl Control → robots.txt/Settings altındadır.
 */
const ROBOTS_CONTENT_SIGNAL = "search=yes,ai-train=no,use=reference" as const;

const AI_TRAINING_CRAWLER_GROUPS = [
  ["Amazonbot"],
  ["Applebot-Extended"],
  ["Bytespider"],
  ["CCBot"],
  ["ClaudeBot"],
  ["Diffbot"],
  ["Google-Extended"],
  ["GPTBot"],
  ["omgili"],
  ["anthropic-ai"],
  ["Claude-Web"],
  ["cohere-ai"],
  ["MistralAI-Training"],
  ["meta-externalagent"],
  ["GoogleOther"],
  ["Baiduspider"],
  ["PetalBot"],
  ["AwarioSmartBot", "AwarioRssBot"],
  ["Google-CloudVertexBot"],
  ["QualifiedBot"],
  ["Cotoyogi"],
  ["ICC-Crawler"],
  ["atlassian-bot"],
  ["FishBot"],
  ["BorderxBot"],
  ["NavuBot"],
  ["SemrushBot-SWA"],
  ["WARDBot"],
  ["magpie-crawler"],
  ["KimiBot"],
  ["CitibotSiteCrawler"],
] as const;

type RobotsRule = {
  userAgent: string | string[];
  allow?: string | string[];
  disallow?: string | string[];
  other?: Record<string, string | number | Array<string | number>>;
};

function withSingleWildcardAndAiCrawlerPolicy(rule: Omit<RobotsRule, "userAgent">): RobotsRule[] {
  return [
    {
      ...rule,
      userAgent: [...CRAWL_AGENTS],
      other: {
        "Content-Signal": ROBOTS_CONTENT_SIGNAL,
      },
    },
    ...AI_TRAINING_CRAWLER_GROUPS.map((group) => ({
      userAgent: [...group],
      disallow: "/",
    })),
  ];
}

function visibleAllowPaths(paths: readonly string[]): string[] {
  return Array.from(new Set(paths)).filter((path) => !path.startsWith("/legal/"));
}

export default function robots(): MetadataRoute.Robots {
  if (isLiveBroadcastShutdownEnvActive()) {
    return {
      rules: withSingleWildcardAndAiCrawlerPolicy({
        allow: visibleAllowPaths(["/legal", ...LEGAL_SITE_PATHS, "/iletisim", "/hakkimizda"]),
        disallow: ["/"],
      }),
      sitemap: "https://yetkin.ai/sitemap.xml",
    };
  }
  return {
    rules: withSingleWildcardAndAiCrawlerPolicy({
      allow: visibleAllowPaths([
        ...SITEMAP_STATIC_PATHS,
        "/legal",
        ...LEGAL_SITE_PATHS,
        ...ROBOTS_ALLOW_COURSE_PATHS,
      ]),
      disallow: [...ROBOTS_DISALLOW_PATHS],
    }),
    sitemap: "https://yetkin.ai/sitemap.xml",
  };
}
