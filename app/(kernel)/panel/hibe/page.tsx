import { HibeOsCockpit } from "@/components/hibe/os-cockpit";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageSession } from "@/lib/kernel/auth/session";
import { parseBridgeKaynak } from "@/lib/kernel/contextual-bridge-params";
import { hibeBridgeContext } from "@/lib/kernel/contextual-bridge-seed";
import { saveHibeCompanyProfile } from "@/lib/yetkinhibe/company-profile";
import {
  hibeProfileToParams,
  mergeHibeAnalysisParams,
  parseHibeAnalysis,
  parseHibeTab,
} from "@/lib/yetkinhibe/os-brief";
import { loadHibeCockpit, readHibeSavedProfile } from "@/lib/yetkinhibe/os-load";
import { readStoreHibePrefill } from "@/lib/yetkinhibe/store-prefill-live";

export default async function HibeOsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePageSession();
  const raw = await searchParams;
  const one = (key: string) => {
    const value = raw[key];
    return typeof value === "string" ? value : undefined;
  };
  const params = {
    isletme: one("isletme"),
    nace: one("nace"),
    il: one("il"),
    yatirim: one("yatirim"),
    calisan: one("calisan"),
    yas: one("yas"),
    arge: one("arge"),
    ihracat: one("ihracat"),
    patent: one("patent"),
    ad: one("ad"),
    hesap: one("hesap"),
  };
  const storeId = one("store");
  const bridgeKaynak = parseBridgeKaynak(one("kaynak"));
  const bridge = hibeBridgeContext(bridgeKaynak);
  const [storeSeed, saved] = await Promise.all([
    storeId ? readStoreHibePrefill(session.id, storeId) : Promise.resolve(null),
    readHibeSavedProfile(session.id),
  ]);
  /**
   * E-Ticaret / Tezgâh köprüsü `hesap=1` ile gelir ama zorunlu alanların bir kısmı
   * URL'de yoktur. Mağaza sinyali, kayıtlı profil ve köprü varsayılanı aynı brifte
   * birleşir; analiz bu briften yürür. Eksik kalan alan kırmızı cümle değil,
   * tamamlatma kartıdır (`loadHibeCockpit`).
   */
  const merged = mergeHibeAnalysisParams({
    url: params,
    layers: [
      storeSeed
        ? {
            ad: storeSeed.ad,
            isletme: storeSeed.isletme,
            nace: storeSeed.nace,
            yatirim: storeSeed.yatirim,
            ihracat: storeSeed.ihracat,
          }
        : null,
      saved ? hibeProfileToParams(saved) : null,
      bridge?.defaults ?? null,
    ],
  });
  const submitted = parseHibeAnalysis(merged);
  if (submitted) {
    await saveHibeCompanyProfile(session.id, submitted);
  }
  const data = await loadHibeCockpit(session.id, merged);
  const seed = submitted ?? data.savedProfile;
  const paymentCommandKey = one("odeme") ?? null;
  const idea = one("fikir") ?? "";
  const defaults = {
    ad: merged.ad ?? "",
    isletme: merged.isletme ?? "",
    nace: merged.nace ?? "",
    il: merged.il ?? "",
    yatirim: merged.yatirim ?? "",
    calisan: merged.calisan ?? "",
    yas: merged.yas ?? "",
    arge: merged.arge ?? "",
    ihracat: merged.ihracat ?? "",
    patent: merged.patent ?? "",
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:px-6">
      <PageHeader
        compact
        eyebrow="YetkinHibe"
        title="Hibe Masası"
        description="Firma uygunluğu, hazırlık planı, açık destek programları ve proje dosyası."
      />
      <HibeOsCockpit
        tab={
          // Vitrin CTA `/panel/hibe?mod=agency` — sekme yokken ajans masasını aç.
          one("mod") === "agency" && !one("sekme") ? "ajans" : parseHibeTab(one("sekme"))
        }
        data={data}
        seed={seed}
        grantId={one("grantId") ?? ""}
        storeNote={storeSeed?.scaleLabel ?? null}
        fieldSources={storeSeed?.sources ?? []}
        paymentCommandKey={paymentCommandKey}
        bridgeNoteKey={bridge?.noteKey ?? null}
        bridgeCameFrom={bridgeKaynak}
        defaults={defaults}
        idea={idea}
        openOnly={one("acik") === "1"}
        queryContext={{
          odeme: paymentCommandKey ?? "",
          kaynak: one("kaynak") ?? "",
          grantId: one("grantId") ?? "",
          fikir: idea,
          store: storeId ?? "",
          acik: one("acik") ?? "",
        }}
      />
    </div>
  );
}
