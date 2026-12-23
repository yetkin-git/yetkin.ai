"use client";

import { useEffect, useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import { CheckoutConsentFields } from "@/components/legal/checkout-consent-fields";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { CHECKOUT_LEGAL_CONSENT_PAYLOAD } from "@/lib/kernel/legal/checkout-consent";
import { readPaytrIframeSrcFromCheckout } from "@/lib/kernel/payments/paytr/iframe-embed";
import { clipFormSnapshot } from "@/lib/tezgah/form-snapshot";
import {
  clearDukkanLatestDraft,
  dukkanDraftCardTitle,
  dukkanDraftPublishableHtml,
  readDukkanLatestDraft,
  slugifyDukkanBusinessName,
  writeDukkanLatestDraft,
  type DukkanLatestDraft,
} from "@/lib/tezgah/dukkan/latest-draft";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";
import { PROFILE_BILLING_SURFACE_HREF } from "@/lib/kernel/identity/types";
import type { OwnerBoard, OwnerSiteView } from "@/lib/tezgah/hosting/owner-board";
import {
  DEFAULT_DOMAIN_A_TARGET,
  DEFAULT_DOMAIN_CNAME_TARGET,
} from "@/lib/tezgah/hosting/domain-targets";
import {
  formatHostedRevisionQuotaRemaining,
  formatHostedSubscriptionEndsAt,
  hostedSubscriptionDaysRemaining,
  hostedSubscriptionExpiryUrgent,
} from "@/lib/tezgah/hosting/site-display";

const CLAIM_OUTPUT_MAX = 80_000;

/**
 * Site yönetimi: yayınlar, abonelik, özel alan adı ve «Sitemi Güncelle → Önizle → Onayla ve Yayınla».
 * Tutar ve hak sayıları sunucudan gelir; burada sabit fiyat yoktur. Önizleme, yayındaki sayfayla
 * aynı kum havuzlu iframe'de basılır (betik çalışmaz, çerez okunamaz).
 */

const PREVIEW_SANDBOX = "allow-popups allow-popups-to-escape-sandbox allow-forms";
const FIELD =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]";

type Envelope<T> = { ok?: boolean; error?: string; data?: T } | null;

async function postJson<T>(
  url: string,
  payload: unknown,
  headers: Record<string, string> = {},
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(
      url,
      withRailApiVersion({
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(payload),
      }),
    );
    const body = (await response.json().catch(() => null)) as Envelope<T>;
    if (!response.ok || body?.ok === false || !body?.data) {
      return { ok: false, error: typeof body?.error === "string" ? body.error : "İşlem tamamlanamadı." };
    }
    return { ok: true, data: body.data };
  } catch {
    return { ok: false, error: "Bağlantı kurulamadı. Yeniden dene." };
  }
}

function statusLabel(live: boolean, status: string): string {
  if (status === "suspended") {
    return "Askıda";
  }
  return live ? "Yayında" : "Yayında Değil";
}

function focusHostedSiteCard(slug: string) {
  const el = document.querySelector(`[data-hosted-site-card="${CSS.escape(slug)}"]`);
  if (el instanceof HTMLElement) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.setAttribute("data-hosted-site-focus", "true");
    window.setTimeout(() => el.removeAttribute("data-hosted-site-focus"), 2400);
  }
}

function focusHostedRenewal(slug: string) {
  const el = document.querySelector(
    `[data-hosted-site-card="${CSS.escape(slug)}"] [data-hosted-renewal-section]`,
  );
  if (el instanceof HTMLElement) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    focusHostedSiteCard(slug);
  }
}

function findOwnedSlugByTitle(board: OwnerBoard, title: string): string | null {
  const needle = title.trim();
  if (!needle) {
    return null;
  }
  const match = board.sites.find((site) => site.title.trim() === needle);
  return match?.slug ?? null;
}

function extractSlugFromError(error: string): string | null {
  const match = /yetkin\.ai\/v\/([a-z0-9]+(?:-[a-z0-9]+)*)/.exec(error);
  return match?.[1] ?? null;
}

type DomainResult = {
  verified: boolean;
  domain: string;
  targets: { cname: string; a: string };
  provider: string;
  providerError?: string;
};

type PaySelection = { slug: string; tier: string };
type PayStatus = { kind: "info" | "warn" | "error" | "pending"; text: string };

