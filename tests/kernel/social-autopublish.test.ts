import { describe, expect, it } from "vitest";
import { readSocialAutopublishGate } from "@/lib/kernel/jobs/social-publish-hook";

describe("sosyal otonom kapı", () => {
  it("SOCIAL_AUTOPUBLISH_ENABLED kapalıyken engine_disabled döner ve platform çağrısı yok", async () => {
    const previous = process.env.SOCIAL_AUTOPUBLISH_ENABLED;
    const previousDb = process.env.DATABASE_URL;
    process.env.SOCIAL_AUTOPUBLISH_ENABLED = "false";
    process.env.DATABASE_URL = process.env.DATABASE_URL?.trim() || "postgresql://local/test";
    try {
      const gate = await readSocialAutopublishGate();
      expect(gate).toEqual({ skip: true, reason: "engine_disabled" });
    } finally {
      if (previous === undefined) {
        delete process.env.SOCIAL_AUTOPUBLISH_ENABLED;
      } else {
        process.env.SOCIAL_AUTOPUBLISH_ENABLED = previous;
      }
      if (previousDb === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previousDb;
      }
    }
  });

  it("DATABASE_URL yokken database_unconfigured döner", async () => {
    const previous = process.env.DATABASE_URL;
    const previousFlag = process.env.SOCIAL_AUTOPUBLISH_ENABLED;
    delete process.env.DATABASE_URL;
    process.env.SOCIAL_AUTOPUBLISH_ENABLED = "true";
    try {
      const gate = await readSocialAutopublishGate();
      expect(gate).toEqual({ skip: true, reason: "database_unconfigured" });
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
      if (previousFlag === undefined) {
        delete process.env.SOCIAL_AUTOPUBLISH_ENABLED;
      } else {
        process.env.SOCIAL_AUTOPUBLISH_ENABLED = previousFlag;
      }
    }
  });
});
