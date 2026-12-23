import { ContextualBridgeStrip } from "@/components/kernel/contextual-bridge-strip";
import { kurumsalTezgahHref } from "@/lib/copy/sen-voice/bridges";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import type { BridgeKaynak } from "@/lib/kernel/contextual-bridge-params";

const copy = SEN_VOICE.bridges;

/**
 * Köprü hedefleri `id` taşır. `id` olmadan döngü bastırma çalışmaz: kullanıcı
 * `?kaynak=hibe` ile geldiyse Hibe'ye geri gönderen köprü basılmamalıdır.
 */
type Came = { cameFrom?: BridgeKaynak | null };

/** E-Ticaret paneli → Tezgâh + YetkinHibe + Kurumsal. */
export function EcommerceContextualBridges({
  className = "mt-4",
  cameFrom = null,
  hibeHref,
  kurumsalHref,
}: Came & { className?: string; hibeHref?: string | null; kurumsalHref?: string | null }) {
  const row = copy.ecommerce;
  const hibe = hibeHref ? { ...row.hibe, href: hibeHref } : row.hibe;
  const kurumsal = kurumsalHref ? { ...row.kurumsal, href: kurumsalHref } : row.kurumsal;
  return (
    <ContextualBridgeStrip
      from="e-ticaret"
      className={className}
      title={row.title}
      body={row.body}
      cameFrom={cameFrom}
      limit={3}
      targets={[
        { id: "tezgah", ...row.tezgah },
        { id: "hibe", ...hibe },
        { id: "kurumsal", ...kurumsal },
      ]}
    />
  );
}

/** YetkinHibe analizi → Tezgâh + Yetenek Vitrini + Kurumsal ilan. */
export function HibeContextualBridges({
  className,
  cameFrom = null,
  tezgahHref,
}: Came & { className?: string; tezgahHref?: string | null }) {
  const row = copy.hibe;
  const tezgah = tezgahHref ? { ...row.tezgah, href: tezgahHref } : row.tezgah;
  return (
    <ContextualBridgeStrip
      from="hibe"
      className={className}
      title={row.title}
      body={row.body}
      cameFrom={cameFrom}
      limit={3}
      targets={[
        { id: "tezgah", ...tezgah },
        { id: "kariyer", ...row.vitrin },
        { id: "kurumsal", ...row.kurumsal },
      ]}
    />
  );
}

/** Kurumsal eleme kokpiti → Tezgâh + YetkinHibe + rozetli uzman vitrini. */
export function KurumsalContextualBridges({
  className,
  cameFrom = null,
  position = null,
}: Came & { className?: string; position?: string | null }) {
  const row = copy.kurumsal;
  const tezgah = position ? { ...row.tezgah, href: kurumsalTezgahHref(position) } : row.tezgah;
  return (
    <ContextualBridgeStrip
      from="kurumsal"
      className={className}
      title={row.title}
      body={row.body}
      cameFrom={cameFrom}
      limit={3}
      targets={[
        { id: "tezgah", ...tezgah },
        { id: "hibe", ...row.hibe },
        { id: "kariyer", ...row.vitrin },
      ]}
    />
  );
}

/**
 * Kamu `/tezgah` vitrin görünümü → E-Ticaret + YetkinHibe.
 * Panel kokpitlerindeki köprülerin aksine hedefler herkese açık vitrin
 * yollarıdır; oturumsuz ziyaretçi giriş duvarına çarpmaz.
 */
export function TezgahContextualBridges({
  className = "mt-4",
  cameFrom = null,
}: Came & { className?: string }) {
  const row = copy.vitrin.tezgah;
  return (
    <ContextualBridgeStrip
      from="tezgah"
      className={className}
      title={row.title}
      body={row.body}
      cameFrom={cameFrom}
      targets={[
        { id: "e-ticaret", ...row.ecommerce },
        { id: "hibe", ...row.hibe },
      ]}
    />
  );
}

/** Kamu `/hibe` vitrini → Tezgâh + E-Ticaret. */
export function HibeVitrineContextualBridges({
  className = "mt-4",
  cameFrom = null,
}: Came & { className?: string }) {
  const row = copy.vitrin.hibe;
  return (
    <ContextualBridgeStrip
      from="hibe"
      className={className}
      title={row.title}
      body={row.body}
      cameFrom={cameFrom}
      targets={[
        { id: "tezgah", ...row.tezgah },
        { id: "e-ticaret", ...row.ecommerce },
      ]}
    />
  );
}

/** Kariyer sınav / rozet → Açık ilanlar + E-Ticaret. */
export function CareerContextualBridges({
  className,
  cameFrom = null,
}: Came & { className?: string }) {
  const row = copy.career;
  return (
    <ContextualBridgeStrip
      from="kariyer"
      className={className}
      title={row.title}
      body={row.body}
      cameFrom={cameFrom}
      targets={[
        { id: "kurumsal", ...row.ilan },
        { id: "e-ticaret", ...row.ecommerce },
      ]}
    />
  );
}
