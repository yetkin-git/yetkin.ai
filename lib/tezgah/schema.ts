import { z } from "zod";
import { ECOMMERCE_MARKET_DEFAULT, ECOMMERCE_MARKET_IDS } from "@/lib/tezgah/ecommerce/copy";

const brief = z.string().trim().min(2).max(1500);

export const TEZGAH_PROPOSAL_MODES = ["standard", "b2b", "summary"] as const;
export type TezgahProposalMode = (typeof TEZGAH_PROPOSAL_MODES)[number];

/** İstemci `maxLength` / `fieldIssue` ile birebir. */
export const TEZGAH_PROPOSAL_FIELD_LIMITS = {
  jobPost: 1500,
  expertise: 250,
  senderCompany: 120,
  clientCompany: 120,
  budgetOrTimeline: 240,
} as const;

/** İstemci `maxLength` / `fieldIssue` ile birebir. */
export const TEZGAH_ECOMMERCE_FIELD_LIMITS = {
  productName: 80,
  category: 80,
  features: 800,
  brand: 60,
  targetAudience: 100,
} as const;

const proposalExpertise = z.string().trim().min(2).max(TEZGAH_PROPOSAL_FIELD_LIMITS.expertise);
const proposalOptionalLine = (max: number) => z.string().trim().max(max).optional();
const ecommerceOptionalLine = (max: number) => z.string().trim().max(max).optional();

export const tezgahGenerateRequestSchema = z.discriminatedUnion("tool", [
  z.strictObject({
    tool: z.literal("ecommerce"),
    productName: z.string().trim().min(2).max(TEZGAH_ECOMMERCE_FIELD_LIMITS.productName),
    category: z.string().trim().max(TEZGAH_ECOMMERCE_FIELD_LIMITS.category),
    features: z.string().trim().min(2).max(TEZGAH_ECOMMERCE_FIELD_LIMITS.features),
    market: z.enum(ECOMMERCE_MARKET_IDS).default(ECOMMERCE_MARKET_DEFAULT),
    brand: ecommerceOptionalLine(TEZGAH_ECOMMERCE_FIELD_LIMITS.brand),
    targetAudience: ecommerceOptionalLine(TEZGAH_ECOMMERCE_FIELD_LIMITS.targetAudience),
  }),
  z.strictObject({
    tool: z.literal("proposal"),
    jobPost: brief,
    expertise: proposalExpertise,
    deliveryMode: z.enum(TEZGAH_PROPOSAL_MODES).default("standard"),
    senderCompany: proposalOptionalLine(TEZGAH_PROPOSAL_FIELD_LIMITS.senderCompany),
    clientCompany: proposalOptionalLine(TEZGAH_PROPOSAL_FIELD_LIMITS.clientCompany),
    budgetOrTimeline: proposalOptionalLine(TEZGAH_PROPOSAL_FIELD_LIMITS.budgetOrTimeline),
  }),
]);

export type TezgahGenerateRequest = z.infer<typeof tezgahGenerateRequestSchema>;
