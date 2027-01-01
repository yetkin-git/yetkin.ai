"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import type { Route } from "next";
import { GoogleContinueButton } from "@/components/auth/google-continue-button";
import { useIdempotencyKey } from "@/components/kernel/use-idempotency-key";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { parseBridgeKaynak } from "@/lib/kernel/contextual-bridge-params";
import { applyTezgahBridgeSeed, tezgahBridgeHintFor } from "@/lib/kernel/contextual-bridge-seed";
import { TETKIK_FREE_RULE_LINE } from "@/lib/copy/free-quota";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import {
  IconBriefcase,
  IconBuilding,
  IconCode,
  IconGrid,
  IconImage,
  IconMegaphone,
  IconPulse,
  IconSearch,
  IconSmartphone,
  IconStore,
} from "@/components/ui/icons";
import { Input, INPUT_SURFACE_CLASS, selectValueTypoClass } from "@/components/ui/input";
import { TetkikUrlField } from "@/components/tezgah/tetkik-url-field";
import { LinkButton } from "@/components/ui/link-button";
import { SmartTextarea } from "@/components/ui/smart-textarea";
import { Textarea } from "@/components/ui/textarea";
import { TezgahUpgradeCard } from "@/components/tezgah/upgrade-card";
import { TezgahGuestCheckoutCard } from "@/components/tezgah/guest-checkout-card";
import { TezgahFocusedChrome } from "@/components/tezgah/focused-chrome";
import {
  PortfolioAddButton,
  TezgahHistoryDrawer,
  TezgahOutputBridge,
  type TezgahHistoryItem,
} from "@/components/tezgah/output-portfolio";
import { EcommerceDraftTransfer } from "@/components/tezgah/ecommerce-draft-transfer";
import { PazaryeriProductsEditor } from "@/components/tezgah/pazaryeri-products-editor";
import { TezgahSurfaceSkeleton } from "@/components/tezgah/surface-skeleton";
import {
  DUKKAN_DEFAULT_LEVEL,
  DUKKAN_FILENAME,
  DUKKAN_ZIP_FILENAME,
  type DukkanLevelId,
  type DukkanSectorId,
} from "@/lib/tezgah/dukkan/copy";
import type { DukkanSealResult } from "@/lib/tezgah/dukkan/render";
import {
  normalizeDukkanEmail,
  normalizeDukkanHeroImage,
  normalizeDukkanLocation,
  normalizeDukkanWhatsapp,
  describeDukkanFaqIssue,
  describeDukkanPackagesIssue,
  describeDukkanReviewsIssue,
  parseDukkanServices,
} from "@/lib/tezgah/dukkan/schema";
import { MOBIL_FILENAME, MOBIL_ZIP_FILENAME } from "@/lib/tezgah/mobil/copy";
import type { MobilSealResult } from "@/lib/tezgah/mobil/render";
import { PAZARYERI_FILENAME, PAZARYERI_MAX_INPUT } from "@/lib/tezgah/pazaryeri/copy";
import { describePazaryeriProductsIssue } from "@/lib/tezgah/pazaryeri/parse";
import {
  REKLAM_FILE_STEM,
  REKLAM_GOOGLE_CSV_FILENAME,
  REKLAM_META_CSV_FILENAME,
} from "@/lib/tezgah/reklam/copy";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { TEZGAH_DESK_GROUPS, TEZGAH_START_LINE, TEZGAH_START_TOOL } from "@/lib/tezgah/desk-groups";
import { TEZGAH_EXAMPLES } from "@/lib/tezgah/examples";
import { clipFormSnapshot } from "@/lib/tezgah/form-snapshot";
import {
  MAX_GUEST_OUTPUTS,
  clearGuestOutputs,
  markGuestFirstOutputForMeasurement,
  readGuestOutputs,
  readTezgahDraft,
  rememberGuestOutput,
  writeTezgahDraft,
} from "@/lib/tezgah/guest-local";
import {
  dukkanDraftPublishableHtml,
  readDukkanLatestDraft,
  writeDukkanLatestDraft,
  type DukkanLatestDraftShop,
} from "@/lib/tezgah/dukkan/latest-draft";
import {
  TEZGAH_CATALOG_CLOSED_MESSAGE,
  TEZGAH_CREDIT_PACK_SIZE,
  TEZGAH_DESK_DEFAULT,
  TEZGAH_FREE_MONTHLY_CREDITS,
  TEZGAH_GUEST_QUOTA_MESSAGE,
  TEZGAH_MEMBER_PAID_MESSAGE,
  TEZGAH_MEMBER_QUOTA_MESSAGE,
  TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
  TEZGAH_TEMPLATE_QUOTA_LINE,
  TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE,
  TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE,
  TEZGAH_TETKIK_MEMBER_PAID_MESSAGE,
  TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE,
  isProStudioTool,
  isTezgahDeskTool,
  isTezgahQuotaExemptPool,
  parseTezgahToolParam,
  readDeskTaskId,
  readTezgahPrefill,
  resolveTezgahDeskTool,
  tezgahDeskHref,
  tezgahPoolForTool,
  tezgahRelocatedOsHref,
  tezgahToolAnchorPath,
  tezgahToolById,
  tezgahToolQuotaLineForLane,
  type TezgahField,
  type TezgahToolId,
} from "@/lib/tezgah/catalog";
import { buildProStudio, type ProStudioPack } from "@/lib/tezgah/pro/build";
import { TEZGAH_OUTPUT_CONTENT_MAX } from "@/lib/tezgah/pro/archive-guard";
import { studioSceneFromMarket } from "@/lib/tezgah/pro/options";
import { guessSaasWidgetFromFeature } from "@/lib/tezgah/pro/saas-builder";
import type { StudioPhotoDelivery } from "@/components/tezgah/pro-studio-preview";
import { TezgahOutputFeedbackBar } from "@/components/tezgah/output-feedback-bar";
import { buildEcommerceCsv } from "@/lib/tezgah/ecommerce/csv";
import { proposalHibeAnalysisHref, proposalKurumsalScreeningHref } from "@/lib/tezgah/proposal/bridges";
import { buildProposalDocx, buildProposalPdf } from "@/lib/tezgah/proposal/document";
import { proposalSharePayload } from "@/lib/tezgah/proposal/share";
import { ecommercePazaryeriHref, ecommerceReklamHref, ecommerceStudioPhotoHref } from "@/lib/tezgah/ecommerce/bridges";
import { ECOMMERCE_MARKET_DEFAULT } from "@/lib/tezgah/ecommerce/copy";
import { TEZGAH_ECOMMERCE_FIELD_LIMITS, TEZGAH_PROPOSAL_FIELD_LIMITS } from "@/lib/tezgah/schema";
import { encodeTetkikArchive } from "@/lib/tezgah/tetkik/archive";
import { tetkikDukkanBrief, tetkikExtractWhatsapp } from "@/lib/tezgah/tetkik/handoff";
import { normalizeTetkikSiteAddress } from "@/lib/tezgah/tetkik/site-address";
import type { TetkikReport } from "@/lib/tezgah/tetkik/types";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

type QuotaBody = {
  remaining: number;
  limit: number;
  guest: boolean;
  lane?: string;
  poolKey?: string;
  unlimited?: boolean;
  line?: string;
};

function mergeQuotaPatch(
  current: QuotaBody | null,
  data: {
    remaining?: number;
    limit?: number;
    guest?: boolean;
    lane?: string;
    unlimited?: boolean;
    line?: string;
    poolKey?: string;
  },
): QuotaBody {
  return {
    remaining: typeof data.remaining === "number" ? data.remaining : current?.remaining ?? 0,
    limit: typeof data.limit === "number" ? data.limit : current?.limit ?? 0,
    guest: typeof data.guest === "boolean" ? data.guest : current?.guest === true,
    lane: typeof data.lane === "string" ? data.lane : current?.lane,
    unlimited: typeof data.unlimited === "boolean" ? data.unlimited : current?.unlimited,
    poolKey: typeof data.poolKey === "string" ? data.poolKey : current?.poolKey,
    line: typeof data.line === "string" ? data.line : undefined,
  };
}

type TetkikPayload = TetkikReport & QuotaBody;

/**
 * Şablon araçları iki teslimat verir. `preview`: yalnız filigranlı `previewHtml` (tam HTML/ZIP
 * sunucuda tutulur). `full`: hak/kredi kapısı geçildi; HTML ve ZIP gövdede gelir.
 */
type DukkanPayload = QuotaBody & {
  tool: "dukkan";
  level?: DukkanLevelId;
  delivery: "preview" | "full";
  previewHtml: string;
  html: string | null;
  guide: string | null;
  zipBase64: string | null;
  seals: DukkanSealResult[];
  filename: typeof DUKKAN_FILENAME;
  zipFilename: typeof DUKKAN_ZIP_FILENAME;
};

type MobilPayload = QuotaBody & {
  tool: "mobil";
  delivery: "preview" | "full";
  previewHtml: string;
  html: string | null;
  manifest: string | null;
  guide: string | null;
  zipBase64: string | null;
  seals: MobilSealResult[];
  filename: typeof MOBIL_FILENAME;
  zipFilename: typeof MOBIL_ZIP_FILENAME;
};

/** Önizleme sonrası tam indirme için aynı form gövdesi sunucuya `delivery: "download"` ile yeniden gider. */
type ShopRequest = Record<string, string>;

type ReklamPayload = QuotaBody & {
  tool: "reklam";
  markdown: string;
  googleCsv: string;
  metaCsv: string;
  filename: typeof REKLAM_FILE_STEM;
  googleCsvFilename: typeof REKLAM_GOOGLE_CSV_FILENAME;
  metaCsvFilename: typeof REKLAM_META_CSV_FILENAME;
};

type PazaryeriPayload = QuotaBody & {
  tool: "pazaryeri";
  csv: string;
  filename: typeof PAZARYERI_FILENAME;
  columns: string[];
  rows: string[][];
};

type CatalogPreview = {
  columns: string[];
  rows: string[][];
  csv: string;
};

type TetkikHandoff = {
  kind: "dukkan" | "saas" | "reklam";
  businessName: string;
  pageTitle: string;
  url: string;
  detail: string;
  offer?: string;
};

const SURFACE_LOADING = <TezgahSurfaceSkeleton label="Önizleme hazırlanıyor" />;

/**
 * Ağır önizleme ve rapor yüzeyleri tembel yüklenir.
 *
 * Sorun (tespit §5.3): 1.400+ satırlık tek `"use client"` dosyası 10 aracı ve
 * 4 ağır önizlemeyi aynı anda indiriyordu — tek sekme açan kullanıcı hepsini
 * ödüyordu. Artık her yüzey kendi chunk'ında; indirme yalnız o araç seçilip
 * çıktı üretildiğinde başlar.
 *
 * `ssr: false` bilinçlidir: bu bloklar yalnız istemci durumundan (`shop`,
 * `catalog`, `pro`, `report`) doğar; sunucuda hiçbir zaman basılmaz. Sunucu
 * ön-render'ı bu yüzden kaybedilmez, boşa chunk da inmez.
 */

const DukkanPreview = dynamic(
  () => import("@/components/tezgah/dukkan-preview").then((mod) => mod.DukkanPreview),
  { ssr: false, loading: () => SURFACE_LOADING },
);

const MobilPreview = dynamic(
  () => import("@/components/tezgah/mobil-preview").then((mod) => mod.MobilPreview),
  { ssr: false, loading: () => SURFACE_LOADING },
);

const PazaryeriPreview = dynamic(
  () => import("@/components/tezgah/pazaryeri-preview").then((mod) => mod.PazaryeriPreview),
  { ssr: false, loading: () => SURFACE_LOADING },
);

const ProStudioPreview = dynamic(
  () => import("@/components/tezgah/pro-studio-preview").then((mod) => mod.ProStudioPreview),
  { ssr: false, loading: () => SURFACE_LOADING },
);

const TetkikReportView = dynamic(
  () => import("@/components/tezgah/tetkik-report").then((mod) => mod.TetkikReportView),
  { ssr: false, loading: () => <TezgahSurfaceSkeleton label="Analiz karnesi hazırlanıyor" lines={5} /> },
);

const ReklamPreview = dynamic(
  () => import("@/components/tezgah/reklam-preview").then((mod) => mod.ReklamPreview),
  { ssr: false, loading: () => SURFACE_LOADING },
);


function toolMark(id: TezgahToolId): { Icon: (props: { className?: string }) => ReactNode; chip: string } {
  switch (id) {
    case "proposal":
      return { Icon: IconBriefcase, chip: "bg-blue-50 text-blue-700" };
    case "tetkik":
      return { Icon: IconSearch, chip: "bg-slate-100 text-slate-700" };
    case "dukkan":
      return { Icon: IconBuilding, chip: "bg-amber-50 text-amber-700" };
    case "mobil":
      return { Icon: IconSmartphone, chip: "bg-teal-50 text-teal-700" };
    case "reklam":
      return { Icon: IconMegaphone, chip: "bg-rose-50 text-rose-700" };
    case "pazaryeri":
      return { Icon: IconGrid, chip: "bg-orange-50 text-orange-700" };
    case "studio-photo":
      return { Icon: IconImage, chip: "bg-pink-50 text-pink-700" };
    case "technical-drawing":
      return { Icon: IconPulse, chip: "bg-cyan-50 text-cyan-700" };
    case "saas-builder":
      return { Icon: IconCode, chip: "bg-indigo-50 text-indigo-700" };
    case "ecommerce":
      return { Icon: IconStore, chip: "bg-emerald-50 text-emerald-700" };
    case "grant":
      // Hibe dosyası kendi işletim sistemine taşındı (`tezgahRelocatedOsHref`).
      // Sayfa onu yönlendirdiği için tezgâh sekmesinde hiç görünmez; yine de
      // tip birliği dardır, bu yüzden güvenli bir varsayılan döner.
      return { Icon: IconStore, chip: "bg-slate-100 text-slate-600" };
  }
}

