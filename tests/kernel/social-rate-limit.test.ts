import { describe, expect, it } from "vitest";
import { HTTP_RATE_LIMITS, matchEdgeRateLimit } from "@/lib/kernel/security/http-rate-limit";

describe("sosyal kenar hız tavanı", () => {
  it("sosyal yazma yolları IP tavanına bağlanır", () => {
    for (const path of [
      "/api/admin/social",
      "/api/admin/social/publish",
      "/api/admin/social/reply",
      "/api/admin/social/inbound",
    ]) {
      expect(matchEdgeRateLimit(path, "POST")).toEqual(HTTP_RATE_LIMITS.socialWriteIp);
    }
    // PATCH ve DELETE de yazmadır; tavan atlanamaz.
    expect(matchEdgeRateLimit("/api/admin/social", "PATCH")).toEqual(
      HTTP_RATE_LIMITS.socialWriteIp,
    );
    expect(matchEdgeRateLimit("/api/admin/social", "DELETE")).toEqual(
      HTTP_RATE_LIMITS.socialWriteIp,
    );
  });

  it("sosyal okuma (GET) serbest kalır — masa açılışı tavan yemesin", () => {
    expect(matchEdgeRateLimit("/api/admin/social", "GET")).toBeNull();
  });

  it("Meta yorum webhook'u kendi tavanına bağlanır", () => {
    expect(matchEdgeRateLimit("/api/webhooks/meta/comments", "POST")).toEqual(
      HTTP_RATE_LIMITS.socialWebhookIp,
    );
  });

  it("OPTIONS hiçbir tavana girmez", () => {
    expect(matchEdgeRateLimit("/api/admin/social", "OPTIONS")).toBeNull();
  });
});
