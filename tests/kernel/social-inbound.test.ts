import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  parseMetaCommentWebhook,
  parseXMentionsPayload,
  verifyMetaHubChallenge,
  verifyMetaHubSignature,
} from "@/lib/kernel/admin/social-inbound";
import { publishSocialInboundReply } from "@/lib/kernel/admin/social-inbound-reply";
import { DEFAULT_LINKEDIN_API_VERSION, type SocialCredentials } from "@/lib/kernel/admin/social-env";
import { GET as getMetaComments, POST as postMetaComments } from "@/app/api/(kernel)/webhooks/meta/comments/route";

const APP_SECRET = "meta-app-secret-value-123456";
const VERIFY_TOKEN = "meta-verify-token-value";

function emptyCreds(): SocialCredentials {
  return {
    linkedinAccessToken: null,
    linkedinOrganizationId: null,
    linkedinApiVersion: DEFAULT_LINKEDIN_API_VERSION,
    xApiKey: null,
    xApiSecret: null,
    xAccessToken: null,
    xAccessTokenSecret: null,
    metaAdsAccessToken: null,
    metaAppSecret: null,
    metaPageId: null,
    metaPageAccessToken: null,
    metaInstagramUserId: null,
  };
}

describe("social inbound (T2)", () => {
  it("Meta hub.challenge doğrular; yanlış jeton reddeder", () => {
    const ok = verifyMetaHubChallenge({
      mode: "subscribe",
      verifyToken: VERIFY_TOKEN,
      challenge: "challenge-123",
      expectedToken: VERIFY_TOKEN,
    });
    expect(ok).toEqual({ ok: true, challenge: "challenge-123" });

    const bad = verifyMetaHubChallenge({
      mode: "subscribe",
      verifyToken: "wrong-token-value",
      challenge: "challenge-123",
      expectedToken: VERIFY_TOKEN,
    });
    expect(bad.ok).toBe(false);
  });

  it("X-Hub-Signature-256 timingSafeEqual ile doğrular; imzasız reddeder", () => {
    const body = JSON.stringify({ object: "page", entry: [] });
    const hex = createHmac("sha256", APP_SECRET).update(body, "utf8").digest("hex");
    expect(verifyMetaHubSignature(body, `sha256=${hex}`, APP_SECRET)).toBe(true);
    expect(verifyMetaHubSignature(body, "", APP_SECRET)).toBe(false);
    expect(verifyMetaHubSignature(body, "sha256=deadbeef", APP_SECRET)).toBe(false);
    expect(verifyMetaHubSignature(body, `sha256=${hex}`, "")).toBe(false);
  });

  it("Meta FB/IG yorum payload'ını parse eder; aynı external_id üretir", () => {
    const fb = parseMetaCommentWebhook({
      object: "page",
      entry: [
        {
          time: 1_700_000_000,
          changes: [
            {
              field: "feed",
              value: {
                item: "comment",
                verb: "add",
                comment_id: "cmt_1",
                post_id: "post_1",
                message: "Fiyatı ne kadar?",
                from: { id: "u1", name: "Ali" },
              },
            },
          ],
        },
      ],
    });
    expect(fb).toHaveLength(1);
    expect(fb[0]?.externalId).toBe("meta:fb:cmt_1");
    expect(fb[0]?.platform).toBe("FACEBOOK");
    expect(fb[0]?.authorHandle).toBe("Ali");

    const ig = parseMetaCommentWebhook({
      object: "instagram",
      entry: [
        {
          time: 1_700_000_000,
          changes: [
            {
              field: "comments",
              value: {
                id: "ig_cmt_9",
                text: "Hibe kesin mi?",
                from: { id: "ig1", username: "esnaf" },
              },
            },
          ],
        },
      ],
    });
    expect(ig[0]?.externalId).toBe("meta:ig:ig_cmt_9");
    expect(ig[0]?.platform).toBe("INSTAGRAM");
    expect(ig[0]?.authorHandle).toBe("esnaf");
  });

  it("X mentions payload'ını parse eder; aynı mention.id aynı external_id verir", () => {
    const payload = {
      data: [
        {
          id: "tweet_42",
          text: "@yetkinai fiyat?",
          author_id: "99",
          created_at: "2026-11-28T12:00:00.000Z",
        },
      ],
      includes: { users: [{ id: "99", username: "kobi" }] },
    };
    const first = parseXMentionsPayload(payload);
    const second = parseXMentionsPayload(payload);
    expect(first[0]?.externalId).toBe("x:mention:tweet_42");
    expect(first[0]?.authorHandle).toBe("@kobi");
    expect(second[0]?.externalId).toBe(first[0]?.externalId);
  });

  it("kendi yanıtımız gelen kutuya düşmez (sonsuz yanıt döngüsü kapalı)", () => {
    const payload = {
      object: "page",
      entry: [
        {
          time: 1_700_000_000,
          changes: [
            {
              field: "feed",
              value: {
                item: "comment",
                verb: "add",
                comment_id: "cmt-self",
                post_id: "post_1",
                message: "İlgili sayfa: https://yetkin.ai/hibe",
                from: { id: "987654321", name: "yetkin.ai" },
              },
            },
          ],
        },
      ],
    };
    expect(parseMetaCommentWebhook(payload)).toHaveLength(1);
    expect(parseMetaCommentWebhook(payload, { selfIds: ["987654321"] })).toEqual([]);
    // Başka bir yazarın yorumu yine düşer.
    const other = JSON.parse(JSON.stringify(payload)) as typeof payload;
    other.entry[0]!.changes[0]!.value.from = { id: "111", name: "Esnaf" };
    expect(parseMetaCommentWebhook(other, { selfIds: ["987654321"] })).toHaveLength(1);
  });

  it("Meta `object: instagram` + `field: feed` yorumu Facebook diye etiketlenmez", () => {
    const payload = {
      object: "instagram",
      entry: [
        {
          time: 1_700_000_000,
          changes: [
            {
              field: "comments",
              value: { id: "ig_77", text: "Stok senkronu var mı?", from: { id: "u2" } },
            },
          ],
        },
      ],
    };
    const seeds = parseMetaCommentWebhook(payload);
    expect(seeds[0]?.platform).toBe("INSTAGRAM");
    expect(seeds[0]?.externalId).toBe("meta:ig:ig_77");
    expect(seeds[0]?.authorId).toBe("u2");
  });

  it("imzasız Meta POST 403; imzalı boş entry 200", async () => {
    const prevSecret = process.env.META_APP_SECRET;
    const prevVerify = process.env.META_WEBHOOK_VERIFY_TOKEN;
    const prevDb = process.env.DATABASE_URL;
    process.env.META_APP_SECRET = APP_SECRET;
    process.env.META_WEBHOOK_VERIFY_TOKEN = VERIFY_TOKEN;
    process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://local/test";

    try {
      const body = JSON.stringify({ object: "page", entry: [] });
      const unsigned = await postMetaComments(
        new Request("http://localhost/api/webhooks/meta/comments", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        }),
      );
      expect(unsigned.status).toBe(403);

      const hex = createHmac("sha256", APP_SECRET).update(body, "utf8").digest("hex");
      const signed = await postMetaComments(
        new Request("http://localhost/api/webhooks/meta/comments", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-hub-signature-256": `sha256=${hex}`,
          },
          body,
        }),
      );
      // DB yoksa 503, varsa 200 — imza geçtiği için 403 olmamalı
      expect(signed.status).not.toBe(403);

      const challenge = await getMetaComments(
        new Request(
          `http://localhost/api/webhooks/meta/comments?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=abc123`,
        ),
      );
      expect(challenge.status).toBe(200);
      expect(await challenge.text()).toBe("abc123");
    } finally {
      if (prevSecret === undefined) delete process.env.META_APP_SECRET;
      else process.env.META_APP_SECRET = prevSecret;
      if (prevVerify === undefined) delete process.env.META_WEBHOOK_VERIFY_TOKEN;
      else process.env.META_WEBHOOK_VERIFY_TOKEN = prevVerify;
      if (prevDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDb;
    }
  });

  it("taslak onaylanmadan platform yanıt çağrısı yapılmaz (anahtar yok → attempted false)", async () => {
    const outcome = await publishSocialInboundReply(
      {
        platform: "X",
        externalId: "x:mention:1",
        parentExternalId: "1",
        draft: "Merhaba, detay yetkin.ai/tezgah",
      },
      emptyCreds(),
      async () => {
        throw new Error("ağa çıkılmamalı");
      },
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.attempted).toBe(false);
    expect(outcome.reason).toContain("Anahtar Eksik");
  });

  it("ağırlıklı sınırı aşan X yanıtı kırpılmaz, reddedilir", async () => {
    let called = 0;
    const outcome = await publishSocialInboundReply(
      {
        platform: "X",
        externalId: "x:mention:1",
        parentExternalId: "1",
        draft: `${"a".repeat(280)} https://yetkin.ai/tezgah`,
      },
      {
        ...emptyCreds(),
        xApiKey: "x-api-key-value-1234",
        xApiSecret: "x-api-secret-value-1234",
        xAccessToken: "x-access-token-value-1234",
        xAccessTokenSecret: "x-access-secret-value-1234",
      },
      async () => {
        called += 1;
        return new Response("{}", { status: 201 });
      },
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.attempted).toBe(false);
    expect(outcome.reason).toContain("aşıyor");
    expect(called).toBe(0);
  });

  it("2000 karakteri aşan Meta yanıtı kırpılmaz, reddedilir", async () => {
    let called = 0;
    const outcome = await publishSocialInboundReply(
      {
        platform: "INSTAGRAM",
        externalId: "meta:ig:c1",
        parentExternalId: "media-1",
        draft: "a".repeat(2001),
      },
      { ...emptyCreds(), metaPageAccessToken: "meta-page-token-value-1234" },
      async () => {
        called += 1;
        return new Response("{}", { status: 200 });
      },
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.attempted).toBe(false);
    expect(outcome.reason).toContain("2000");
    expect(called).toBe(0);
  });
});
