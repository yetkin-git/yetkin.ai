import "server-only";

import { isSupabaseUserId } from "@/lib/kernel/auth/ids";
import { isSuperAdminActor, type SuperAdminActor } from "@/lib/kernel/auth/super-admin";
import {
  socialConnectionCards,
  type SocialBoardView,
  type SocialQueueQuery,
} from "@/lib/kernel/admin/social-desk";
import { loadMergedSocialEnv, readSocialCredentials, socialKeyReport } from "@/lib/kernel/admin/social-env";
import {
  buildSocialAutonomyView,
  isSocialAutopublishEnabled,
  socialDailyLimit,
  socialPlatformHourlyLimit,
} from "@/lib/kernel/admin/social-policy";
import { countPublishedToday, listSocialQueuePage, readSocialDailyReservations } from "@/lib/kernel/admin/social-write";
import { listSocialInboundMessages } from "@/lib/kernel/admin/social-inbound-write";
import { verifySocialConnections } from "@/lib/kernel/admin/social-verify";
import { logEvent } from "@/lib/kernel/observability/log";

export type SocialBoardResult =
  | { access: "forbidden" }
  | {
      access: "unavailable";
      connections: SocialBoardView["connections"];
      autonomy: SocialBoardView["autonomy"];
      inbound: SocialBoardView["inbound"];
      queue: SocialBoardView["queue"];
    }
  | { access: "ok"; board: SocialBoardView };

export async function loadSocialBoard(
  actor: SuperAdminActor,
  query: SocialQueueQuery = {},
): Promise<SocialBoardResult> {
  if (!isSupabaseUserId(actor.id) || !isSuperAdminActor(actor)) {
    return { access: "forbidden" };
  }
  const env = loadMergedSocialEnv();
  const report = socialKeyReport({
    ...env,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  });
  const autonomy = await loadAutonomyView();
  let health = null;
  try {
    health = await verifySocialConnections(readSocialCredentials(env));
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.board.health_failed",
      errorName: error instanceof Error ? error.name : "Error",
      reason: safeErrorReason(error),
    });
    health = null;
  }
  const connections = socialConnectionCards(report, health);
  const emptyQueue: SocialBoardView["queue"] = {
    items: [],
    page: 1,
    pageSize: 20,
    total: 0,
    status: "ALL",
    platform: "ALL",
  };
  try {
    const [queue, inbound] = await Promise.all([
      listSocialQueuePage(query),
      listSocialInboundMessages(40),
    ]);
    return {
      access: "ok",
      board: {
        connections,
        autonomy,
        inbound,
        items: queue.items,
        queue,
      },
    };
  } catch (error) {
    logEvent({
      level: "error",
      event: "social.board.load_failed",
      errorName: error instanceof Error ? error.name : "Error",
      reason: safeErrorReason(error),
      db: "social_post_queue_items",
    });
    return { access: "unavailable", connections, autonomy, inbound: [], queue: emptyQueue };
  }
}

async function loadAutonomyView(): Promise<SocialBoardView["autonomy"]> {
  const enabled = isSocialAutopublishEnabled();
  const dailyLimit = socialDailyLimit();
  let publishedToday = 0;
  try {
    const [reserved, published] = await Promise.all([
      readSocialDailyReservations(),
      countPublishedToday(),
    ]);
    publishedToday = Math.max(reserved, published);
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.board.autonomy_count_failed",
      errorName: error instanceof Error ? error.name : "Error",
      reason: safeErrorReason(error),
    });
    publishedToday = 0;
  }
  return buildSocialAutonomyView({
    enabled,
    dailyLimit,
    publishedToday,
    platformHourlyLimit: socialPlatformHourlyLimit(),
  });
}

function safeErrorReason(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/\s+/gu, " ").trim().slice(0, 200) || "unknown";
}
