import { AdminAiModelDesk } from "@/components/kernel/admin-ai-model-desk";
import { AdminAuditChambers } from "@/components/kernel/admin-audit-chambers";
import { AdminCatalogList } from "@/components/kernel/admin-catalog-list";
import { AdminFunnelBoard } from "@/components/kernel/admin-funnel-board";
import { AdminGa4Board } from "@/components/kernel/admin-ga4-board";
import { AdminPriceDecisionLedger } from "@/components/kernel/admin-price-decision-ledger";
import { AdminShelterActions } from "@/components/kernel/admin-shelter-actions";
import { LinkButton } from "@/components/ui/link-button";
import { AuthNeeded } from "@/components/ui/auth-needed";
import { Card } from "@/components/ui/card";
import { Forbidden } from "@/components/ui/forbidden";
import { IconCoin, IconLock, IconShield } from "@/components/ui/icons";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat-grid";
import {
  HOLD_BPS_BAND_LABEL,
  countCatalogBpsEntries,
  countCatalogModules,
} from "@/lib/kernel/admin/display";
import { loadAdminCatalogBoard } from "@/lib/kernel/admin/load";
import { loadAdminFunnelBoard } from "@/lib/kernel/admin/funnel-load";
import { loadAdminGa4Board } from "@/lib/kernel/telemetry/ga4-data-client";
import { coerceFunnelRange } from "@/lib/kernel/admin/funnel-window";
import {
  ADMIN_B2B_SURFACE_PATH,
  ADMIN_LEADS_SURFACE_PATH,
  ADMIN_OPS_SURFACE_PATH,
  ADMIN_OUTREACH_SURFACE_PATH,
  ADMIN_SOCIAL_SURFACE_PATH,
  ADMIN_SUPPORT_SURFACE_PATH,
} from "@/lib/kernel/admin/types";
import { resolveSuperAdminAccess } from "@/lib/kernel/auth/session";
import { REQUIRED_CATALOG_DEFINITIONS } from "@/lib/kernel/pricing/catalog-definitions";
import { AdminCatalogAmountForm } from "@/components/kernel/admin-catalog-amount-form";
import {
  OFF_201_CATALOG_MODULE_KEY,
  OFF_201_CATALOG_UNIT_KEY,
  off201CatalogPriceIsSet,
} from "@/lib/academy/off201-catalog-slot";
import { logEvent } from "@/lib/kernel/observability/log";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import type { FunnelRange } from "@/lib/kernel/admin/funnel-constants";
import type { SuperAdminActor } from "@/lib/kernel/auth/super-admin";
import { Suspense } from "react";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const access = await resolveSuperAdminAccess();
  const signedIn = access.kind !== "unauthenticated";
  const isAdmin = access.kind === "ok";
  const params = await searchParams;
  const funnelRange = coerceFunnelRange(params.range);
  const adminUser = access.kind === "ok" ? access.user : null;
  const [board, funnel] =
    access.kind === "ok"
      ? await Promise.all([
          loadAdminCatalogBoard(access.user),
          loadAdminFunnelBoard(access.user, funnelRange),
        ])
      : [null, null];
  const entries = board?.access === "ok" ? board.entries : [];
  const decisions = board?.access === "ok" ? board.decisions : [];
  const coursePublish = board?.access === "ok" ? board.coursePublish : [];
  const live = board?.access === "ok";
  const off201PriceUnset = live && !off201CatalogPriceIsSet(entries);
  const copy = SEN_VOICE.admin;
  if (off201PriceUnset) {
    logEvent({
      level: "info",
      event: "academy.off201.catalog_price_unset",
      action: "super_admin_notice",
      purpose: "off201_prep_ready",
      route: "/admin",
    });
  }

  return (
    <RoomFrame>
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.description}
        actions={
          <div className="flex flex-wrap gap-2">
            <LinkButton href={ADMIN_B2B_SURFACE_PATH} variant="outline" size="sm">
              {copy.b2b.link}
            </LinkButton>
            <LinkButton href={ADMIN_LEADS_SURFACE_PATH} variant="outline" size="sm">
              {copy.leads.link}
            </LinkButton>
            <LinkButton href={ADMIN_OUTREACH_SURFACE_PATH} variant="outline" size="sm">
              {copy.outreach.link}
            </LinkButton>
            <LinkButton href={ADMIN_SOCIAL_SURFACE_PATH} variant="outline" size="sm">
              {copy.social.link}
            </LinkButton>
            <LinkButton href={ADMIN_SUPPORT_SURFACE_PATH} variant="outline" size="sm">
              {copy.support.link}
            </LinkButton>
            <LinkButton href={ADMIN_OPS_SURFACE_PATH} variant="primary" size="sm">
              {copy.ops.link}
            </LinkButton>
            <AdminShelterActions />
          </div>
        }
      />
      <StatGrid
        columns={3}
        items={[
          {
            label: copy.stats.catalogLabel,
            value: live
              ? String(entries.length)
              : signedIn
                ? isAdmin
                  ? "—"
                  : copy.stats.locked
                : copy.stats.guest,
            hint: live
              ? copy.stats.catalogHintLive(REQUIRED_CATALOG_DEFINITIONS.length)
              : copy.stats.catalogHintPending,
            icon: <IconShield />,
          },
          {
            label: copy.stats.moduleLabel,
            value: live
              ? String(countCatalogModules(entries))
              : signedIn
                ? isAdmin
                  ? copy.stats.waiting
                  : "—"
                : "—",
            hint: copy.stats.moduleHint,
            icon: <IconLock />,
          },
          {
            label: copy.stats.holdLabel,
            value: HOLD_BPS_BAND_LABEL,
            hint: live
              ? copy.stats.holdHintLive(countCatalogBpsEntries(entries))
              : copy.stats.holdHintPending,
            icon: <IconCoin />,
          },
        ]}
      />
      {!signedIn ? (
        <AuthNeeded message={copy.auth} />
      ) : !isAdmin || board?.access === "forbidden" ? (
        <Forbidden message={copy.forbidden} />
      ) : board?.access === "unavailable" ? (
        <div className="space-y-4">
          <AdminAiModelDesk />
          <B2bEntry />
          <OutreachEntry />
          <SocialEntry />
          <p className="text-sm text-[var(--muted)]">{copy.loadSoft}</p>
          <AdminShelterActions soft />
          <AdminFunnelBoard board={funnel} range={funnelRange} />
          {adminUser ? (
            <Suspense fallback={<AdminGa4Board board={null} pending />}>
              <AdminGa4Slot actor={adminUser} range={funnelRange} />
            </Suspense>
          ) : null}
          <AdminAuditChambers />
          <AdminCatalogList entries={[]} coursePublish={coursePublish} showEmptyActions={false} />
        </div>
      ) : (
        <div className="space-y-4">
          <AdminAiModelDesk />
          <B2bEntry />
          <OutreachEntry />
          <SocialEntry />
          {off201PriceUnset ? (
            <Card title={copy.off201PriceUnset.title} eyebrow="OFF-201">
              <p className="text-sm text-[var(--muted)]">{copy.off201PriceUnset.body}</p>
              <div className="mt-3 flex justify-end">
                <AdminCatalogAmountForm
                  moduleKey={OFF_201_CATALOG_MODULE_KEY}
                  unitKey={OFF_201_CATALOG_UNIT_KEY}
                  unitType="MINOR"
                  initialAmountMinor={0}
                />
              </div>
            </Card>
          ) : null}
          <AdminFunnelBoard board={funnel} range={funnelRange} />
          {adminUser ? (
            <Suspense fallback={<AdminGa4Board board={null} pending />}>
              <AdminGa4Slot actor={adminUser} range={funnelRange} />
            </Suspense>
          ) : null}
          <AdminAuditChambers />
          <AdminPriceDecisionLedger decisions={decisions} />
          <AdminCatalogList entries={entries} coursePublish={coursePublish} />
        </div>
      )}
      <Card variant="ink" title={copy.honestyTitle} bodyClassName="text-white/70">
        {copy.honestyBody(HOLD_BPS_BAND_LABEL)}
      </Card>
    </RoomFrame>
  );
}

