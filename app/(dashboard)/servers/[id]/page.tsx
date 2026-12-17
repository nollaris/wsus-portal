import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ServerDetailClient } from "@/components/servers/server-detail-client";
import { getServerDetail } from "@/lib/services/wsus-service";

async function ServerDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const detail = await getServerDetail(id);
  if (!detail) notFound();
  return <ServerDetailClient data={detail} />;
}

export default function ServerDetailPage({ params }: PageProps<"/servers/[id]">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ServerDetailContent params={params} />
    </Suspense>
  );
}
