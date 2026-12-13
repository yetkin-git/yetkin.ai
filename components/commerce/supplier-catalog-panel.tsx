"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { commerceMutate, commerceRead } from "@/components/commerce/api";
import { cockpitHref } from "@/components/commerce/href";
import {
  SupplierImportDialog,
  type SupplierImportItem,
} from "@/components/commerce/supplier-import-dialog";
import { Button } from "@/components/ui/button";
import { Input, INPUT_SURFACE_CLASS, selectValueTypoClass } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatTryMinor } from "@/lib/commerce/storefront";
import type {
  SupplierDirectoryEntryView,
  SupplierFeedFormat,
  SupplierForwardMode,
  SupplierProfileView,
  SupplierTrustScoreView,
  StoreSupplierLinkView,
} from "@/lib/commerce/supplier/types";

type CatalogItem = SupplierImportItem & {
  supplierId: string;
  externalSku: string;
  status: string;
};

type Props = {
  storeId: string;
};

type IdSource = "list" | "manual";

const FEED_FORMATS: SupplierFeedFormat[] = ["CSV", "XML", "MANUAL"];

function formatLabel(format: SupplierFeedFormat): string {
  return format;
}

function freshnessBadgeLabel(label: SupplierTrustScoreView["freshnessLabel"]): string {
  switch (label) {
    case "FRESH_24H":
      return "Feed ≤24s";
    case "FRESH_72H":
      return "Feed ≤72s";
    case "WEEK":
      return "Feed ≤7g";
    case "STALE":
      return "Feed eski";
    default:
      return "Feed yok";
  }
}

function TrustBadges({ trust }: { trust: SupplierTrustScoreView }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5" data-supplier-trust-badges="">
      <span
        className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--fg)]"
        data-supplier-trust-score=""
      >
        Güven {trust.score}/100
      </span>
      {trust.taxVerified ? (
        <span
          className="rounded border border-emerald-700/40 px-1.5 py-0.5 text-[11px] text-emerald-800"
          data-supplier-tax-verified=""
        >
          VKN Doğrulandı
        </span>
      ) : null}
      <span
        className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--muted)]"
        data-supplier-feed-freshness=""
      >
        {freshnessBadgeLabel(trust.freshnessLabel)}
      </span>
      <span
        className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--muted)]"
        data-supplier-cargo-sla=""
      >
        {trust.hasEnoughOrderHistory && trust.avgShipHours != null
          ? `Ort. kargo ${trust.avgShipHours}s`
          : "Kargo SLA: yeni"}
      </span>
    </div>
  );
}

