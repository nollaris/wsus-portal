"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { DashboardChartsData } from "@/types/wsus";

const reportingConfig = {
  reporting: { label: "Reporting", color: "var(--chart-1)" },
  notReporting: { label: "Not Reporting", color: "var(--chart-4)" },
} satisfies ChartConfig;

const installStatusConfig = {
  count: { label: "Statuses", color: "var(--chart-2)" },
  installed: { label: "Installed", color: "var(--chart-1)" },
  reboot: { label: "Pending Reboot", color: "var(--chart-2)" },
  needed: { label: "Needed", color: "var(--chart-3)" },
  pending: { label: "Pending", color: "var(--chart-3)" },
  failed: { label: "Failed", color: "var(--chart-4)" },
  notApplicable: { label: "Not Applicable", color: "var(--chart-5)" },
} satisfies ChartConfig;

const complianceConfig = {
  complianceRate: { label: "Compliance %", color: "var(--chart-1)" },
} satisfies ChartConfig;

const deploymentConfig = {
  installed: { label: "Installed", color: "var(--chart-1)" },
  pending: { label: "Pending / Needed", color: "var(--chart-3)" },
  failed: { label: "Failed", color: "var(--chart-4)" },
} satisfies ChartConfig;

const failedTrendConfig = {
  failedUpdates: { label: "Failed", color: "var(--chart-4)" },
  pendingUpdates: { label: "Pending", color: "var(--chart-3)" },
} satisfies ChartConfig;

const syncHistoryConfig = {
  succeeded: { label: "Succeeded", color: "var(--chart-1)" },
  warning: { label: "Warning", color: "var(--chart-3)" },
  failed: { label: "Failed", color: "var(--chart-4)" },
} satisfies ChartConfig;

export function MonitoringCharts({ charts }: { charts: DashboardChartsData }) {
  const targetCompliance = charts.complianceTrend[0]?.target ?? 90;

  return (
    <section aria-label="WSUS Monitoring Charts" className="grid gap-4 lg:grid-cols-2">
      {/* 1. Client Reporting Trend */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Client Reporting Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day endpoint telemetry reporting vs non-reporting count
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={reportingConfig} className="h-64 w-full aspect-auto">
            <AreaChart data={charts.clientReportingTrend} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis tickLine={false} axisLine={false} width={36} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area
                type="monotone"
                dataKey="reporting"
                stackId="1"
                stroke="var(--color-reporting)"
                fill="var(--color-reporting)"
                fillOpacity={0.22}
              />
              <Area
                type="monotone"
                dataKey="notReporting"
                stackId="1"
                stroke="var(--color-notReporting)"
                fill="var(--color-notReporting)"
                fillOpacity={0.22}
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 2. Update Installation Status */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Update Installation Status</CardTitle>
          <CardDescription className="text-xs">
            Distribution across all evaluated client-update compliance states
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={installStatusConfig} className="h-64 w-full aspect-auto">
            <BarChart data={charts.updateInstallationStatus} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="status" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis tickLine={false} axisLine={false} width={44} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {charts.updateInstallationStatus.map((entry) => (
                  <Cell key={entry.key} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 3. Overall Compliance Trend */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Overall Compliance Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day patch compliance rate (%) against {targetCompliance}% enterprise SLA target
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={complianceConfig} className="h-64 w-full aspect-auto">
            <LineChart data={charts.complianceTrend} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis domain={[50, 100]} tickLine={false} axisLine={false} width={38} unit="%" />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ReferenceLine
                y={targetCompliance}
                stroke="var(--chart-2)"
                strokeDasharray="4 4"
                label={{
                  value: `Target ${targetCompliance}%`,
                  position: "insideTopRight",
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                }}
              />
              <Line
                type="monotone"
                dataKey="complianceRate"
                stroke="var(--color-complianceRate)"
                strokeWidth={2.25}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 4. Patch Deployment Progress */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Patch Deployment Progress</CardTitle>
          <CardDescription className="text-xs">
            Installed, pending, and failed patch counts by WSUS classification
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={deploymentConfig} className="h-64 w-full aspect-auto">
            <BarChart
              data={charts.patchDeploymentProgress}
              layout="vertical"
              margin={{ left: 12, right: 8, top: 4 }}
            >
              <CartesianGrid horizontal={false} strokeDasharray="3 3" />
              <XAxis type="number" tickLine={false} axisLine={false} />
              <YAxis
                type="category"
                dataKey="classification"
                tickLine={false}
                axisLine={false}
                width={118}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="installed" stackId="a" fill="var(--color-installed)" />
              <Bar dataKey="pending" stackId="a" fill="var(--color-pending)" />
              <Bar
                dataKey="failed"
                stackId="a"
                fill="var(--color-failed)"
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 5. Failed Updates Trend */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Failed & Pending Updates Trend</CardTitle>
          <CardDescription className="text-xs">
            Daily trajectory of failed update installations and pending backlog
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={failedTrendConfig} className="h-64 w-full aspect-auto">
            <AreaChart data={charts.failedUpdatesTrend} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis tickLine={false} axisLine={false} width={40} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area
                type="monotone"
                dataKey="pendingUpdates"
                stroke="var(--color-pendingUpdates)"
                fill="var(--color-pendingUpdates)"
                fillOpacity={0.18}
              />
              <Area
                type="monotone"
                dataKey="failedUpdates"
                stroke="var(--color-failedUpdates)"
                fill="var(--color-failedUpdates)"
                fillOpacity={0.28}
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 6. Server Synchronization History */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Server Synchronization History</CardTitle>
          <CardDescription className="text-xs">
            Daily WSUS catalog sync execution outcomes across monitored servers
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={syncHistoryConfig} className="h-64 w-full aspect-auto">
            <BarChart data={charts.serverSyncHistory} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={30} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="succeeded" stackId="sync" fill="var(--color-succeeded)" />
              <Bar dataKey="warning" stackId="sync" fill="var(--color-warning)" />
              <Bar
                dataKey="failed"
                stackId="sync"
                fill="var(--color-failed)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </section>
  );
}
