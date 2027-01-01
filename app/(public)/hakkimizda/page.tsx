import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { IconCheck } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { PublicHero } from "@/components/ui/public-hero";
import { LegalEntityColophon, LegalHonestyCard, LegalSupportEmailLine } from "@/components/legal/legal-section-articles";
import {
  LEGAL_ABOUT_LEAD,
  LEGAL_ABOUT_STORY,
  LEGAL_ABOUT_TITLE,
  LEGAL_ACTIVITY_SCOPE_BODY,
  LEGAL_ENTITY,
  LEGAL_ENTITY_VKN,
  LEGAL_HONESTY_PRINCIPLES,
} from "@/lib/copy/legal-launch";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";

export const metadata: Metadata = pageMetadata(PAGE_SEO.about);

const ABOUT_HERO_DESCRIPTION =
  "KOBİ’lerin günlük iş yükünü azaltmak ve iş süreçlerini hızlandırmak için kurulduk.";

/** Satışta olan modüller; müşteri, ciro, ekip veya kuruluş tarihi uydurulmaz. */
const ABOUT_PRODUCTS = [
  {
    title: "Yetkin Commerce",
    body: "Trendyol, Hepsiburada, Amazon TR ve N11 tarafında stok, sipariş ve kârlılık takibini tek panelde toplar.",
  },
  {
    title: "Tezgâh",
    body: "Ürün metni, teklif, site taslağı, Web Site Analizi ve benzeri iş çıktılarını üretim haklarıyla üretir.",
  },
  {
    title: "YetkinHibe",
    body: "İşletme profiline uyan açık destek çağrılarını tarar; tam proje dosyası ayrı ve ücretli bir dijital çıktıdır.",
  },
  {
    title: "YetkinCV",
    body: "Uygulamalı vaka sınavından 0–100 puan ve doğrulanabilir kanıt kartı üretir; puan satın alınamaz.",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="relative mx-auto max-w-3xl px-6 pb-20 pt-16">
      <div className="relative space-y-6">
        <PublicHero
          eyebrow={LEGAL_ABOUT_TITLE}
          title={LEGAL_ABOUT_TITLE}
          description={ABOUT_HERO_DESCRIPTION}
        >
          <LinkButton href="/tezgah" size="lg" variant="success">
            Tezgâhı Ücretsiz Dene
          </LinkButton>
        </PublicHero>

        <Card title="Sunulan araçlar" eyebrow="Ürün">
          <ul className="grid gap-3">
            {ABOUT_PRODUCTS.map((product) => (
              <li key={product.title} className="rounded-xl bg-slate-50 px-4 py-3">
                <h2 className="text-base font-semibold text-zinc-800">{product.title}</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">{product.body}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={LEGAL_HONESTY_PRINCIPLES.title} eyebrow="Dürüstlük">
          <p className="text-sm leading-6 text-slate-600">{LEGAL_HONESTY_PRINCIPLES.lead}</p>
          <ul className="mt-3 grid gap-2">
            {LEGAL_HONESTY_PRINCIPLES.items.map((item) => (
              <li key={item} className="flex items-start gap-2 text-base leading-relaxed text-slate-700">
                <IconCheck className="mt-1.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Ürün yaklaşımı">
          <p className="text-base leading-relaxed text-slate-700">
            Araçlar önce ücretsiz denenebilir çıktı üretir; ücretli paketler canlı fiyat listesinden okunur ve
            ödeme öncesi tutar açıkça gösterilir. Platform, işe yerleşmeyi, hibe alınmasını veya ticari geliri garanti etmez.
          </p>
        </Card>

        <section aria-labelledby="hakkimizda-yasal-cerceve" className="space-y-6 pt-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Künye</p>
            <h2 id="hakkimizda-yasal-cerceve" className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">
              Künye ve Yasal Çerçeve
            </h2>
          </div>
          <LegalHonestyCard />
          <Card title="Kurumsal kimlik">
            <p className="text-base leading-relaxed text-slate-700">{LEGAL_ABOUT_LEAD}</p>
          </Card>
          <Card title="Faaliyet konusu">
            <p className="text-base leading-relaxed text-slate-700">{LEGAL_ACTIVITY_SCOPE_BODY}</p>
          </Card>
          <Card title="Platform hikâyesi">
            <div className="space-y-3 text-base leading-relaxed text-slate-700">
              {LEGAL_ABOUT_STORY.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </Card>
          <Card title="Resmi künye">
            <dl className="space-y-3" data-nosnippet="">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  Ticari unvan
                </dt>
                <dd>{LEGAL_ENTITY.tradeName}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  Vergi Dairesi / VKN
                </dt>
                <dd>{LEGAL_ENTITY_VKN}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  MERSİS No
                </dt>
                <dd>{LEGAL_ENTITY.mersis}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Adres</dt>
                <dd>{LEGAL_ENTITY.address}</dd>
              </div>
            </dl>
          </Card>
        </section>

        <LegalSupportEmailLine />
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/tezgah" variant="success" size="sm">
            Tezgâhı Ücretsiz Dene
          </LinkButton>
          <LinkButton href="/iletisim" variant="outline" size="sm">
            İletişim
          </LinkButton>
          <LinkButton href="/legal" variant="outline" size="sm">
            Yasal metinler
          </LinkButton>
          <LinkButton href="/" variant="outline" size="sm">
            Ana sayfa
          </LinkButton>
        </div>
        <LegalEntityColophon />
      </div>
    </div>
  );
}
