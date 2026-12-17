import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ComplianceClient } from "@/components/compliance/compliance-client";
import { getWsusRepository } from "@/lib/repositories";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getComplianceOverview } from "@/lib/services/wsus-service";

async function ComplianceContent() {
  await connection();
  const selectedServerId = await resolveSelectedServerId();
  const [data, repo] = await Promise.all([
    getComplianceOverview(selectedServerId),
    getWsusRepository(),
  ]);
  const servers = await repo.getServers();
  const active = servers.find((s) => s.id === selectedServerId);
  const scopeLabel = active ? active.name : `All WSUS Servers (${servers.length})`;

  return <ComplianceClient data={data} scopeLabel={scopeLabel} />;
}

export default function CompliancePage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ComplianceContent />
    </Suspense>
  );
}
