import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { WALLET_SURFACE_PATH } from "@/lib/kernel/identity/types";
import { VERTICAL_ROOMS } from "@/lib/kernel/modules";
import { readStyleBundle } from "../helpers/style-bundle";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const SIZ_LEAKS = [
  "Bakiyeniz",
  "hesabınız",
  "işleriniz",
  "üretimleriniz",
  "kullanabilirsiniz",
];

const SEN_SURFACES = [
  "app/dashboard/page.tsx",
  "lib/copy/sen-voice/dashboard.ts",
];

describe("Dashboard vatandaş yüzeyi ve SEN aksı", () => {
  it("/dashboard siz kaçakları taşımaz; SEN_VOICE bağlar", () => {
    expect(SEN_VOICE.dashboard.title).toBe("Hoş Geldin");
    expect(SEN_VOICE.dashboard.overviewTitle).toBe("Çalışma Alanım");
    expect(SEN_VOICE.dashboard.description).toBe(
      "E-Ticaret, Tezgâh, hibe ve kariyer adımların tek güvenli çalışma alanında.",
    );
    expect(SEN_VOICE.dashboard.description).toContain("E-Ticaret");
    expect(SEN_VOICE.dashboard.description).toContain("çalışma alanında");
    expect(SEN_VOICE.dashboard.description).not.toContain("Eğitimlerin");
    expect(SEN_VOICE.dashboard.description).not.toContain("split");
    expect(SEN_VOICE.dashboard.welcomeLead).toBe(
      "E-Ticaret, YetkinHibe, Tezgâh, kariyer ve kurumsal İK adımların tek ekranda.",
    );
    expect(SEN_VOICE.dashboard.publicPanel.eyebrow).toBe("Çalışma alanı");
    expect(SEN_VOICE.dashboard.publicPanel.features.map((row) => row.title)).toEqual([
      "E-Ticaret",
      "Tezgâh",
      "YetkinHibe",
      "YetkinCV",
    ]);
    expect(SEN_VOICE.dashboard.publicPanel.features[0]).toMatchObject({
      href: "/e-ticaret",
      cta: "E-Ticaret’i aç",
    });
    expect(SEN_VOICE.dashboard.publicPanel.features[1]).toMatchObject({
      href: "/tezgah",
      cta: "Tezgâhı aç",
    });
    expect(SEN_VOICE.dashboard.publicPanel.features[2]).toMatchObject({
      href: "/hibe",
      cta: "Hibeyi aç",
    });
    expect(SEN_VOICE.dashboard.publicPanel.features[3]).toMatchObject({
      href: "/career",
      cta: "Kariyeri aç",
    });
    expect(SEN_VOICE.dashboard.publicPanel.features.some((row) => row.title === "Akademi")).toBe(
      false,
    );
    expect(SEN_VOICE.dashboard.publicPanel.features.some((row) => row.href === "/tezgah")).toBe(
      true,
    );
    expect(SEN_VOICE.dashboard.publicPanel.summary.join(" ")).not.toContain("Akademi kataloğu");
    expect(SEN_VOICE.dashboard.featured).toContain("E-ticaret mağazanı");
    expect(SEN_VOICE.dashboard.featured).toContain("YetkinHibe");
    expect(SEN_VOICE.dashboard.featured).toContain("Kariyer’de");
    expect(SEN_VOICE.dashboard.featured).not.toContain("Öğren, sınav ol");
    expect(SEN_VOICE.dashboard.featured).not.toContain("mühürlen, vize al");
    expect(SEN_VOICE.dashboard.featured).not.toContain("kokpit");
    expect(SEN_VOICE.dashboard.featured).not.toContain("sicilde");
    expect(SEN_VOICE.dashboard.featured).not.toContain("Çalışan odalar");
    expect(SEN_VOICE.dashboard.walletStrip.body).toBe(
      "Cüzdan bakiyen platform içi dijital üretim kredisidir (ön ödemeli kullanım hakkı). Tezgâh üretimleri ve tek seferlik dosyalar bu bakiyeyle ödenir.",
    );
    expect(SEN_VOICE.dashboard.walletStrip.body).toBe(SEN_VOICE.cuzdan.description);
    expect(SEN_VOICE.dashboard.walletStrip.body).not.toContain("Akademi");
    expect(SEN_VOICE.dashboard.walletStrip.body).not.toContain("Bakiyeniz");
    expect(SEN_VOICE.dashboard.walletStrip).not.toHaveProperty("modalTitle");
    expect(SEN_VOICE.dashboard.walletStrip).not.toHaveProperty("emptyLedger");
    expect(SEN_VOICE.dashboard.walletStrip).not.toHaveProperty("close");
    expect(SEN_VOICE.dashboard.description).not.toContain("Bakiyeniz");
    expect(SEN_VOICE.dashboard.title).not.toContain("Kaldığın yer");
    expect(SEN_VOICE.dashboard.description).not.toContain("Kaldığın yer");
    expect(SEN_VOICE.dashboard).not.toHaveProperty("featuredActions");

    for (const file of SEN_SURFACES) {
      const source = readSrc(file);
      for (const leak of SIZ_LEAKS) {
        expect(source, `${file} → ${leak}`).not.toContain(leak);
      }
    }
    expect(readSrc("app/dashboard/page.tsx")).toContain("SEN_VOICE");
    expect(readSrc("app/dashboard/page.tsx")).toContain("robots: { index: false, follow: false }");
    expect(readSrc("app/dashboard/page.tsx")).toContain("welcomeTitle");
    expect(readSrc("app/dashboard/page.tsx")).toContain("welcomeLead");
    expect(readSrc("app/dashboard/page.tsx")).toContain("requirePageSession");
    expect(readSrc("app/dashboard/page.tsx")).toContain("loadIdentityBoard");
    expect(readSrc("app/dashboard/page.tsx")).toContain("NextBestActionCard");
    expect(readSrc("app/dashboard/page.tsx")).not.toContain("Kaldığın yer");
    expect(readSrc("app/dashboard/page.tsx")).not.toContain("copy.description");
    expect(readSrc("components/dashboard/next-best-action-card.tsx")).toContain("text-pretty");
    expect(readSrc("components/ui/page-header.tsx")).toContain("text-pretty");
    expect(existsSync(join(ROOT, "components/dashboard/wallet-room-modal.tsx"))).toBe(false);
    expect(readStyleBundle()).not.toContain("wallet-modal-overlay");
    expect(readSrc("app/dashboard/page.tsx")).not.toContain("DASHBOARD_WALLET_MODAL");
    expect(readSrc("app/dashboard/page.tsx")).not.toContain("searchParams");
    expect(readSrc("lib/dashboard/wallet-strip.ts")).not.toContain("/dashboard?modal=wallet");
    expect(readSrc("lib/dashboard/wallet-strip.ts")).not.toContain("DASHBOARD_WALLET_MODAL");
  });

  it("karşılama oturuma göre kişiselleşir; isimsiz oturumda Hoş Geldin kalır", () => {
    expect(SEN_VOICE.dashboard.welcomeTitle({ signedIn: false })).toBe("Çalışma Alanım");
    expect(SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: null })).toBe(
      "Hoş Geldin",
    );
    expect(SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "  " })).toBe(
      "Hoş Geldin",
    );
    expect(
      SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "Ayşe Kaya" }),
    ).toBe("Hoş Geldin, Ayşe");
    expect(SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "Ayşe" })).toBe(
      "Hoş Geldin, Ayşe",
    );
    expect(
      SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "vatandas@yetkin.rail" }),
    ).toBe("Hoş Geldin");
    // Rol / sistem sabitleri isim sayılmaz — ham kod ekrana basılmaz.
    expect(
      SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "SUPER_ADMIN" }),
    ).toBe("Hoş Geldin");
    expect(SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "ADMIN" })).toBe(
      "Hoş Geldin",
    );
    expect(SEN_VOICE.dashboard.welcomeTitle({ signedIn: true, displayName: "USER" })).toBe(
      "Hoş Geldin",
    );
  });

  it("bakiye yalnız chrome chip’tedir; kokpit gövdesinde para bandı yoktur", () => {
    const chip = readSrc("components/shell/header-wallet-chip.tsx");
    const page = readSrc("app/dashboard/page.tsx");
    expect(WALLET_SURFACE_PATH).toBe("/cuzdan");
    expect(SEN_VOICE.dashboard.walletStrip.openCta).toBe("Cüzdanı aç");
    expect(SEN_VOICE.dashboard.walletStrip.escrowLabel).toBe("Pasif kilit");
    expect(SEN_VOICE.dashboard.pulse.unavailable).toBe("Henüz yüklenemedi");
    expect(SEN_VOICE.dashboard.pulse.freelancerEscrowInactive).toBe(
      "İlan ve teklif modülü pasiftir.",
    );
    expect(SEN_VOICE.dashboard.pulse.academyTitle).toBe("Tezgâh");
    expect(SEN_VOICE.dashboard.pulse.academyHrefLabel).toBe("Tezgâhı aç");
    expect(SEN_VOICE.dashboard.pulse.careerTitle).toBe("Kariyer");
    expect(SEN_VOICE.dashboard.pulse.freelancerTitle).toBe("Freelancer");
    expect(SEN_VOICE.dashboard.pulse.academyEmpty).toBe(
      "Misafir günde 3 üretim; ücretsiz üye ayda 30 üretim. Pro, 30 günlük erişim paketidir.",
    );
    expect(SEN_VOICE.dashboard.pulse.academyEmptyCta).toBe("Tezgâhı aç");
    expect(SEN_VOICE.dashboard.publicPanel.lead).toContain("E-Ticaret, Tezgâh, YetkinHibe ve YetkinCV");
    expect(SEN_VOICE.dashboard.publicPanel.summary.join(" ")).not.toContain("Doğrulanmış Freelancer Rozeti");
    expect(SEN_VOICE.dashboard.pulse.careerEmpty).toBe("İlk etkinliğini yap, rozetini kazan!");
    expect(SEN_VOICE.dashboard.pulse.careerEmptyCta).toBe("Kariyerini aç");
    expect(SEN_VOICE.dashboard.pulse.portfolioEmpty).toBe(
      "İlk işini ekle, portföyün burada görünsün.",
    );
    expect(SEN_VOICE.dashboard.nextBestAction.fallback.cta).toBe("Hibeyi aç");
    expect(SEN_VOICE.dashboard.nextBestAction.eyebrow).toBe("Sıradaki adımın");
    expect(JSON.stringify(SEN_VOICE.dashboard.nextBestAction)).not.toContain(
      "Satın aldığın eğitimde kaldığın dersten devam et",
    );
    expect(readSrc("components/dashboard/next-best-action-card.tsx")).not.toContain("academyContinue");
    expect(readSrc("lib/dashboard/next-best-action.ts")).not.toContain("academy_continue");
    expect(readSrc("lib/dashboard/next-best-action.ts")).not.toContain('"/academy"');
    expect(chip).toContain("WALLET_SURFACE_PATH");
    expect(chip).toContain("tabular-nums");
    expect(page).not.toContain("WalletBalanceStrip");
    expect(page).not.toContain("pendingEscrowMinor");
    expect(page).not.toContain('href="/cuzdan"');
    expect(existsSync(join(ROOT, "components/dashboard/wallet-balance-strip.tsx"))).toBe(false);
  });

  it("asistan FAB kabukta sağ altta durur; kokpit ve kamu/auth sessiz", () => {
    expect(readSrc("components/shell/app-shell-switch.tsx")).toContain("AiChatWidget");
    expect(readSrc("app/dashboard/page.tsx")).not.toContain("AiChatWidget");
    expect(readSrc("components/shell/app-shell.tsx")).not.toContain("AiChatWidget");
    expect(readSrc("app/(public)/layout.tsx")).not.toContain("AiChatWidget");
    expect(readSrc("app/(auth)/layout.tsx")).not.toContain("AiChatWidget");
    const widget = readSrc("components/kernel/ai-chat-widget.tsx");
    expect(widget).toContain("pointer-events-none fixed z-50");
    expect(widget).toContain("pointer-events-auto relative flex h-14");
    expect(widget).toContain("absolute bottom-[calc(100%+0.75rem)]");
    expect(widget).toContain("invisible");
  });

  it("sol menü etiketi Çalışma Alanım'dır; kaldığın yer yoktur", () => {
    const dashboard = VERTICAL_ROOMS.find((room) => room.id === "dashboard");
    expect(dashboard?.label).toBe("Çalışma Alanım");
    expect(dashboard?.blurb).toBe("Özet ve ilerleme");
    expect(dashboard?.blurb).not.toContain("Kaldığın yer");
    expect(readSrc("lib/kernel/modules.ts")).not.toContain("Kaldığın yer");
    expect(existsSync(join(ROOT, "app/dashboard/error.tsx"))).toBe(true);
    expect(readSrc("app/dashboard/error.tsx")).toContain("retry");
  });
});

