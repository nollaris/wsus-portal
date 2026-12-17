import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { UpdatesClient } from "@/features/updates/components/updates-client";
import { getAggregatedUpdatesOverview } from "@/features/updates/services/updates-service";

async function UpdatesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const data = await getAggregatedUpdatesOverview();

  const initialClassification =
    typeof sp.classification === "string" ? sp.classification : "all";
  const initialStatus = typeof sp.status === "string" ? sp.status : "all";

  return (
    <UpdatesClient
      updates={data.updates}
      classifications={data.classifications}
      servers={data.servers}
      initialClassification={initialClassification}
      initialStatus={initialStatus}
    />
  );
}

export default function UpdatesPage({ searchParams }: PageProps<"/updates">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <UpdatesContent searchParams={searchParams} />
    </Suspense>
  );
}
