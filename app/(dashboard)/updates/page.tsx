import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { UpdatesClient } from "@/components/updates/updates-client";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getUpdatesOverview } from "@/lib/services/wsus-service";

async function UpdatesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const selectedServerId = await resolveSelectedServerId(sp.server);
  const data = await getUpdatesOverview(selectedServerId);

  const initialClassification =
    typeof sp.classification === "string" ? sp.classification : "all";
  const initialStatus = typeof sp.status === "string" ? sp.status : "all";
  const activeSrv = data.servers.find((s) => s.id === selectedServerId);
  const scopeLabel = activeSrv
    ? activeSrv.name
    : `All WSUS Servers (${data.servers.length})`;

  return (
    <UpdatesClient
      updates={data.updates}
      classifications={data.classifications}
      servers={data.servers}
      scopeLabel={scopeLabel}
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
