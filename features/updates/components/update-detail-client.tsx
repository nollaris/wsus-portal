"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatShortDate,
  getApprovalConsensusMeta,
  getApprovalStatusMeta,
  getClientStatusMeta,
  getInstallationStatusMeta,
} from "@/lib/formatters";
import type { AggregatedUpdateDetailData, UpdateTargetClient } from "@/types/wsus";

const statsChartConfig = {
  count: { label: "Endpoints", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function UpdateDetailClient({ data }: { data: AggregatedUpdateDetailData }) {
  const router = useRouter();
  const { update, targets } = data;
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [serverFilter, setServerFilter] = React.useState<string>("all");

  const approvalMeta = getApprovalConsensusMeta(update.approvalConsensus);

  const filteredTargets = React.useMemo(() => {
    return targets.filter((t) => {
      if (statusFilter !== "all" && t.installationStatus !== statusFilter) return false;
      if (serverFilter !== "all" && t.serverId !== serverFilter) return false;
      return true;
    });
  }, [targets, statusFilter, serverFilter]);

  const chartData = [
    { label: "Installed", count: update.installedCount, fill: "var(--chart-1)" },
    { label: "Needed", count: update.neededCount, fill: "var(--chart-3)" },
    { label: "Pending", count: update.pendingCount, fill: "var(--chart-2)" },
    { label: "Failed", count: update.failedCount, fill: "var(--chart-4)" },
    { label: "N/A", count: update.notApplicableCount, fill: "var(--chart-5)" },
  ];

  const columns: ColumnDef<UpdateTargetClient>[] = [
    {
      accessorKey: "computerName",
      header: ({ column }) => <SortableHeader column={column} title="Computer Name" />,
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <span className="font-medium text-foreground">{row.original.computerName}</span>
          <p className="font-mono text-[11px] text-muted-foreground">{row.original.ipAddress}</p>
        </div>
      ),
    },
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="Site / Server" />,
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
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <span>{row.original.operatingSystem}</span>
          {row.original.computerArchitecture && (
            <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
              {row.original.computerArchitecture}
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "clientStatus",
      header: "Client Health",
      cell: ({ row }) => {
        const meta = getClientStatusMeta(row.original.clientStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "installationStatus",
      header: "Update State",
      cell: ({ row }) => {
        const meta = getInstallationStatusMeta(row.original.installationStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      id: "details",
      header: "Timestamp / Error",
      cell: ({ row }) => {
        const t = row.original;
        if (t.errorCode) {
          return (
            <div className="max-w-xs">
              <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                {t.errorCode}
              </span>
              <p className="text-[11px] text-muted-foreground line-clamp-1">{t.errorMessage}</p>
            </div>
          );
        }
        return (
          <span className="text-xs text-muted-foreground">
            {t.installedAt
              ? formatDateTime(t.installedAt)
              : t.lastAttemptAt
                ? formatDateTime(t.lastAttemptAt)
                : "—"}
          </span>
        );
      },
    },
  ];

  const serverOptions = React.useMemo(() => {
    const unique = new Map<string, { serverId: string; serverName: string; siteCode: string }>();
    for (const ps of update.perServer) {
      if (!unique.has(ps.serverId)) {
        unique.set(ps.serverId, {
          serverId: ps.serverId,
          serverName: ps.serverName,
          siteCode: ps.siteCode,
        });
      }
    }
    return [...unique.values()];
  }, [update.perServer]);

  const selectedServerName =
    serverFilter === "all"
      ? "All Sites / Servers"
      : serverOptions.find((s) => s.serverId === serverFilter)?.serverName ??
        "All Sites / Servers";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${update.kbNumber} — ${update.title}`}
        description={update.description}
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/updates" />}
            nativeButton={false}
          >
            <ArrowLeft className="size-3.5" />
            Back to Updates
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="shadow-none lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Fleet Package Metadata</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">KB Article</p>
              <p className="font-mono font-semibold">{update.kbNumber}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">WSUS Coverage</p>
              <p className="font-medium">{update.serversCount} WSUS servers</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Classification</p>
              <p className="font-medium">{update.classificationName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Product / Architecture</p>
              <p className="font-medium">
                {update.product} ({update.architecture})
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">MSRC Severity / Release</p>
              <p className="font-medium">
                {update.msrcSeverity} · {formatShortDate(update.releaseDate)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Approval Consensus</p>
              <div className="flex items-center gap-2 pt-0.5">
                <StatusBadge label={approvalMeta.label} tone={approvalMeta.tone} />
                {update.isSuperseded && <Badge variant="secondary">Superseded</Badge>}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Fleet Deployment Stats</CardTitle>
            <CardDescription className="text-xs">
              {update.deploymentRate.toFixed(1)}% deployed across {update.requiredCount} required
              endpoints
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={statsChartConfig} className="h-44 w-full aspect-auto">
              <BarChart data={chartData} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={30} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.label} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      {/* Per-Server Rollout Breakdown */}
      <Card className="shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Rollout Status by WSUS Server</CardTitle>
          <CardDescription className="text-xs">
            Per-site approval status and installation counts for {update.kbNumber}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="px-3 text-xs">Site</TableHead>
                  <TableHead className="px-3 text-xs">WSUS Server</TableHead>
                  <TableHead className="px-3 text-xs">Approval</TableHead>
                  <TableHead className="px-3 text-xs text-right">Required</TableHead>
                  <TableHead className="px-3 text-xs text-right">Installed</TableHead>
                  <TableHead className="px-3 text-xs text-right">Needed</TableHead>
                  <TableHead className="px-3 text-xs text-right">Failed</TableHead>
                  <TableHead className="px-3 text-xs w-32">Deployment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {update.perServer.map((ps) => {
                  const srvApproval = getApprovalStatusMeta(ps.approvalStatus);
                  return (
                    <TableRow key={`${ps.serverId}:${ps.updateId}`}>
                      <TableCell className="px-3 py-2">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {ps.siteCode}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2 text-xs font-medium">
                        {ps.serverName}
                      </TableCell>
                      <TableCell className="px-3 py-2">
                        <StatusBadge
                          label={srvApproval.label}
                          tone={srvApproval.tone}
                          showDot={false}
                        />
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums text-xs">
                        {ps.requiredCount}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums text-xs text-emerald-600 dark:text-emerald-400">
                        {ps.installedCount}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums text-xs text-amber-600 dark:text-amber-400">
                        {ps.neededCount + ps.pendingCount}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums text-xs text-rose-600 dark:text-rose-400">
                        {ps.failedCount}
                      </TableCell>
                      <TableCell className="px-3 py-2">
                        <div className="space-y-1">
                          <span className="text-xs font-medium tabular-nums">
                            {ps.deploymentRate.toFixed(0)}%
                          </span>
                          <Progress value={ps.deploymentRate} className="h-1.5" />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={filteredTargets}
        getRowId={(row) => row.statusId}
        searchPlaceholder="Search affected endpoint name, IP, or OS..."
        onRowClick={(row) => router.push(`/clients/${row.computerId}`)}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={serverFilter}
              onValueChange={(v) => v !== null && setServerFilter(v)}
            >
              <SelectTrigger size="sm" className="w-40">
                <SelectValue>{selectedServerName}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sites / Servers</SelectItem>
                {serverOptions.map((s) => (
                  <SelectItem key={s.serverId} value={s.serverId}>
                    {s.siteCode} · {s.serverName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(v) => v !== null && setStatusFilter(v)}>
              <SelectTrigger size="sm" className="w-40">
                <SelectValue>
                  {statusFilter === "all"
                    ? `All Targets (${targets.length})`
                    : getInstallationStatusMeta(
                        statusFilter as UpdateTargetClient["installationStatus"]
                      ).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Targets ({targets.length})</SelectItem>
                <SelectItem value="installed">Installed</SelectItem>
                <SelectItem value="installed_pending_reboot">Pending Reboot</SelectItem>
                <SelectItem value="needed">Needed</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="not_applicable">Not Applicable</SelectItem>
                <SelectItem value="unknown">Unknown</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />
    </div>
  );
}
