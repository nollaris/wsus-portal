import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { UpdateDetailClient } from "@/components/updates/update-detail-client";
import { getUpdateDetail } from "@/lib/services/wsus-service";

async function UpdateDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const detail = await getUpdateDetail(id);
  if (!detail) notFound();
  return <UpdateDetailClient data={detail} />;
}

export default function UpdateDetailPage({ params }: PageProps<"/updates/[id]">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <UpdateDetailContent params={params} />
    </Suspense>
  );
}
