import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  generateSocialPackage,
  socialGenerateFailNote,
  type SocialLlmFailClass,
} from "@/lib/kernel/admin/social-generate";
import {
  DEFAULT_LINKEDIN_API_VERSION,
  MIN_LINKEDIN_API_VERSION,
  mergeSocialEnv,
  parseSocialEnvText,
  readLinkedInApiVersion,
  readSocialCredentials,
  SOCIAL_ENV_KEYS,
  socialKeyReport,
  type SocialCredentials,
} from "@/lib/kernel/admin/social-env";
import {
  buildOAuth1Authorization,
  joinExternalPostIds,
  parseRetryAfterMs,
  publishSocialDraft,
  SOCIAL_EXTERNAL_POST_ID_MAX,
  type SocialFetch,
} from "@/lib/kernel/admin/social-publish";
import {
  composeBrandPackage,
  composeSocialReply,
  DEFAULT_SOCIAL_ORIGIN,
  parseSocialQueueQuery,
  publishTextIssue,
  resolveSocialOrigin,
  SOCIAL_MAX_PUBLISH_ATTEMPTS,
  SOCIAL_MODULE_LINKS,
  SOCIAL_MODULES,
  SOCIAL_ORIGIN,
  SOCIAL_POST_STATUSES,
  socialConnectionCards,
  socialCopyIsHonest,
  splitXFlood,
  validateSocialSchedule,
  xWeightedLength,
  type SocialDraft,
} from "@/lib/kernel/admin/social-desk";
import {
  isSocialAutopublishEnabled,
  socialDailyLimit,
  SOCIAL_DAILY_LIMIT_DEFAULT,
} from "@/lib/kernel/admin/social-policy";
import { verifyConnection } from "@/lib/kernel/admin/social-verify";
import {
  buildSocialPublishRequestedEventPayload,
  SOCIAL_PUBLISH_REQUESTED_EVENT,
} from "@/lib/kernel/jobs/inngest";
import { isProtectedCitizenPath } from "@/lib/kernel/security/edge-guard";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { RLS_FORCE_TABLES } from "@/lib/kernel/security/rls-policy-registry";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";

const TOKEN = "linkedin-token-value-123456";
const X_SECRET = "x-consumer-secret-value-xyz";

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

async function withGeminiKey(value: string | undefined, run: () => Promise<void>): Promise<void> {
  const previous = process.env.GEMINI_API_KEY;
  if (value === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = value;
  }
  try {
    await run();
  } finally {
    if (previous === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = previous;
    }
  }
}