function SiteCard({
  site,
  board,
  nowMs,
  onPay,
  onDeleted,
  paySelection,
  payPending,
  payStatus,
}: {
  site: OwnerSiteView;
  board: OwnerBoard;
  nowMs: number;
  onPay: (slug: string, tier: string) => void;
  onDeleted: (slug: string) => void;
  paySelection: PaySelection | null;
  payPending: boolean;
  payStatus: PayStatus | null;
}) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [draft, setDraft] = useState<string | null>(site.draftHtml);
  const [quota, setQuota] = useState(site.revisionQuotaRemaining);
  const [live, setLive] = useState(site.live);
  const [status, setStatus] = useState(site.status);
  const [busy, setBusy] = useState<
    "revise" | "approve" | "domain" | "visibility" | "delete" | "seo" | null
  >(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [domain, setDomain] = useState(site.customDomain ?? "");
  const [domainResult, setDomainResult] = useState<DomainResult | null>(null);
  const [seoTitle, setSeoTitle] = useState(site.seoTitle);
  const [seoDescription, setSeoDescription] = useState(site.seoDescription);

  useEffect(() => {
    setLive(site.live);
    setStatus(site.status);
    setDraft(site.draftHtml);
    setQuota(site.revisionQuotaRemaining);
    setSeoTitle(site.seoTitle);
    setSeoDescription(site.seoDescription);
  }, [
    site.live,
    site.status,
    site.draftHtml,
    site.revisionQuotaRemaining,
    site.seoTitle,
    site.seoDescription,
  ]);

  // Yayındayken / durum değişince tutarsız silme onayını bırakma.
  useEffect(() => {
    setConfirmDelete(false);
  }, [site.live, site.status]);

  const canEdit = live && quota > 0;
  const canDomain = live && site.domainAllowedByTier;
  const sitePayStatus = paySelection?.slug === site.slug ? payStatus : null;
  const subscriptionFresh =
    typeof site.subscriptionEndsAt === "string" &&
    !Number.isNaN(Date.parse(site.subscriptionEndsAt)) &&
    Date.parse(site.subscriptionEndsAt) > nowMs;
  /** Yayındayken kaldır; aboneliği varken kapalıysa tekrar aç. Askı / hiç abone olunmamış → gizle. */
  const canToggleVisibility =
    status !== "suspended" && (live || subscriptionFresh);

  async function revise() {
    setBusy("revise");
    setError("");
    setMessage("");
    const result = await postJson<{ draftHtml: string; revisionQuotaRemaining: number }>(
      "/api/tezgah/dukkan/revise",
      { slug: site.slug, instruction },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(result.data.draftHtml);
    setQuota(result.data.revisionQuotaRemaining);
    setInstruction("");
    setMessage("Önizleme hazır. Beğendiysen «Onayla ve Yayınla»ya bas; canlı site o zaman değişir.");
  }

  async function approve() {
    setBusy("approve");
    setError("");
    setMessage("");
    const result = await postJson<{ path: string }>("/api/tezgah/dukkan/approve-revision", { slug: site.slug });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(null);
    setMessage("Yayınlandı. Canlı site yeni haliyle güncellendi.");
    router.refresh();
  }

  async function attachDomain() {
    setBusy("domain");
    setError("");
    setMessage("");
    const result = await postJson<DomainResult>("/api/tezgah/dukkan/domain", { slug: site.slug, domain });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDomainResult(result.data);
    router.refresh();
  }

  async function toggleVisibility() {
    const nextPublished = !live;
    setBusy("visibility");
    setError("");
    setMessage("");
    setConfirmDelete(false);
    const result = await postJson<{ live: boolean; status: string; published: boolean }>(
      "/api/tezgah/dukkan/visibility",
      { slug: site.slug, published: nextPublished },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setLive(result.data.live);
    setStatus(result.data.status);
    setMessage(result.data.live ? "Site tekrar yayında." : "Site yayından kaldırıldı.");
    router.refresh();
  }

  async function deleteSite() {
    setBusy("delete");
    setError("");
    setMessage("");
    const result = await postJson<{ slug: string; deleted: boolean }>(
      "/api/tezgah/dukkan/delete",
      { slug: site.slug },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      setConfirmDelete(false);
      return;
    }
    onDeleted(site.slug);
  }

  async function saveSeo() {
    setBusy("seo");
    setError("");
    setMessage("");
    const result = await postJson<{ slug: string; siteMeta: { title?: string; description?: string } }>(
      "/api/tezgah/dukkan/site-meta",
      { slug: site.slug, title: seoTitle, description: seoDescription },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSeoTitle(result.data.siteMeta.title ?? "");
    setSeoDescription(result.data.siteMeta.description ?? "");
    setMessage("SEO başlık ve açıklama kaydedildi. Canlı sayfa metadata ve JSON-LD güncellenir.");
    router.refresh();
  }

  const daysLeft = hostedSubscriptionDaysRemaining(site.subscriptionEndsAt, nowMs);
  const expiryUrgent = hostedSubscriptionExpiryUrgent(site.subscriptionEndsAt, nowMs);

  return (
    <article
      data-hosted-site-card={site.slug}
      className="grid gap-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 data-[hosted-site-focus=true]:ring-2 data-[hosted-site-focus=true]:ring-[var(--safir)]"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-[var(--foreground)]">{site.title}</h3>
          <p className="text-sm text-[var(--muted)]">yetkin.ai/v/{site.slug}</p>
        </div>
        <div className="text-right text-sm">
          <p
            className="font-semibold text-[var(--foreground)]"
            data-hosted-site-status={live ? "live" : "offline"}
          >
            {statusLabel(live, status)}
          </p>
          <p className="text-[var(--muted)]">
            Paket: {site.tier} · Bitiş: {formatHostedSubscriptionEndsAt(site.subscriptionEndsAt)}
          </p>
          {daysLeft != null ? (
            <p
              className={
                expiryUrgent
                  ? "font-semibold text-amber-800"
                  : daysLeft <= 0
                    ? "font-semibold text-[var(--rose)]"
                    : "text-[var(--muted)]"
              }
              data-hosted-days-left={daysLeft}
            >
              {daysLeft <= 0 ? "Süre doldu" : `${daysLeft} gün kaldı`}
            </p>
          ) : null}
          {expiryUrgent ? (
            <p
              className="mt-1 inline-flex rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
              data-hosted-expiry-warn=""
            >
              7 gün veya daha az · yenile
            </p>
          ) : null}
          <p className="text-[var(--muted)]">
            Kalan sohbet revizyonu: {formatHostedRevisionQuotaRemaining(quota)}
          </p>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {live ? (
          <LinkButton href={`/v/${site.slug}`} variant="outline" size="sm" target="_blank" rel="noopener noreferrer">
            Canlı siteyi aç
          </LinkButton>
        ) : null}
        {canToggleVisibility ? (
          <Button
            type="button"
            size="sm"
            variant={live ? "outline" : "primary"}
            disabled={busy !== null}
            onClick={() => void toggleVisibility()}
            data-hosted-visibility-toggle={live ? "unpublish" : "publish"}
          >
            {busy === "visibility"
              ? "Güncelleniyor…"
              : live
                ? "Yayından Kaldır"
                : "Tekrar Yayına Al"}
          </Button>
        ) : null}
        {!live && !confirmDelete ? (
          <Button
            type="button"
            size="sm"
            variant="danger"
            disabled={busy !== null}
            onClick={() => {
              setConfirmDelete(true);
              setError("");
              setMessage("");
            }}
            data-hosted-site-delete=""
          >
            Siteyi Sil
          </Button>
        ) : null}
      </div>

      {!live && confirmDelete ? (
        <div
          role="alertdialog"
          aria-labelledby={`hosted-delete-confirm-${site.slug}`}
          data-hosted-site-delete-confirm=""
          className="grid gap-3 rounded-2xl border border-[var(--rose)]/40 bg-[var(--rose)]/10 p-3"
        >
          <p
            id={`hosted-delete-confirm-${site.slug}`}
            className="text-sm leading-6 text-[var(--foreground)]"
          >
            Bu site ve yayını kalıcı olarak silinecek. Devam etmek istiyor musun?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busy !== null}
              onClick={() => void deleteSite()}
              data-hosted-site-delete-confirm-yes=""
            >
              {busy === "delete" ? "Siliniyor…" : "Evet, Kalıcı Sil"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => setConfirmDelete(false)}
              data-hosted-site-delete-confirm-no=""
            >
              Vazgeç
            </Button>
          </div>
        </div>
      ) : null}

      <section
        className="grid gap-2"
        aria-label="Yayın aboneliği"
        data-hosted-renewal-section=""
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Yayın aboneliği · 30 gün · otomatik yenileme yok
        </p>
        {expiryUrgent || (daysLeft != null && daysLeft <= 0) ? (
          <div
            className="grid gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3"
            data-hosted-expiry-renew-card=""
          >
            <p className="text-sm leading-6 text-[var(--foreground)]">
              {daysLeft != null && daysLeft <= 0
                ? "Yayın süren doldu. Site kapalı; 30 gün daha uzatınca tekrar açılır."
                : `Yayın süren bitmek üzere (${daysLeft} gün kaldı). Şimdi uzat; otomatik yenileme yok.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {board.offers
                .filter((offer) => offer.open)
                .map((offer) => (
                  <Button
                    key={`urgent-${offer.tier}`}
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={payPending}
                    onClick={() => onPay(site.slug, offer.tier)}
                    data-hosted-extend-30=""
                  >
                    {payPending && paySelection?.slug === site.slug && paySelection.tier === offer.tier
                      ? "Ödeme açılıyor…"
                      : `30 Gün Daha Uzat · ${offer.label}`}
                  </Button>
                ))}
            </div>
          </div>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-3">
          {board.offers.map((offer) => {
            const selected =
              paySelection?.slug === site.slug && paySelection.tier === offer.tier;
            const thisPending = selected && payPending;
            return (
              <div
                key={offer.tier}
                data-hosted-offer-card={offer.tier}
                data-hosted-offer-selected={selected ? "true" : undefined}
                className={
                  selected
                    ? "grid gap-2 rounded-2xl border border-[var(--safir)] bg-[var(--safir-soft)]/35 p-3 ring-1 ring-[var(--safir)]/35"
                    : "grid gap-2 rounded-2xl border border-[var(--border)] p-3"
                }
              >
                <p className="text-sm font-semibold text-[var(--foreground)]">{offer.label}</p>
                <ul className="grid gap-1 text-xs text-[var(--muted)]">
                  {offer.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                {offer.open ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={payPending}
                    aria-pressed={selected}
                    onClick={() => onPay(site.slug, offer.tier)}
                  >
                    {thisPending
                      ? "Ödeme açılıyor…"
                      : `${offer.priceLabel} · ${live ? "30 Gün Daha Uzat" : "Yayın Paketini Başlat"}`}
                  </Button>
                ) : (
                  <p className="text-xs text-[var(--muted)]">Satın alma kapalı</p>
                )}
              </div>
            );
          })}
        </div>
        {sitePayStatus ? (
          <div
            role="status"
            data-hosted-pay-status={sitePayStatus.kind}
            className={
              sitePayStatus.kind === "error"
                ? "rounded-2xl border border-[var(--rose)]/40 bg-[var(--rose)]/10 px-3 py-2 text-sm text-[var(--rose)]"
                : sitePayStatus.kind === "warn"
                  ? "rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-[var(--foreground)]"
                  : "rounded-2xl border border-[var(--safir)]/30 bg-[var(--safir-soft)]/25 px-3 py-2 text-sm text-[var(--foreground)]"
            }
          >
            {sitePayStatus.text}
          </div>
        ) : null}
      </section>

      <section className="grid gap-2" aria-label="SEO başlık ve açıklama">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          SEO başlık ve açıklama
        </p>
        <label className="grid gap-1 text-xs font-semibold text-[var(--muted)]">
          SEO Başlık (title)
          <input
            className={FIELD}
            value={seoTitle}
            onChange={(event) => setSeoTitle(event.target.value)}
            maxLength={120}
            placeholder="İşletme adı — şehir"
            aria-label="SEO başlık"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-[var(--muted)]">
          SEO Açıklama (description)
          <textarea
            className={`${FIELD} min-h-20`}
            value={seoDescription}
            onChange={(event) => setSeoDescription(event.target.value)}
            maxLength={300}
            placeholder="Kısa, dürüst işletme özeti (en fazla 300 karakter)."
            aria-label="SEO açıklama"
          />
        </label>
        <Button
          type="button"
          size="sm"
          disabled={busy !== null}
          onClick={() => void saveSeo()}
          data-hosted-seo-save=""
        >
          {busy === "seo" ? "Kaydediliyor…" : "SEO Bilgilerini Kaydet"}
        </Button>
        <p className="text-[11px] leading-snug text-[var(--muted)]">
          Bu alanlar arama motoru metadata ve sayfa üstündeki JSON-LD’ye yazılır; vitrin iframe
          güvenliği değişmez.
        </p>
      </section>

      <section className="grid gap-2" aria-label="Özel alan adı">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Özel alan adı</p>
        <div
          className="grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3"
          data-hosted-dns-guide=""
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            DNS Kurulum Rehberi (bağlamadan önce)
          </p>
          <ul className="grid gap-1 text-sm leading-6 text-[var(--foreground)]">
            <li>
              Kök alan (`ornek.com`): <span className="font-mono text-xs">A → {DEFAULT_DOMAIN_A_TARGET}</span>
            </li>
            <li>
              `www`: <span className="font-mono text-xs">CNAME → {DEFAULT_DOMAIN_CNAME_TARGET}</span>
            </li>
          </ul>
          <p className="text-[11px] leading-snug text-[var(--muted)]">
            Kayıtları alan adı sağlayıcında ekle; yayılım birkaç dakika ile 24 saat sürebilir. Sonra
            «Bağla ve doğrula»ya bas.
          </p>
        </div>
        {canDomain ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-2">
              <input
                className={`${FIELD} max-w-sm`}
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
                placeholder="ornekisletme.com"
                inputMode="url"
                autoCapitalize="none"
                aria-label="Alan adı"
              />
              <Button type="button" size="sm" disabled={busy !== null || domain.trim().length < 4} onClick={() => void attachDomain()}>
                {busy === "domain" ? "Doğrulanıyor" : "Bağla ve doğrula"}
              </Button>
            </div>
            {site.customDomain ? (
              <p className="text-sm text-[var(--muted)]">
                {site.customDomain} · {site.domainVerified ? "DNS doğrulandı" : "DNS doğrulanmadı"}
              </p>
            ) : null}
            {domainResult && !domainResult.verified ? (
              <p className="text-sm text-[var(--muted)]">
                DNS&apos;e CNAME {domainResult.targets.cname} veya A {domainResult.targets.a} kaydı ekle; yayılınca
                yeniden doğrula.
              </p>
            ) : null}
            {domainResult?.providerError ? (
              <p className="text-sm text-[var(--rose)]" data-hosted-domain-provider-error="">
                Barındırma sağlayıcısı: {domainResult.providerError}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm leading-6 text-[var(--muted)]">
            {live
              ? "Özel alan adı Standart veya Site Yayını Kurumsal paketinde. Yukarıdan paketini yükselt."
              : "Özel alan adı için yayın aboneliğin aktif olmalı. Yukarıdan bir paket başlat."}
          </p>
        )}
      </section>

      <section className="grid gap-2" aria-label="Sohbetle güncelle">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Sitemi Güncelle → Önizle → Onayla ve Yayınla
        </p>
        {live ? (
          <>
            <textarea
              className={`${FIELD} min-h-24`}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              maxLength={1000}
              placeholder="Örn. Kampanya bandı ekle, telefon numarasını 0532 000 00 00 yap."
              aria-label="Değişiklik isteği"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!canEdit || busy !== null || instruction.trim().length < 3}
                onClick={() => void revise()}
              >
                {busy === "revise" ? "Hazırlanıyor" : "Önizle"}
              </Button>
              {draft ? (
                <Button type="button" size="sm" variant="outline" disabled={busy !== null} onClick={() => void approve()}>
                  {busy === "approve" ? "Yayınlanıyor" : "Onayla ve Yayınla"}
                </Button>
              ) : null}
            </div>
            {quota === 0 ? (
              <div
                className="grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
                data-hosted-revision-exhausted=""
              >
                <p className="text-sm leading-6 text-[var(--muted)]">
                  Bu dönemin revizyon hakkı bitti. Paketi yenileyince hak yeniden açılır.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => focusHostedRenewal(site.slug)}
                  data-hosted-revision-renew-cta=""
                >
                  30 Gün Daha Uzat — Paket Yenile
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-sm leading-6 text-[var(--muted)]">
            Sohbetle güncelleme için yayın aboneliğin aktif olmalı.
          </p>
        )}
        {draft ? (
          <div className="grid gap-1">
            <p className="text-xs text-[var(--muted)]">Taslak önizleme (canlı site henüz değişmedi)</p>
            <iframe
              title={`${site.title} taslak önizleme`}
              sandbox={PREVIEW_SANDBOX}
              referrerPolicy="no-referrer"
              srcDoc={draft}
              className="h-[28rem] w-full rounded-2xl border border-[var(--border)] bg-white"
            />
          </div>
        ) : null}
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
      </section>
    </article>
  );
}

function PublishForm({ board }: { board: OwnerBoard }) {
  const router = useRouter();
  const [outputId, setOutputId] = useState(board.archive[0]?.id ?? "");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const selectedArchive = board.archive.find((item) => item.id === outputId);
  const normalizedSlug = slug.trim().toLowerCase();
  const existingBySlug = board.sites.find((site) => site.slug === normalizedSlug);
  const existingBySource = selectedArchive
    ? findOwnedSlugByTitle(board, selectedArchive.title)
    : null;
  const quotaFull =
    board.siteQuota.used >= board.siteQuota.max && !existingBySlug;

  async function publish() {
    setBusy(true);
    setError("");
    setInfo("");
    if (existingBySource && existingBySource !== normalizedSlug) {
      setBusy(false);
      setError(
        `Bu işletme için zaten bir site var (yetkin.ai/v/${existingBySource}). Yeni kopya açılmaz; mevcut siteye odaklanıldı.`,
      );
      focusHostedSiteCard(existingBySource);
      return;
    }
    if (quotaFull) {
      setBusy(false);
      setError(
        `Site kotası doldu: en fazla ${board.siteQuota.max} site ekleyebilirsin. Yeni kopya açılmaz; mevcut bir sitenin adresini kullanarak güncelle.`,
      );
      return;
    }
    const result = await postJson<{ slug: string; created?: boolean; updatedExisting?: boolean }>(
      "/api/tezgah/dukkan/publish",
      {
        outputId,
        slug: normalizedSlug,
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      const focusSlug = extractSlugFromError(result.error);
      if (focusSlug) {
        focusHostedSiteCard(focusSlug);
      }
      return;
    }
    const focusSlug = result.data.slug;
    if (result.data.updatedExisting || existingBySlug) {
      setInfo(`Mevcut site güncellendi: yetkin.ai/v/${focusSlug}`);
    } else {
      setInfo(`Site eklendi: yetkin.ai/v/${focusSlug}`);
    }
    setSlug("");
    router.refresh();
    window.setTimeout(() => focusHostedSiteCard(focusSlug), 120);
  }

  if (board.archive.length === 0) {
    return (
      <p className="text-sm leading-6 text-[var(--muted)]">
        Yayınlanacak arşiv kaydı yok. Üstteki son taslaktan tek tıkla ekleyebilir veya Tezgâh&apos;ta yeni bir
        Web Site / Mobil Vitrin üretebilirsin.
      </p>
    );
  }
  return (
    <div className="grid gap-2">
      <p className="text-xs text-[var(--muted)]" data-hosted-site-quota="">
        Site kotası: {board.siteQuota.used}/{board.siteQuota.max}
        {quotaFull ? " · Limit doldu; yeni adres açılamaz." : null}
      </p>
      <select className={FIELD} value={outputId} onChange={(event) => setOutputId(event.target.value)} aria-label="Arşiv çıktısı">
        {board.archive.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title} ({item.toolKey})
          </option>
        ))}
      </select>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid max-w-xs flex-1 gap-1 text-xs font-semibold text-[var(--muted)]">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            Site adresi
            <span className="font-normal normal-case tracking-normal">
              Bağlantı uzantısı (slug) — örn.{" "}
              <span className="font-mono text-[11px]">yetkin.ai/v/ege-ambalaj-ve-koli</span>
            </span>
          </span>
          <input
            className={FIELD}
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="ornek-isletme"
            autoCapitalize="none"
            aria-label="Site adresi"
            aria-describedby="dukkan-archive-slug-hint"
          />
        </label>
        <div className="grid max-w-sm gap-1">
          <Button type="button" size="sm" disabled={busy || slug.trim().length < 3} onClick={() => void publish()}>
            {busy
              ? "Taslak Olarak Kaydediliyor..."
              : existingBySlug
                ? "Mevcut siteyi güncelle"
                : "1. Taslağı Ekle → 2. Yayın Paketini Başlat"}
          </Button>
          <p className="text-[11px] font-normal leading-snug text-[var(--muted)]">
            1) Taslağı ekle → 2) Sitelerim listesinde görünür → 3) Yayın paketini başlat; /v/[slug] yayını,
            özel alan adı ve sohbetle güncelleme bundan sonra açılır.
          </p>
        </div>
      </div>
      <p id="dukkan-archive-slug-hint" className="text-xs text-[var(--muted)]">
        Adres <span className="font-mono">yetkin.ai/v/</span> uzantısıdır. Canlı yayın abonelikle açılır.
        Aynı adres veya aynı işletme için yeni kopya açılmaz.
      </p>
      {existingBySlug ? (
        <p className="text-sm text-[var(--muted)]">
          Bu adres zaten sitelerinde. «Siteyi ekle» mevcut kaydı günceller; yeni kopya oluşmaz.
        </p>
      ) : null}
      {existingBySource && existingBySource !== normalizedSlug ? (
        <p className="text-sm text-[var(--muted)]">
          Bu arşiv kaydı zaten{" "}
          <button
            type="button"
            className="underline"
            onClick={() => focusHostedSiteCard(existingBySource)}
          >
            yetkin.ai/v/{existingBySource}
          </button>{" "}
          olarak ekli. Farklı adresle kopya açılmaz.
        </p>
      ) : null}
      {info ? <p className="text-sm text-emerald-700">{info}</p> : null}
      {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
    </div>
  );
}

/**
 * DB arşivi boş olsa bile Tezgâh'ta üretilen son vitrini gösterir;
 * arşive yazıp `publish` ile site kaydına ekler.
 */
function LatestDraftCard({ board, onPublished }: { board: OwnerBoard; onPublished: () => void }) {
  const [draft, setDraft] = useState<DukkanLatestDraft | null>(null);
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const latest = readDukkanLatestDraft();
    setDraft(latest);
    if (latest) {
      setSlug(slugifyDukkanBusinessName(latest.shop.businessName));
    }
  }, []);

  if (!draft) {
    return null;
  }

  const title = dukkanDraftCardTitle(draft.shop.businessName);
  const normalizedSlug = slug.trim().toLowerCase();
  const existingBySlug = board.sites.find((site) => site.slug === normalizedSlug);
  const existingBySource = findOwnedSlugByTitle(board, draft.shop.businessName);
  const quotaFull =
    board.siteQuota.used >= board.siteQuota.max && !existingBySlug;

  async function ensureOutputId(): Promise<string | null> {
    if (draft?.outputId) {
      return draft.outputId;
    }
    const html = dukkanDraftPublishableHtml(draft!.shop);
    if (!html) {
      setError("Taslak HTML bulunamadı. Tezgâh'ta yeniden üret.");
      return null;
    }
    if (html.length > CLAIM_OUTPUT_MAX) {
      setError("Taslak çok büyük. Tezgâh'ta tam indirme al; arşivden «Siteyi ekle» ile yayınla.");
      return null;
    }
    const claimed = await postJson<{ claimed: number; outputIds: string[] }>("/api/tezgah/claim-guest", {
      outputs: [
        {
          toolKey: "dukkan",
          title: draft!.shop.businessName.slice(0, 160) || "Web sitesi",
          inputSummary: clipFormSnapshot(draft!.values),
          outputContent: html,
        },
      ],
    });
    if (!claimed.ok) {
      setError(claimed.error);
      return null;
    }
    const id = claimed.data.outputIds[0] ?? null;
    if (!id) {
      setError("Taslak arşive yazılamadı.");
      return null;
    }
    writeDukkanLatestDraft({
      shop: draft!.shop,
      values: draft!.values,
      outputId: id,
    });
    setDraft((current) => (current ? { ...current, outputId: id } : current));
    return id;
  }

  async function publishDraft() {
    setBusy(true);
    setError("");
    setMessage("");
    if (existingBySource && existingBySource !== normalizedSlug) {
      setBusy(false);
      setError(
        `Bu işletme için zaten bir site var (yetkin.ai/v/${existingBySource}). Yeni kopya açılmaz; mevcut siteye odaklanıldı.`,
      );
      focusHostedSiteCard(existingBySource);
      return;
    }
    if (quotaFull) {
      setBusy(false);
      setError(
        `Site kotası doldu: en fazla ${board.siteQuota.max} site ekleyebilirsin. Yeni kopya açılmaz; mevcut bir sitenin adresini kullanarak güncelle.`,
      );
      return;
    }
    const outputId = await ensureOutputId();
    if (!outputId) {
      setBusy(false);
      return;
    }
    const result = await postJson<{ slug: string; created?: boolean; updatedExisting?: boolean }>(
      "/api/tezgah/dukkan/publish",
      {
        outputId,
        slug: normalizedSlug,
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      const focusSlug = extractSlugFromError(result.error);
      if (focusSlug) {
        focusHostedSiteCard(focusSlug);
      }
      return;
    }
    clearDukkanLatestDraft();
    setDraft(null);
    const focusSlug = result.data.slug;
    setMessage(
      result.data.updatedExisting || existingBySlug
        ? `Mevcut site güncellendi: yetkin.ai/v/${focusSlug}`
        : `Site eklendi: yetkin.ai/v/${focusSlug}`,
    );
    onPublished();
    window.setTimeout(() => focusHostedSiteCard(focusSlug), 120);
  }

  return (
    <section
      className="grid gap-3 rounded-3xl border-2 border-[var(--safir)]/40 bg-[var(--safir-soft)]/40 p-4"
      data-dukkan-latest-draft-card=""
      aria-label={title}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
            Yerel taslak
          </p>
          <h2 className="text-lg font-semibold text-[var(--foreground)]">{title}</h2>
          <p className="text-sm text-[var(--muted)]">
            {draft.shop.place} · {draft.shop.level} · henüz sunucu arşivinde olmayabilir
          </p>
        </div>
        <LinkButton href={"/tezgah?tool=dukkan" as Route} variant="outline" size="sm">
          Editörde aç
        </LinkButton>
      </header>
      <iframe
        title={`${draft.shop.businessName} taslak önizleme`}
        sandbox={PREVIEW_SANDBOX}
        referrerPolicy="no-referrer"
        srcDoc={draft.shop.previewHtml}
        className="h-[18rem] w-full rounded-2xl border border-[var(--border)] bg-white"
      />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold text-[var(--muted)]">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            Site adresi
            <span className="font-normal normal-case tracking-normal text-[var(--muted)]">
              Bağlantı uzantısı (slug) — örn.{" "}
              <span className="font-mono text-[11px]">yetkin.ai/v/ege-ambalaj-ve-koli</span>
            </span>
          </span>
          <input
            className={FIELD}
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="ornek-isletme"
            autoCapitalize="none"
            aria-label="Site adresi"
            aria-describedby="dukkan-latest-slug-hint"
          />
        </label>
        <div className="grid max-w-sm gap-1">
          <Button
            type="button"
            size="sm"
            disabled={busy || slug.trim().length < 3}
            onClick={() => void publishDraft()}
            data-dukkan-latest-draft-publish=""
          >
            {busy
              ? "Taslak Olarak Kaydediliyor..."
              : existingBySlug
                ? "Mevcut siteyi güncelle"
                : "1. Taslağı Ekle → 2. Yayın Paketini Başlat"}
          </Button>
          <p id="dukkan-latest-next-hint" className="text-[11px] font-normal leading-snug text-[var(--muted)]">
            1) Taslağı ekle → 2) Sitelerim listesinde görünür → 3) Yayın paketini başlat; /v/[slug] yayını,
            özel alan adı ve sohbetle güncelleme bundan sonra açılır.
          </p>
        </div>
      </div>
      <p id="dukkan-latest-slug-hint" className="text-xs text-[var(--muted)]">
        Yazdığın adres <span className="font-mono">yetkin.ai/v/</span> sonrası gelir. Kayıt arşive düşer; canlı
        yayın abonelikle açılır. Aynı adres veya aynı işletme için yeni kopya açılmaz.
      </p>
      {quotaFull ? (
        <p className="text-sm text-[var(--rose)]" data-hosted-site-quota-full="">
          Site kotası doldu ({board.siteQuota.used}/{board.siteQuota.max}). Yeni adres açılamaz.
        </p>
      ) : null}
      {existingBySource && existingBySource !== normalizedSlug ? (
        <p className="text-sm text-[var(--muted)]">
          Bu taslak zaten{" "}
          <button
            type="button"
            className="underline"
            onClick={() => focusHostedSiteCard(existingBySource)}
          >
            yetkin.ai/v/{existingBySource}
          </button>{" "}
          olarak ekli. Farklı adresle kopya açılmaz.
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
    </section>
  );
}

function offerLabel(board: OwnerBoard, tier: string): string {
  return board.offers.find((offer) => offer.tier === tier)?.label ?? tier;
}

export function HostedSitesPanel({ board, nowMs }: { board: OwnerBoard; nowMs: number }) {
  const router = useRouter();
  const [distanceAccepted, setDistanceAccepted] = useState(false);
  const [digitalAccepted, setDigitalAccepted] = useState(false);
  const [paySelection, setPaySelection] = useState<PaySelection | null>(null);
  const [payPending, setPayPending] = useState(false);
  const [payStatus, setPayStatus] = useState<PayStatus | null>(null);
  const [removedSlugs, setRemovedSlugs] = useState<string[]>([]);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [error, setError] = useState("");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);

  useEffect(() => {
    const liveSlugs = new Set(board.sites.map((site) => site.slug));
    setRemovedSlugs((current) => {
      const next = current.filter((slug) => liveSlugs.has(slug));
      return next.length === current.length ? current : next;
    });
  }, [board.sites]);

  const removedSet = new Set(removedSlugs);
  const visibleSites = board.sites.filter((site) => !removedSet.has(site.slug));
  const boardView: OwnerBoard = {
    ...board,
    sites: visibleSites,
    siteQuota: {
      used: visibleSites.length,
      max: board.siteQuota.max,
    },
  };

  function handleDeleted(slug: string) {
    setRemovedSlugs((current) => (current.includes(slug) ? current : [...current, slug]));
    setDeleteNotice(`Site silindi: yetkin.ai/v/${slug}. Adres yeniden kullanılabilir.`);
    if (paySelection?.slug === slug) {
      setPaySelection(null);
      setPayStatus(null);
      setIframeUrl(null);
    }
    router.refresh();
  }

  function consentBlocker(): string | null {
    if (!board.billingReady) {
      return "Fatura künyesi olmadan tahsilat açılmaz. Yukarıdaki Ödeme bölümünden veya Profil'den künyeyi tamamla.";
    }
    if (!distanceAccepted || !digitalAccepted) {
      return "Ödeme için yukarıdaki Ödeme bölümündeki yasal onay kutularını işaretle.";
    }
    return null;
  }

  async function pay(slug: string, tier: string) {
    const label = offerLabel(board, tier);
    const action = "yenileme / satın alma";
    setPaySelection({ slug, tier });
    setIframeUrl(null);

    const blocker = consentBlocker();
    if (blocker) {
      const text = `${label} seçildi; ${action} henüz başlatılmadı. ${blocker}`;
      setPayStatus({ kind: "warn", text });
      setError(blocker);
      return;
    }

    setPayPending(true);
    setError("");
    setPayStatus({
      kind: "pending",
      text: `${label} seçildi. Ödeme penceresi açılıyor…`,
    });

    const result = await postJson<Record<string, unknown>>(
      "/api/tezgah/dukkan/subscribe",
      { slug, tier, ...CHECKOUT_LEGAL_CONSENT_PAYLOAD },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    setPayPending(false);

    if (!result.ok) {
      setPayStatus({ kind: "error", text: `${label}: ${result.error}` });
      setError(result.error);
      return;
    }
    if (result.data.kind === "settled") {
      setPayStatus({
        kind: "info",
        text: `${label} aboneliği tamamlandı. Sayfa yenileniyor…`,
      });
      window.location.reload();
      return;
    }
    const src = readPaytrIframeSrcFromCheckout(result.data);
    if (!src) {
      const fail = "Ödeme penceresi açılmadı.";
      setPayStatus({ kind: "error", text: `${label}: ${fail}` });
      setError(fail);
      return;
    }
    setPayStatus({
      kind: "info",
      text: `${label} için ödeme ekranı açıldı. İşlemi yukarıdaki Ödeme bölümünde tamamla.`,
    });
    setIframeUrl(src);
  }

  return (
    <div className="grid gap-4 print:hidden" data-hosted-sites-panel="">
      <LatestDraftCard board={boardView} onPublished={() => router.refresh()} />

      <section className="grid gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold text-[var(--foreground)]">Yeni site ekle</h2>
        <PublishForm board={boardView} />
      </section>

      <section className="grid gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold text-[var(--foreground)]">Ödeme</h2>
        {boardView.billingReady ? null : (
          <div className="grid gap-2">
            <p className="text-sm text-[var(--muted)]">Fatura künyesi olmadan tahsilat açılmaz.</p>
            <LinkButton href={PROFILE_BILLING_SURFACE_HREF as Route} variant="outline" size="sm">
              Fatura künyesi
            </LinkButton>
          </div>
        )}
        <CheckoutConsentFields
          distanceAccepted={distanceAccepted}
          digitalAccepted={digitalAccepted}
          onDistanceChange={setDistanceAccepted}
          onDigitalChange={setDigitalAccepted}
        />
        {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
        {iframeUrl ? (
          <PaytrCheckoutIframe
            src={iframeUrl}
            title="Site yayın aboneliği ödemesi"
            onReturn={(event) => {
              // P0-2: dönüşte iFrame kapanır; sonuç durum bandına dürüstçe yazılır.
              setIframeUrl(null);
              if (event.ok) {
                setPayStatus({
                  kind: "info",
                  text: "Ödeme penceresi kapandı. Aboneliğin onaylandığında sayfa yenilenir.",
                });
              } else {
                const fail = "Ödeme tamamlanamadı veya iptal edildi.";
                setPayStatus({ kind: "error", text: fail });
                setError(fail);
              }
              router.refresh();
            }}
          />
        ) : null}
      </section>

      {deleteNotice ? (
        <p
          role="status"
          data-hosted-site-deleted-notice=""
          className="rounded-2xl border border-emerald-600/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800"
        >
          {deleteNotice}
        </p>
      ) : null}

      {boardView.sites.length === 0 ? (
        <p className="text-sm leading-6 text-[var(--muted)]">Henüz bir siten yok. Yukarıdan arşivinden ekle.</p>
      ) : (
        boardView.sites.map((site) => (
          <SiteCard
            key={site.id}
            site={site}
            board={boardView}
            nowMs={nowMs}
            onPay={(slug, tier) => void pay(slug, tier)}
            onDeleted={handleDeleted}
            paySelection={paySelection}
            payPending={payPending}
            payStatus={payStatus}
          />
        ))
      )}
    </div>
  );
}
