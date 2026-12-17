"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { getComplianceLevelMeta } from "@/lib/format";
import type { ClientSummary, ComplianceBreakdownItem, ComplianceOverviewData } from "@/types/wsus";

const trendConfig = {
  overall: { label: "Overall Compliance %", color: "var(--chart-1)" },
  security: { label: "Security Update %", color: "var(--chart-2)" },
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
            width={150}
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
            <div key={item.name} className="rounded-md border p-2.5 space-y-1.5">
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

export function ComplianceClient({
  data,
  scopeLabel,
}: {
  data: ComplianceOverviewData;
  scopeLabel: string;
}) {
  const [levelFilter, setLevelFilter] = React.useState<string>("all");
  const target = data.trend[0]?.target ?? 90;

  const filteredClients = React.useMemo(() => {
    if (levelFilter === "all") return data.clients;
    return data.clients.filter((c) => c.complianceLevel === levelFilter);
  }, [data.clients, levelFilter]);

  const columns: ColumnDef<ClientSummary>[] = [
    {
      accessorKey: "computerName",
      header: ({ column }) => <SortableHeader column={column} title="Computer Name" />,
      cell: ({ row }) => (
        <Link href={`/clients/${row.original.id}`} className="font-medium hover:underline">
          {row.original.computerName}
        </Link>
      ),
    },
    {
      accessorKey: "operatingSystem",
      header: ({ column }) => <SortableHeader column={column} title="Operating System" />,
    },
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="WSUS Server" />,
    },
    {
      accessorKey: "requiredUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Required" />,
      cell: ({ row }) => <span className="tabular-nums">{row.original.requiredUpdates}</span>,
    },
    {
      accessorKey: "installedUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Installed" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
          {row.original.installedUpdates}
        </span>
      ),
    },
    {
      accessorKey: "missingUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Missing" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-amber-600 dark:text-amber-400 font-medium">
          {row.original.missingUpdates}
        </span>
      ),
    },
    {
      accessorKey: "failedUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Failed" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-rose-600 dark:text-rose-400 font-medium">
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
      header: ({ column }) => <SortableHeader column={column} title="Status" />,
      cell: ({ row }) => {
        const meta = getComplianceLevelMeta(row.original.complianceLevel);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      id: "view",
      header: "",
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="xs"
          render={<Link href={`/clients/${row.original.id}`} />}
          nativeButton={false}
        >
          View <ArrowUpRight className="size-3" />
        </Button>
      ),
    },
  ];

  const { summary } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance Monitoring"
        description="Track patch coverage across Security and Critical classifications, target groups, and operating systems."
        scopeLabel={scopeLabel}
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Overall Compliance</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">
              {summary.overallComplianceRate.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Security Updates</p>
            <p className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {summary.securityUpdateCompliance.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Critical Updates</p>
            <p className="text-xl font-semibold tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
              {summary.criticalUpdateCompliance.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Missing Security</p>
            <p className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {summary.missingSecurityUpdates}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Failed Installs</p>
            <p className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {summary.failedInstallations}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Non-Compliant Hosts</p>
            <p className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {summary.nonCompliantClients}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Reboot Pending</p>
            <p className="text-xl font-semibold tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
              {summary.rebootPendingClients}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Compliance Trend</CardTitle>
          <CardDescription className="text-xs">
            14-day Overall vs Security Update compliance trajectory against {target}% target
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={trendConfig} className="h-60 w-full aspect-auto">
            <LineChart data={data.trend} margin={{ left: 0, right: 12, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis domain={[50, 100]} unit="%" tickLine={false} axisLine={false} width={38} />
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
            Analyze compliance across WSUS servers, target groups, operating systems, and classifications
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="server" className="space-y-4">
            <TabsList>
              <TabsTrigger value="server">By Server</TabsTrigger>
              <TabsTrigger value="group">By Computer Group</TabsTrigger>
              <TabsTrigger value="os">By Operating System</TabsTrigger>
              <TabsTrigger value="classification">By Update Classification</TabsTrigger>
            </TabsList>
            <TabsContent value="server">
              <BreakdownBarChart items={data.byServer} />
            </TabsContent>
            <TabsContent value="group">
              <BreakdownBarChart items={data.byGroup} />
            </TabsContent>
            <TabsContent value="os">
              <BreakdownBarChart items={data.byOs} />
            </TabsContent>
            <TabsContent value="classification">
              <BreakdownBarChart items={data.byClassification} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={filteredClients}
        initialPageSize={20}
        searchPlaceholder="Search computer name, OS, or WSUS server..."
        toolbar={
          <Select value={levelFilter} onValueChange={(v) => v !== null && setLevelFilter(v)}>
            <SelectTrigger size="sm" className="w-40">
              <SelectValue>
                {levelFilter === "all"
                  ? "All Compliance Levels"
                  : getComplianceLevelMeta(levelFilter as ClientSummary["complianceLevel"]).label}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Compliance Levels</SelectItem>
              <SelectItem value="compliant">Compliant</SelectItem>
              <SelectItem value="warning">Warning</SelectItem>
              <SelectItem value="non_compliant">Non-Compliant</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
        }
      />
    </div>
  );
}
