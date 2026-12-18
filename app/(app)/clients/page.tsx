import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ClientsClient } from "@/features/clients/components/clients-client";
import { getClientsOverview } from "@/features/clients/services/clients-service";

async function ClientsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const data = await getClientsOverview();

  const initialServer = typeof sp.server === "string" ? sp.server : "all";
  const initialStatus = typeof sp.status === "string" ? sp.status : "all";
  const initialCompliance = typeof sp.compliance === "string" ? sp.compliance : "all";
  const initialRebootOnly = sp.reboot === "true";

  return (
    <ClientsClient
      clients={data.clients}
      servers={data.servers}
      groups={data.groups}
      operatingSystems={data.operatingSystems}
      initialServer={initialServer}
      initialStatus={initialStatus}
      initialCompliance={initialCompliance}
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
