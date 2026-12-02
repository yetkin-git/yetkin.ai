import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { requirePageSession } from "@/lib/kernel/auth/session";
import { pageMetadata } from "@/lib/copy/seo";
import { loadOwnerApplicationProof } from "@/lib/sales/kurumsal-screening-load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Başvuru doğrulama özeti",
  description: "İlan sahibinin gördüğü ağırlıklı puan ve imza durumu.",
  path: "/ilan",
  robots: { index: false, follow: false },
});

export default async function KurumsalApplicationProofPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const session = await requirePageSession();
  const { slug, token } = await params;
  const proof = await loadOwnerApplicationProof({
    ownerUserId: session.id,
    slug,
    applicationId: token,
  });
  if (!proof) {
    notFound();
  }
  return (
    <RoomFrame className="px-6 py-10">
      <PageHeader
        eyebrow="İlan sınavı"
        title={proof.candidateName}
        description={`${proof.companyName} · ${proof.jobTitle}`}
      />
      <Card title="Bu ilanın puanı" className="mt-4">
        <p className="text-3xl font-semibold tracking-tight">
          {proof.weightedScore == null ? "Puan henüz yok" : `${proof.weightedScore}/100`}
        </p>
        {proof.criteriaLine ? (
          <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">{proof.criteriaLine}</p>
        ) : null}
        <p className="mt-3 text-sm leading-6">{proof.sentence}</p>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Serbest YetkinCV: {proof.freeYetkinScore == null ? "yok" : `${proof.freeYetkinScore}/100`} · {proof.hmacLabel}
        </p>
      </Card>
    </RoomFrame>
  );
}
