"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { ExportMenu } from "@/components/shared/export-menu";
import { PageHeader } from "@/components/shared/page-header";
import { StatStrip } from "@/components/shared/stat-strip";
import { StatusBadge } from "@/components/shared/status-badge";
import { getComplianceLevelMeta } from "@/lib/formatters";
import type {
  ClientSummary,
  ComplianceBreakdownItem,
  ComplianceOverviewData,
  FleetStatMetric,
} from "@/types/wsus";

const trendConfig = {
  overall: { label: "Overall Patch %", color: "var(--chart-1)" },
  security: { label: "Security Updates %", color: "var(--chart-2)" },
} satisfies ChartConfig;

const breakdownConfig = {
  complianceRate: { label: "Compliance %", color: "var(--chart-1)" },
} satisfies ChartConfig;

function BreakdownBarChart({ items }: { items: ComplianceBreakdownItem[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartContainer config={breakdownConfig} className="h-64 w-full aspect-auto">
        <BarChart data={items} layout="vertical" margin={{ left: 10, right: 16, top: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" domain={[0, 100]} unit="%" tickLine={false} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={155}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="complianceRate" fill="var(--color-complianceRate)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ChartContainer>

      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
        {items.map((item) => {
          const meta = getComplianceLevelMeta(item.level);
          return (
            <div key={`${item.name}:${item.subLabel ?? ""}`} className="rounded-md border p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{item.name}</p>
                  {item.subLabel && (
                    <p className="text-[11px] text-muted-foreground truncate">{item.subLabel}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-semibold tabular-nums">
                    {item.complianceRate.toFixed(1)}%
                  </span>
                  <StatusBadge
                    label={meta.label}
                    tone={meta.tone}
                    showDot={false}
                    className="text-[10px] px-1.5 py-0"
                  />
                </div>
              </div>
              <Progress value={item.complianceRate} className="h-1.5" />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>Installed: {item.installedUpdates}</span>
                <span>Missing: {item.missingUpdates}</span>
                <span>Failed: {item.failedUpdates}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ComplianceClient({ data }: { data: ComplianceOverviewData }) {
  const router = useRouter();
  const target = data.trend[0]?.target ?? 90;
  const { summary } = data;

  const stats: FleetStatMetric[] = [
    {
      id: "overall-comp",
      label: "Overall Patch Compliance",
      value: `${summary.patchDeploymentRate.toFixed(1)}%`,
      subValue: `${summary.compliantClients}/${summary.totalClients} clients compliant (${summary.clientComplianceRate.toFixed(1)}% SLA)`,
      status: summary.patchDeploymentRate >= target ? "success" : "warning",
    },
    {
      id: "sec-comp",
      label: "Security & Critical",
      value: `${summary.securityUpdateCompliance.toFixed(1)}%`,
      subValue: `Critical updates: ${summary.criticalUpdateCompliance.toFixed(1)}%`,
      status: summary.securityUpdateCompliance >= target ? "success" : "warning",
      href: "/updates?classification=security-updates",
    },
    {
      id: "missing-sec",
      label: "Missing Security & Failed",
      value: `${summary.missingSecurityUpdates} / ${summary.failedInstallations}`,
      subValue: `${summary.missingSecurityUpdates} missing security · ${summary.failedInstallations} failed`,
      status: summary.failedInstallations > 0 ? "danger" : "warning",
      href: "/updates?status=failed",
    },
    {
      id: "remediation",
      label: "Non-Compliant / Reboot",
      value: `${summary.nonCompliantClients} / ${summary.rebootPendingClients}`,
      subValue: `${summary.nonCompliantClients} below SLA · ${summary.rebootPendingClients} pending reboot`,
      status: summary.nonCompliantClients > 0 ? "danger" : "success",
      href: "/clients?compliance=non_compliant",
    },
  ];

  const columns: ColumnDef<ClientSummary>[] = [
    {
      accessorKey: "computerName",
      header: ({ column }) => <SortableHeader column={column} title="Computer Name" />,
      cell: ({ row }) => (
        <span className="font-medium text-foreground">{row.original.computerName}</span>
      ),
    },
    {
      accessorKey: "serverName",
      header: "Site / Server",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
            {row.original.siteCode}
          </Badge>
          <span className="text-xs">{row.original.serverName}</span>
        </div>
      ),
    },
    {
      accessorKey: "operatingSystem",
      header: "Operating System",
    },
    {
      accessorKey: "missingSecurityUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Missing Sec" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium text-amber-600 dark:text-amber-400">
          {row.original.missingSecurityUpdates}
        </span>
      ),
    },
    {
      accessorKey: "failedUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Failed" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium text-rose-600 dark:text-rose-400">
          {row.original.failedUpdates}
        </span>
      ),
    },
    {
      accessorKey: "complianceRate",
      header: ({ column }) => <SortableHeader column={column} title="Compliance %" />,
      cell: ({ row }) => (
        <div className="w-24 space-y-1">
          <span className="text-xs font-semibold tabular-nums">
            {row.original.complianceRate.toFixed(1)}%
          </span>
          <Progress value={row.original.complianceRate} className="h-1.5" />
        </div>
      ),
    },
    {
      accessorKey: "complianceLevel",
      header: "Status",
      cell: ({ row }) => {
        const meta = getComplianceLevelMeta(row.original.complianceLevel);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Compliance"
        description="Enterprise patch compliance across all WSUS sites, operating systems, target groups, and classifications."
        actions={<ExportMenu reportType="update-compliance" />}
      />

      <StatStrip items={stats} columns={4} />

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Compliance Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day Overall vs Security Update compliance trajectory against {target}% target
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={trendConfig} className="h-56 w-full aspect-auto">
            <LineChart data={data.trend} margin={{ left: 0, right: 12, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis domain={[60, 100]} unit="%" tickLine={false} axisLine={false} width={38} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <ReferenceLine y={target} stroke="var(--chart-3)" strokeDasharray="4 4" />
              <Line
                type="monotone"
                dataKey="overall"
                stroke="var(--color-overall)"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
              <Line
                type="monotone"
                dataKey="security"
                stroke="var(--color-security)"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Compliance Breakdown</CardTitle>
          <CardDescription className="text-xs">
            Weighted compliance aggregated by site, operating system, target group, and classification
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="server" className="space-y-4">
            <TabsList>
              <TabsTrigger value="server">By Site / Server</TabsTrigger>
              <TabsTrigger value="os">By Operating System</TabsTrigger>
              <TabsTrigger value="group">By Computer Group</TabsTrigger>
              <TabsTrigger value="classification">By Classification</TabsTrigger>
            </TabsList>
            <TabsContent value="server">
              <BreakdownBarChart items={data.byServer} />
            </TabsContent>
            <TabsContent value="os">
              <BreakdownBarChart items={data.byOs} />
            </TabsContent>
            <TabsContent value="group">
              <BreakdownBarChart items={data.byGroup} />
            </TabsContent>
            <TabsContent value="classification">
              <BreakdownBarChart items={data.byClassification} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">
              Top Non-Compliant Endpoints ({summary.nonCompliantClients} total)
            </CardTitle>
            <CardDescription className="text-xs">
              Highest-priority hosts below compliance SLA — click any row to inspect missing/failed
              patches
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="xs"
            render={<Link href="/clients?compliance=non_compliant" />}
            nativeButton={false}
          >
            View all in Clients
            <ArrowRight className="size-3" />
          </Button>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={data.topNonCompliant}
            getRowId={(row) => `${row.serverId}:${row.id}`}
            hideSearch
            hidePagination
            onRowClick={(row) => router.push(`/clients/${row.id}`)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