function fieldIssue(field: TezgahField, values: Record<string, string>): string | null {
  const value = (values[field.name] ?? "").trim();
  if (field.name === "category") {
    const max = TEZGAH_ECOMMERCE_FIELD_LIMITS.category;
    return value.length <= max ? null : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "productName") {
    const max = TEZGAH_ECOMMERCE_FIELD_LIMITS.productName;
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» alanını doldur (en az 2 karakter).`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "features") {
    const max = TEZGAH_ECOMMERCE_FIELD_LIMITS.features;
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» alanını doldur (en az 2 karakter).`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "brand") {
    const max = TEZGAH_ECOMMERCE_FIELD_LIMITS.brand;
    if (!value) {
      return null;
    }
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» en az 2 karakter olmalı.`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "targetAudience") {
    const max = TEZGAH_ECOMMERCE_FIELD_LIMITS.targetAudience;
    if (!value) {
      return null;
    }
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» en az 2 karakter olmalı.`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "url") {
    return normalizeTetkikSiteAddress(value) !== null ? null : "Site adresini https ile veya alan adı olarak yaz.";
  }
  if (field.optional && field.name === "businessName") {
    if (!value) {
      return null;
    }
    return value.length >= 2 && value.length <= 80
      ? null
      : value.length < 2
        ? `«${field.label}» en az 2 karakter olmalı.`
        : `«${field.label}» en fazla 80 karakter olabilir.`;
  }
  if (field.name === "packages") {
    if (!value) {
      return null;
    }
    return describeDukkanPackagesIssue(value);
  }
  if (field.name === "faq") {
    if (!value) {
      return null;
    }
    return describeDukkanFaqIssue(value);
  }
  if (field.name === "reviews") {
    if (!value) {
      return null;
    }
    return describeDukkanReviewsIssue(value);
  }
  if (field.name === "hours") {
    return value.length === 0 || (value.length >= 2 && value.length <= 120)
      ? null
      : "Çalışma saatleri 2 ile 120 karakter arasında olmalıdır.";
  }
  if (field.name === "heroImage") {
    if (!value) {
      return null;
    }
    if (!value.startsWith("https://") && !value.startsWith("data:image/")) {
      return "Geçerli bir https:// görsel adresi girin veya cihazdan PNG/JPEG/WebP yükleyin.";
    }
    return normalizeDukkanHeroImage(value) !== null
      ? null
      : "Geçerli bir https:// görsel adresi girin veya cihazdan PNG/JPEG/WebP yükleyin.";
  }
  if (field.name === "location") {
    if (!value) {
      return null;
    }
    return normalizeDukkanLocation(value) !== null
      ? null
      : "Açık adres (2–300 karakter) veya geçerli bir https:// Google Haritalar bağlantısı girin.";
  }
  if (field.name === "email") {
    if (!value) {
      return null;
    }
    return normalizeDukkanEmail(value) !== null
      ? null
      : "Geçerli bir e-posta adresi gir (örn. info@isletmen.com).";
  }
  if (field.name === "businessName" || field.name === "place") {
    if (field.optional && !value) {
      return null;
    }
    return value.length >= 2 && value.length <= 80
      ? null
      : value.length < 2
        ? `«${field.label}» alanını doldur (en az 2 karakter).`
        : `«${field.label}» en fazla 80 karakter olabilir.`;
  }
  if (field.name === "budgetTl") {
    if (!value) {
      return null;
    }
    const digits = value.replace(/[^\d]/g, "");
    return digits.length >= 1 && digits.length <= 8 ? null : `«${field.label}» alanına geçerli bir tutar yaz.`;
  }
  if (field.name === "jobPost") {
    const max = TEZGAH_PROPOSAL_FIELD_LIMITS.jobPost;
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» alanını doldur (en az 2 karakter).`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "expertise") {
    const max = TEZGAH_PROPOSAL_FIELD_LIMITS.expertise;
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» alanını doldur (en az 2 karakter).`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "senderCompany" || field.name === "clientCompany") {
    const max = TEZGAH_PROPOSAL_FIELD_LIMITS[field.name];
    if (!value) {
      return null;
    }
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» en az 2 karakter olmalı.`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.name === "budgetOrTimeline") {
    const max = TEZGAH_PROPOSAL_FIELD_LIMITS.budgetOrTimeline;
    if (!value) {
      return null;
    }
    return value.length >= 2 && value.length <= max
      ? null
      : value.length < 2
        ? `«${field.label}» en az 2 karakter olmalı.`
        : `«${field.label}» en fazla ${max} karakter olabilir.`;
  }
  if (field.optional) {
    return value.length === 0 || value.length >= 2 ? null : `«${field.label}» en az 2 karakter olmalı.`;
  }
  if (field.kind === "select") {
    return (field.options ?? []).some((option) => option.value === value)
      ? null
      : `Lütfen bir ${field.label.toLocaleLowerCase("tr-TR")} seçin.`;
  }
  if (field.name === "services") {
    const lines = value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length < 3) {
      return "En az 3 hizmet satırı girin (her satıra bir hizmet).";
    }
    if (lines.length > 5) {
      return "En fazla 5 hizmet satırı girebilirsin.";
    }
    return parseDukkanServices(value) !== null
      ? null
      : "Her hizmet satırı 2 ile 80 karakter arasında olmalıdır.";
  }
  if (field.name === "whatsapp") {
    const digits = value.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      return "WhatsApp numarası en az 10, en fazla 15 haneli olmalıdır (örn. 05XX XXX XX XX).";
    }
    return normalizeDukkanWhatsapp(value) !== null
      ? null
      : "WhatsApp numarası 10–11 haneli geçerli bir cep numarası olmalıdır (örn. 05XX XXX XX XX).";
  }
  if (field.name === "products") {
    if (value.length < 2) {
      return "«Ürün satırları» alanını doldur (en az 2 karakter).";
    }
    if (value.length > PAZARYERI_MAX_INPUT) {
      return `«Ürün satırları» en fazla ${PAZARYERI_MAX_INPUT} karakter olabilir.`;
    }
    return describePazaryeriProductsIssue(value);
  }
  if (field.name === "offer") {
    return value.length >= 2 && value.length <= 400 ? null : `«${field.label}» 2 ile 400 karakter arasında olmalı.`;
  }
  if (field.name === "employeeCount") {
    return /^\d{1,6}$/.test(value) && Number(value) <= 100_000
      ? null
      : `«${field.label}» alanına geçerli bir sayı yaz.`;
  }
  if (field.name === "companyAgeYears") {
    return /^\d{1,3}$/.test(value) && Number(value) <= 150
      ? null
      : `«${field.label}» alanına geçerli bir yıl yaz.`;
  }
  if (field.name === "widthPx" || field.name === "heightPx") {
    return /^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 8000
      ? null
      : `«${field.label}» 1 ile 8000 arasında olmalı.`;
  }
  if (field.name === "widthMm" || field.name === "heightMm" || field.name === "depthMm") {
    return /^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 10000
      ? null
      : `«${field.label}» 1 ile 10000 arasında olmalı.`;
  }
  if (field.name === "feature") {
    return value.length >= 2 && value.length <= 300 ? null : `«${field.label}» 2 ile 300 karakter arasında olmalı.`;
  }
  return value.length >= 2 ? null : `«${field.label}» alanını doldur (en az 2 karakter).`;
}

function fieldReady(field: TezgahField, values: Record<string, string>): boolean {
  return fieldIssue(field, values) === null;
}

const DUKKAN_ADVANCED_FIELD_NAMES = new Set([
  "heroImage",
  "location",
  "email",
  "packages",
  "hours",
  "faq",
  "reviews",
]);

/** Standart/Kurumsal vitrinde kullanılır; Basit seviyede gizlenir ve doğrulanmaz. */
const DUKKAN_RICH_ONLY_FIELD_NAMES = new Set(["packages", "faq", "reviews"]);

function dukkanRichFieldsVisible(level: string): boolean {
  return level === "standart" || level === "kurumsal";
}

function dukkanFieldActiveForLevel(fieldName: string, level: string): boolean {
  if (!DUKKAN_RICH_ONLY_FIELD_NAMES.has(fieldName)) {
    return true;
  }
  return dukkanRichFieldsVisible(level);
}

function dukkanIssueSummaryLabel(field: TezgahField): string {
  const cut = field.label.indexOf(" (");
  return (cut === -1 ? field.label : field.label.slice(0, cut)).trim();
}

const DUKKAN_ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const DUKKAN_MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
const DUKKAN_HERO_MAX_WIDTH_PX = 640;
const DUKKAN_HERO_WEBP_QUALITY = 0.72;
const DUKKAN_HERO_MAX_OUTPUT_BYTES = 80 * 1024;

function dukkanHeroDataUrlByteLength(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] ?? "";
  return Math.floor((base64.length * 3) / 4);
}

async function compressDukkanHeroImage(file: File): Promise<string> {
  if (!DUKKAN_ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Yalnızca PNG, JPEG veya WebP görsel yükleyebilirsin.");
  }
  if (file.size <= 0 || file.size > DUKKAN_MAX_IMAGE_FILE_BYTES) {
    throw new Error("Görsel boyutu en fazla 5 MB olabilir.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Görsel okunamadı."));
      el.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth || 1;
    const naturalHeight = img.naturalHeight || 1;
    const scale = Math.min(1, DUKKAN_HERO_MAX_WIDTH_PX / naturalWidth);
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Görsel işlenemedi.");
    }
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/webp", DUKKAN_HERO_WEBP_QUALITY);
    if (
      dukkanHeroDataUrlByteLength(dataUrl) > DUKKAN_HERO_MAX_OUTPUT_BYTES ||
      !normalizeDukkanHeroImage(dataUrl)
    ) {
      throw new Error("Görsel çok büyük. Daha küçük bir görsel seçin veya https:// URL girin.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function DukkanHeroImagePreview({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="flex h-24 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-center text-xs text-[var(--muted)]"
        data-dukkan-hero-image-placeholder=""
      >
        Görsel önizlenemiyor
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-soft)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- kullanıcı vitrin URL / data URL önizlemesi */}
      <img
        src={src}
        alt="Vitrin görseli önizlemesi"
        className="h-24 w-full object-cover"
        data-dukkan-hero-image-preview=""
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function InlineSpinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={cn("animate-spin", className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
      <path
        className="opacity-85"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"
      />
    </svg>
  );
}

function tezgahCoachContext(toolId: TezgahToolId, fieldName: string): "hibe" | "ecommerce" | "tezgah" {
  if (toolId === "grant" || fieldName === "project") {
    return "hibe";
  }
  if (toolId === "ecommerce" || fieldName === "features" || fieldName === "products") {
    return "ecommerce";
  }
  return "tezgah";
}

function tezgahCoachEnabled(toolId: TezgahToolId): boolean {
  return toolId === "proposal" || toolId === "ecommerce" || toolId === "grant";
}

function groupTenDigits(digits: string): string {
  return [
    digits.slice(0, 3),
    digits.slice(3, 6),
    digits.slice(6, 8),
    digits.slice(8, 10),
  ]
    .filter(Boolean)
    .join(" ");
}

function groupElevenLocalDigits(digits: string): string {
  return [
    digits.slice(0, 4),
    digits.slice(4, 7),
    digits.slice(7, 9),
    digits.slice(9, 11),
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Türkiye cep telefonu canlı biçimlendirici:
 * - `05XX XXX XX XX` (en fazla 11 yerel rakam)
 * - 10 hane yazıldığında başına `0` ekler (`0532 450 45 45`)
 * - `+90` ile başlarsa `+90 5XX XXX XX XX` (en fazla 12 rakam)
 */
export function formatTurkishMobileInput(raw: string): string {
  const trimmed = raw.trimStart();
  if (!trimmed) {
    return "";
  }
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    if (!digits) {
      return "+";
    }
    if (digits === "9") {
      return "+9";
    }
    if (digits.startsWith("90")) {
      const capped = digits.slice(0, 12);
      const local = capped.slice(2);
      return local ? `+90 ${groupTenDigits(local)}` : "+90";
    }
    return `+${digits.slice(0, 12)}`;
  }
  if (!digits) {
    return "";
  }
  if (digits.startsWith("90") && digits.length > 10) {
    const capped = digits.slice(0, 12);
    const local = capped.slice(2);
    return local ? `+90 ${groupTenDigits(local)}` : "+90";
  }
  if (digits.startsWith("0")) {
    return groupElevenLocalDigits(digits.slice(0, 11));
  }
  const local = digits.slice(0, 10);
  if (local.length === 10) {
    return groupElevenLocalDigits(`0${local}`);
  }
  return groupTenDigits(local);
}

function FieldControl({
  field,
  value,
  onChange,
  onBlur,
  toolId,
  invalid = false,
}: {
  field: TezgahField;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  toolId: TezgahToolId;
  invalid?: boolean;
}) {
  if (field.kind === "textarea") {
    if (toolId === "pazaryeri" && field.name === "products") {
      return (
        <PazaryeriProductsEditor
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          invalid={invalid}
        />
      );
    }
    const maxLength =
      field.name === "jobPost"
        ? TEZGAH_PROPOSAL_FIELD_LIMITS.jobPost
        : field.name === "features"
          ? TEZGAH_ECOMMERCE_FIELD_LIMITS.features
        : field.name === "services" || field.name === "packages" || field.name === "faq" || field.name === "reviews"
        ? 450
        : field.name === "offer"
          ? 400
          : field.name === "products"
            ? PAZARYERI_MAX_INPUT
            : field.name === "project"
              ? 1500
              : field.name === "scheduleWindows"
                ? 500
                : field.name === "investmentAmounts"
                  ? 400
                  : field.name === "feature"
                    ? 300
                    : undefined;
    if (toolId === "dukkan") {
      return (
        <div className="mt-1">
          <Textarea
            name={field.name}
            value={value}
            placeholder={field.placeholder}
            rows={field.name === "services" ? 4 : 3}
            maxLength={maxLength}
            aria-invalid={invalid || undefined}
            className={cn(
              "text-sm font-medium text-slate-900 not-italic placeholder:font-normal placeholder:text-slate-400",
              invalid ? "border-[var(--rose)] focus:border-[var(--rose)]" : "",
            )}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
          />
        </div>
      );
    }
    const ideaField = field.name === "project";
    return (
      <div className="mt-1">
        <SmartTextarea
          context={tezgahCoachContext(toolId, field.name)}
          coachEnabled={tezgahCoachEnabled(toolId)}
          name={field.name}
          value={value}
          placeholder={field.placeholder}
          rows={field.name === "products" ? 8 : 5}
          maxLength={maxLength}
          softHint={
            ideaField
              ? "Daha doğru sonuç için ne yapacağını birkaç kelimeyle daha aç."
              : "Biraz daha detay ekleyin…"
          }
          readyHint={ideaField ? "✓ İş fikrin analiz için hazır." : "✓ Temel detaylar yeterli"}
          className="text-sm font-medium text-slate-900"
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      </div>
    );
  }
  if (field.kind === "select") {
    return (
      <select
        className={cn(
          "mt-1",
          INPUT_SURFACE_CLASS,
          "text-sm",
          selectValueTypoClass(value),
          invalid ? "border-[var(--rose)] focus:border-[var(--rose)]" : "",
        )}
        name={field.name}
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      >
        <option value="">{field.placeholder}</option>
        {(field.options ?? []).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  if (toolId === "tetkik" && field.name === "url") {
    return (
      <TetkikUrlField
        name={field.name}
        value={value}
        placeholder={field.placeholder}
        onChange={onChange}
      />
    );
  }
  const isHeroImage = field.name === "heroImage";
  return (
    <Input
      name={field.name}
      type={field.name === "whatsapp" ? "tel" : "text"}
      inputMode={field.name === "whatsapp" ? "tel" : field.name === "url" ? "url" : undefined}
      autoComplete={field.name === "whatsapp" ? "tel" : isHeroImage ? "off" : undefined}
      spellCheck={isHeroImage ? false : undefined}
      value={value}
      placeholder={field.placeholder}
      aria-invalid={invalid || undefined}
      className={cn(
        "text-sm font-medium text-slate-900",
        invalid ? "border-[var(--rose)] focus:border-[var(--rose)]" : "",
      )}
      maxLength={
        field.name === "url"
          ? 300
          : field.name === "expertise"
            ? TEZGAH_PROPOSAL_FIELD_LIMITS.expertise
            : field.name === "senderCompany"
              ? TEZGAH_PROPOSAL_FIELD_LIMITS.senderCompany
              : field.name === "clientCompany"
                ? TEZGAH_PROPOSAL_FIELD_LIMITS.clientCompany
                : field.name === "budgetOrTimeline"
                  ? TEZGAH_PROPOSAL_FIELD_LIMITS.budgetOrTimeline
          : field.name === "brand"
            ? TEZGAH_ECOMMERCE_FIELD_LIMITS.brand
            : field.name === "targetAudience"
              ? TEZGAH_ECOMMERCE_FIELD_LIMITS.targetAudience
          : field.name === "businessName" ||
              field.name === "category" ||
              field.name === "place" ||
              field.name === "productName"
            ? 80
            : field.name === "hours"
              ? 120
              : field.name === "whatsapp"
                ? 32
                : field.name === "employeeCount"
                  ? 6
                  : field.name === "companyAgeYears"
                    ? 3
                    : field.name === "widthPx" ||
                        field.name === "heightPx" ||
                        field.name === "widthMm" ||
                        field.name === "heightMm" ||
                        field.name === "depthMm"
                      ? 5
                      : undefined
      }
      onChange={(event) =>
        onChange(
          field.name === "whatsapp"
            ? formatTurkishMobileInput(event.target.value)
            : event.target.value,
        )
      }
      onBlur={onBlur}
    />
  );
}

function isTetkikPayload(data: unknown): data is TetkikPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const row = data as Partial<TetkikPayload>;
  const analysisOk = row.analysis === undefined || row.analysis === null || typeof row.analysis === "object";
  const techSeoOk = row.techSeo === undefined || Array.isArray(row.techSeo);
  const snippetOk =
    row.pageSnippet === undefined || (typeof row.pageSnippet === "object" && row.pageSnippet !== null);
  return (
    row.tool === "tetkik" &&
    typeof row.score === "number" &&
    typeof row.narrative === "string" &&
    typeof row.disclaimer === "string" &&
    Array.isArray(row.checks) &&
    typeof row.remaining === "number" &&
    typeof row.limit === "number" &&
    analysisOk &&
    techSeoOk &&
    snippetOk
  );
}

function isReklamPayload(data: unknown): data is ReklamPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const row = data as Partial<ReklamPayload>;
  return (
    row.tool === "reklam" &&
    typeof row.markdown === "string" &&
    row.markdown.length > 0 &&
    typeof row.googleCsv === "string" &&
    row.googleCsv.length > 0 &&
    typeof row.metaCsv === "string" &&
    row.metaCsv.length > 0 &&
    row.filename === REKLAM_FILE_STEM &&
    row.googleCsvFilename === REKLAM_GOOGLE_CSV_FILENAME &&
    row.metaCsvFilename === REKLAM_META_CSV_FILENAME &&
    typeof row.remaining === "number" &&
    typeof row.limit === "number"
  );
}

function isPazaryeriPayload(data: unknown): data is PazaryeriPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const row = data as Partial<PazaryeriPayload>;
  return (
    row.tool === "pazaryeri" &&
    typeof row.csv === "string" &&
    row.csv.length > 0 &&
    row.filename === PAZARYERI_FILENAME &&
    Array.isArray(row.columns) &&
    row.columns.every((column) => typeof column === "string") &&
    Array.isArray(row.rows) &&
    row.rows.every((line) => Array.isArray(line) && line.every((cell) => typeof cell === "string")) &&
    typeof row.remaining === "number" &&
    typeof row.limit === "number"
  );
}

/** Önizlemede tam çıktı alanları `null` olmalıdır; tam teslimatta hepsi dolu olmalıdır. */
function isTemplateDelivery(
  delivery: unknown,
  previewHtml: unknown,
  html: unknown,
  zipBase64: unknown,
  guide: unknown,
): boolean {
  if (typeof previewHtml !== "string" || previewHtml.length === 0) {
    return false;
  }
  if (delivery === "preview") {
    return html === null && zipBase64 === null && guide === null;
  }
  return (
    delivery === "full" &&
    typeof html === "string" &&
    html.length > 0 &&
    typeof guide === "string" &&
    typeof zipBase64 === "string" &&
    zipBase64.length > 0
  );
}

function isDukkanPayload(data: unknown): data is DukkanPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const row = data as Partial<DukkanPayload>;
  return (
    row.tool === "dukkan" &&
    isTemplateDelivery(row.delivery, row.previewHtml, row.html, row.zipBase64, row.guide) &&
    Array.isArray(row.seals) &&
    row.seals.length > 0 &&
    row.seals.every(
      (seal) =>
        seal &&
        typeof seal === "object" &&
        typeof (seal as DukkanSealResult).id === "string" &&
        typeof (seal as DukkanSealResult).label === "string" &&
        (seal as DukkanSealResult).passed === true,
    ) &&
    row.filename === DUKKAN_FILENAME &&
    row.zipFilename === DUKKAN_ZIP_FILENAME &&
    typeof row.remaining === "number" &&
    typeof row.limit === "number"
  );
}

function isMobilPayload(data: unknown): data is MobilPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const row = data as Partial<MobilPayload>;
  return (
    row.tool === "mobil" &&
    isTemplateDelivery(row.delivery, row.previewHtml, row.html, row.zipBase64, row.guide) &&
    (row.delivery === "preview"
      ? row.manifest === null
      : typeof row.manifest === "string" && row.manifest.length > 0) &&
    Array.isArray(row.seals) &&
    row.seals.length > 0 &&
    row.seals.every(
      (seal) =>
        seal &&
        typeof seal === "object" &&
        typeof (seal as MobilSealResult).id === "string" &&
        typeof (seal as MobilSealResult).label === "string" &&
        (seal as MobilSealResult).passed === true,
    ) &&
    row.filename === MOBIL_FILENAME &&
    row.zipFilename === MOBIL_ZIP_FILENAME &&
    typeof row.remaining === "number" &&
    typeof row.limit === "number"
  );
}

function Deliverable({ markdown }: { markdown: string }) {
  return (
    <div className="space-y-1.5 text-sm leading-6 text-[var(--foreground)]">
      {markdown.split("\n").map((line, index) => {
        if (line.startsWith("## ")) {
          return (
            <h3 key={`${index}-${line}`} className="pt-3 text-base font-semibold first:pt-0">
              {line.slice(3)}
            </h3>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <p key={`${index}-${line}`} className="pl-4">
              • {line.slice(2)}
            </p>
          );
        }
        if (/^\d+\.\s/.test(line)) {
          return (
            <p key={`${index}-${line}`} className="pl-4">
              {line}
            </p>
          );
        }
        if (!line.trim()) {
          return <div key={`gap-${index}`} className="h-2" />;
        }
        return <p key={`${index}-${line}`}>{line}</p>;
      })}
    </div>
  );
}

function readOutputId(data: unknown): string | null {
  if (!data || typeof data !== "object" || !("outputId" in data)) {
    return null;
  }
  const id = (data as { outputId?: unknown }).outputId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

function downloadBytes(filename: string, bytes: Uint8Array, mime: string) {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, text: string, mime: string) {
  downloadBytes(filename, new TextEncoder().encode(text), mime);
}

export function TezgahWorkbench({
  freelancerName = "",
  signedIn = false,
}: {
  freelancerName?: string;
  signedIn?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toolParam = searchParams.get("tool");
  /** Doğrudan `?tool=` girişi: hero + açık mera yerine kompakt şerit. Hub parametresiz kalır. */
  const focusedEntry = Boolean(toolParam?.trim());
  const bridgeKaynak = parseBridgeKaynak(searchParams.get("kaynak"));
  const pendingTool = useRef<TezgahToolId | null>(null);
  const productionIdempotency = useIdempotencyKey();
  /**
   * Y2 — niyet imzası. Aynı form gövdesiyle yeniden deneme **aynı** anahtarla
   * gider (ağ hatası / çift tıklama ikinci kez sayılmaz). Form değişirse bu
   * *başka bir niyettir*: anahtar döner, aksi hâlde sunucu 400 çakışma dönerdi.
   */
  const lastIntentRef = useRef<string>("");
  /** saas-builder: kullanıcı bileşeni açıkça seçtiyse feature otomatik seçiciyi kilitlemez. */
  const saasWidgetTouchedRef = useRef(false);
  const [toolId, setToolId] = useState<TezgahToolId>(
    () => resolveTezgahDeskTool(toolParam),
  );
  const [values, setValues] = useState<Record<string, string>>((): Record<string, string> => {
    const name = freelancerName.trim();
    const id = resolveTezgahDeskTool(toolParam);
    const seeded = readTezgahPrefill(id, searchParams);
    if (id === "studio-photo" && !seeded.scene) {
      const market = searchParams.get("market");
      if (market) {
        seeded.scene = studioSceneFromMarket(market);
      }
    }
    if (id === "studio-photo" && !seeded.galleryCount) {
      seeded.galleryCount = "4";
    }
    if (id === "saas-builder" && seeded.widget) {
      saasWidgetTouchedRef.current = true;
    }
    if (id === "saas-builder" && !seeded.widget && seeded.feature && seeded.feature.trim().length >= 2) {
      seeded.widget = guessSaasWidgetFromFeature(seeded.feature);
    }
    if (id === "dukkan" && !seeded.level) {
      seeded.level = DUKKAN_DEFAULT_LEVEL;
    }
    // Bağlamsal köprü: `kaynak=hibe|kurumsal` → teklif yazıcıya şablon/ipucu.
    // Kural saf modülde: yalnız `proposal` aracı, yalnız boş alanlar dolar.
    const bridged = applyTezgahBridgeSeed({
      toolId: id,
      kaynak: bridgeKaynak,
      values: seeded,
      hints: SEN_VOICE.bridges.tezgahHint,
    });
    return {
      deliveryMode: "standard",
      ...(id === "ecommerce" ? { market: ECOMMERCE_MARKET_DEFAULT } : {}),
      ...bridged,
      ...(name ? { freelancerName: name } : {}),
    };
  });
  const [quota, setQuota] = useState<QuotaBody | null>(null);
  const [markdown, setMarkdown] = useState("");
  const [report, setReport] = useState<TetkikReport | null>(null);
  const [shop, setShop] = useState<{
    previewHtml: string;
    html: string | null;
    seals: DukkanSealResult[];
    zipBase64: string | null;
    zipFilename: string;
    level: DukkanLevelId;
    request: ShopRequest;
    businessName: string;
    sector: DukkanSectorId;
    place: string;
    services: string[];
  } | null>(null);
  const [mobilShop, setMobilShop] = useState<{
    previewHtml: string;
    html: string | null;
    manifest: string | null;
    seals: MobilSealResult[];
    zipBase64: string | null;
    zipFilename: string;
    request: ShopRequest;
    businessName: string;
    sector: DukkanSectorId;
    place: string;
    whatsapp: string;
    services: string[];
  } | null>(null);
  const [catalog, setCatalog] = useState<CatalogPreview | null>(null);
  const [reklamFiles, setReklamFiles] = useState<{ googleCsv: string; metaCsv: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [outputId, setOutputId] = useState<string | null>(null);
  const [history, setHistory] = useState<TezgahHistoryItem[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [guestLimitNote, setGuestLimitNote] = useState("");
  const [handoff, setHandoff] = useState<TetkikHandoff | null>(null);
  const [pro, setPro] = useState<ProStudioPack | null>(null);
  const [studio, setStudio] = useState<StudioPhotoDelivery | null>(null);
  const [quotaAnchor, setQuotaAnchor] = useState<HTMLElement | null>(null);
  const [dukkanAdvancedOpen, setDukkanAdvancedOpen] = useState(false);
  const [dukkanTouched, setDukkanTouched] = useState<Record<string, boolean>>({});
  const [dukkanSubmitAttempted, setDukkanSubmitAttempted] = useState(false);
  const [dukkanFocusToken, setDukkanFocusToken] = useState(0);
  const [dukkanAutofillPending, setDukkanAutofillPending] = useState(false);
  const [dukkanAutofillError, setDukkanAutofillError] = useState("");
  const [dukkanAutofillDone, setDukkanAutofillDone] = useState(false);
  const [dukkanImageUploadError, setDukkanImageUploadError] = useState("");
  const deskTaskId = readDeskTaskId(searchParams.get("desk"));

  const draftHydrated = useRef<string | null>(null);
  /** Taslak okunup state'e yazılmadan boş formun depoyu silmesini engeller. */
  const draftAbsorbing = useRef(false);
  /** Submit sonrası ilk hatalı alana kaydır/odakla; akordeon açılınca yeniden dener. */
  const dukkanFocusFieldRef = useRef<string | null>(null);

  useEffect(() => {
    const draft = readTezgahDraft(toolId);
    draftAbsorbing.current = Boolean(draft && Object.keys(draft).length > 0);
    if (draft) {
      setValues((current) => {
        const next = { ...current };
        let changed = false;
        for (const [key, value] of Object.entries(draft)) {
          if (!(next[key] ?? "").trim()) {
            next[key] = value;
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }
    draftHydrated.current = toolId;
  }, [toolId]);

  useEffect(() => {
    if (toolId !== "ecommerce") {
      return;
    }
    setValues((current) => {
      if ((current.market ?? "").trim()) {
        return current;
      }
      return { ...current, market: ECOMMERCE_MARKET_DEFAULT };
    });
  }, [toolId]);

  /** Sitelerim'e gidip dönünce önizleme sıfırlanmasın: son dukkan taslağını geri yükle. */
  useEffect(() => {
    if (toolId !== "dukkan") {
      return;
    }
    const latest = readDukkanLatestDraft();
    if (!latest) {
      return;
    }
    setShop((current) => current ?? latest.shop);
    if (latest.outputId) {
      setOutputId((current) => current ?? latest.outputId);
    }
    if (Object.keys(latest.values).length > 0) {
      setValues((current) => {
        const next = { ...current };
        let changed = false;
        for (const [key, value] of Object.entries(latest.values)) {
          if (!(next[key] ?? "").trim() && value.trim()) {
            next[key] = value;
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }
  }, [toolId]);

  useLayoutEffect(() => {
    const fieldName = dukkanFocusFieldRef.current;
    if (!fieldName || dukkanFocusToken === 0) {
      return;
    }
    const focusField = () => {
      const wrap = document.querySelector(`[data-dukkan-field="${fieldName}"]`);
      if (!(wrap instanceof HTMLElement)) {
        return false;
      }
      wrap.scrollIntoView({ behavior: "smooth", block: "center" });
      const control = wrap.querySelector("select, textarea, input:not([type='file'])");
      if (control instanceof HTMLElement) {
        control.focus({ preventScroll: true });
      }
      dukkanFocusFieldRef.current = null;
      return true;
    };
    if (focusField()) {
      return;
    }
    const timer = window.setTimeout(() => {
      focusField();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [dukkanFocusToken, dukkanAdvancedOpen]);

  useEffect(() => {
    if (draftHydrated.current !== toolId) {
      return;
    }
    if (draftAbsorbing.current) {
      draftAbsorbing.current = false;
      return;
    }
    const toolFields = tezgahToolById(toolId);
    if (!toolFields) {
      return;
    }
    // Her tuş vuruşunda sessionStorage stringify yapmamak için kısa debounce.
    const timer = window.setTimeout(() => {
      const snapshot: Record<string, string> = {};
      for (const field of toolFields.fields) {
        const value = values[field.name];
        if (value?.trim()) {
          snapshot[field.name] = value;
        }
      }
      writeTezgahDraft(toolId, snapshot);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [toolId, values]);

  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      if (!signedIn) {
        const local = readGuestOutputs().map((row) => ({
          id: row.id,
          toolKey: row.toolKey,
          title: row.title,
          createdAt: row.createdAt,
          inputSummary: row.inputSummary,
        }));
        if (!cancelled) {
          setHistory(local);
          setHistoryCursor(null);
          setGuestLimitNote(
            local.length >= MAX_GUEST_OUTPUTS
              ? `Son ${MAX_GUEST_OUTPUTS} çıktı saklanır; yenisini üretirsen en eskisi düşer, kaybetmemek için hesabına kaydet.`
              : "",
          );
        }
        return;
      }
      const pending = readGuestOutputs();
      if (pending.length > 0) {
        try {
          const claimed = await fetch(
            "/api/tezgah/claim-guest",
            withRailApiVersion({
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                outputs: pending.map((row) => ({
                  toolKey: row.toolKey,
                  title: row.title,
                  inputSummary: row.inputSummary,
                  outputContent: row.outputContent,
                })),
              }),
            }),
          );
          if (claimed.ok) {
            clearGuestOutputs();
          }
        } catch {
          // Yerel liste durur; bir sonraki açılışta yeniden denenir.
        }
      }
      try {
        const response = await fetch("/api/tezgah/outputs", withRailApiVersion({ method: "GET" }));
        const body = (await response.json()) as {
          ok?: boolean;
          data?: { outputs?: TezgahHistoryItem[]; nextCursor?: string | null };
        };
        if (!cancelled && response.ok && body.ok !== false && Array.isArray(body.data?.outputs)) {
          const localLeft = readGuestOutputs().map((row) => ({
            id: row.id,
            toolKey: row.toolKey,
            title: row.title,
            createdAt: row.createdAt,
            inputSummary: row.inputSummary,
          }));
          setHistory([...localLeft, ...body.data.outputs]);
          setHistoryCursor(body.data.nextCursor ?? null);
          const left = readGuestOutputs().length;
          setGuestLimitNote(
            left >= MAX_GUEST_OUTPUTS
              ? `Son ${MAX_GUEST_OUTPUTS} çıktı saklanır; yenisini üretirsen en eskisi düşer, kaybetmemek için hesabına kaydet.`
              : "",
          );
        }
      } catch {
        if (!cancelled) {
          const localRows = readGuestOutputs();
          setGuestLimitNote(
            localRows.length >= MAX_GUEST_OUTPUTS
              ? `Son ${MAX_GUEST_OUTPUTS} çıktı saklanır; yenisini üretirsen en eskisi düşer, kaybetmemek için hesabına kaydet.`
              : "",
          );
          setHistory(
            localRows.map((row) => ({
              id: row.id,
              toolKey: row.toolKey,
              title: row.title,
              createdAt: row.createdAt,
              inputSummary: row.inputSummary,
            })),
          );
        }
      }
    }
    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [signedIn, outputId]);
  const tool = tezgahToolById(toolId);

  function productionHeaders(body?: unknown): HeadersInit {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (body !== undefined) {
      prepareIntent(body);
    }
    Object.assign(headers, productionIdempotency.headers());
    return headers;
  }

  /**
   * Y2 — form gövdesine göre anahtar niyeti.
   *
   * `productionHeaders()` tek başına yetmez: kullanıcı başarısız bir denemeden
   * sonra formu **değiştirirse** aynı anahtar farklı gövdeyle gider ve sunucu
   * bunu `400` "Idempotency-Key başka bir üretimde" diye reddeder. Doğrusu:
   * gövde değiştiyse niyet değişmiştir, anahtar döner.
   */
  function prepareIntent(body: unknown) {
    const signature = JSON.stringify(body);
    if (signature === lastIntentRef.current) {
      return;
    }
    if (lastIntentRef.current !== "") {
      rotateProductionKey();
    }
    lastIntentRef.current = signature;
  }

  function rotateProductionKey() {
    productionIdempotency.rotate();
  }

  const resetDeliverable = useCallback(() => {
    setMarkdown("");
    setReport(null);
    setShop(null);
    setMobilShop(null);
    setCatalog(null);
    setReklamFiles(null);
    setPro(null);
    setStudio(null);
    setError("");
    setCopied(false);
  }, []);

  const selectTool = useCallback(
    (id: TezgahToolId, options?: { keepHandoff?: boolean }) => {
      if (!options?.keepHandoff) {
        setHandoff(null);
      }
      pendingTool.current = id;
      setToolId(id);
      resetDeliverable();
      const href = tezgahDeskHref(id, deskTaskId) as Route;
      // Hub → ilk odak: geçmişte `/tezgah` kalsın (Geri hub'a dönsün).
      // Odak içi araç değişimi: geçmişi şişirmemek için replace.
      if (focusedEntry) {
        router.replace(href, { scroll: false });
      } else {
        router.push(href, { scroll: false });
      }
    },
    [deskTaskId, focusedEntry, resetDeliverable, router, setHandoff],
  );

  useLayoutEffect(() => {
    if (focusedEntry) {
      setQuotaAnchor(null);
      return;
    }
    setQuotaAnchor(document.getElementById("tezgah-header-quota"));
  }, [focusedEntry]);

  useEffect(() => {
    let cancelled = false;
    async function loadQuota() {
      try {
        const response = await fetch(
          `/api/tezgah/quota?tool=${encodeURIComponent(toolId)}`,
          withRailApiVersion({ method: "GET" }),
        );
        const body = (await response.json()) as { ok?: boolean; data?: QuotaBody };
        if (!cancelled && body.ok && body.data) {
          setQuota(body.data);
        }
      } catch {
        if (!cancelled) {
          setQuota(null);
        }
      }
    }
    void loadQuota();
    return () => {
      cancelled = true;
    };
  }, [toolId]);

  useEffect(() => {
    const fromQuery = tezgahRelocatedOsHref(toolParam);
    if (fromQuery) {
      router.replace(fromQuery as Route);
      return;
    }
    if (toolParam !== null) {
      const next = parseTezgahToolParam(toolParam);
      if (pendingTool.current) {
        if (next === pendingTool.current) {
          pendingTool.current = null;
        }
        return;
      }
      const resolved = next && isTezgahDeskTool(next) ? next : TEZGAH_DESK_DEFAULT;
      if (resolved !== "dukkan" && resolved !== "saas-builder" && resolved !== "reklam") {
        setHandoff(null);
      }
      if (resolved !== toolId) {
        setToolId(resolved);
        resetDeliverable();
      }
      return;
    }
    if (pendingTool.current) {
      return;
    }
    const hash = window.location.hash.replace(/^#/, "");
    const fromHashMoved = tezgahRelocatedOsHref(hash);
    if (fromHashMoved) {
      router.replace(fromHashMoved as Route);
      return;
    }
    const fromHash = parseTezgahToolParam(hash);
    if (fromHash && isTezgahDeskTool(fromHash)) {
      if (fromHash !== "dukkan" && fromHash !== "saas-builder" && fromHash !== "reklam") {
        setHandoff(null);
      }
      if (fromHash !== toolId) {
        setToolId(fromHash);
      }
      return;
    }
    if (toolId !== TEZGAH_DESK_DEFAULT) {
      setHandoff(null);
      setToolId(TEZGAH_DESK_DEFAULT);
      resetDeliverable();
    }
  }, [resetDeliverable, router, toolId, toolParam]);

  const quotaExemptPreview = isTezgahQuotaExemptPool(tezgahPoolForTool(toolId));
  /** Standart/Kurumsal satın almayla açılır; ücretsiz hak duvarı değil, satın alma yönlendirmesidir. */
  const paidLevelWall = error === TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE;
  const showGuestCard =
    error === TEZGAH_GUEST_QUOTA_MESSAGE ||
    error === TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE ||
    (paidLevelWall && !signedIn) ||
    (error === TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE && quota?.guest === true) ||
    (quota?.guest === true && !quotaExemptPreview && quota.remaining <= 0);
  const showMemberCard =
    !showGuestCard &&
    (error === TEZGAH_MEMBER_QUOTA_MESSAGE ||
      error === TEZGAH_MEMBER_PAID_MESSAGE ||
      error === TEZGAH_CATALOG_CLOSED_MESSAGE ||
      paidLevelWall ||
      error === TEZGAH_TETKIK_MEMBER_PAID_MESSAGE ||
      error === TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE ||
      error === TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE ||
      (quota?.guest === false &&
        !quotaExemptPreview &&
        quota.remaining === 0 &&
        // B-02: Pro hattı artık tükenebilir (günlük 100). Tavanı dolan Pro
        // kullanıcı kredi paketi teklifini görür; kredi hattında kart basılmaz.
        quota.lane !== "credit"));

  /**
   * 4.4 — kota duvarı olayı. Duvar **göründüğünde** bir kez basılır; her render'da
   * değil. Aynı araçta duvar açık kaldığı sürece tekrar sayılmaz, araç değişince
   * yeniden ölçülür (farklı araç = farklı dönüşüm niyeti).
   * Hook, erken `return null` öncesinde kalır (rules-of-hooks).
   */
  const wallShown = showGuestCard || showMemberCard;
  const wallKey = `${toolId}:${showGuestCard ? "guest" : "member"}`;
  useEffect(() => {
    if (!wallShown) {
      return;
    }
    emitSemConversion("tezgahQuotaWall", {
      tool: toolId,
      wall: showGuestCard ? "guest_register" : "member_upgrade",
      lane: quota?.lane ?? "unknown",
    });
    // `wallKey` bağımlılığı: duvar aynı araçta kalırsa yeniden basılmaz.
  }, [wallShown, wallKey, toolId, showGuestCard, quota?.lane]);

  if (!tool) {
    return null;
  }
  const active = tool;
  const tetkik = active.id === "tetkik";
  const dukkan = active.id === "dukkan";
  const mobil = active.id === "mobil";
  const reklam = active.id === "reklam";
  const pazaryeri = active.id === "pazaryeri";

  const fieldsReady = active.fields.every((field) => fieldReady(field, values));
  const proStudio = isProStudioTool(active.id);
  const studioPhoto = active.id === "studio-photo";
  const quotaExempt = isTezgahQuotaExemptPool(tezgahPoolForTool(active.id));
  /** Standart ve Kurumsal seviye satın alma ister; Basit önizleme ücretsizdir. */
  const dukkanLevelValue = (values.level ?? "").trim();
  const dukkanPaidLevel = dukkan && dukkanLevelValue !== "" && dukkanLevelValue !== "basit";
  const blocked = quota != null && !quota.unlimited && quota.remaining <= 0;
  const quotaBlocked = blocked && !quotaExempt;

  function keepGuestOutput(title: string, outputContent: string) {
    if (signedIn) {
      return;
    }
    if (markGuestFirstOutputForMeasurement()) {
      emitSemConversion("tezgahGuestFirstOutput", { tool: active.id });
    }
    const saved = rememberGuestOutput({
      toolKey: active.id,
      title,
      values,
      outputContent,
    });
    if (!saved) {
      return;
    }
    const kept = readGuestOutputs();
    setGuestLimitNote(
      kept.length >= MAX_GUEST_OUTPUTS
        ? `Son ${MAX_GUEST_OUTPUTS} çıktı saklanır; yenisini üretirsen en eskisi düşer, kaybetmemek için hesabına kaydet.`
        : "",
    );
    setHistory(
      kept.map((row) => ({
        id: row.id,
        toolKey: row.toolKey,
        title: row.title,
        createdAt: row.createdAt,
        inputSummary: row.inputSummary,
      })),
    );
  }

  function persistDukkanLatestDraft(
    shopState: DukkanLatestDraftShop,
    nextOutputId: string | null = outputId,
  ) {
    writeDukkanLatestDraft({
      shop: shopState,
      values,
      outputId: nextOutputId,
    });
    const publishable = dukkanDraftPublishableHtml(shopState);
    if (publishable) {
      keepGuestOutput(shopState.businessName || "Web sitesi", publishable);
    }
  }

  /**
   * Basit web sitesi ve Mobil Vitrin: önizleme ücretsizdir. Tam HTML/ZIP için aynı form gövdesi
   * `delivery: "download"` ile sunucuya yeniden gider; hak veya kredi orada düşer.
   * Başarıdan sonra çıktı bellekte durur; aynı dosyayı yeniden indirmek yeni hak harcamaz.
   */
  async function requestTemplateDownload() {
    const source = dukkan ? shop?.request : mobil ? mobilShop?.request : null;
    if (!source || pending) {
      return;
    }
    setPending(true);
    setError("");
    try {
      const request: ShopRequest = { ...source, delivery: "download" };
      const response = await fetch(
        dukkan ? "/api/tezgah/dukkan/generate" : "/api/tezgah/mobil/generate",
        withRailApiVersion({
          method: "POST",
          headers: productionHeaders(request),
          body: JSON.stringify(request),
        }),
      );
      const body = (await response.json()) as { ok?: boolean; error?: string; data?: unknown };
      const data = body.data;
      if (!response.ok || body.ok === false) {
        setError(typeof body.error === "string" ? body.error : "İndirme hazırlanamadı.");
        return;
      }
      if (dukkan && isDukkanPayload(data) && data.delivery === "full") {
        const nextOutputId = readOutputId(data);
        setShop((current) => {
          if (!current) {
            return current;
          }
          const next = {
            ...current,
            previewHtml: data.previewHtml,
            html: data.html,
            zipBase64: data.zipBase64,
          };
          persistDukkanLatestDraft(next, nextOutputId);
          return next;
        });
        setOutputId(nextOutputId);
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        rotateProductionKey();
        return;
      }
      if (mobil && isMobilPayload(data) && data.delivery === "full") {
        setMobilShop((current) =>
          current
            ? {
                ...current,
                previewHtml: data.previewHtml,
                html: data.html,
                manifest: data.manifest,
                zipBase64: data.zipBase64,
              }
            : current,
        );
        setOutputId(readOutputId(data));
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        if (data.html) {
          keepGuestOutput(source.businessName || "Mobil vitrin", data.html);
        }
        rotateProductionKey();
        return;
      }
      setError("İndirme hazırlanamadı.");
    } catch {
      setError("İndirme hazırlanamadı. Bağlantını kontrol edip yeniden dene.");
    } finally {
      setPending(false);
    }
  }

  const dukkanAutofillReady =
    dukkan &&
    (values.businessName ?? "").trim().length >= 2 &&
    (values.sector ?? "").trim().length > 0 &&
    (values.place ?? "").trim().length >= 2;

  async function requestDukkanAutofill() {
    if (!dukkanAutofillReady || dukkanAutofillPending) {
      return;
    }
    setDukkanAutofillPending(true);
    setDukkanAutofillError("");
    setDukkanAutofillDone(false);
    try {
      const response = await fetch(
        "/api/tezgah/dukkan/autofill",
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            businessName: (values.businessName ?? "").trim(),
            sector: (values.sector ?? "").trim(),
            place: (values.place ?? "").trim(),
          }),
        }),
      );
      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        data?: {
          services?: string;
          packages?: string;
          hours?: string;
          faq?: string;
        };
      };
      if (!response.ok || body.ok === false || !body.data?.services) {
        setDukkanAutofillError(
          typeof body.error === "string" && body.error.trim()
            ? body.error
            : "AI alan önerisi hazırlanamadı. Lütfen biraz sonra tekrar dene.",
        );
        return;
      }
      const filled = body.data;
      const applyRichAutofill = dukkanRichFieldsVisible((values.level ?? "").trim());
      const nextPackages = applyRichAutofill && filled.packages ? filled.packages : "";
      const nextFaq = applyRichAutofill && filled.faq ? filled.faq : "";
      setValues((current) => ({
        ...current,
        services: filled.services ?? current.services ?? "",
        ...(nextPackages ? { packages: nextPackages } : {}),
        ...(filled.hours ? { hours: filled.hours } : {}),
        ...(nextFaq ? { faq: nextFaq } : {}),
      }));
      setDukkanTouched((current) => ({
        ...current,
        services: true,
        ...(nextPackages ? { packages: true } : {}),
        ...(filled.hours ? { hours: true } : {}),
        ...(nextFaq ? { faq: true } : {}),
      }));
      if (nextPackages || filled.hours || nextFaq) {
        setDukkanAdvancedOpen(true);
      }
      setDukkanAutofillDone(true);
      if (error) {
        setError("");
      }
    } catch {
      setDukkanAutofillError("Bağlantı hatası nedeniyle AI önerisi alınamadı. Tekrar dene.");
    } finally {
      setDukkanAutofillPending(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (quotaBlocked) {
      setError(signedIn ? TEZGAH_MEMBER_QUOTA_MESSAGE : TEZGAH_GUEST_QUOTA_MESSAGE);
      return;
    }
    const dukkanLevelForValidation = dukkan ? (values.level ?? "").trim() : "";
    const invalidFields = active.fields.filter((field) => {
      if (dukkan && !dukkanFieldActiveForLevel(field.name, dukkanLevelForValidation)) {
        return false;
      }
      return fieldIssue(field, values) !== null;
    });
    if (invalidFields.length > 0) {
      if (dukkan) {
        setDukkanSubmitAttempted(true);
        const advancedHasIssue = invalidFields.some((field) =>
          DUKKAN_ADVANCED_FIELD_NAMES.has(field.name),
        );
        if (advancedHasIssue) {
          setDukkanAdvancedOpen(true);
        }
        dukkanFocusFieldRef.current = invalidFields[0]?.name ?? null;
        setDukkanFocusToken((token) => token + 1);
        setError("");
        return;
      }
      setError(fieldIssue(invalidFields[0]!, values) ?? "Formu kontrol et.");
      return;
    }
    setPending(true);
    setError("");
    setDukkanSubmitAttempted(false);
    setCopied(false);
    setOutputId(null);
    try {
      if (studioPhoto) {
        if (!signedIn) {
          setStudio(null);
          setError("Görsel stüdyo için oturum aç.");
          return;
        }
        const payload = {
          productName: (values.productName ?? "").trim(),
          features: (values.features ?? "").trim(),
          scene: (values.scene ?? "").trim(),
          galleryCount: (values.galleryCount ?? "4").trim(),
        };
        const response = await fetch(
          "/api/tezgah/studio-photo",
          withRailApiVersion({
            method: "POST",
            headers: productionHeaders(payload),
            body: JSON.stringify(payload),
          }),
        );
        const body = (await response.json()) as {
          ok?: boolean;
          error?: string;
          data?: StudioPhotoDelivery & QuotaBody & { outputId?: string };
        };
        if (!response.ok || body.ok === false || !body.data?.dataUrl || !body.data.imageBase64) {
          setStudio(null);
          setError(typeof body.error === "string" ? body.error : "Çıktı üretilemedi.");
          if (response.status === 429 && quota) {
            setQuota({ ...quota, remaining: 0 });
          }
          return;
        }
        const data = body.data;
        setStudio({
          tool: "studio-photo",          summary: data.summary,
          markdown: data.markdown,
          guideMarkdown: data.guideMarkdown,
          standardLabel: data.standardLabel,
          scene: data.scene,
          sceneLabel: data.sceneLabel,
          productName: payload.productName,
          features: payload.features,
          dataUrl: data.dataUrl,
          imageBase64: data.imageBase64,
          mimeType: data.mimeType,
          zipBase64: data.zipBase64,
          filename: data.filename,
          imageFilename: data.imageFilename,
          zipFilename: data.zipFilename,
          guideFilename: data.guideFilename,
          targetWidthPx: data.targetWidthPx,
          targetHeightPx: data.targetHeightPx,
          producedWidthPx: data.producedWidthPx,
          producedHeightPx: data.producedHeightPx,
        });
        setPro(null);
        setMarkdown("");
        setReport(null);
        setShop(null);
        setCatalog(null);
        setReklamFiles(null);
        setOutputId(readOutputId(data));
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        rotateProductionKey();
        return;
      }
      if (proStudio) {
        const built = buildProStudio(active.id, values);
        if (!built.ok) {
          setPro(null);
          setError(built.error);
          return;
        }
        setPro(built.pack);
        setStudio(null);
        setMarkdown("");
        setReport(null);
        setShop(null);
        setCatalog(null);
        setReklamFiles(null);
        if (signedIn) {
          // Y3/K2: technical-drawing / saas-builder arşive özet değil asıl teslimat zarfı.
          const archiveContent =
            built.pack.tool === "technical-drawing" || built.pack.tool === "saas-builder"
              ? built.pack.body
              : built.pack.markdown || built.pack.body || built.pack.summary;
          const archiveBody = {
            toolKey: active.id,
            title: built.pack.summary.slice(0, 160) || built.pack.filename,
            inputSummary: clipFormSnapshot(values),
            // O8: sunucu zarfı şema + boyut + XSS açısından doğrular.
            outputContent: archiveContent.slice(0, TEZGAH_OUTPUT_CONTENT_MAX),
          };
          const response = await fetch(
            "/api/tezgah/outputs",
            withRailApiVersion({
              method: "POST",
              headers: productionHeaders(archiveBody),
              body: JSON.stringify(archiveBody),
            }),
          );
          const saved = (await response.json()) as { ok?: boolean; data?: { outputId?: string } };
          setOutputId(response.ok && saved.ok !== false ? readOutputId(saved.data) : null);
          if (response.ok && saved.ok !== false) {
            rotateProductionKey();
          }
        } else {
          const archiveContent =
            built.pack.tool === "technical-drawing" || built.pack.tool === "saas-builder"
              ? built.pack.body
              : built.pack.markdown || built.pack.body || built.pack.summary;
          keepGuestOutput(built.pack.summary.slice(0, 160) || built.pack.filename, archiveContent);
        }
        return;
      }
      if (tetkik) {
        const url = normalizeTetkikSiteAddress(values.url ?? "");
        if (!url) {
          setError("Site adresini https ile veya alan adı olarak yaz.");
          return;
        }
        const payload: Record<string, string> = { url };
        const response = await fetch(
          "/api/tezgah/tetkik/generate",
          withRailApiVersion({
            method: "POST",
            headers: productionHeaders(payload),
            body: JSON.stringify(payload),
          }),
        );
        const body = (await response.json()) as { ok?: boolean; error?: string; data?: unknown };
        if (!response.ok || body.ok === false || !isTetkikPayload(body.data)) {
          setReport(null);
          setError(typeof body.error === "string" ? body.error : "Çıktı üretilemedi.");
          if (response.status === 429 && quota) {
            setQuota({ ...quota, remaining: 0 });
          }
          return;
        }
        const data = body.data;
        setOutputId(readOutputId(data));
        setReport(data);
        setMarkdown("");
        setShop(null);
        setCatalog(null);
        setReklamFiles(null);
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        keepGuestOutput(data.url || "Web Site Analizi", encodeTetkikArchive(data));
        rotateProductionKey();
        return;
      }

      if (dukkan) {
        const level = (values.level ?? "").trim();
        const rich = dukkanRichFieldsVisible(level);
        const payload = {
          businessName: (values.businessName ?? "").trim(),
          sector: (values.sector ?? "").trim(),
          level,
          place: (values.place ?? "").trim(),
          whatsapp: (values.whatsapp ?? "").trim(),
          services: (values.services ?? "").trim(),
          tone: (values.tone ?? "").trim(),
          packages: rich ? (values.packages ?? "").trim() : "",
          hours: (values.hours ?? "").trim(),
          faq: rich ? (values.faq ?? "").trim() : "",
          reviews: rich ? (values.reviews ?? "").trim() : "",
          heroImage: (values.heroImage ?? "").trim(),
          location: (values.location ?? "").trim(),
          email: (values.email ?? "").trim(),
        };
        // İlk üretim: tüm seviyelerde filigranlı ücretsiz önizleme.
        // Temiz HTML/ZIP indirme `requestTemplateDownload` ile `delivery: "download"` ister.
        const request: ShopRequest = {
          ...payload,
          delivery: "preview",
        };
        const response = await fetch(
          "/api/tezgah/dukkan/generate",
          withRailApiVersion({
            method: "POST",
            headers: productionHeaders(request),
            body: JSON.stringify(request),
          }),
        );
        const body = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          data?: unknown;
        };
        if (!response.ok || body.ok === false || !isDukkanPayload(body.data)) {
          setShop(null);
          setError(typeof body.error === "string" && body.error.trim() ? body.error : "Çıktı üretilemedi.");
          if (response.status === 429 && quota) {
            setQuota({ ...quota, remaining: 0 });
          }
          return;
        }
        const data = body.data;
        const services = payload.services
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0);
        const nextOutputId = readOutputId(data);
        const nextShop: DukkanLatestDraftShop = {
          previewHtml: data.previewHtml,
          html: data.html,
          seals: data.seals,
          zipBase64: data.zipBase64,
          zipFilename: data.zipFilename,
          level: (data.level ?? payload.level) as DukkanLevelId,
          request,
          businessName: payload.businessName,
          sector: payload.sector as DukkanSectorId,
          place: payload.place,
          services,
        };
        setOutputId(nextOutputId);
        setShop(nextShop);
        persistDukkanLatestDraft(nextShop, nextOutputId);
        setMobilShop(null);
        setMarkdown("");
        setReport(null);
        setCatalog(null);
        setReklamFiles(null);
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        rotateProductionKey();
        return;
      }

      if (mobil) {
        const payload = {
          businessName: (values.businessName ?? "").trim(),
          sector: (values.sector ?? "").trim(),
          place: (values.place ?? "").trim(),
          whatsapp: (values.whatsapp ?? "").trim(),
          services: (values.services ?? "").trim(),
          hours: (values.hours ?? "").trim(),
          tone: (values.tone ?? "").trim(),
        };
        // Telefon önizlemesi ücretsiz; HTML/manifest/ZIP indirmesi ayrı adımda hak/kredi ister.
        const request: ShopRequest = { ...payload, delivery: "preview" };
        const response = await fetch(
          "/api/tezgah/mobil/generate",
          withRailApiVersion({
            method: "POST",
            headers: productionHeaders(request),
            body: JSON.stringify(request),
          }),
        );
        const body = (await response.json()) as { ok?: boolean; error?: string; data?: unknown };
        if (!response.ok || body.ok === false || !isMobilPayload(body.data)) {
          setMobilShop(null);
          setError(typeof body.error === "string" ? body.error : "Çıktı üretilemedi.");
          if (response.status === 429 && quota) {
            setQuota({ ...quota, remaining: 0 });
          }
          return;
        }
        const data = body.data;
        const services = payload.services
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0);
        setOutputId(readOutputId(data));
        setMobilShop({
          previewHtml: data.previewHtml,
          html: data.html,
          manifest: data.manifest,
          seals: data.seals,
          zipBase64: data.zipBase64,
          zipFilename: data.zipFilename,
          request,
          businessName: payload.businessName,
          sector: payload.sector as DukkanSectorId,
          place: payload.place,
          whatsapp: payload.whatsapp,
          services,
        });
        setShop(null);
        setMarkdown("");
        setReport(null);
        setCatalog(null);
        setReklamFiles(null);
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        if (data.html) {
          keepGuestOutput(payload.businessName || "Mobil vitrin", data.html);
        }
        rotateProductionKey();
        return;
      }

      if (reklam) {
        const payload = {
          businessName: (values.businessName ?? "").trim(),
          sector: (values.sector ?? "").trim(),
          place: (values.place ?? "").trim(),
          aim: (values.aim ?? "").trim(),
          offer: (values.offer ?? "").trim(),
          budgetTl: (values.budgetTl ?? "").trim(),
        };
        const response = await fetch(
          "/api/tezgah/reklam/generate",
          withRailApiVersion({
            method: "POST",
            headers: productionHeaders(payload),
            body: JSON.stringify(payload),
          }),
        );
        const body = (await response.json()) as { ok?: boolean; error?: string; data?: unknown };
        if (!response.ok || body.ok === false || !isReklamPayload(body.data)) {
          setMarkdown("");
          setReklamFiles(null);
          setError(typeof body.error === "string" ? body.error : "Çıktı üretilemedi.");
          if (response.status === 429 && quota) {
            setQuota({ ...quota, remaining: 0 });
          }
          return;
        }
        const data = body.data;
        setOutputId(readOutputId(data));
        setMarkdown(data.markdown);
        setReport(null);
        setShop(null);
        setCatalog(null);
        setReklamFiles({ googleCsv: data.googleCsv, metaCsv: data.metaCsv });
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        keepGuestOutput(payload.businessName || "Reklam metni", data.markdown);
        rotateProductionKey();
        return;
      }

      if (pazaryeri) {
        const payload = {
          market: (values.market ?? "").trim(),
          products: (values.products ?? "").trim(),
        };
        const response = await fetch(
          "/api/tezgah/pazaryeri/generate",
          withRailApiVersion({
            method: "POST",
            headers: productionHeaders(payload),
            body: JSON.stringify(payload),
          }),
        );
        const body = (await response.json()) as { ok?: boolean; error?: string; data?: unknown };
        if (!response.ok || body.ok === false || !isPazaryeriPayload(body.data)) {
          setCatalog(null);
          setReklamFiles(null);
          setError(typeof body.error === "string" ? body.error : "Çıktı üretilemedi.");
          if (response.status === 429 && quota) {
            setQuota({ ...quota, remaining: 0 });
          }
          return;
        }
        const data = body.data;
        setOutputId(readOutputId(data));
        setCatalog({ columns: data.columns, rows: data.rows, csv: data.csv });
        setMarkdown("");
        setReport(null);
        setShop(null);
        setQuota({ remaining: data.remaining, limit: data.limit, guest: data.guest === true });
        keepGuestOutput("Pazaryeri ürün listesi", data.csv);
        rotateProductionKey();
        return;
      }

      const payload: Record<string, string> = { tool: active.id };
      for (const field of active.fields) {
        payload[field.name] = (values[field.name] ?? "").trim();
      }
      if (active.id === "ecommerce" && !payload.market) {
        payload.market = ECOMMERCE_MARKET_DEFAULT;
      }
      const response = await fetch(
        "/api/tezgah/generate",
        withRailApiVersion({
          method: "POST",
          headers: productionHeaders(payload),
          body: JSON.stringify(payload),
        }),
      );
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          markdown?: string;
          remaining?: number;
          limit?: number;
          guest?: boolean;
          firstOutput?: boolean;
          lane?: string;
          unlimited?: boolean;
          line?: string;
        };
      };
      if (!response.ok || body.ok === false || !body.data?.markdown) {
        setMarkdown("");
        setError(typeof body.error === "string" ? body.error : "Çıktı üretilemedi.");
        if (typeof body.data?.remaining === "number" && typeof body.data.limit === "number") {
          setQuota(mergeQuotaPatch(quota, body.data));
        } else if (response.status === 429 && quota) {
          setQuota({ ...quota, remaining: 0, line: undefined });
        }
        return;
      }
      setOutputId(readOutputId(body.data));
      setMarkdown(body.data.markdown);
      setReport(null);
      setShop(null);
      setCatalog(null);
      setReklamFiles(null);
      keepGuestOutput(values.productName || values.expertise || active.label, body.data.markdown);
      if (typeof body.data.remaining === "number" && typeof body.data.limit === "number") {
        setQuota(mergeQuotaPatch(quota, body.data));
      }
      // 4.4: aktivasyon hunisinin tek gerçek ölçüsü. Sunucu yalnız ilk kalıcı
      // çıktıda `firstOutput: true` döner; istemci karar vermez.
      if (body.data.firstOutput === true) {
        emitSemConversion("tezgahFirstOutput", {
          tool: active.id,
          guest: body.data.guest === true,
        });
      }
      rotateProductionKey();
    } catch {
      setError("Bağlantı kurulamadı. Yeniden dene.");
    } finally {
      setPending(false);
    }
  }

  async function copyOutput() {
    if (!markdown) {
      return;
    }
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Kopyalama bu tarayıcıda açılamadı. Metni seçip kopyala.");
    }
  }

  const studioLocked = active.id === "studio-photo" && !signedIn;
  const registerHref = buildCitizenRegisterHref(tezgahToolAnchorPath(active.id)) as Route;
  const quotaBadgeText = studioLocked
    ? "Bu araç için ücretsiz hesap gerekir"
    : quota
      ? (quota.line ??
        tezgahToolQuotaLineForLane(
          active.id,
          quota.remaining,
          quota.limit,
          quota.lane,
          quota.guest,
          quota.unlimited === true,
        ))
      : "Hakkın okunuyor";

  const quotaBadge = (
    <p className="text-sm font-medium text-[var(--safir-deep)] print:hidden" data-tezgah-quota="">
      {quotaBadgeText}
    </p>
  );

  /**
   * Denetim (443363f4): şerit yalnız `kaynak` değerine bakıyordu. Kullanıcı
   * `/tezgah?kaynak=hibe&tool=tetkik` ile gelince "teklif yazıcı hazır" diyordu,
   * ama şablon yalnız `proposal` aracına uygulanır — vaat ile davranış
   * ayrışıyordu. Artık ikisi de aynı saf kuraldan geçer: yalnız teklif aracında.
   */
  const bridgeHint = tezgahBridgeHintFor({
    toolId: active.id,
    kaynak: bridgeKaynak,
    hints: SEN_VOICE.bridges.tezgahHint,
  });

  return (
    <div className="space-y-3" data-tezgah-workbench="">
      {!focusedEntry && quotaAnchor ? createPortal(quotaBadge, quotaAnchor) : null}
      {bridgeHint ? (
        <p
          data-tezgah-bridge-hint={bridgeKaynak ?? undefined}
          className="rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--safir)_28%,transparent)] bg-[color-mix(in_srgb,var(--safir-soft)_55%,white)] px-3 py-2 text-sm leading-6 text-[var(--foreground)] print:hidden"
        >
          <span className="font-semibold">{bridgeHint.title}. </span>
          {bridgeHint.body}
        </p>
      ) : null}
      <div
        className="print:hidden"
        data-tezgah-chrome=""
        data-tezgah-chrome-mode={focusedEntry ? "focused" : "hub"}
      >
        {focusedEntry ? (
          <TezgahFocusedChrome
            activeId={active.id}
            activeLabel={active.label}
            quotaBadge={quotaBadge}
            signedIn={signedIn}
            onSelectTool={(id) => selectTool(id)}
            toolMark={toolMark}
          />
        ) : (
          <>
            <p className="mb-2 text-sm leading-6 text-[var(--foreground)]" data-tezgah-start="">
              {TEZGAH_START_LINE}
            </p>
            <div className="space-y-2" data-tezgah-groups="">
              {TEZGAH_DESK_GROUPS.map((group) => (
                <div key={group.id} className="flex items-center gap-2">
                  <p className="hidden w-24 shrink-0 text-xs font-semibold uppercase leading-4 tracking-wide text-[var(--muted)] sm:block">{group.label}</p>
                  <div role="tablist" aria-label={group.label} className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                    {group.tools.map((id) => {
                      const item = tezgahToolById(id);
                      if (!item) {
                        return null;
                      }
                      const selected = item.id === active.id;
                      const mark = toolMark(item.id);
                      const MarkIcon = mark.Icon;
                      const startHere = item.id === TEZGAH_START_TOOL;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => selectTool(item.id)}
                          className={
                            selected
                              ? "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold tracking-tight text-white shadow-md ring-2 ring-blue-400/60"
                              : "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold tracking-tight text-[var(--foreground)] hover:bg-[var(--safir-soft)]"
                          }
                        >
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 items-center justify-center rounded-md",
                              selected ? "bg-white/15 text-white" : mark.chip,
                            )}
                          >
                            <MarkIcon className="h-3.5 w-3.5" />
                          </span>
                          {item.label}
                          {startHere ? (
                            <span className={selected ? "text-xs font-semibold text-white" : "text-xs font-semibold text-[var(--safir-deep)]"}>
                              Buradan başla
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {guestLimitNote ? (
        <p className="mt-2 text-xs leading-5 text-[var(--muted)] print:hidden" data-tezgah-guest-limit="">
          {guestLimitNote}
        </p>
      ) : null}

      {showGuestCard ? (
        <div className="print:hidden" data-tezgah-guest-convert="">
          <Card
            variant="featured"
            title={paidLevelWall ? TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE : TEZGAH_GUEST_QUOTA_MESSAGE}
            eyebrow={paidLevelWall ? "Satın alma" : "Kayıt"}
          >
            <p className="text-sm leading-6 text-[var(--muted)]" data-tezgah-guest-wall-body="">
              {paidLevelWall
                ? "Hesap açmadan 30 günlük Tezgâh Pro erişimini satın alabilirsin. Basit seviyede önizleme ücretsizdir; indirme için hak veya kredi gerekir."
                : `Bugünkü ücretsiz hakkın doldu. Ücretsiz kayıtla ayda ${TEZGAH_FREE_MONTHLY_CREDITS} üretim hakkı açılır. Sayaç üye olunca aylık havuza geçer.`}
            </p>
            <div className="mt-4 space-y-4">
              <GoogleContinueButton nextPath={tezgahToolAnchorPath(active.id)} />
              <LinkButton href={registerHref} variant="success">
                Ücretsiz kayıt ol
              </LinkButton>
            </div>
            {/* Faz 3 / §4.1 — misafir ödeme. Kayıt olmadan Pro'ya geçiş; hesap
                ödeme sonrası `/claim/[token]` bağlantısıyla açılır. En yüksek niyet
                anında 4 adım yerine 1 adım. */}
            {active.id === "tetkik" ? null : (
              <div className="mt-4 border-t border-[var(--border)] pt-4">
                <TezgahGuestCheckoutCard />
              </div>
            )}
          </Card>
        </div>
      ) : null}
      {showMemberCard && signedIn ? (
        <div className="print:hidden" data-tezgah-member-convert="">
          <TezgahUpgradeCard focusTool={active.id} />
          {active.id === "tetkik" ? null : (
            <>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Pro, 30 günlük erişim paketidir. Otomatik yenileme yoktur.
              </p>
              <div className="mt-3">
                <LinkButton href="/panel/hibe" variant="outline">
                  YetkinHibe’yi aç
                </LinkButton>
              </div>
            </>
          )}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12 lg:items-start print:block">
        <div className="min-w-0 lg:col-span-5 print:hidden">
          <Card title={active.label} eyebrow="Girdi" snug bodyClassName="leading-5">
            <p className="mb-1 text-sm leading-5 text-[var(--muted)]">{active.blurb}</p>
            <div className="mb-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-tezgah-example=""
                onClick={() => {
                  const sample = TEZGAH_EXAMPLES[active.id as keyof typeof TEZGAH_EXAMPLES];
                  if (!sample) {
                    return;
                  }
                  setValues((current) => ({ ...current, ...sample }));
                }}
              >
                Örnekle doldur
              </Button>
            </div>
              {dukkan && handoff?.kind === "dukkan" ? (
              <p className="mb-2 text-sm leading-5 text-[var(--foreground)]" data-tetkik-handoff="">
                Web Site Analizi bulguların üst bantta duruyor. Kontrol etiketlerini hizmet satırına yazmadık.
                İşletme adı hazır; WhatsApp bulunduysa numarayı taşıdık. Şimdi{" "}
                <strong>«AI ile Alanları Doldur»</strong> ile hizmetleri doldur.
                {handoff.pageTitle ? ` Ölçülen sayfa başlığı: ${handoff.pageTitle}.` : ""}
                {handoff.url ? (
                  <>
                    {" "}
                    Adres: <span className="break-all">{handoff.url}</span>.
                  </>
                ) : null}
                {handoff.detail ? (
                  <>
                    {" "}
                    <span className="mt-2 block whitespace-pre-wrap text-[var(--muted)]">{handoff.detail}</span>
                  </>
                ) : null}
              </p>
            ) : null}
            {active.id === "saas-builder" && handoff?.kind === "saas" ? (
              <p className="mb-2 text-sm leading-5 text-[var(--foreground)]" data-tetkik-codepack-handoff="">
                Web Site Analizi bulguların otomatik aktarıldı; şimdi hazır çözümünü üretebilirsin.
                {handoff.url ? (
                  <>
                    {" "}
                    Adres: <span className="break-all">{handoff.url}</span>.
                  </>
                ) : null}
              </p>
            ) : null}
            {reklam && handoff?.kind === "reklam" ? (
              <p className="mb-2 text-sm leading-5 text-[var(--foreground)]" data-tetkik-ads-handoff-banner="">
                Web Site Analizi özeti reklam masasına aktarıldı; kampanya amacını seçip paketi üretebilirsin.
                {handoff.url ? (
                  <>
                    {" "}
                    Adres: <span className="break-all">{handoff.url}</span>.
                  </>
                ) : null}
              </p>
            ) : null}
            <form className="space-y-2" onSubmit={onSubmit}>
              {dukkan ? (
                (() => {
                  const dukkanLevel = (values.level ?? "").trim();
                  const richVisible = dukkanRichFieldsVisible(dukkanLevel);
                  const primaryFields = active.fields.filter(
                    (field) => !DUKKAN_ADVANCED_FIELD_NAMES.has(field.name),
                  );
                  const advancedFields = active.fields.filter(
                    (field) =>
                      DUKKAN_ADVANCED_FIELD_NAMES.has(field.name) &&
                      dukkanFieldActiveForLevel(field.name, dukkanLevel),
                  );
                  const advancedFilledCount = advancedFields.filter(
                    (field) => (values[field.name] ?? "").trim().length > 0,
                  ).length;
                  const advancedHasError = advancedFields.some(
                    (field) => fieldIssue(field, values) !== null,
                  );

                  const clearDukkanHeroImage = () => {
                    setDukkanImageUploadError("");
                    setValues((current) => ({ ...current, heroImage: "" }));
                    setDukkanTouched((current) => ({ ...current, heroImage: true }));
                  };

                  const renderDukkanField = (field: TezgahField) => {
                    const rawValue = values[field.name] ?? "";
                    const trimmed = rawValue.trim();
                    const issue = fieldIssue(field, values);
                    const isOptional = Boolean(field.optional);
                    const isValid = isOptional ? trimmed.length > 0 && issue === null : issue === null;
                    // Boş zorunlu alan → «Seçim gerekli»; geçerli değer (ör. Ton seçildi) → «✓ Geçerli».
                    const showValidBadge = isValid;
                    const fieldTouched = dukkanSubmitAttempted || Boolean(dukkanTouched[field.name]);
                    const showError =
                      issue !== null &&
                      (isOptional
                        ? trimmed.length > 0
                        : fieldTouched || trimmed.length > 0);
                    const needsSelectionBadge = !isOptional && !isValid && trimmed.length === 0 && fieldTouched;
                    const showInvalidBadge = !isValid && showError && !needsSelectionBadge;
                    const isHeroDataUrl =
                      field.name === "heroImage" && trimmed.startsWith("data:image/");
                    const safeHeroPreview =
                      field.name === "heroImage" ? normalizeDukkanHeroImage(rawValue) : null;

                    return (
                      <div key={field.name} className="min-w-0" data-dukkan-field={field.name}>
                        <label className="block text-xs font-medium tracking-wide text-slate-500">
                          <span className="flex items-center justify-between gap-2">
                            <span>{field.label}</span>
                            {showValidBadge ? (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700"
                                data-dukkan-field-valid={field.name}
                              >
                                ✓ Geçerli
                              </span>
                            ) : needsSelectionBadge ? (
                              <span
                                className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200"
                                data-dukkan-field-required={field.name}
                              >
                                Seçim gerekli
                              </span>
                            ) : showInvalidBadge ? (
                              <span
                                className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-[var(--rose)]"
                                data-dukkan-field-invalid={field.name}
                              >
                                Eksik / Hatalı
                              </span>
                            ) : null}
                          </span>
                          {isHeroDataUrl ? (
                            <div
                              className={cn(
                                "mt-1 flex min-h-10 items-center justify-between gap-2 rounded-xl border bg-[var(--surface)] px-3 py-2.5",
                                showError ? "border-[var(--rose)]" : "border-slate-200",
                              )}
                              data-dukkan-hero-image-ready=""
                              role="status"
                            >
                              <span className="truncate text-sm font-medium text-slate-900">
                                {isValid ? "Görsel hazır" : "Görsel verisi yüklü"}
                              </span>
                              <button
                                type="button"
                                onClick={clearDukkanHeroImage}
                                className="shrink-0 rounded-lg border border-[var(--border)] px-2 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
                                data-dukkan-hero-image-clear=""
                              >
                                ✕ Vazgeç / Temizle
                              </button>
                            </div>
                          ) : (
                            <FieldControl
                              field={field}
                              toolId={active.id}
                              value={rawValue}
                              invalid={showError}
                              onBlur={() => {
                                setDukkanTouched((current) =>
                                  current[field.name] ? current : { ...current, [field.name]: true },
                                );
                              }}
                              onChange={(next) => {
                                if (error) {
                                  setError("");
                                }
                                if (field.name === "heroImage" && dukkanImageUploadError) {
                                  setDukkanImageUploadError("");
                                }
                                setValues((current) => ({ ...current, [field.name]: next }));
                              }}
                            />
                          )}
                        </label>
                        {field.name === "heroImage" ? (
                          <div className="mt-2 space-y-2" data-dukkan-hero-image-controls="">
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]">
                                <span>Cihazdan Görsel Yükle</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="sr-only"
                                  data-dukkan-hero-image-file=""
                                  onChange={async (event) => {
                                    const file = event.target.files?.[0];
                                    event.target.value = "";
                                    if (!file) return;
                                    setDukkanImageUploadError("");
                                    try {
                                      const dataUrl = await compressDukkanHeroImage(file);
                                      if (error) setError("");
                                      setValues((current) => ({ ...current, heroImage: dataUrl }));
                                      setDukkanTouched((current) => ({ ...current, heroImage: true }));
                                    } catch (uploadErr) {
                                      setDukkanImageUploadError(
                                        uploadErr instanceof Error ? uploadErr.message : "Görsel yüklenemedi.",
                                      );
                                    }
                                  }}
                                />
                              </label>
                              {trimmed && !isHeroDataUrl ? (
                                <button
                                  type="button"
                                  onClick={clearDukkanHeroImage}
                                  className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
                                  data-dukkan-hero-image-clear=""
                                >
                                  ✕ Vazgeç / Temizle
                                </button>
                              ) : null}
                            </div>
                            {dukkanImageUploadError ? (
                              <p className="text-xs font-medium text-[var(--rose)]" role="alert">
                                {dukkanImageUploadError}
                              </p>
                            ) : null}
                            {safeHeroPreview ? (
                              <DukkanHeroImagePreview src={safeHeroPreview} />
                            ) : null}
                          </div>
                        ) : null}
                        {showError ? (
                          <p
                            className="mt-1 text-xs font-medium leading-4 text-[var(--rose)]"
                            data-dukkan-field-error={field.name}
                            role="alert"
                          >
                            {issue}
                          </p>
                        ) : null}
                      </div>
                    );
                  };

                  return (
                    <>
                      {primaryFields.map((field) => (
                        <div key={field.name} className="space-y-3">
                          {renderDukkanField(field)}
                          {field.name === "place" ? (
                            <div
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3"
                              data-dukkan-autofill-box=""
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[var(--foreground)]">
                                    Sektöre Özel Hızlı Doldurma
                                  </p>
                                  <p className="text-xs leading-4 text-[var(--muted)]">
                                    {dukkanAutofillReady
                                      ? richVisible
                                        ? "Hizmetler, vitrin paketleri, çalışma saatleri ve kısa SSS tek tıkla doldurulur."
                                        : "Hizmetler ve çalışma saatleri tek tıkla doldurulur."
                                      : "İşletme adı, sektör ve şehir/ilçe girildiğinde aktif olur."}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  variant={handoff?.kind === "dukkan" ? "primary" : "secondary"}
                                  size="sm"
                                  disabled={!dukkanAutofillReady || dukkanAutofillPending}
                                  data-dukkan-autofill=""
                                  onClick={requestDukkanAutofill}
                                >
                                  {dukkanAutofillPending ? (
                                    <span className="inline-flex items-center gap-1.5">
                                      <InlineSpinner className="h-3.5 w-3.5" />
                                      Alanlar dolduruluyor…
                                    </span>
                                  ) : (
                                    "✨ AI ile Alanları Doldur"
                                  )}
                                </Button>
                              </div>
                              {dukkanAutofillDone ? (
                                <p
                                  className="mt-2 text-xs font-medium text-emerald-700"
                                  data-dukkan-autofill-done=""
                                  role="status"
                                >
                                  {richVisible
                                    ? "✓ Hizmetler, vitrin paketleri, çalışma saatleri ve SSS işletmene göre dolduruldu. İstediğin gibi düzenleyebilirsin."
                                    : "✓ Hizmetler ve çalışma saatleri işletmene göre dolduruldu. İstediğin gibi düzenleyebilirsin."}
                                </p>
                              ) : null}
                              {dukkanAutofillError ? (
                                <p
                                  className="mt-2 text-xs font-medium text-[var(--rose)]"
                                  data-dukkan-autofill-error=""
                                  role="alert"
                                >
                                  {dukkanAutofillError}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ))}

                      <div
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                        data-dukkan-advanced-panel=""
                      >
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)] rounded-xl transition-colors"
                          aria-expanded={dukkanAdvancedOpen}
                          data-dukkan-advanced-toggle=""
                          onClick={() => setDukkanAdvancedOpen((open) => !open)}
                        >
                          <span className="min-w-0">
                            <span className="block font-semibold">
                              Gelişmiş Vitrin Detayları (İsteğe Bağlı)
                            </span>
                            <span className="block text-xs font-normal text-[var(--muted)]">
                              {richVisible
                                ? "Vitrin görseli, konum/harita, e-posta, paketler, çalışma saatleri, SSS ve yorumlar"
                                : "Vitrin görseli, çalışma saatleri, konum/harita ve e-posta"}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {advancedHasError ? (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-[var(--rose)]">
                                Düzenleme gerekli
                              </span>
                            ) : advancedFilledCount > 0 ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                {advancedFilledCount}/{advancedFields.length} dolu
                              </span>
                            ) : null}
                            <span className="text-xs text-[var(--muted)]" aria-hidden="true">
                              {dukkanAdvancedOpen ? "▲" : "▼"}
                            </span>
                          </span>
                        </button>
                        {dukkanAdvancedOpen ? (
                          <div className="space-y-3 border-t border-[var(--border)] p-3">
                            {advancedFields.map((field) => renderDukkanField(field))}
                          </div>
                        ) : null}
                      </div>
                    </>
                  );
                })()
              ) : (
                active.fields.map((field) => (
                  <div key={field.name} className="min-w-0">
                    <label className="block text-xs font-medium tracking-wide text-slate-500">
                      {field.label}
                      <FieldControl
                        field={field}
                        toolId={active.id}
                        value={values[field.name] ?? ""}
                        onChange={(next) => {
                          if (error) {
                            setError("");
                          }
                          if (active.id === "saas-builder" && field.name === "widget") {
                            saasWidgetTouchedRef.current = next.trim().length > 0;
                          }
                          setValues((current) => {
                            const updated = { ...current, [field.name]: next };
                            if (
                              active.id === "saas-builder" &&
                              field.name === "feature" &&
                              !saasWidgetTouchedRef.current &&
                              next.trim().length >= 2
                            ) {
                              updated.widget = guessSaasWidgetFromFeature(next);
                            }
                            return updated;
                          });
                        }}
                      />
                    </label>
                  </div>
                ))
              )}
              {tetkik ? (
                <p className="text-xs leading-5 text-[var(--muted)]" data-tetkik-free-rule="">
                  {TETKIK_FREE_RULE_LINE}
                </p>
              ) : null}
              {dukkan && dukkanSubmitAttempted
                ? (() => {
                    const levelForSummary = (values.level ?? "").trim();
                    const missingLabels = active.fields
                      .filter(
                        (field) =>
                          dukkanFieldActiveForLevel(field.name, levelForSummary) &&
                          fieldIssue(field, values) !== null,
                      )
                      .map((field) => dukkanIssueSummaryLabel(field));
                    if (missingLabels.length === 0) {
                      return null;
                    }
                    return (
                      <div
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950"
                        data-dukkan-missing-summary=""
                        role="alert"
                      >
                        Eksik veya düzeltilmesi gereken alanlar: {missingLabels.join(", ")}
                      </div>
                    );
                  })()
                : null}
              {error ? (
                <div
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-[var(--rose)]"
                  data-tezgah-error=""
                  role="alert"
                >
                  {error}
                </div>
              ) : null}
              {studioLocked ? (
                <div className="space-y-3" data-tezgah-studio-gate="">
                  <p className="text-sm leading-6 text-[var(--foreground)]">Bu araç için ücretsiz hesap gerekir.</p>
                  <GoogleContinueButton nextPath={tezgahToolAnchorPath(active.id)} />
                  <LinkButton href={registerHref} variant="success">
                    Ücretsiz kayıt ol
                  </LinkButton>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="submit"
                    size="lg"
                    disabled={pending}
                    aria-disabled={quotaBlocked || !fieldsReady || undefined}
                    className={
                      tetkik
                        ? "!bg-[var(--safir)] !text-white shadow-lg shadow-[color-mix(in_srgb,var(--safir)_28%,transparent)] hover:!bg-[var(--safir-deep)] disabled:opacity-70"
                        : undefined
                    }
                  >
                    {pending ? (
                      <span className="inline-flex items-center gap-2">
                        <InlineSpinner className="h-4 w-4" />
                        {tetkik
                          ? "Analiz ediliyor…"
                          : dukkan
                            ? "Web sitesi üretiliyor…"
                            : "Üretiliyor…"}
                      </span>
                    ) : tetkik ? (
                      "Analizi Başlat"
                    ) : dukkan ? (
                      "Web Sitesini Üret"
                    ) : mobil ? (
                      "Mobil Vitrini Üret"
                    ) : reklam ? (
                      "Reklamı Üret"
                    ) : pazaryeri ? (
                      "Listeyi Üret"
                    ) : active.id === "studio-photo" ? (
                      "Stüdyoyu Üret"
                    ) : active.id === "technical-drawing" ? (
                      "Şemayı Üret"
                    ) : active.id === "saas-builder" ? (
                      "Aracı Üret"
                    ) : (
                      "Çıktıyı Üret"
                    )}
                  </Button>
                  <span className="text-xs text-[var(--muted)]" data-tezgah-cost="">
                    {dukkanPaidLevel
                      ? "Önizleme ücretsiz · indirme ve yayın satın alma ister"
                      : dukkan || mobil
                        ? TEZGAH_TEMPLATE_QUOTA_LINE
                        : quotaExempt
                          ? "Sınırsız"
                          : "1 üretim hakkı harcar"}
                  </span>
                </div>
              )}
              {dukkanPaidLevel ? (
                <div
                  className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3"
                  data-dukkan-paid-gate=""
                >
                  <p className="text-sm leading-5 text-[var(--foreground)]">{TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE}</p>
                  <LinkButton href="/fiyatlandirma" variant="outline" size="sm" data-dukkan-paid-gate-link="">
                    Paketleri ve kredileri gör
                  </LinkButton>
                </div>
              ) : null}
            </form>
          </Card>
        </div>

        <div className="min-w-0 lg:col-span-7 lg:sticky lg:top-6">
          {tetkik ? (
            report ? (
              <div>
                <TetkikReportView
                report={report}
                onRebuild={() => {
                  const businessName = report.businessName.trim();
                  if (businessName.length < 2) {
                    return;
                  }
                  const detail = tetkikDukkanBrief(report);
                  const foundWhatsapp = tetkikExtractWhatsapp(report);
                  setHandoff({
                    kind: "dukkan",
                    businessName,
                    pageTitle: report.pageTitle.trim(),
                    url: report.url.trim(),
                    detail,
                  });
                  setValues((current) => ({
                    ...current,
                    businessName,
                    level: "basit",
                    ...(foundWhatsapp ? { whatsapp: foundWhatsapp } : {}),
                  }));
                  selectTool("dukkan", { keepHandoff: true });
                }}
                onCodePack={() => {
                  const gaps = report.checks.filter((check) => !check.passed).map((check) => check.label);
                  const title = report.businessName.trim().slice(0, 80);
                  const detail = (
                    gaps.length > 0 ? gaps.join(", ") : "Ölçülen sayfada açık madde kalmadı. Yine de bir bileşen üretilebilir."
                  ).slice(0, 300);
                  setHandoff({
                    kind: "saas",
                    businessName: title,
                    pageTitle: report.pageTitle.trim(),
                    url: report.url.trim(),
                    detail,
                  });
                  setValues((current) => ({
                    ...current,
                    title: title.length >= 2 ? title : "Site eksikleri",
                    detail,
                  }));
                  selectTool("saas-builder", { keepHandoff: true });
                }}
                onAdsPack={() => {
                  const businessName = report.businessName.trim();
                  const summary = (report.analysis?.summary || report.action.body || report.narrative).trim();
                  const offer = (
                    summary ||
                    `Hedef site: ${report.url}. Skor ${report.score}/100. Kapı: ${report.action.title}.`
                  ).slice(0, 500);
                  setHandoff({
                    kind: "reklam",
                    businessName: businessName.length >= 2 ? businessName : "İşletme",
                    pageTitle: report.pageTitle.trim(),
                    url: report.url.trim(),
                    detail: "",
                    offer,
                  });
                  setValues((current) => ({
                    ...current,
                    businessName: businessName.length >= 2 ? businessName : current.businessName ?? "",
                    offer,
                  }));
                  selectTool("reklam", { keepHandoff: true });
                }}
              />
              <TezgahOutputFeedbackBar
                tool="tetkik"
                outputKey={`${report.url}-${report.measuredAt}`}
                outputId={outputId}
              />
              <section className="mt-6 print:hidden" data-tetkik-credit-cta="">
                <Card
                  title={`${TEZGAH_CREDIT_PACK_SIZE}'lu Üretim Kredisi Paketi`}
                  eyebrow="Yeni analiz"
                >
                  <p className="text-sm leading-6 text-[var(--foreground)]">
                    Ücretsiz hakkın bu karnede doldu. Yeni bir alan adı veya tekrar analiz için doğrudan{" "}
                    {TEZGAH_CREDIT_PACK_SIZE}&apos;lu Üretim Kredisi Paketi gerekir. Pro paket tetkik hakkı
                    açmaz.
                  </p>
                  {signedIn ? (
                    <div className="mt-4">
                      <TezgahUpgradeCard focusTool="tetkik" />
                    </div>
                  ) : (
                    <div className="mt-4">
                      <LinkButton href={registerHref} variant="success">
                        Kayıt ol, {TEZGAH_CREDIT_PACK_SIZE}&apos;lu krediye geç
                      </LinkButton>
                    </div>
                  )}
                </Card>
              </section>
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Analiz burada açılır" eyebrow="Web Site Analizi">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  Site adresini yaz veya «Örnekle doldur»a bas. Arama, SEO ve satış performansı bu kartta görünür.
                </p>
              </Card>
            </div>
          )
        ) : dukkan ? (
          shop ? (
            <div>
              <DukkanPreview
                previewHtml={shop.previewHtml}
                html={shop.html}
                seals={shop.seals}
                zipBase64={shop.zipBase64}
                zipFilename={shop.zipFilename}
                onRequestDownload={() => void requestTemplateDownload()}
                downloadPending={pending}
                level={shop.level}
                businessName={shop.businessName}
                sector={shop.sector}
                place={shop.place}
                services={shop.services}
                signedIn={signedIn}
              />
              <TezgahOutputFeedbackBar
                tool="dukkan"
                outputKey={`${shop.businessName}-${shop.level}-${shop.previewHtml.length}`}
                outputId={outputId}
              />
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Site önizlemesi burada" eyebrow="Web Site Oluşturucu">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  Sektörü, site seviyesini ve hizmetleri yaz veya «Örnekle doldur»a bas. Basit site burada ücretsiz
                  önizlenir; HTML ve ZIP indirmek hak veya kredi harcar. Standart ve Kurumsal satın almayla açılır.
                </p>
              </Card>
            </div>
          )
        ) : mobil ? (
          mobilShop ? (
            <div>
              <MobilPreview
                previewHtml={mobilShop.previewHtml}
                html={mobilShop.html}
                manifest={mobilShop.manifest}
                seals={mobilShop.seals}
                zipBase64={mobilShop.zipBase64}
                zipFilename={mobilShop.zipFilename}
                onRequestDownload={() => void requestTemplateDownload()}
                downloadPending={pending}
                businessName={mobilShop.businessName}
                sector={mobilShop.sector}
                place={mobilShop.place}
                whatsapp={mobilShop.whatsapp}
                services={mobilShop.services}
              />
              <TezgahOutputFeedbackBar
                tool="mobil"
                outputKey={`${mobilShop.businessName}-${mobilShop.previewHtml.length}`}
                outputId={outputId}
              />
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Telefon önizlemesi burada" eyebrow="Mobil vitrin">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  İşletme bilgilerini yaz veya «Örnekle doldur»a bas. Alt menülü mobil vitrin telefon çerçevesinde
                  ücretsiz önizlenir; manifest.json, HTML ve ZIP indirmek hak veya kredi harcar.
                </p>
              </Card>
            </div>
          )
        ) : reklam ? (
          markdown && reklamFiles ? (
            <div>
              <ReklamPreview
                markdown={markdown}
                googleCsv={reklamFiles.googleCsv}
                metaCsv={reklamFiles.metaCsv}
                businessName={(values.businessName ?? "").trim() || "İşletme"}
                sector={((values.sector ?? "servis") as DukkanSectorId)}
                place={(values.place ?? "").trim() || "Türkiye"}
                offer={(values.offer ?? "").trim()}
                onCopy={() => void copyOutput()}
                copied={copied}
                signedIn={signedIn}
                deskTaskId={deskTaskId}
              />
              <TezgahOutputFeedbackBar
                tool="reklam"
                outputKey={markdown.slice(0, 80)}
                outputId={outputId}
              />
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Reklam metni burada" eyebrow="Reklam">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  İşletme ve teklifi yaz veya «Örnekle doldur»a bas. Metin, CSV, Word ve PDF burada iner.
                </p>
              </Card>
            </div>
          )
        ) : pazaryeri ? (
          catalog ? (
            <div>
              <PazaryeriPreview
                columns={catalog.columns}
                rows={catalog.rows}
                csv={catalog.csv}
                signedIn={signedIn}
                market={values.market ?? ""}
                deskTaskId={deskTaskId}
              />
              <TezgahOutputFeedbackBar
                tool="pazaryeri"
                outputKey={catalog.csv.slice(0, 80)}
                outputId={outputId}
              />
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Ürün listesi burada" eyebrow="Pazaryeri">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  Ürün satırlarını yaz veya «Örnekle doldur»a bas. Fiyat ve stok sen yazarsan dosyaya geçer. CSV, Word
                  ve PDF iner.
                </p>
              </Card>
            </div>
          )
        ) : studioPhoto ? (
          studio ? (
            <div>
              <ProStudioPreview studio={studio} deskTaskId={deskTaskId} signedIn={signedIn} />
              <TezgahOutputFeedbackBar
                tool={active.id}
                outputKey={studio.zipFilename}
                outputId={outputId}
              />
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Görsel burada açılır" eyebrow="Görsel stüdyo">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  {studioLocked
                    ? "Bu araç için ücretsiz hesap gerekir. Kayıt olunca görsel bu kartta açılır."
                    : "Ürünü yaz veya «Örnekle doldur»a bas. Görsel burada önizlenir; png ve zip iner."}
                </p>
              </Card>
            </div>
          )
        ) : proStudio ? (
          pro ? (
            <div>
              <ProStudioPreview pack={pro} deskTaskId={deskTaskId} signedIn={signedIn} />
              <TezgahOutputFeedbackBar
                tool={active.id}
                outputKey={pro.filename}
                outputId={outputId}
              />
            </div>
          ) : (
            <div className="print:hidden">
              <Card title="Şema burada açılır" eyebrow="Önizleme">
                <p className="text-sm leading-6 text-[var(--muted)]">
                  Ölçüleri yaz veya «Örnekle doldur»a bas. Şema burada görünür; kopyalanır ve indirilir.
                </p>
              </Card>
            </div>
          )
        ) : (
          <Card title="Çıktı" eyebrow="Teslim" snug bodyClassName="leading-5" variant={markdown ? "featured" : "default"}>
            {markdown ? (
              <>
                <Deliverable markdown={markdown} />
                <div className="mt-5 flex flex-wrap gap-2 print:hidden">
                  {active.id === "ecommerce" ? (
                    <>
                      <EcommerceDraftTransfer
                        signedIn={signedIn}
                        markdown={markdown}
                        title={values.productName ?? ""}
                        category={values.category ?? ""}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        data-ecommerce-csv=""
                        onClick={() =>
                          downloadText(
                            `${active.fileStem}-eticaret.csv`,
                            buildEcommerceCsv({
                              markdown,
                              productName: values.productName ?? "",
                              category: values.category ?? "",
                            }),
                            "text/csv;charset=utf-8",
                          )
                        }
                      >
                        E-Ticaret CSV İndir
                      </Button>
                      <LinkButton
                        href={ecommerceStudioPhotoHref({
                          productName: values.productName ?? "",
                          features: values.features ?? "",
                        })}
                        variant="outline"
                        size="sm"
                      >
                        Ürün Görseli Hazırla
                      </LinkButton>
                      <LinkButton
                        href={ecommerceReklamHref({
                          productName: values.productName ?? "",
                          features: values.features ?? "",
                        })}
                        variant="outline"
                        size="sm"
                      >
                        Reklam Metni Yaz
                      </LinkButton>
                      <LinkButton
                        href={ecommercePazaryeriHref({
                          productName: values.productName ?? "",
                          features: values.features ?? "",
                          category: values.category ?? "",
                          brand: values.brand ?? "",
                          market: values.market ?? "",
                        })}
                        variant="outline"
                        size="sm"
                      >
                        Pazaryeri Kataloğuna Ekle
                      </LinkButton>
                    </>
                  ) : null}
                  <Button type="button" variant="secondary" onClick={() => void copyOutput()}>
                    {copied ? "Kopyalandı" : "Tek Tıkla Kopyala"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => downloadText(`${active.fileStem}.md`, markdown, "text/markdown")}
                  >
                    .md İndir
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => downloadText(`${active.fileStem}.txt`, markdown, "text/plain")}
                  >
                    .txt İndir
                  </Button>
                  {active.id === "proposal" ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          downloadBytes(
                            `${active.fileStem}.docx`,
                            buildProposalDocx(markdown),
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                          )
                        }
                      >
                        Word (.docx) İndir
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          downloadBytes(`${active.fileStem}.pdf`, buildProposalPdf(markdown), "application/pdf")
                        }
                      >
                        PDF İndir
                      </Button>
                      <a
                        className={buttonClassName("secondary")}
                        href={proposalSharePayload(markdown).whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp ile Gönder
                      </a>
                      <a className={buttonClassName("secondary")} href={proposalSharePayload(markdown).mailtoHref}>
                        E-posta ile Gönder
                      </a>
                    </>
                  ) : null}
                </div>
                {active.id === "proposal" ? (
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4 print:hidden">
                    {signedIn && outputId ? (
                      <PortfolioAddButton
                        outputId={outputId}
                        label="YetkinCV Portföyüne Kanıt Olarak Ekle"
                      />
                    ) : null}
                    <LinkButton
                      href={proposalHibeAnalysisHref({
                        expertise: values.expertise ?? "",
                        jobPost: values.jobPost ?? "",
                      })}
                      variant="success"
                      size="sm"
                    >
                      Bu Proje Kapsamıyla Hibe Ara
                    </LinkButton>
                    <LinkButton
                      href={proposalKurumsalScreeningHref({
                        expertise: values.expertise ?? "",
                        jobPost: values.jobPost ?? "",
                        signedIn,
                      })}
                      variant="outline"
                      size="sm"
                      data-proposal-kurumsal=""
                    >
                      Bu kapsam için eleme kriteri öner
                    </LinkButton>
                  </div>
                ) : null}
                {active.cta ? (
                  <div className="mt-5 border-t border-[var(--border)] pt-4 print:hidden">
                    <LinkButton href={active.cta.href} variant="success" size="sm">
                      {active.cta.label}
                    </LinkButton>
                  </div>
                ) : null}
                <TezgahOutputFeedbackBar
                  tool={active.id}
                  outputKey={markdown.slice(0, 80)}
                  outputId={outputId}
                />
              </>
            ) : (
              <p className="text-sm leading-6 text-[var(--muted)]">
                Formu doldur veya «Örnekle doldur»a bas. Hazırlanan çıktı burada kart olarak görünür.
              </p>
            )}
          </Card>
        )}
        </div>
      </div>
      <TezgahHistoryDrawer
        items={history}
        nextCursor={historyCursor}
        signedIn={signedIn}
        onOpenTool={(id) => selectTool(id)}
        onReplay={(id, fields) => {
          selectTool(id);
          setValues((current) => ({ ...current, ...fields }));
        }}
      />

      {markdown || report || shop || catalog || pro || studio ? (
        active.id === "proposal" ? null : (
          <TezgahOutputBridge toolId={active.id} outputId={outputId} signedIn={signedIn} />
        )
      ) : null}
    </div>
  );
}
