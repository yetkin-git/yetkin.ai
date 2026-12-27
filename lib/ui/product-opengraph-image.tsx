import { ImageResponse } from "next/og";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import { OG_IMAGE_SIZE, PAGE_SEO } from "@/lib/copy/seo";
import { BRAND_MARK_COLORS } from "@/lib/ui/brand-mark-geometry";

type ProductOpenGraphSpec = {
  readonly eyebrow: string;
  readonly title: string;
  readonly subtitle: string;
  readonly accent: string;
  readonly chips: readonly string[];
};

/**
 * Ürün sosyal kartlarında kök plakanın karanlık zemin + marka dilini korur;
 * her ürün yalnız vurgu rengi, kısa alt başlık ve iş çıktısı çipleriyle ayrışır.
 * Başlıklar `PAGE_SEO` üzerinden gelir: SEO title ile kartta farklı ürün adı kalmaz.
 */
export const PRODUCT_OG_IMAGE_SPECS = {
  eTicaret: {
    eyebrow: "Yetkin Commerce",
    title: PAGE_SEO.eTicaret.title,
    subtitle: "Trendyol, Hepsiburada, Amazon TR ve N11 siparişini tek panelde topla.",
    accent: "#35d0ba",
    chips: ["Sipariş", "Stok", "Gerçek kâr"],
  },
  hibe: {
    eyebrow: "YetkinHibe",
    title: PAGE_SEO.hibe.title,
    subtitle: "Firma profiline göre uygun hibe çağrısını bul, proje dosyasını hazırla.",
    accent: "#f5b942",
    chips: ["Uygunluk", "Proje dosyası", "Başvuru takvimi"],
  },
  career: {
    eyebrow: "YetkinCV",
    title: PAGE_SEO.career.title,
    subtitle: "Uygulamalı test puanı doğrulanabilir rozete ve Kariyer Kartına dönüşür.",
    accent: "#a78bfa",
    chips: ["YetkinCV testi", "Doğrulanmış rozet", "Kariyer Kartı"],
  },
  pricing: {
    eyebrow: "Planlar ve ücretler",
    title: PAGE_SEO.pricing.title,
    subtitle: "Ücretsiz başla; kullandığın ürünün koşulunu ve yenileme bedelini önceden gör.",
    accent: "#8fd3ff",
    chips: ["Tezgâh", "YetkinHibe", "E-Ticaret"],
  },
} as const satisfies Record<string, ProductOpenGraphSpec>;

function alpha(hex: string, suffix: string): string {
  return `${hex}${suffix}`;
}

/** 1200×630 ürün paylaşım kartı. Uzun Türkçe başlıklar iki satırda güvenli kalır. */
export function productOpenGraphImage(spec: ProductOpenGraphSpec): ImageResponse {
  const titleSize = spec.title.length > 42 ? 50 : 56;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          overflow: "hidden",
          flexDirection: "column",
          justifyContent: "center",
          padding: 72,
          background: "linear-gradient(135deg, #0b1220 0%, #12203a 52%, #0f2744 100%)",
          color: "#ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            right: -150,
            top: -150,
            width: 520,
            height: 520,
            borderRadius: 260,
            background: alpha(spec.accent, "18"),
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            right: 38,
            top: 48,
            width: 260,
            height: 260,
            borderRadius: 130,
            border: `2px solid ${alpha(spec.accent, "44")}`,
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              background: `linear-gradient(135deg, ${BRAND_MARK_COLORS.violet}, ${BRAND_MARK_COLORS.safir})`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 36,
              fontWeight: 700,
              letterSpacing: -1,
            }}
          >
            Y
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>
              {YETKIN_BRAND}
            </div>
            <div
              style={{
                display: "flex",
                marginTop: 4,
                fontSize: 22,
                fontWeight: 700,
                color: spec.accent,
              }}
            >
              {spec.eyebrow}
            </div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 38,
            fontSize: titleSize,
            fontWeight: 600,
            lineHeight: 1.12,
            maxWidth: 930,
            letterSpacing: -1.2,
          }}
        >
          {spec.title}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 24,
            fontSize: 27,
            lineHeight: 1.35,
            maxWidth: 880,
            color: "#c4d0e4",
          }}
        >
          {spec.subtitle}
        </div>
        <div style={{ display: "flex", marginTop: 34, gap: 14 }}>
          {spec.chips.map((chip) => (
            <div
              key={chip}
              style={{
                display: "flex",
                padding: "12px 18px",
                borderRadius: 999,
                border: `1px solid ${alpha(spec.accent, "66")}`,
                background: alpha(spec.accent, "14"),
                color: "#ffffff",
                fontSize: 21,
                fontWeight: 600,
              }}
            >
              {chip}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...OG_IMAGE_SIZE },
  );
}
