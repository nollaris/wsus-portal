import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ActivityLogsClient } from "@/components/activity-logs/activity-logs-client";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getActivityLogs } from "@/lib/services/wsus-service";

async function ActivityLogsContent() {
  await connection();
  const selectedServerId = await resolveSelectedServerId();
  const data = await getActivityLogs(selectedServerId);
  const activeSrv = data.servers.find((s) => s.id === selectedServerId);
  const scopeLabel = activeSrv
    ? activeSrv.name
    : `All WSUS Servers (${data.servers.length})`;

  return (
    <ActivityLogsClient
      logs={data.logs}
      servers={data.servers}
      scopeLabel={scopeLabel}
    />
  );
}

export default function ActivityLogsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ActivityLogsContent />
    </Suspense>
  );
}
