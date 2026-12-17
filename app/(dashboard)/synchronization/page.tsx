import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { SynchronizationClient } from "@/components/synchronization/synchronization-client";
import { getWsusRepository } from "@/lib/repositories";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getSynchronizationOverview } from "@/lib/services/wsus-service";

async function SynchronizationContent() {
  await connection();
  const selectedServerId = await resolveSelectedServerId();
  const [data, repo] = await Promise.all([
    getSynchronizationOverview(selectedServerId),
    getWsusRepository(),
  ]);
  const servers = await repo.getServers();
  const active = servers.find((s) => s.id === selectedServerId);
  const scopeLabel = active ? active.name : `All WSUS Servers (${servers.length})`;

  return <SynchronizationClient data={data} scopeLabel={scopeLabel} />;
}

export default function SynchronizationPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <SynchronizationContent />
    </Suspense>
  );
}
