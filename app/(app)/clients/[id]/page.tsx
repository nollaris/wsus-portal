import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ClientDetailClient } from "@/features/clients/components/client-detail-client";
import { getClientDetail } from "@/features/clients/services/clients-service";

async function ClientDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const detail = await getClientDetail(id);
  if (!detail) notFound();
  return <ClientDetailClient data={detail} />;
}

export default function ClientDetailPage({ params }: PageProps<"/clients/[id]">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ClientDetailContent params={params} />
    </Suspense>
  );
}
