import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ReportsClient } from "@/components/reports/reports-client";
import { getWsusRepository } from "@/lib/repositories";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getReportData } from "@/lib/services/wsus-service";

async function ReportsContent() {
  await connection();
  const selectedServerId = await resolveSelectedServerId();
  const repo = await getWsusRepository();

  const [initialReport, servers, rawGroups] = await Promise.all([
    getReportData("client-status", { serverId: selectedServerId }),
    repo.getServers(),
    repo.getComputerGroups(),
  ]);

  const groups = [...new Set(rawGroups.map((g) => g.name))].sort();
  const activeSrv = servers.find((s) => s.id === selectedServerId);
  const scopeLabel = activeSrv ? activeSrv.name : `All WSUS Servers (${servers.length})`;

  return (
    <ReportsClient
      initialReport={initialReport}
      servers={servers.map((s) => ({ id: s.id, name: s.name }))}
      groups={groups}
      selectedServerId={selectedServerId}
      scopeLabel={scopeLabel}
    />
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ReportsContent />
    </Suspense>
  );
}