export function SupplierCatalogPanel({ storeId }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [links, setLinks] = useState<StoreSupplierLinkView[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfileView[]>([]);
  const [directory, setDirectory] = useState<SupplierDirectoryEntryView[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [idSource, setIdSource] = useState<IdSource>("list");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [postCreateStep, setPostCreateStep] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [feedFormat, setFeedFormat] = useState<SupplierFeedFormat>("CSV");
  const [feedUrl, setFeedUrl] = useState("");
  const [feedText, setFeedText] = useState("");
  const [isPublicDirectory, setIsPublicDirectory] = useState(false);
  const [categorySummary, setCategorySummary] = useState("");
  const [city, setCity] = useState("");
  const [taxId, setTaxId] = useState("");
  const [editPublicDirectory, setEditPublicDirectory] = useState(false);
  const [editCategorySummary, setEditCategorySummary] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editTaxId, setEditTaxId] = useState("");

  const loadCatalog = useCallback(async () => {
    const result = await commerceRead<{ items?: CatalogItem[]; links?: StoreSupplierLinkView[] }>(
      `/api/commerce/stores/${storeId}/suppliers/catalog`,
    );
    if (!result.ok) {
      setError(result.error);
      setItems([]);
      setLinks([]);
      return false;
    }
    setItems(Array.isArray(result.data.items) ? result.data.items : []);
    setLinks(Array.isArray(result.data.links) ? result.data.links : []);
    return true;
  }, [storeId]);

  const loadSuppliers = useCallback(async (): Promise<SupplierProfileView[] | null> => {
    const result = await commerceRead<{ suppliers?: SupplierProfileView[] }>("/api/commerce/suppliers");
    if (!result.ok) {
      setError(result.error);
      setSuppliers([]);
      return null;
    }
    const list = Array.isArray(result.data.suppliers) ? result.data.suppliers : [];
    setSuppliers(list);
    return list;
  }, []);

  const loadDirectory = useCallback(async () => {
    const result = await commerceRead<{ suppliers?: SupplierDirectoryEntryView[] }>(
      "/api/commerce/suppliers/directory",
    );
    if (!result.ok) {
      setError(result.error);
      setDirectory([]);
      return false;
    }
    setDirectory(Array.isArray(result.data.suppliers) ? result.data.suppliers : []);
    return true;
  }, []);

  const refreshAll = useCallback(async () => {
    setError("");
    const [catalogOk] = await Promise.all([loadCatalog(), loadSuppliers(), loadDirectory()]);
    if (catalogOk === false) {
      return;
    }
  }, [loadCatalog, loadDirectory, loadSuppliers]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (idSource !== "list") {
      return;
    }
    if (!supplierId) {
      setSupplierId(suppliers[0]?.id ?? "");
      return;
    }
    // Liste henüz boşken (yükleniyor) veya seçim hâlâ listedeyse dokunma.
    if (suppliers.length === 0 || suppliers.some((row) => row.id === supplierId)) {
      return;
    }
    setSupplierId(suppliers[0]?.id ?? "");
  }, [idSource, suppliers, supplierId]);

  useEffect(() => {
    const profile = suppliers.find((row) => row.id === supplierId) ?? null;
    if (!profile) {
      setEditPublicDirectory(false);
      setEditCategorySummary("");
      setEditCity("");
      setEditTaxId("");
      return;
    }
    setEditPublicDirectory(profile.isPublicDirectory);
    setEditCategorySummary(profile.categorySummary);
    setEditCity(profile.city);
    setEditTaxId("");
  }, [suppliers, supplierId]);

  async function linkSupplier(targetId?: string) {
    const id = (targetId ?? supplierId).trim();
    if (pending || !id) {
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    const result = await commerceMutate(
      `/api/commerce/stores/${storeId}/suppliers/link`,
      "POST",
      { supplierId: id },
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSupplierId(id);
    setIdSource("list");
    setMessage("Tedarikçi bağlandı.");
    setPostCreateStep(false);
    await loadCatalog();
  }

  async function createSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    const body: Record<string, unknown> = {
      displayName: displayName.trim(),
      contactEmail: contactEmail.trim(),
      feedFormat,
      isPublicDirectory,
      categorySummary: categorySummary.trim(),
      city: city.trim(),
    };
    if (feedUrl.trim()) {
      body.feedUrl = feedUrl.trim();
    }
    if (taxId.trim()) {
      body.taxId = taxId.trim();
    }
    const result = await commerceMutate<{ supplier?: SupplierProfileView }>(
      "/api/commerce/suppliers",
      "POST",
      body,
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const created = result.data.supplier;
    if (!created?.id) {
      setError("Tedarikçi profili oluşturulamadı.");
      return;
    }
    setDisplayName("");
    setContactEmail("");
    setFeedUrl("");
    setFeedFormat("CSV");
    setIsPublicDirectory(false);
    setCategorySummary("");
    setCity("");
    setTaxId("");
    setCreateOpen(false);
    setIdSource("list");
    setSuppliers((prev) => [created, ...prev.filter((row) => row.id !== created.id)]);
    setSupplierId(created.id);
    setPostCreateStep(true);
    setMessage(`“${created.displayName}” profili oluşturuldu. Feed yükle veya mağazaya bağla.`);
    await Promise.all([loadSuppliers(), loadDirectory()]);
  }

  async function saveDirectorySettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetId = supplierId.trim();
    if (pending || !targetId || !suppliers.some((row) => row.id === targetId)) {
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    const patchBody: Record<string, unknown> = {
      isPublicDirectory: editPublicDirectory,
      categorySummary: editCategorySummary.trim(),
      city: editCity.trim(),
    };
    if (editTaxId.trim()) {
      patchBody.taxId = editTaxId.trim();
    }
    const result = await commerceMutate<{ supplier?: SupplierProfileView }>(
      `/api/commerce/suppliers/${targetId}`,
      "PATCH",
      patchBody,
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const saved = result.data.supplier;
    if (saved) {
      setSuppliers((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
      setEditTaxId("");
    }
    setMessage(
      editPublicDirectory
        ? "Dizin ayarları kaydedildi; satıcılar kataloğunu görebilir."
        : "Dizin ayarları kaydedildi.",
    );
    await loadDirectory();
  }

  async function saveForwardMode(linkId: string, forwardMode: SupplierForwardMode) {
    if (pending) {
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    const result = await commerceMutate<{ link?: StoreSupplierLinkView }>(
      `/api/commerce/stores/${storeId}/suppliers/${linkId}`,
      "PATCH",
      { forwardMode },
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const saved = result.data.link;
    if (saved) {
      setLinks((current) =>
        current.map((row) =>
          row.supplierId === saved.supplierId ? { ...row, forwardMode: saved.forwardMode } : row,
        ),
      );
    }
    setMessage(
      forwardMode === "AUTO_ON_ORDER"
        ? "Sipariş iletimi: otomatik ilet kaydedildi."
        : "Sipariş iletimi: tek tıkla ilet kaydedildi.",
    );
  }

  async function uploadFeed() {
    if (pending || !supplierId.trim() || !feedText.trim()) {
      return;
    }
    const selectedProfile = suppliers.find((row) => row.id === supplierId);
    const format = selectedProfile?.feedFormat === "XML" ? "XML" : "CSV";
    if (selectedProfile?.feedFormat === "MANUAL") {
      setError("MANUAL profiller için CSV/XML feed yüklemesi yok; satırları API ile gönder.");
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    const result = await commerceMutate<{ upserted?: number; stale?: number }>(
      `/api/commerce/suppliers/${supplierId.trim()}/feed/upload`,
      "POST",
      { text: feedText, format },
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const upserted = typeof result.data.upserted === "number" ? result.data.upserted : 0;
    setFeedText("");
    setMessage(`Feed yüklendi (${upserted} satır). Mağazaya bağlayabilirsin.`);
    await loadCatalog();
  }

  const selectedProfile = suppliers.find((row) => row.id === supplierId) ?? null;
  const canUploadFeed =
    selectedProfile != null &&
    (selectedProfile.feedFormat === "CSV" || selectedProfile.feedFormat === "XML");
  const showNextStep =
    postCreateStep || (Boolean(supplierId.trim()) && canUploadFeed && idSource === "list");
  const boundLinks = links.filter((row) => row.catalogItemId == null && row.status !== "REVOKED");
  const supplierNameById = new Map(suppliers.map((row) => [row.id, row.displayName]));
  const boundSupplierIds = new Set(boundLinks.map((row) => row.supplierId));

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4" data-supplier-catalog="">
      <h2 className="text-base font-semibold text-[var(--fg)]">
        Tedarik Köprüsü (Dropshipping / Stoksuz Tedarik)
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Tedarikçi kataloğundan stoksuz ürün çek, AI ile özgünleştir ve taban fiyat kilitli olarak mağazana
        aktar. Ödemeye Yetkin aracılık etmez.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        {idSource === "list" ? (
          <div className="min-w-[14rem] flex-1">
            <Label htmlFor="supplier-select">Kayıtlı tedarikçi</Label>
            <select
              id="supplier-select"
              data-supplier-select=""
              className={`${INPUT_SURFACE_CLASS} mt-1 ${selectValueTypoClass(supplierId)}`}
              value={supplierId}
              onChange={(event) => {
                setSupplierId(event.target.value);
                setPostCreateStep(false);
              }}
              disabled={pending}
            >
              {suppliers.length === 0 ? (
                <option value="">Henüz tedarikçi profili yok</option>
              ) : (
                suppliers.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.displayName} · {formatLabel(row.feedFormat)}
                  </option>
                ))
              )}
            </select>
          </div>
        ) : (
          <div className="min-w-[14rem] flex-1">
            <Label htmlFor="supplier-link-id">Tedarikçi Kimliği (cuid)</Label>
            <Input
              id="supplier-link-id"
              data-supplier-manual-id=""
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              placeholder="Örn. tedarikçi profil ID (cuid)"
              disabled={pending}
            />
          </div>
        )}
        <Button type="button" onClick={() => void linkSupplier()} disabled={pending || !supplierId.trim()}>
          Bağla
        </Button>
        <Button
          type="button"
          variant="outline"
          data-supplier-create-toggle=""
          onClick={() => {
            setCreateOpen((open) => !open);
            setError("");
          }}
          disabled={pending}
        >
          {createOpen ? "Oluşturmayı kapat" : "+ Tedarikçi Profili Oluştur"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => void refreshAll()} disabled={pending}>
          Yenile
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        {idSource === "list" ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-supplier-manual-toggle=""
            onClick={() => {
              setIdSource("manual");
              setSupplierId("");
              setPostCreateStep(false);
            }}
            disabled={pending}
          >
            Farklı tedarikçi ID gir
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-supplier-list-toggle=""
            onClick={() => {
              setIdSource("list");
              setPostCreateStep(false);
              const first = suppliers[0];
              setSupplierId(first?.id ?? "");
            }}
            disabled={pending}
          >
            Kayıtlı listeden seç
          </Button>
        )}
      </div>

      {createOpen ? (
        <form
          className="mt-4 grid gap-3 rounded-lg border border-[var(--border)] p-3 sm:grid-cols-2"
          data-supplier-create-form=""
          onSubmit={(event) => void createSupplier(event)}
        >
          <div className="sm:col-span-2">
            <p className="text-sm font-medium text-[var(--fg)]">Yeni tedarikçi profili</p>
            <p className="text-xs text-[var(--muted)]">
              Profil senin hesabına aittir; ödeme veya escrow oluşmaz.
            </p>
          </div>
          <div>
            <Label htmlFor="supplier-create-name">Görünen ad</Label>
            <Input
              id="supplier-create-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              maxLength={120}
              disabled={pending}
            />
          </div>
          <div>
            <Label htmlFor="supplier-create-email">İletişim e-postası</Label>
            <Input
              id="supplier-create-email"
              type="email"
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              required
              maxLength={200}
              disabled={pending}
            />
          </div>
          <div>
            <Label htmlFor="supplier-create-format">Feed formatı</Label>
            <select
              id="supplier-create-format"
              className={`${INPUT_SURFACE_CLASS} mt-1 ${selectValueTypoClass(feedFormat)}`}
              value={feedFormat}
              onChange={(event) => setFeedFormat(event.target.value as SupplierFeedFormat)}
              disabled={pending}
            >
              {FEED_FORMATS.map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="supplier-create-feed-url">Feed URL (isteğe bağlı)</Label>
            <Input
              id="supplier-create-feed-url"
              type="url"
              value={feedUrl}
              onChange={(event) => setFeedUrl(event.target.value)}
              placeholder="https://…"
              disabled={pending}
            />
          </div>
          <div>
            <Label htmlFor="supplier-create-category">Kategori özeti</Label>
            <Input
              id="supplier-create-category"
              data-supplier-create-category=""
              value={categorySummary}
              onChange={(event) => setCategorySummary(event.target.value)}
              maxLength={120}
              placeholder="Örn. Kırtasiye, hırdavat"
              disabled={pending}
            />
          </div>
          <div>
            <Label htmlFor="supplier-create-city">Şehir</Label>
            <Input
              id="supplier-create-city"
              data-supplier-create-city=""
              value={city}
              onChange={(event) => setCity(event.target.value)}
              maxLength={60}
              placeholder="Örn. İstanbul"
              disabled={pending}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="supplier-create-tax">VKN / TCKN (Kimlik Doğrulama Rozeti için)</Label>
            <Input
              id="supplier-create-tax"
              data-supplier-create-tax=""
              value={taxId}
              onChange={(event) => setTaxId(event.target.value.replace(/\D/g, "").slice(0, 11))}
              inputMode="numeric"
              maxLength={11}
              placeholder="10 haneli VKN veya 11 haneli TCKN"
              disabled={pending}
            />
            <p className="mt-1 text-[11px] text-[var(--muted)]">
              İsteğe bağlı. Ham numara saklanmaz; yalnız doğrulama rozeti ve güven skoru için kullanılır.
            </p>
          </div>
          <div className="sm:col-span-2 flex items-start gap-2">
            <input
              id="supplier-create-public"
              data-supplier-create-public=""
              type="checkbox"
              className="mt-1"
              checked={isPublicDirectory}
              onChange={(event) => setIsPublicDirectory(event.target.checked)}
              disabled={pending}
            />
            <Label htmlFor="supplier-create-public" className="font-normal leading-snug">
              Tedarikçi Dizininde Listele (Satıcılar kataloğumu görsün)
            </Label>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={pending || !displayName.trim() || !contactEmail.trim()}>
              {pending ? "Oluşturuluyor…" : "Profili kaydet"}
            </Button>
          </div>
        </form>
      ) : null}

      {selectedProfile && idSource === "list" ? (
        <form
          className="mt-4 grid gap-3 rounded-lg border border-[var(--border)] p-3 sm:grid-cols-2"
          data-supplier-edit-directory=""
          onSubmit={(event) => void saveDirectorySettings(event)}
        >
          <div className="sm:col-span-2">
            <p className="text-sm font-medium text-[var(--fg)]">
              Dizin ayarları · {selectedProfile.displayName}
            </p>
            <p className="text-xs text-[var(--muted)]">
              Açık dizinde feed adresi veya webhook paylaşılmaz.
            </p>
          </div>
          <div>
            <Label htmlFor="supplier-edit-category">Kategori özeti</Label>
            <Input
              id="supplier-edit-category"
              data-supplier-edit-category=""
              value={editCategorySummary}
              onChange={(event) => setEditCategorySummary(event.target.value)}
              maxLength={120}
              disabled={pending}
            />
          </div>
          <div>
            <Label htmlFor="supplier-edit-city">Şehir</Label>
            <Input
              id="supplier-edit-city"
              data-supplier-edit-city=""
              value={editCity}
              onChange={(event) => setEditCity(event.target.value)}
              maxLength={60}
              disabled={pending}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="supplier-edit-tax">VKN / TCKN (Kimlik Doğrulama Rozeti için)</Label>
            <Input
              id="supplier-edit-tax"
              data-supplier-edit-tax=""
              value={editTaxId}
              onChange={(event) => setEditTaxId(event.target.value.replace(/\D/g, "").slice(0, 11))}
              inputMode="numeric"
              maxLength={11}
              placeholder={
                selectedProfile.taxVerified
                  ? "Doğrulandı — değiştirmek için yeni numara gir"
                  : "10 haneli VKN veya 11 haneli TCKN"
              }
              disabled={pending}
            />
            {selectedProfile.trustScore ? <TrustBadges trust={selectedProfile.trustScore} /> : null}
          </div>
          <div className="sm:col-span-2 flex items-start gap-2">
            <input
              id="supplier-edit-public"
              data-supplier-edit-public=""
              type="checkbox"
              className="mt-1"
              checked={editPublicDirectory}
              onChange={(event) => setEditPublicDirectory(event.target.checked)}
              disabled={pending}
            />
            <Label htmlFor="supplier-edit-public" className="font-normal leading-snug">
              Tedarikçi Dizininde Listele (Satıcılar kataloğumu görsün)
            </Label>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              Dizin ayarlarını kaydet
            </Button>
          </div>
        </form>
      ) : null}

      {showNextStep ? (
        <div className="mt-4 grid gap-2 rounded-lg border border-dashed border-[var(--border)] p-3" data-supplier-feed-step="">
          <p className="text-sm font-medium text-[var(--fg)]">
            {postCreateStep ? "Sonraki adım: feed yükle veya bağla" : "CSV/XML feed yükle"}
          </p>
          <p className="text-xs text-[var(--muted)]">
            {selectedProfile
              ? `${selectedProfile.displayName} · ${selectedProfile.feedFormat}`
              : "Seçili tedarikçi"}
            . Ödemeye Yetkin aracılık etmez.
          </p>
          {canUploadFeed ? (
            <>
              <Label htmlFor="supplier-feed-text">Feed metni ({selectedProfile?.feedFormat ?? "CSV"})</Label>
              <Textarea
                id="supplier-feed-text"
                data-supplier-feed-text=""
                rows={6}
                value={feedText}
                onChange={(event) => setFeedText(event.target.value)}
                placeholder={
                  selectedProfile?.feedFormat === "XML"
                    ? "<catalog><item><sku>…</sku></item></catalog>"
                    : "sku,title,description,category,wholesale,stock"
                }
                disabled={pending}
              />
            </>
          ) : (
            <p className="text-xs text-[var(--muted)]">
              MANUAL profil: feed metni yerine mağazaya bağlayıp katalog satırlarını API ile yönet.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {canUploadFeed ? (
              <Button
                type="button"
                data-supplier-feed-upload=""
                onClick={() => void uploadFeed()}
                disabled={pending || !feedText.trim() || !supplierId.trim()}
              >
                Feed yükle
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              data-supplier-link-next=""
              onClick={() => void linkSupplier()}
              disabled={pending || !supplierId.trim()}
            >
              Mağazaya bağla
            </Button>
          </div>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3" data-supplier-directory="">
        <div>
          <p className="text-sm font-medium text-[var(--fg)]">Tedarikçi Dizini</p>
          <p className="text-xs text-[var(--muted)]">
            Açık listedeki tedarikçileri ID aramadan bağla. Ödemeye Yetkin aracılık etmez.
          </p>
        </div>
        {directory.length === 0 ? (
          <p className="text-sm text-[var(--muted)]" data-supplier-directory-empty="">
            Henüz açık dizinde tedarikçi yok.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]" data-supplier-directory-list="">
            {directory.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
                data-supplier-directory-row={entry.id}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--fg)]">{entry.displayName}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {[entry.categorySummary || null, entry.city || null, entry.feedFormat]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                    · {entry.activeItemCount} aktif ürün
                    {entry.lastSyncedAt
                      ? ` · son senkron ${new Date(entry.lastSyncedAt).toLocaleDateString("tr-TR")}`
                      : ""}
                  </p>
                  {entry.trustScore ? <TrustBadges trust={entry.trustScore} /> : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  data-supplier-directory-link={entry.id}
                  onClick={() => void linkSupplier(entry.id)}
                  disabled={pending || boundSupplierIds.has(entry.id)}
                >
                  {boundSupplierIds.has(entry.id) ? "Bağlı" : "Kataloğu Bağla"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {boundLinks.length > 0 ? (
        <div className="mt-4 grid gap-3" data-supplier-bound-links="">
          <p className="text-sm font-medium text-[var(--fg)]">Bağlı tedarikçiler</p>
          {boundLinks.map((link) => (
            <div
              key={link.id}
              className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--border)] p-3"
              data-supplier-bound-link={link.id}
            >
              <div className="min-w-[10rem] flex-1">
                <p className="text-sm font-medium text-[var(--fg)]">
                  {supplierNameById.get(link.supplierId) ?? link.supplierId}
                </p>
                <p className="text-xs text-[var(--muted)]">Durum: {link.status}</p>
              </div>
              <div className="min-w-[12rem]">
                <Label htmlFor={`supplier-forward-mode-${link.id}`}>Sipariş İletimi</Label>
                <select
                  id={`supplier-forward-mode-${link.id}`}
                  data-supplier-forward-mode={link.id}
                  className={`${INPUT_SURFACE_CLASS} mt-1 ${selectValueTypoClass(link.forwardMode)}`}
                  value={link.forwardMode}
                  disabled={pending}
                  onChange={(event) => {
                    const next = event.target.value as SupplierForwardMode;
                    void saveForwardMode(link.id, next);
                  }}
                >
                  <option value="MANUAL_ONE_CLICK">Tek Tıkla İlet</option>
                  <option value="AUTO_ON_ORDER">Otomatik İlet</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 text-sm text-[var(--rose)]" role="alert" data-supplier-error="">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 text-sm text-emerald-700" data-supplier-message="">
          {message}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Henüz bağlı aktif katalog satırı yok. Tedarikçi profili oluşturup feed yükledikten sonra bağla.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--border)]" data-supplier-catalog-list="">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-[var(--fg)]">{item.title}</p>
                <p className="text-xs text-[var(--muted)]">
                  {item.externalSku} · {item.category} · taban {formatTryMinor(item.wholesaleMinor)} · ayna{" "}
                  {item.availableQty}
                </p>
              </div>
              <Button type="button" size="sm" onClick={() => setSelected(item)}>
                Mağazama aktar
              </Button>
            </li>
          ))}
        </ul>
      )}

      <SupplierImportDialog
        storeId={storeId}
        item={selected}
        open={selected != null}
        onClose={() => setSelected(null)}
        onImported={(productId) => {
          router.push(cockpitHref(`/magazam/${storeId}/urunler/${productId}`));
          router.refresh();
        }}
      />
    </section>
  );
}
