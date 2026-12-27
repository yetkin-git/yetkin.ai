import Link from "next/link";
import type { Route } from "next";

export type CalculatorCrossLinkId = "profit" | "pos" | "desi";

const CALCULATOR_LINKS: readonly {
  id: CalculatorCrossLinkId;
  href: Route;
  label: string;
}[] = [
  {
    id: "profit",
    href: "/pazaryeri-kar-hesaplama" as Route,
    label: "Pazaryeri kâr hesaplama",
  },
  {
    id: "pos",
    href: "/sanal-pos-komisyon-hesaplama" as Route,
    label: "Sanal POS komisyon hesaplama",
  },
  {
    id: "desi",
    href: "/kargo-desi-hesaplama" as Route,
    label: "Kargo desi hesaplama",
  },
];

export function profitCalculatorHref(cargoMinor?: number): Route {
  if (cargoMinor == null || !Number.isInteger(cargoMinor) || cargoMinor <= 0) {
    return "/pazaryeri-kar-hesaplama" as Route;
  }
  return `/pazaryeri-kar-hesaplama?cargo=${(cargoMinor / 100).toFixed(2)}` as Route;
}

export function CalculatorCrossLinks({
  current,
  profitHref,
}: {
  current: CalculatorCrossLinkId;
  profitHref?: Route;
}) {
  const links = CALCULATOR_LINKS.filter((item) => item.id !== current);
  return (
    <nav
      aria-label="Diğer ücretsiz hesaplama araçları"
      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
      data-calculator-cross-links=""
    >
      <p className="text-sm font-semibold text-slate-900">Diğer ücretsiz hesaplama araçları</p>
      <ul className="mt-1 flex flex-wrap gap-x-4">
        {links.map((item) => (
          <li key={item.id}>
            <Link
              href={item.id === "profit" && profitHref ? profitHref : item.href}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--safir-deep)] underline-offset-4 hover:underline"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