function B2bEntry() {
  const copy = SEN_VOICE.admin.b2b;
  return (
    <Card eyebrow={copy.eyebrow} title={copy.title}>
      <p className="text-sm text-[var(--muted)]">{copy.cardBody}</p>
      <div className="mt-3">
        <LinkButton href={ADMIN_B2B_SURFACE_PATH} variant="primary" size="sm">
          {copy.link}
        </LinkButton>
      </div>
    </Card>
  );
}

function OutreachEntry() {
  const copy = SEN_VOICE.admin.outreach;
  return (
    <Card eyebrow={copy.eyebrow} title={copy.title}>
      <p className="text-sm text-[var(--muted)]">{copy.cardBody}</p>
      <div className="mt-3">
        <LinkButton href={ADMIN_OUTREACH_SURFACE_PATH} variant="primary" size="sm">
          {copy.link}
        </LinkButton>
      </div>
    </Card>
  );
}

function SocialEntry() {
  const copy = SEN_VOICE.admin.social;
  return (
    <Card eyebrow={copy.eyebrow} title={copy.title}>
      <p className="text-sm text-[var(--muted)]">{copy.cardBody}</p>
      <div className="mt-3">
        <LinkButton href={ADMIN_SOCIAL_SURFACE_PATH} variant="primary" size="sm">
          {copy.link}
        </LinkButton>
      </div>
    </Card>
  );
}

async function AdminGa4Slot({ actor, range }: { actor: SuperAdminActor; range: FunnelRange }) {
  const board = await loadAdminGa4Board(actor, range);
  return <AdminGa4Board board={board} />;
}
