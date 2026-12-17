"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, ArrowUpRight, Check, XCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatShortDate,
  getApprovalStatusMeta,
  getClientStatusMeta,
  getInstallationStatusMeta,
} from "@/lib/format";
import type { ApprovalStatus, UpdateDetailData, UpdateTargetClient } from "@/types/wsus";

const statsChartConfig = {
  count: { label: "Endpoints", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function UpdateDetailClient({ data }: { data: UpdateDetailData }) {
  const router = useRouter();
  const { update, targets } = data;
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [busy, setBusy] = React.useState(false);

  const approvalMeta = getApprovalStatusMeta(update.approvalStatus);

  const filteredTargets = React.useMemo(() => {
    if (statusFilter === "all") return targets;
    return targets.filter((t) => t.installationStatus === statusFilter);
  }, [targets, statusFilter]);

  async function handleApproval(nextStatus: ApprovalStatus) {
    setBusy(true);
    try {
      const res = await fetch(`/api/updates/${update.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalStatus: nextStatus }),
      });
      if (!res.ok) {
        toast.error("Failed to update approval policy");
        return;
      }
      toast.success(`${update.kbNumber} marked as ${nextStatus.replace("_", " ")}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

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
        <Link
          href={`/clients/${row.original.computerId}`}
          className="font-medium hover:underline inline-flex items-center gap-1"
        >
          {row.original.computerName}
          <ArrowUpRight className="size-3" />
        </Link>
      ),
    },
    {
      accessorKey: "ipAddress",
      header: "IP Address",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.ipAddress}</span>,
    },
    {
      accessorKey: "operatingSystem",
      header: "Operating System",
    },
    {
      accessorKey: "groupName",
      header: "Group",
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${update.kbNumber} — ${update.title}`}
        description={update.description}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/updates" />}
              nativeButton={false}
            >
              <ArrowLeft className="size-3.5" />
              Back to Updates
            </Button>
            {update.approvalStatus !== "approved" && (
              <Button size="sm" disabled={busy} onClick={() => handleApproval("approved")}>
                <Check className="size-3.5" />
                Approve Update
              </Button>
            )}
            {update.approvalStatus !== "declined" && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => handleApproval("declined")}
              >
                <XCircle className="size-3.5" />
                Decline
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="shadow-none lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Package Metadata</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">KB Article</p>
              <p className="font-mono font-semibold">{update.kbNumber}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">WSUS Server</p>
              <Link href={`/servers/${update.serverId}`} className="font-medium hover:underline">
                {update.serverName}
              </Link>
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
              <p className="text-xs text-muted-foreground">Approval / Superseded</p>
              <div className="flex items-center gap-2 pt-0.5">
                <StatusBadge label={approvalMeta.label} tone={approvalMeta.tone} />
                {update.isSuperseded && <Badge variant="secondary">Superseded</Badge>}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Installation Statistics</CardTitle>
            <CardDescription className="text-xs">
              {update.complianceRate.toFixed(1)}% deployed across {update.requiredCount} required
              targets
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

      <DataTable
        columns={columns}
        data={filteredTargets}
        searchPlaceholder="Search targeted computer name, IP, or OS..."
        toolbar={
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
            </SelectContent>
          </Select>
        }
      />
    </div>
  );
}
