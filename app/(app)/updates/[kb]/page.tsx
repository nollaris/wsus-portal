import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { UpdateDetailClient } from "@/features/updates/components/update-detail-client";
import { getAggregatedUpdateDetail } from "@/features/updates/services/updates-service";

async function UpdateDetailContent({ params }: { params: Promise<{ kb: string }> }) {
  await connection();
  const { kb } = await params;
  const detail = await getAggregatedUpdateDetail(kb);
  if (!detail) notFound();
  return <UpdateDetailClient data={detail} />;
}

export default function UpdateDetailPage({ params }: PageProps<"/updates/[kb]">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <UpdateDetailContent params={params} />
    </Suspense>
  );
}
