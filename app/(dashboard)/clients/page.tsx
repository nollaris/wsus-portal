import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ClientsClient } from "@/components/clients/clients-client";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getClientsOverview } from "@/lib/services/wsus-service";

async function ClientsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const selectedServerId = await resolveSelectedServerId(sp.server);
  const data = await getClientsOverview(selectedServerId);

  const initialStatus = typeof sp.status === "string" ? sp.status : "all";
  const initialRebootOnly = sp.reboot === "true";
  const activeSrv = data.servers.find((s) => s.id === selectedServerId);
  const scopeLabel = activeSrv
    ? activeSrv.name
    : `All WSUS Servers (${data.servers.length})`;

  return (
    <ClientsClient
      clients={data.clients}
      servers={data.servers}
      groups={data.groups}
      operatingSystems={data.operatingSystems}
      scopeLabel={scopeLabel}
      initialStatus={initialStatus}
      initialRebootOnly={initialRebootOnly}
    />
  );
}

export default function ClientsPage({ searchParams }: PageProps<"/clients">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ClientsContent searchParams={searchParams} />
    </Suspense>
  );
}
