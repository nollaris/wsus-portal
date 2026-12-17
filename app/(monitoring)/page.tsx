import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/shared/page-header";
import { DashboardSkeleton } from "@/components/shared/page-skeletons";
import { StatStrip } from "@/components/shared/stat-strip";
import { ExportMenu } from "@/components/shared/export-menu";
import { CriticalIssuesBanner } from "@/features/overview/components/critical-issues-banner";
import { MonitoringCharts } from "@/features/overview/components/monitoring-charts";
import { SiteHealthTable } from "@/features/overview/components/site-health-table";
import { getCentralOverviewData } from "@/features/overview/services/overview-service";

async function CentralOverviewContent() {
  await connection();
  const data = await getCentralOverviewData();

  return (
    <div className="space-y-5">
      <PageHeader
        title="WSUS Central Monitoring"
        description={`Unified fleet visibility across ${data.siteHealth.length} WSUS servers and all managed sites.`}
        actions={<ExportMenu reportType="wsus-server-health" label="Export Overview" />}
      />

      <CriticalIssuesBanner issues={data.criticalIssues} />
      <StatStrip items={data.stats} columns={6} />
      <MonitoringCharts charts={data.charts} />
      <SiteHealthTable servers={data.siteHealth} />
    </div>
  );
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <CentralOverviewContent />
    </Suspense>
  );
}
