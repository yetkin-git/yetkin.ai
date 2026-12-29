import { IconShield } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { HOME_TRUST_BADGES, type HomeTrustBadge } from "@/lib/pricing/home-trust-badges";

export function TrustBadgePill({ badge }: { badge: HomeTrustBadge }) {
  return (
    <li className="flex w-full max-w-72 items-start gap-2 rounded-2xl bg-white px-3 py-2 text-left shadow-sm ring-1 ring-slate-200 sm:w-auto">
      <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-700">{badge.label}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">{badge.hint}</span>
      </span>
    </li>
  );
}

export function TrustBadgeList({ className }: { className?: string }) {
  return (
    <ul className={cn("mt-5 flex flex-wrap gap-2", className)}>
      {HOME_TRUST_BADGES.map((badge) => (
        <TrustBadgePill key={badge.id} badge={badge} />
      ))}
    </ul>
  );
}
