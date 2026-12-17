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
import type { CentralChartsData } from "@/features/overview/types";

const reportingConfig = {
  reporting: { label: "Reporting", color: "var(--chart-1)" },
  notReporting: { label: "Not Reporting", color: "var(--chart-4)" },
} satisfies ChartConfig;

const complianceConfig = {
  complianceRate: { label: "Patch Compliance %", color: "var(--chart-1)" },
} satisfies ChartConfig;

const installStatusConfig = {
  count: { label: "Statuses", color: "var(--chart-2)" },
} satisfies ChartConfig;

const failedTrendConfig = {
  failedUpdates: { label: "Failed", color: "var(--chart-4)" },
  pendingUpdates: { label: "Pending", color: "var(--chart-3)" },
} satisfies ChartConfig;

export function MonitoringCharts({ charts }: { charts: CentralChartsData }) {
  const targetCompliance = charts.complianceTrend[0]?.target ?? 90;

  return (
    <section aria-label="Fleet Monitoring Trends" className="grid gap-4 lg:grid-cols-2">
      {/* 1. Client Reporting Trend */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Client Reporting Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day fleet reporting vs non-reporting endpoints across all sites
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={reportingConfig} className="h-56 w-full aspect-auto">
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
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="notReporting"
                stackId="1"
                stroke="var(--color-notReporting)"
                fill="var(--color-notReporting)"
                fillOpacity={0.24}
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 2. Patch Compliance Trend */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Patch Compliance Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day weighted mandatory compliance (%) against {targetCompliance}% target
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={complianceConfig} className="h-56 w-full aspect-auto">
            <LineChart data={charts.complianceTrend} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis domain={[60, 100]} tickLine={false} axisLine={false} width={38} unit="%" />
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
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 3. Update Installation Status */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Update Installation Status</CardTitle>
          <CardDescription className="text-xs">
            Fleet-wide installation status distribution across all endpoints
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={installStatusConfig} className="h-56 w-full aspect-auto">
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

      {/* 4. Failed & Pending Updates Trend */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Failed Updates Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day failed installations and pending patch backlog across all WSUS servers
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={failedTrendConfig} className="h-56 w-full aspect-auto">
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
    </section>
  );
}