describe("sosyal yayın masası", () => {
  it("her modül dört dürüst taslak üretir", () => {
    for (const socialModule of SOCIAL_MODULES) {
      const drafts = composeBrandPackage(socialModule);
      expect(drafts.map((draft) => draft.platform)).toEqual([
        "LINKEDIN",
        "INSTAGRAM",
        "FACEBOOK",
        "X",
      ]);
      for (const draft of drafts) {
        expect(draft.body).toContain(draft.targetUrl);
        expect(draft.body).not.toMatch(/kesin hibe|iş vaadi|garanti eder/i);
      }
    }
  });

  it("yorum taslağı fiyat uydurmaz ve sayfa linki taşır", () => {
    const reply = composeSocialReply({
      inbound: "Fiyatı ne kadar, hibe kesin mi?",
      module: "TUBITAK_1507",
    });
    expect(reply.draft).toContain("https://yetkin.ai/hibe");
    expect(reply.draft).toContain("bu taslakta yoktur");
    expect(reply.draft).not.toMatch(/\d+\s*TL|kesin hibe/i);
  });

  it("modül hedefleri kamuya açık yolda kalır; /panel/ yasaktır", () => {
    expect(SOCIAL_MODULE_LINKS.TUBITAK_1507).toBe(`${SOCIAL_ORIGIN}/hibe`);
    for (const socialModule of SOCIAL_MODULES) {
      const target = SOCIAL_MODULE_LINKS[socialModule];
      const path = new URL(target).pathname;
      expect(target).not.toMatch(/\/panel\//u);
      expect(isProtectedCitizenPath(path)).toBe(false);
    }
  });

  it("SOCIAL_ORIGIN env ile geçersiz kılınır; varsayılan canlı köken", () => {
    expect(resolveSocialOrigin({})).toBe(DEFAULT_SOCIAL_ORIGIN);
    expect(resolveSocialOrigin({ SOCIAL_ORIGIN: "https://staging.yetkin.ai" })).toBe(
      "https://staging.yetkin.ai",
    );
    expect(resolveSocialOrigin({ NEXT_PUBLIC_APP_URL: "https://preview.example.com/app" })).toBe(
      "https://preview.example.com",
    );
  });

  it("SOCIAL_ENV_KEYS ile .env.example birebir; ölü anahtar yok", () => {
    const example = readFileSync(join(process.cwd(), ".env.example"), "utf8");
    for (const key of SOCIAL_ENV_KEYS) {
      expect(example).toContain(`${key}=`);
    }
    expect(example).not.toContain("LINKEDIN_CLIENT_SECRET=");
    expect(example).not.toContain("META_ADS_ACCOUNT_ID=");
    expect(example).not.toContain("META_ADS_APP_ID=");
    expect(SOCIAL_ENV_KEYS).not.toContain("LINKEDIN_CLIENT_SECRET");
    expect(SOCIAL_ENV_KEYS).not.toContain("META_ADS_ACCOUNT_ID");
    expect(SOCIAL_ENV_KEYS).toContain("SOCIAL_ORIGIN");
  });

  it("kuyruk sorgu ayrıştırması durum/platform/sayfa okur", () => {
    const parsed = parseSocialQueueQuery({
      status: "draft",
      platform: "linkedin",
      page: "3",
      pageSize: "10",
    });
    expect(parsed).toEqual({
      status: "DRAFT",
      platform: "LINKEDIN",
      page: 3,
      pageSize: 10,
      includeArchived: false,
    });
  });

  it("LinkedIn API sürümü env'den okunur; boşsa varsayılan kullanılır", () => {
    expect(readLinkedInApiVersion(undefined)).toBe(DEFAULT_LINKEDIN_API_VERSION);
    expect(readLinkedInApiVersion("202609")).toBe("202609");
    expect(readLinkedInApiVersion("20261101")).toBe(DEFAULT_LINKEDIN_API_VERSION);
    expect(readLinkedInApiVersion("20261301")).toBe(DEFAULT_LINKEDIN_API_VERSION);
    expect(readLinkedInApiVersion("bad")).toBe(DEFAULT_LINKEDIN_API_VERSION);
    expect(readSocialCredentials({ LINKEDIN_API_VERSION: "202602" }).linkedinApiVersion).toBe(
      "202602",
    );
  });

  it("destek penceresinden düşmüş eski ay 426 üretmesin diye tabana çekilir", () => {
    // Canlı ölçüm (2026-11-29): 202512 ve öncesi tüm sürümler 426 NONEXISTENT_VERSION döndürdü,
    // 202601 desteklenen en eski ay. Eski aya sabitlenmiş env sessizce ölü kalmasın.
    expect(readLinkedInApiVersion("202512")).toBe(MIN_LINKEDIN_API_VERSION);
    expect(readLinkedInApiVersion("202510")).toBe(MIN_LINKEDIN_API_VERSION);
    expect(readLinkedInApiVersion("202307")).toBe(MIN_LINKEDIN_API_VERSION);
    expect(MIN_LINKEDIN_API_VERSION <= DEFAULT_LINKEDIN_API_VERSION).toBe(true);
  });

  it("yayımlanmamış gelecek ay 426 üretmesin diye yayımlanmış tavana iner", () => {
    // LinkedIn "latest" takma adı tanımaz; yayımlanmamış ay da 426 NONEXISTENT_VERSION döndürür.
    expect(readLinkedInApiVersion("209912")).toBe(DEFAULT_LINKEDIN_API_VERSION);
    expect(readLinkedInApiVersion("20991201")).toBe(DEFAULT_LINKEDIN_API_VERSION);
    // Tavan gelecekte olamaz: LinkedIn henüz yaşanmamış bir ayın sürümünü yayımlamaz.
    const now = new Date();
    const currentMonth = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    expect(DEFAULT_LINKEDIN_API_VERSION <= currentMonth).toBe(true);
    expect(readLinkedInApiVersion(DEFAULT_LINKEDIN_API_VERSION)).toBe(
      DEFAULT_LINKEDIN_API_VERSION,
    );
  });

  it("anahtar değerini karta yazmaz", () => {
    const env = {
      LINKEDIN_ACCESS_TOKEN: TOKEN,
      LINKEDIN_ORGANIZATION_ID: "12345678",
      LINKEDIN_CLIENT_ID: "client-id-value-123",
    };
    const report = socialKeyReport(env);
    const cards = socialConnectionCards(report);
    expect(JSON.stringify(cards)).not.toContain(TOKEN);
    expect(cards.find((card) => card.id === "linkedin")?.state).toBe("connected");
    expect(cards.find((card) => card.id === "x")?.state).toBe("missing");
    expect(readSocialCredentials(env).linkedinAccessToken).toBe(TOKEN);
  });

  it("META_APP_SECRET yokken Meta kartında appsecret_proof uyarısı görünür", () => {
    const report = socialKeyReport({
      META_PAGE_ID: "123456789012345",
      META_PAGE_ACCESS_TOKEN: "page-token-value-123456",
      META_INSTAGRAM_USER_ID: "17890000000000000",
    });
    expect(report.metaAppSecretPresent).toBe(false);
    const cards = socialConnectionCards(report);
    const meta = cards.find((card) => card.id === "meta");
    expect(meta?.detail).toContain("META_APP_SECRET yok");
    expect(meta?.detail).toContain("jeton bağlama kanıtı");
  });

  it("müze dosyası yalnız boş process anahtarını doldurur", () => {
    const parsed = parseSocialEnvText(
      '# yorum\nLINKEDIN_ACCESS_TOKEN="abc"\nX_API_KEY=\nX_API_SECRET=not-social-wait\n',
    );
    expect(parsed.LINKEDIN_ACCESS_TOKEN).toBe("abc");
    expect(parsed.X_API_KEY).toBeUndefined();
    const merged = mergeSocialEnv(
      { LINKEDIN_ACCESS_TOKEN: "from-process-token" },
      { LINKEDIN_ACCESS_TOKEN: "from-file-token", X_API_KEY: "file-x-key-value" },
    );
    expect(merged.LINKEDIN_ACCESS_TOKEN).toBe("from-process-token");
    expect(merged.X_API_KEY).toBe("file-x-key-value");
  });

  it("anahtar yokken ağa çıkmaz", async () => {
    let calls = 0;
    const fetchImpl: SocialFetch = async () => {
      calls += 1;
      return new Response("{}", { status: 500 });
    };
    const result = await publishSocialDraft(
      draftOf("LINKEDIN"),
      emptyCreds(),
      fetchImpl,
    );
    expect(result.ok).toBe(false);
    expect(result.attempted).toBe(false);
    expect(result.reason).toContain("Anahtar Eksik");
    expect(calls).toBe(0);
  });

  it("LinkedIn hata gövdesindeki jetonu gizler ve kimliksiz 201'i yayın saymaz", async () => {
    const creds = {
      ...emptyCreds(),
      linkedinAccessToken: TOKEN,
      linkedinOrganizationId: "12345678",
      linkedinApiVersion: "202609",
    };
    let seenVersion: string | null = null;
    const denied = await publishSocialDraft(
      draftOf("LINKEDIN"),
      creds,
      async () => new Response(`{"message":"bad ${TOKEN}"}`, { status: 401 }),
    );
    expect(denied.ok).toBe(false);
    expect(denied.attempted).toBe(true);
    expect(denied.reason).not.toContain(TOKEN);
    expect(denied.reason).toContain("[gizli]");
    const nameless = await publishSocialDraft(
      draftOf("LINKEDIN"),
      creds,
      async () => new Response("", { status: 201 }),
    );
    expect(nameless.ok).toBe(false);
    expect(nameless.reason).toContain("kimlik");
    const posted = await publishSocialDraft(
      draftOf("LINKEDIN"),
      creds,
      async (_url, init) => {
        const headers = new Headers(init?.headers);
        seenVersion = headers.get("LinkedIn-Version");
        return new Response("", { status: 201, headers: { "x-restli-id": "urn:li:share:1" } });
      },
    );
    expect(posted).toMatchObject({ ok: true, externalPostId: "urn:li:share:1" });
    expect(seenVersion).toBe("202609");

    const postedWithLegacy = await publishSocialDraft(
      draftOf("LINKEDIN"),
      { ...creds, linkedinApiVersion: "20261201" },
      async (_url, init) => {
        const headers = new Headers(init?.headers);
        seenVersion = headers.get("LinkedIn-Version");
        return new Response("", { status: 201, headers: { "x-restli-id": "urn:li:share:2" } });
      },
    );
    expect(postedWithLegacy).toMatchObject({ ok: true, externalPostId: "urn:li:share:2" });
    expect(seenVersion).toBe(DEFAULT_LINKEDIN_API_VERSION);
  });

  it("LinkedIn sağlık ucu emekli kaynak yolunu kullanmaz", () => {
    // `organizationalEntityAcls` emekliye ayrıldı; canlı ölçümde (2026-11-29) her sürümde
    // 426 NONEXISTENT_VERSION döndürüyordu. Yol yanlışken ayı düzeltmek 426'yı çözmez.
    const verify = readFileSync(join(process.cwd(), "lib/kernel/admin/social-verify.ts"), "utf8");
    expect(verify).toContain('"https://api.linkedin.com/rest/organizationAcls?q=roleAssignee"');
    expect(verify).not.toContain("/rest/organizationalEntityAcls");
  });

  it("LinkedIn 426'yı ham gövde yerine sürüm hatası olarak anlatır", async () => {
    const body = JSON.stringify({
      status: 426,
      code: "NONEXISTENT_VERSION",
      message: "Version 20261201 is not active",
    });
    const creds = {
      ...emptyCreds(),
      linkedinAccessToken: TOKEN,
      linkedinOrganizationId: "12345678",
    };
    const denied = await publishSocialDraft(
      draftOf("LINKEDIN"),
      creds,
      async () => new Response(body, { status: 426 }),
    );
    expect(denied.ok).toBe(false);
    expect(denied.attempted).toBe(true);
    expect(denied.reason).toContain("426");
    expect(denied.reason).toContain("LINKEDIN_API_VERSION");
    expect(denied.reason).not.toContain("NONEXISTENT_VERSION\":\"");
    expect(denied.reason).not.toContain(TOKEN);

    const health = await verifyConnection(
      "LINKEDIN",
      creds,
      async () => new Response(body, { status: 426 }),
    );
    expect(health.ok).toBe(false);
    if (!health.ok) {
      expect(health.attempted).toBe(true);
      expect(health.reason).toContain("sürüm");
      expect(health.reason).toContain(DEFAULT_LINKEDIN_API_VERSION);
      expect(health.reason).not.toContain("is not active");
    }
  });

  it("X imzası sırrı taşımaz ve kimlik dönerse yayını kabul eder", async () => {
    const header = buildOAuth1Authorization({
      method: "POST",
      url: "https://api.twitter.com/2/tweets",
      consumerKey: "consumer-key-value",
      consumerSecret: X_SECRET,
      token: "access-token-value",
      tokenSecret: "access-token-secret-value",
      nonce: "nonce",
      timestamp: "1700000000",
    });
    expect(header.startsWith("OAuth ")).toBe(true);
    expect(header).not.toContain(X_SECRET);
    expect(header).toContain("oauth_signature=");
    const creds = {
      ...emptyCreds(),
      xApiKey: "consumer-key-value",
      xApiSecret: X_SECRET,
      xAccessToken: "access-token-value",
      xAccessTokenSecret: "access-token-secret-value",
    };
    const result = await publishSocialDraft(
      { ...draftOf("X"), body: "Kısa not.\n---\nhttps://yetkin.ai/tezgah" },
      creds,
      async () => new Response(JSON.stringify({ data: { id: "99" } }), { status: 201 }),
    );
    expect(result.ok).toBe(true);
    expect(result.externalPostId).toBe("99,99");
  });

  it("X flood kimlikleri 200 karakterde kesilmez; şema tavanı 500'tir", () => {
    expect(SOCIAL_EXTERNAL_POST_ID_MAX).toBe(500);
    // 12 × 19 hane + 11 virgül ≈ 239 — eski 200 tavan ortadan keserdi.
    const ids = Array.from({ length: 12 }, (_, i) => `${i + 1}`.padStart(19, "9"));
    const joined = joinExternalPostIds(ids);
    expect(joined.length).toBeGreaterThan(200);
    expect(joined.length).toBeLessThanOrEqual(SOCIAL_EXTERNAL_POST_ID_MAX);
    expect(joined).toBe(ids.join(","));
    expect(joined.endsWith(ids[ids.length - 1]!)).toBe(true);
  });

  it("X kısmi yayında canlı kimlikleri korur ve yeniden denemede mükerrer atmaz", async () => {
    const creds = {
      ...emptyCreds(),
      xApiKey: "consumer-key-value",
      xApiSecret: X_SECRET,
      xAccessToken: "access-token-value",
      xAccessTokenSecret: "access-token-secret-value",
    };
    const flood = "Bir.\n---\nİki.\n---\nÜç.";
    let calls = 0;
    const partial = await publishSocialDraft(
      { ...draftOf("X"), body: flood },
      creds,
      async () => {
        calls += 1;
        if (calls === 1) {
          return new Response(JSON.stringify({ data: { id: "tw1" } }), { status: 201 });
        }
        return new Response(JSON.stringify({ detail: "rate" }), { status: 429 });
      },
    );
    expect(partial.ok).toBe(false);
    expect(partial.partial).toBe(true);
    expect(partial.rateLimited).toBe(true);
    expect(partial.retryAfterMs).toBeGreaterThan(0);
    expect(partial.externalPostId).toBe("tw1");
    expect(calls).toBe(2);

    const bodies: string[] = [];
    const resumed = await publishSocialDraft(
      { ...draftOf("X"), body: flood, existingExternalPostIds: "tw1" },
      creds,
      async (_url, init) => {
        bodies.push(String(init?.body ?? ""));
        const nextId = bodies.length === 1 ? "tw2" : "tw3";
        return new Response(JSON.stringify({ data: { id: nextId } }), { status: 201 });
      },
    );
    expect(resumed.ok).toBe(true);
    expect(resumed.externalPostId).toBe("tw1,tw2,tw3");
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toContain("İki.");
    expect(bodies[0]).toContain("in_reply_to_tweet_id");
    expect(bodies[0]).toContain("tw1");
    expect(bodies[1]).toContain("Üç.");
  });

  it("Instagram kap yoklaması bekler; IN_PROGRESS sonrası FINISHED kabul eder", async () => {
    const creds = {
      ...emptyCreds(),
      metaPageId: "123456789",
      metaPageAccessToken: "page-token-value-123",
      metaInstagramUserId: "17890000000000000",
    };
    const sleeps: number[] = [];
    let statusCalls = 0;
    const result = await publishSocialDraft(
      { ...draftOf("INSTAGRAM"), imageUrl: "https://cdn.example.com/a.jpg" },
      creds,
      async (url) => {
        const href = String(url);
        if (href.includes("/media_publish")) {
          return new Response(JSON.stringify({ id: "ig-pub-1" }), { status: 200 });
        }
        if (href.includes("/media") && !href.includes("status_code")) {
          return new Response(JSON.stringify({ id: "creation-1" }), { status: 200 });
        }
        statusCalls += 1;
        if (statusCalls <= 2) {
          return new Response(JSON.stringify({ status_code: "IN_PROGRESS" }), { status: 200 });
        }
        return new Response(JSON.stringify({ status_code: "FINISHED" }), { status: 200 });
      },
      {
        sleep: async (ms) => {
          sleeps.push(ms);
        },
        igPollDelayMs: 10,
      },
    );
    expect(result.ok).toBe(true);
    expect(result.externalPostId).toBe("ig-pub-1");
    expect(statusCalls).toBe(3);
    expect(sleeps).toEqual([10, 10]);
  });

  it("Instagram kapı beş kez IN_PROGRESS kalırsa anlamlı gerekçe döner", async () => {
    const creds = {
      ...emptyCreds(),
      metaPageId: "123456789",
      metaPageAccessToken: "page-token-value-123",
      metaInstagramUserId: "17890000000000000",
    };
    const result = await publishSocialDraft(
      { ...draftOf("INSTAGRAM"), imageUrl: "https://cdn.example.com/a.jpg" },
      creds,
      async (url) => {
        const href = String(url);
        if (href.includes("/media") && !href.includes("status_code")) {
          return new Response(JSON.stringify({ id: "creation-stuck" }), { status: 200 });
        }
        return new Response(JSON.stringify({ status_code: "IN_PROGRESS" }), { status: 200 });
      },
      { sleep: async () => undefined, igPollDelayMs: 1 },
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("5 yoklama");
    expect(result.reason).toContain("IN_PROGRESS");
  });

  it("Meta sayfa yapılandırması yoksa config_missing; reklam anahtarı fallback'i yok, ağa çıkılmaz", async () => {
    const creds = { ...emptyCreds(), metaAdsAccessToken: "meta-ads-token-value" };
    let calls = 0;
    const result = await publishSocialDraft(draftOf("FACEBOOK"), creds, async () => {
      calls += 1;
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    });
    expect(result.ok).toBe(false);
    // `/me/accounts` ilk-sayfa fallback'i kaldırıldı (SM-17): ağa hiç çıkılmaz.
    expect(result.attempted).toBe(false);
    expect(result.permanent).toBe(true);
    expect(result.reason).toContain("config_missing");
    expect(result.reason).not.toContain("meta-ads-token-value");
    expect(calls).toBe(0);
  });

  it("sayfa jetonu varsa Facebook kimliğini kaydeder", async () => {
    const creds = {
      ...emptyCreds(),
      metaPageId: "123456789",
      metaPageAccessToken: "page-token-value-123",
    };
    const result = await publishSocialDraft(
      draftOf("FACEBOOK"),
      creds,
      async () => new Response(JSON.stringify({ id: "123456789_1" }), { status: 200 }),
    );
    expect(result).toMatchObject({ ok: true, externalPostId: "123456789_1" });
  });

  it("platform 429 yanıtında rateLimited + Retry-After taşır", async () => {
    expect(parseRetryAfterMs("12")).toBe(12_000);
    expect(SOCIAL_MAX_PUBLISH_ATTEMPTS).toBe(3);
    expect(SOCIAL_POST_STATUSES).toContain("RETRY");
    expect(SOCIAL_POST_STATUSES).toContain("ARCHIVED");
    const creds = {
      ...emptyCreds(),
      metaPageId: "123456789",
      metaPageAccessToken: "page-token-value-123",
    };
    const result = await publishSocialDraft(draftOf("FACEBOOK"), creds, async () =>
      new Response(JSON.stringify({ error: "limit" }), {
        status: 429,
        headers: { "Retry-After": "7" },
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.rateLimited).toBe(true);
    expect(result.retryAfterMs).toBe(7_000);
    expect(result.reason).toContain("429");
    expect(result.reason).not.toContain("page-token-value-123");
  });

  it("Instagram görselsiz ağa çıkmaz", async () => {
    let calls = 0;
    const fetchImpl: SocialFetch = async () => {
      calls += 1;
      return new Response("{}", { status: 500 });
    };
    const result = await publishSocialDraft(
      draftOf("INSTAGRAM"),
      {
        ...emptyCreds(),
        metaPageId: "123456789",
        metaPageAccessToken: "page-token-value-123",
        metaInstagramUserId: "17890000000000000",
      },
      fetchImpl,
    );
    expect(result.attempted).toBe(false);
    expect(result.reason).toContain("görsel URL");
    expect(calls).toBe(0);
  });

  it("Gemini yoksa şablon, uyan modelde Gemini taslağı döner", async () => {
    await withGeminiKey(undefined, async () => {
      const pack = await generateSocialPackage({
        module: "AI_TEZGAH",
        userId: "11111111-1111-4111-8111-111111111111",
        invoke: async () => {
          throw new Error("çağrılmamalı");
        },
      });
      expect(pack.source).toBe("template");
      expect(pack.note).toContain("no-key");
      expect(pack.note).toContain("GEMINI_API_KEY");
    });
    await withGeminiKey("test-gemini-key-value", async () => {
      const good = composeBrandPackage("COMMERCE");
      const pack = await generateSocialPackage({
        module: "COMMERCE",
        userId: "11111111-1111-4111-8111-111111111111",
        invoke: async () => ({
          text: JSON.stringify({
            posts: good.map((draft) => ({
              platform: draft.platform,
              title: draft.title,
              body: draft.body,
              imagePrompt: draft.imagePrompt,
            })),
          }),
        }),
      });
      expect(pack.source).toBe("gemini");
      expect(pack.drafts).toHaveLength(4);
      const rejected = await generateSocialPackage({
        module: "COMMERCE",
        userId: "11111111-1111-4111-8111-111111111111",
        invoke: async () => ({ text: '{"posts":[]}' }),
      });
      expect(rejected.source).toBe("template");
      expect(rejected.note).toContain("invalid-output");
    });
  });

  it("LLM hata sınıfları ayrı not metinleri üretir", async () => {
    const classes: SocialLlmFailClass[] = ["timeout", "rate-limit", "invalid-output", "no-key"];
    for (const klass of classes) {
      expect(socialGenerateFailNote(klass)).toContain(`(${klass})`);
    }
    await withGeminiKey("test-gemini-key-value", async () => {
      const timeout = await generateSocialPackage({
        module: "COMMERCE",
        userId: "11111111-1111-4111-8111-111111111111",
        invoke: async () => ({ fail: "timeout" }),
      });
      expect(timeout.note).toContain("timeout");
      const rate = await generateSocialPackage({
        module: "COMMERCE",
        userId: "11111111-1111-4111-8111-111111111111",
        invoke: async () => ({ fail: "rate-limit" }),
      });
      expect(rate.note).toContain("rate-limit");
      const invalid = await generateSocialPackage({
        module: "COMMERCE",
        userId: "11111111-1111-4111-8111-111111111111",
        invoke: async () => ({ fail: "invalid-output" }),
      });
      expect(invalid.note).toContain("invalid-output");
    });
    expect(readFileSync(join(process.cwd(), "lib/kernel/admin/social-generate.ts"), "utf8")).toContain(
      "recordUsage: true",
    );
  });

  it("şema FORCE RLS ve admin uçları mühürlüdür", () => {
    const sql = readFileSync(
      join(process.cwd(), "prisma/migrations/20261115224500_social_post_queue/migration.sql"),
      "utf8",
    );
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("rls_deny_unscoped");
    expect(sql).toContain("USING (false)");
    expect(sql).not.toMatch(/FOR INSERT/);
    expect(sql).not.toMatch(/FOR UPDATE/);
    expect(sql).not.toMatch(/FOR DELETE/);
    const statusSql = readFileSync(
      join(
        process.cwd(),
        "prisma/migrations/20261128233000_social_post_publishing_partial/migration.sql",
      ),
      "utf8",
    );
    expect(statusSql).toContain("ADD VALUE IF NOT EXISTS 'PUBLISHING'");
    expect(statusSql).toContain("ADD VALUE IF NOT EXISTS 'PARTIAL'");
    const scheduleSql = readFileSync(
      join(
        process.cwd(),
        "prisma/migrations/20261129010000_social_autopublish_schedule/migration.sql",
      ),
      "utf8",
    );
    expect(scheduleSql).toContain("ADD VALUE IF NOT EXISTS 'BLOCKED'");
    expect(scheduleSql).toContain("scheduled_at");
    expect(scheduleSql).toContain("attempts");
    expect(scheduleSql).toContain("next_retry_at");
    expect(scheduleSql).toContain("last_attempt_at");
    expect(scheduleSql).toContain("auto_approved");
    expect(scheduleSql).toContain("social_post_queue_items_status_scheduled_at_idx");
    const resilienceSql = readFileSync(
      join(
        process.cwd(),
        "prisma/migrations/20261129140000_social_resilience_t3/migration.sql",
      ),
      "utf8",
    );
    expect(resilienceSql).toContain("ADD VALUE IF NOT EXISTS 'RETRY'");
    expect(resilienceSql).toContain("'social.publish'");
    expect(resilienceSql).toContain("'social.edit'");
    const archiveSql = readFileSync(
      join(process.cwd(), "prisma/migrations/20261129180000_social_queue_archived/migration.sql"),
      "utf8",
    );
    expect(archiveSql).toContain("ADD VALUE IF NOT EXISTS 'ARCHIVED'");
    expect(archiveSql).toContain("'social.archive'");
    const externalIdSql = readFileSync(
      join(
        process.cwd(),
        "prisma/migrations/20261129210000_social_external_id_and_auto_audit/migration.sql",
      ),
      "utf8",
    );
    expect(externalIdSql).toContain('ALTER COLUMN "external_post_id" TYPE VARCHAR(500)');
    expect(externalIdSql).toContain("'social.publish.auto'");
    expect(RLS_FORCE_TABLES).toContain("social_post_queue_items");
    expect(RLS_FORCE_TABLES).toContain("social_inbound_messages");
    expect(ROUTE_AUTH_MAP["/api/admin/social"]).toBe("admin");
    expect(ROUTE_AUTH_MAP["/api/admin/social/publish"]).toBe("admin");
    expect(ROUTE_AUTH_MAP["/api/admin/social/reply"]).toBe("admin");
    expect(ROUTE_AUTH_MAP["/api/admin/social/inbound"]).toBe("admin");
    expect(ROUTE_AUTH_MAP["/api/webhooks/meta/comments"]).toBe("webhook");
    for (const path of [
      "/api/admin/social",
      "/api/admin/social/publish",
      "/api/admin/social/reply",
      "/api/admin/social/inbound",
    ]) {
      expect(WEB_ONLY_WRITE_ROUTES.some((row) => row.path === path && row.status === "admin")).toBe(true);
    }
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.path === "/api/admin/social" && row.method === "DELETE" && row.status === "admin",
      ),
    ).toBe(true);
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.path === "/api/webhooks/meta/comments" && row.status === "hmac" && row.method === "POST",
      ),
    ).toBe(true);
    const inboundSql = readFileSync(
      join(process.cwd(), "prisma/migrations/20261129030000_social_inbound_messages/migration.sql"),
      "utf8",
    );
    expect(inboundSql).toContain("social_inbound_messages");
    expect(inboundSql).toContain("external_id");
    expect(inboundSql).toContain("FORCE ROW LEVEL SECURITY");
  });

  it("otonom şalter kapalıyken engelli sayılır; günlük tavan varsayılanı 4", () => {
    expect(isSocialAutopublishEnabled({})).toBe(false);
    expect(isSocialAutopublishEnabled({ SOCIAL_AUTOPUBLISH_ENABLED: "false" })).toBe(false);
    expect(isSocialAutopublishEnabled({ SOCIAL_AUTOPUBLISH_ENABLED: "1" })).toBe(true);
    expect(isSocialAutopublishEnabled({ SOCIAL_AUTOPUBLISH_ENABLED: "true" })).toBe(true);
    expect(socialDailyLimit({})).toBe(SOCIAL_DAILY_LIMIT_DEFAULT);
    expect(socialDailyLimit({ SOCIAL_DAILY_LIMIT: "8" })).toBe(8);
  });

  it("zamanlama doğrulaması ISO tarih ister", () => {
    const now = new Date("2026-11-29T12:00:00.000Z");
    const bad = validateSocialSchedule({ id: "draft-id-01", scheduledAt: "not-a-date" }, now);
    expect(bad.ok).toBe(false);
    const ok = validateSocialSchedule(
      { id: "draft-id-01", scheduledAt: "2026-12-01T09:00:00.000Z" },
      now,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.scheduledAt).toBe("2026-12-01T09:00:00.000Z");
    }
  });

  it("zamanlama geçmiş tarihi ve 90 günden uzağı reddeder", () => {
    const now = new Date("2026-11-29T12:00:00.000Z");
    const past = validateSocialSchedule(
      { id: "draft-id-01", scheduledAt: "2026-11-29T11:59:00.000Z" },
      now,
    );
    expect(past.ok).toBe(false);
    if (!past.ok) {
      expect(past.reason).toContain("gelecekte");
    }
    const far = validateSocialSchedule(
      { id: "draft-id-01", scheduledAt: "2027-06-01T00:00:00.000Z" },
      now,
    );
    expect(far.ok).toBe(false);
    if (!far.ok) {
      expect(far.reason).toContain("90 gün");
    }
  });

  it("X ağırlıklı uzunluk URL'yi 23 sayar ve emojiyi 2 sayar", () => {
    expect(xWeightedLength("https://yetkin.ai/tezgah")).toBe(23);
    expect(xWeightedLength("merhaba")).toBe(7);
    // Tek emoji kod noktası 1 değil 2 ağırlık taşır.
    expect(xWeightedLength("🙂")).toBe(2);
    // 256 düz + boşluk + 23 ağırlıklı link = 280 → sınırda geçer.
    const atLimit = `${"a".repeat(256)} https://yetkin.ai/hibe`;
    expect(xWeightedLength(atLimit)).toBe(280);
    expect(publishTextIssue("X", atLimit)).toBeNull();
    // 257 düz + boşluk + 23 = 281 → sınır aşımı.
    expect(publishTextIssue("X", `${"a".repeat(257)} https://yetkin.ai/hibe`)).toContain("281");
  });

  it("X flood'da yalnız noktalama taşıyan parça tweet sayılmaz", () => {
    expect(splitXFlood("Bir.\n---\n---\nİki.")).toEqual(["Bir.", "İki."]);
    expect(splitXFlood("---")).toEqual([]);
  });

  it("meşru «ödeme onaylandı» cümlesi vaat sayılmaz; hibe onayı sayılır", () => {
    expect(socialCopyIsHonest("Kart ödemesi onaylandı, makbuz e-postada.")).toBe(true);
    expect(socialCopyIsHonest("TÜBİTAK başvurunuz onaylandı.")).toBe(false);
    expect(socialCopyIsHonest("Hibe onaylandı, parayı gönderiyoruz.")).toBe(false);
  });

  it("süresi dolmuş jeton kartı kırmızıya çeker; verify ağa çıkmadan engeller", async () => {
    const report = socialKeyReport({
      LINKEDIN_ACCESS_TOKEN: TOKEN,
      LINKEDIN_ORGANIZATION_ID: "12345678",
    });
    const cards = socialConnectionCards(report, {
      linkedin: { ok: false, reason: "LinkedIn jetonu geçersiz veya süresi dolmuş. Yayın denenmez." },
      meta: { ok: null, reason: "skipped" },
      x: { ok: null, reason: "skipped" },
    });
    expect(cards.find((card) => card.id === "linkedin")?.state).toBe("blocked");
    expect(JSON.stringify(cards)).not.toContain(TOKEN);

    let calls = 0;
    let seenVerifyVersion: string | null = null;
    const denied = await verifyConnection(
      "LINKEDIN",
      {
        ...emptyCreds(),
        linkedinAccessToken: TOKEN,
        linkedinOrganizationId: "12345678",
        linkedinApiVersion: "20261201",
      },
      async (_url, init) => {
        calls += 1;
        const headers = new Headers(init?.headers);
        seenVerifyVersion = headers.get("LinkedIn-Version");
        return new Response("unauthorized", { status: 401 });
      },
    );
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.attempted).toBe(true);
      expect(denied.reason).toContain("süresi dolmuş");
    }
    expect(calls).toBe(1);
    expect(seenVerifyVersion).toBe(DEFAULT_LINKEDIN_API_VERSION);

    const missing = await verifyConnection("X", emptyCreds(), async () => {
      throw new Error("ağa çıkılmamalı");
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.attempted).toBe(false);
    }
  });

  it("T3 yazma yolu RETRY / logEvent / denetim / mükerrer taslak mühürlüdür", () => {
    const write = readFileSync(join(process.cwd(), "lib/kernel/admin/social-write.ts"), "utf8");
    expect(write).toContain('status: "RETRY"');
    expect(write).toContain("social.publish.ok");
    expect(write).toContain("social.publish.failed");
    expect(write).toContain('action: "social.publish"');
    expect(write).toContain('action: "social.publish.auto"');
    expect(write).toContain('action: "social.edit"');
    expect(write).toContain("SUPER_ADMIN_USER_ID");
    const publish = readFileSync(join(process.cwd(), "lib/kernel/admin/social-publish.ts"), "utf8");
    expect(publish).toContain("SOCIAL_EXTERNAL_POST_ID_MAX = 500");
    const joinFn = publish.slice(
      publish.indexOf("export function joinExternalPostIds"),
      publish.indexOf("async function publishLinkedIn"),
    );
    expect(joinFn).toContain("SOCIAL_EXTERNAL_POST_ID_MAX");
    expect(joinFn).not.toContain("200");
    const schema = readFileSync(join(process.cwd(), "prisma/schema/social.prisma"), "utf8");
    expect(schema).toMatch(/externalPostId[\s\S]*?@db\.VarChar\(500\)/u);
    expect(write).toContain("listSocialQueuePage");
    expect(write).toContain("archiveSocialQueueItem");
    expect(write).toContain("ops/ops-sosyal.md");
    expect(write).toContain("SOCIAL_MAX_PUBLISH_ATTEMPTS");
    expect(write).toContain("createdAt: { gte: dayStart }");
    const load = readFileSync(join(process.cwd(), "lib/kernel/admin/social-load.ts"), "utf8");
    expect(load).toContain("social.board.load_failed");
    expect(load).toContain("listSocialQueuePage");
    expect(load).not.toMatch(/catch\s*\{\s*return \{ access: "unavailable"/u);
    const route = readFileSync(join(process.cwd(), "app/api/(kernel)/admin/social/route.ts"), "utf8");
    expect(route).toContain("ForbiddenError");
    expect(route).toContain("DELETE");
    expect(route).not.toContain("ServiceUnavailableError");
  });

  it("403 kapsam eksikliğini jeton ölümüyle karıştırmaz", async () => {
    // LinkedIn 401 = jeton ölü, 403 = jeton canlı ama OAuth kapsamı yok. İkisini aynı
    // metne indirmek operatörü boşuna jeton rotasyonuna gönderiyordu.
    const outcome = await verifyConnection(
      "LINKEDIN",
      { ...emptyCreds(), linkedinAccessToken: TOKEN, linkedinOrganizationId: "12345678" },
      async () =>
        new Response(
          JSON.stringify({
            status: 403,
            serviceErrorCode: 100,
            code: "ACCESS_DENIED",
            message: "Not enough permissions to access: partnerApiOrganizationAcls.FINDER-roleAssignee.20261101",
          }),
          { status: 403 },
        ),
    );
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.attempted).toBe(true);
      expect(outcome.reason).toContain("403");
      expect(outcome.reason).toContain("yetkisi yok");
      expect(outcome.reason).toContain("kapsam");
      expect(outcome.reason).not.toContain("süresi dolmuş");
      expect(outcome.reason).not.toContain(TOKEN);
    }
  });

  it("Inngest sosyal otonom fonksiyonları ve kanca kayıtlıdır", async () => {
    const inngest = readFileSync(join(process.cwd(), "lib/kernel/jobs/inngest.ts"), "utf8");
    expect(inngest).toContain("socialPublishDue");
    expect(inngest).toContain("socialPublishSingle");
    expect(inngest).toContain("socialXMentionsPoll");
    // Idempotency satır kimliğine değil tur anahtarına bağlanır: kalıcı kimlik
    // RETRY/PARTIAL yeniden denemesini 24 saat yutardı.
    expect(inngest).toContain('idempotency: "event.data.attemptKey"');
    expect(inngest).toContain("triggers: [{ event: SOCIAL_PUBLISH_REQUESTED_EVENT }]");
    expect(inngest).not.toContain('idempotency: "event.data.id"');

    // Saatlik cron: günde 24 tur — 10 dk'lık frekans (144/gün) israfı kesildi (SM-01).
    expect(inngest).toContain('cron: "TZ=Europe/Istanbul 0 * * * *"');
    expect(inngest).not.toContain('cron: "TZ=Europe/Istanbul */10 * * * *"');
    // Tek snapshot: adımlar aynı turda `social_settings` yeniden okumaz.
    expect(inngest).toContain("const switches = gate.switches");

    const HOUR_MS = 60 * 60 * 1000;
    const baseWindowMs = 1_800_000_000_000 - (1_800_000_000_000 % HOUR_MS);
    const first = buildSocialPublishRequestedEventPayload("row-1", baseWindowMs + 1_000);
    const sameWindow = buildSocialPublishRequestedEventPayload("row-1", baseWindowMs + 59_000);
    const nextWindow = buildSocialPublishRequestedEventPayload("row-1", baseWindowMs + HOUR_MS);
    const expectedKey = `social-publish:row-1:${Math.floor(baseWindowMs / HOUR_MS)}`;
    expect(first).toEqual(sameWindow);
    expect(first.name).toBe("social/publish-requested");
    expect(first.id).toBe(expectedKey);
    expect(first.data).toEqual({ id: "row-1", attemptKey: expectedKey });
    expect(first).not.toHaveProperty("attemptKey");
    expect(nextWindow.data.attemptKey).not.toBe(expectedKey);
    expect(SOCIAL_PUBLISH_REQUESTED_EVENT.name).toBe("social/publish-requested");
    const validation = await SOCIAL_PUBLISH_REQUESTED_EVENT.schema["~standard"].validate(first.data);
    expect(validation.issues).toBeUndefined();
    const missingAttemptKey = await SOCIAL_PUBLISH_REQUESTED_EVENT.schema["~standard"].validate({
      id: "row-1",
    });
    expect(missingAttemptKey.issues).toBeDefined();
    expect(inngest).toContain("ids.map((id) => buildSocialPublishRequestedEventPayload(id))");
    expect(inngest).toContain("SOCIAL_PUBLISH_REQUESTED");
    expect(inngest).toContain("*/15 * * * *");
    const hook = readFileSync(
      join(process.cwd(), "lib/kernel/jobs/social-publish-hook.ts"),
      "utf8",
    );
    expect(hook).toContain("engine_disabled");
    expect(hook).toContain("daily_limit_reached");
    expect(hook).toContain("readSocialAutopublishGate");
    const inboundHook = readFileSync(
      join(process.cwd(), "lib/kernel/jobs/social-inbound-hook.ts"),
      "utf8",
    );
    expect(inboundHook).toContain("runSocialXMentionsPoll");
    expect(inboundHook).toContain("pollXMentions");
  });
});

function draftOf(platform: SocialDraft["platform"]) {
  const draft = composeBrandPackage("AI_TEZGAH").find((item) => item.platform === platform);
  if (!draft) {
    throw new Error(platform);
  }
  return { ...draft, imageUrl: null as string | null };
}
