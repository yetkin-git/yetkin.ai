import type { AmountMinor } from "@/lib/kernel/money/amount-minor";
import type { CurrencyCode } from "@/lib/kernel/money/currency";
import type { PriceCatalogUnitType } from "@/lib/kernel/pricing/catalog";

/** PriceCatalogEntry satırının Super Admin projeksiyonu. Yazma PATCH /api/admin/catalog. */
export type SealedCatalogEntry = {
  id: string;
  moduleKey: string;
  unitKey: string;
  unitType: PriceCatalogUnitType;
  amountMinor: AmountMinor;
  currencyCode: CurrencyCode;
  isActive: boolean;
  minMinor: AmountMinor | null;
  maxMinor: AmountMinor | null;
  description: string | null;
  updatedBy: string | null;
  updatedAt: Date;
};

export type SealedPriceDecision = {
  id: string;
  catalogEntryId: string;
  moduleKey: string;
  unitKey: string;
  unitType: PriceCatalogUnitType;
  reasonCode: string;
  reason: string;
  oldMinor: AmountMinor;
  newMinor: AmountMinor;
  currencyCode: CurrencyCode;
  actorUserId: string;
  createdAt: Date;
};

export type AcademyCoursePublishRow = {
  slug: string;
  unitKey: string;
  isPublished: boolean;
};

export type AdminCatalogBoard =
  | { access: "forbidden" }
  | { access: "unavailable" }
  | {
      access: "ok";
      entries: SealedCatalogEntry[];
      decisions: SealedPriceDecision[];
      coursePublish: AcademyCoursePublishRow[];
    };

export type CatalogModuleGroup = {
  moduleKey: string;
  entries: SealedCatalogEntry[];
};

export const ADMIN_SURFACE_PATH = "/admin" as const;
/** Fiyat ve yayın tahtası. API yazımı `CATALOG_WRITE_PATH` üzerindedir. */
export const ADMIN_CATALOG_SURFACE_PATH = "/admin/catalog" as const;
export const CATALOG_WRITE_PATH = "/api/admin/catalog" as const;
export const COURSE_PUBLISH_PATH = "/api/admin/catalog/publish" as const;
export const FUNNEL_READ_PATH = "/api/admin/funnel" as const;
/** Operasyon konsolu. Yeni oda değildir; `/admin` sığınağının altıdır. */
export const ADMIN_OPS_SURFACE_PATH = "/admin/ops" as const;
export const ADMIN_OPS_GRANT_PATH = "/api/admin/ops/grant" as const;
export const ADMIN_OPS_REVOKE_PATH = "/api/admin/ops/certificate-revoke" as const;
export const ADMIN_OPS_GAP_REFUND_PATH = "/api/admin/ops/license-gap-refund" as const;
export const ADMIN_OPS_GAP_HEAL_PATH = "/api/admin/ops/license-gap-heal" as const;
/** B2B fırsat motoru. Yeni oda değildir; `/admin` sığınağının altıdır. */
export const ADMIN_B2B_SURFACE_PATH = "/admin/b2b" as const;
/** Ücretsiz araç lead masası. Yeni oda değildir; `/admin` sığınağının altıdır. */
export const ADMIN_LEADS_SURFACE_PATH = "/admin/leads" as const;
export const ADMIN_LEADS_PATH = "/api/admin/leads" as const;
/** Otonom outreach kokpiti. Yeni oda değildir; `/admin` sığınağının altıdır. */
export const ADMIN_OUTREACH_SURFACE_PATH = "/admin/outreach" as const;
export const ADMIN_OUTREACH_PATH = "/api/admin/outreach" as const;
export const ADMIN_OUTREACH_DRAFT_PATH = "/api/admin/outreach/[id]" as const;
export const ADMIN_OUTREACH_IMPORT_PATH = "/api/admin/outreach/import" as const;
export const ADMIN_OUTREACH_SEND_PATH = "/api/admin/outreach/send" as const;
export const ADMIN_AI_MODELS_PATH = "/api/admin/ai-models" as const;
export const ADMIN_B2B_PATH = "/api/admin/b2b" as const;
export const ADMIN_B2B_SEND_PATH = "/api/admin/b2b/send" as const;
export const ADMIN_B2B_REPLY_PATH = "/api/admin/b2b/reply" as const;
export const ADMIN_B2B_OFFER_PATH = "/api/admin/b2b" as const;
export const ADMIN_OPS_EMPLOYER_VERIFY_PATH = "/api/admin/ops/employer-verify" as const;
/** Sosyal yayın masası. Yeni oda değildir; `/admin` sığınağının altıdır. */
export const ADMIN_SOCIAL_SURFACE_PATH = "/admin/social" as const;
export const ADMIN_SOCIAL_PATH = "/api/admin/social" as const;
export const ADMIN_SOCIAL_PUBLISH_PATH = "/api/admin/social/publish" as const;
export const ADMIN_SOCIAL_REPLY_PATH = "/api/admin/social/reply" as const;
export const ADMIN_SOCIAL_INBOUND_PATH = "/api/admin/social/inbound" as const;
/** Destek masası. Yeni oda değildir; `/admin` sığınağının altıdır. */
export const ADMIN_SUPPORT_SURFACE_PATH = "/admin/support" as const;
export const ADMIN_SUPPORT_PATH = "/api/admin/support" as const;
/** Admin sığınak yönlendirmeleri — canlı CTA hedefleri. */
export const ADMIN_DASHBOARD_SHELTER_PATH = "/dashboard" as const;
export const ADMIN_ACADEMY_SHELTER_PATH = "/academy" as const;
/**
 * Kilitli Freelancer kamu yolu. Admin ve kamu CTA bunu basmaz.
 * Yüzey kilitliyken kenar 410 döner. Sabit, kapının adı olarak durur.
 */
export const ADMIN_FREELANCER_SHELTER_PATH = "/freelancer" as const;
