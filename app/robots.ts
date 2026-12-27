import type { MetadataRoute } from "next";
import { LEGAL_SITE_PATHS } from "@/lib/copy/legal-launch";
import {
  ROBOTS_ALLOW_COURSE_PATHS,
  ROBOTS_DISALLOW_PATHS,
  SITEMAP_STATIC_PATHS,
} from "@/lib/copy/seo";
import { isLiveBroadcastShutdownEnvActive } from "@/lib/kernel/http/live-broadcast-shutdown";

const CRAWL_AGENTS = ["*"] as const;

function visibleAllowPaths(paths: readonly string[]): string[] {
  return Array.from(new Set(paths)).filter((path) => !path.startsWith("/legal/"));
}

export default function robots(): MetadataRoute.Robots {
  if (isLiveBroadcastShutdownEnvActive()) {
    return {
      rules: {
        userAgent: [...CRAWL_AGENTS],
        allow: visibleAllowPaths(["/legal", ...LEGAL_SITE_PATHS, "/iletisim", "/hakkimizda"]),
        disallow: ["/"],
      },
      sitemap: "https://yetkin.ai/sitemap.xml",
    };
  }
  return {
    rules: {
      userAgent: [...CRAWL_AGENTS],
      allow: visibleAllowPaths([
        ...SITEMAP_STATIC_PATHS,
        "/legal",
        ...LEGAL_SITE_PATHS,
        ...ROBOTS_ALLOW_COURSE_PATHS,
      ]),
      disallow: [...ROBOTS_DISALLOW_PATHS],
    },
    sitemap: "https://yetkin.ai/sitemap.xml",
  };
}
