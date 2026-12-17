import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { FileBarChart2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { DashboardSkeleton } from "@/components/shared/page-skeletons";
import { KpiGrid } from "@/components/dashboard/kpi-grid";
import { MonitoringCharts } from "@/components/dashboard/monitoring-charts";
import { ServerHealthOverview } from "@/components/dashboard/server-health-overview";
import { getWsusRepository } from "@/lib/repositories";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getDashboardOverview } from "@/lib/services/wsus-service";

async function DashboardContent() {
  await connection();
  const selectedServerId = await resolveSelectedServerId();
  const [overview, repo] = await Promise.all([
    getDashboardOverview(selectedServerId),
    getWsusRepository(),
  ]);
  const allServers = await repo.getServers();
  const activeServer = allServers.find((s) => s.id === selectedServerId);
  const scopeLabel = activeServer
    ? activeServer.name
    : `All WSUS Servers (${allServers.length})`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="WSUS Infrastructure Overview"
        description="Real-time multi-server patch compliance, endpoint reporting telemetry, and synchronization health."
        scopeLabel={scopeLabel}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/synchronization" />}
              nativeButton={false}
            >
              <RefreshCw className="size-3.5" />
              Sync Monitor
            </Button>
            <Button
              size="sm"
              render={<Link href="/reports" />}
              nativeButton={false}
            >
              <FileBarChart2 className="size-3.5" />
              Generate Report
            </Button>
          </>
        }
      />

      <KpiGrid kpis={overview.kpis} />
      <MonitoringCharts charts={overview.charts} />
      <ServerHealthOverview
        servers={overview.serverHealth}
        selectedServerId={selectedServerId}
        recentLogs={overview.recentLogs}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
