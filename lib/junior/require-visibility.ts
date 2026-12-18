import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { canAccessJunior } from "@/lib/access";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { getSession } from "@/lib/kernel/auth/session";
import { jsonFail } from "@/lib/kernel/http/json";
import {
  isJuniorSubdomainHost,
  MAIN_SITE_HTTPS_ORIGIN,
} from "@/lib/kernel/http/junior-subdomain";
import { resolveRequestId } from "@/lib/kernel/http/request-id";

export const JUNIOR_VISIBILITY_DENIED = "Bu alan kapalı.";

function hostnameFromHeader(value: string | null): string {
  const first = value?.split(",")[0]?.trim() ?? "";
  if (!first) {
    return "";
  }
  try {
    return new URL(`http://${first}`).hostname;
  } catch {
    return first;
  }
}

export function juniorVisibilityRedirectTarget(input: {
  hasSession: boolean;
  hostname: string;
}): string {
  if (isJuniorSubdomainHost(input.hostname)) {
    return input.hasSession ? MAIN_SITE_HTTPS_ORIGIN : buildCitizenLoginHref("/junior");
  }
  return "/";
}

/** Sayfa kabuğu. Oturum yoksa veya e-posta listede değilse girişe/ana sayfaya iner. */
export async function redirectUnlessJuniorVisible(): Promise<void> {
  const session = await getSession();
  if (canAccessJunior(session?.email)) {
    return;
  }
  const headerList = await headers();
  const hostname = hostnameFromHeader(
    headerList.get("x-forwarded-host") ?? headerList.get("host"),
  );
  redirect(
    juniorVisibilityRedirectTarget({
      hasSession: session != null,
      hostname,
    }),
  );
}

/**
 * Junior API. Yetkisiz istek 404 döner ve çağıran sorguyu çalıştırmaz.
 * Yetkiliyse null.
 */
export function juniorVisibilityDenied(
  request: Request,
  email: string | null | undefined,
): Response | null {
  if (canAccessJunior(email)) {
    return null;
  }
  return jsonFail(JUNIOR_VISIBILITY_DENIED, 404, resolveRequestId(request), request);
}
