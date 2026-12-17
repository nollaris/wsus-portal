"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertCircle, CheckCircle2, Clock, RefreshCw, Server } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  formatDuration,
  formatRelativeTime,
  getSyncStatusMeta,
} from "@/lib/format";
import type { SynchronizationHistoryRecord, SynchronizationOverviewData } from "@/types/wsus";

type SyncRow = SynchronizationHistoryRecord & { serverName: string };

export function SynchronizationClient({
  data,
  scopeLabel,
}: {
  data: SynchronizationOverviewData;
  scopeLabel: string;
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [busyServerId, setBusyServerId] = React.useState<string | null>(null);
  const [inspectRow, setInspectRow] = React.useState<SyncRow | null>(null);

  const filteredHistories = React.useMemo(() => {
    if (statusFilter === "all") return data.histories;
    return data.histories.filter((h) => h.status === statusFilter);
  }, [data.histories, statusFilter]);

  async function handleTriggerSync(serverId: string, serverName: string) {
    setBusyServerId(serverId);
    try {
      const res = await fetch(`/api/servers/${serverId}/sync`, { method: "POST" });
      if (!res.ok) {
        toast.error(`Synchronization failed on ${serverName}`);
        return;
      }
      toast.success(`Catalog synchronization succeeded on ${serverName}`);
      router.refresh();
    } finally {
      setBusyServerId(null);
    }
  }

  const columns: ColumnDef<SyncRow>[] = [
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="WSUS Server" />,
      cell: ({ row }) => (
        <Link
          href={`/servers/${row.original.serverId}`}
          className="font-medium hover:underline inline-flex items-center gap-1.5"
        >
          <Server className="size-3.5 text-muted-foreground" />
          {row.original.serverName}
        </Link>
      ),
    },
    {
      accessorKey: "startedAt",
      header: ({ column }) => <SortableHeader column={column} title="Started At" />,
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <p className="text-xs font-medium">{formatDateTime(row.original.startedAt)}</p>
          <p className="text-[11px] text-muted-foreground">
            {formatRelativeTime(row.original.startedAt)}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: ({ column }) => <SortableHeader column={column} title="Status" />,
      cell: ({ row }) => {
        const meta = getSyncStatusMeta(row.original.status);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "triggerType",
      header: "Trigger",
      cell: ({ row }) => <span className="capitalize text-xs">{row.original.triggerType}</span>,
    },
    {
      accessorKey: "durationSeconds",
      header: ({ column }) => <SortableHeader column={column} title="Duration" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs">
          {formatDuration(row.original.durationSeconds)}
        </span>
      ),
    },
    {
      accessorKey: "updatesReceived",
      header: ({ column }) => <SortableHeader column={column} title="Received" />,
      cell: ({ row }) => <span className="tabular-nums">{row.original.updatesReceived}</span>,
    },
    {
      accessorKey: "newUpdates",
      header: ({ column }) => <SortableHeader column={column} title="New" />,
      cell: ({ row }) => (
        <span className="tabular-nums font-medium text-sky-600 dark:text-sky-400">
          +{row.original.newUpdates}
        </span>
      ),
    },
    {
      id: "details",
      header: "Diagnostics",
      cell: ({ row }) => {
        const item = row.original;
        if (!item.errorMessage) {
          return (
            <span className="text-xs text-muted-foreground">
              {item.revisedUpdates} revised, {item.expiredUpdates} expired
            </span>
          );
        }
        return (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setInspectRow(item)}
            className="text-rose-600 dark:text-rose-400 px-1.5"
          >
            <AlertCircle className="size-3" />
            View Error ({item.errorCode})
          </Button>
        );
      },
    },
  ];

  const { summary } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Synchronization Monitoring"
        description="Track upstream catalog synchronization schedules, durations, new packages, and sync failures."
        scopeLabel={scopeLabel}
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Last Synchronization</p>
            <p className="text-base font-semibold mt-0.5">
              {formatRelativeTime(summary.lastSyncAt)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {formatDateTime(summary.lastSyncAt)}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Successful / Warning</p>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {summary.succeededCount}
              <span className="text-sm font-normal text-amber-600 dark:text-amber-400 ml-1.5">
                ({summary.warningCount} warn)
              </span>
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Failed Synchronizations</p>
            <p className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {summary.failedCount}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Avg Duration / New</p>
            <p className="text-2xl font-semibold tabular-nums">
              {formatDuration(summary.avgDurationSeconds)}{" "}
              <span className="text-sm font-normal text-sky-600 dark:text-sky-400">
                (+{summary.totalNewUpdates})
              </span>
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Next Scheduled Sync</p>
            <p className="text-base font-semibold mt-0.5">
              {formatRelativeTime(summary.nextScheduledSyncAt)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {formatDateTime(summary.nextScheduledSyncAt)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Per-server sync cards */}
      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {data.servers.map((srv) => {
          const meta = getSyncStatusMeta(srv.lastSyncStatus);
          const isBusy = busyServerId === srv.id;
          return (
            <Card key={srv.id} className="shadow-none">
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Server className="size-3.5 text-muted-foreground" />
                    <Link href={`/servers/${srv.id}`} className="hover:underline">
                      {srv.name}
                    </Link>
                  </CardTitle>
                  <CardDescription className="text-xs">{srv.location}</CardDescription>
                </div>
                <StatusBadge label={meta.label} tone={meta.tone} />
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2 rounded-md border bg-muted/30 p-2.5">
                  <div>
                    <p className="text-muted-foreground">Duration</p>
                    <p className="font-medium tabular-nums">
                      {formatDuration(srv.lastDurationSeconds)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Received</p>
                    <p className="font-medium tabular-nums">{srv.lastUpdatesReceived}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">New</p>
                    <p className="font-medium tabular-nums">+{srv.lastNewUpdates}</p>
                  </div>
                </div>

                {srv.lastErrorMessage && (
                  <p className="rounded border border-rose-500/25 bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                    {srv.lastErrorMessage}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Clock className="size-3" />
                    Next: {formatRelativeTime(srv.nextScheduledSyncAt)}
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => handleTriggerSync(srv.id, srv.name)}
                  >
                    <RefreshCw className={isBusy ? "size-3 animate-spin" : "size-3"} />
                    {isBusy ? "Syncing..." : "Sync Now"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Timeline */}
      <Card className="shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Recent Synchronization Timeline</CardTitle>
          <CardDescription className="text-xs">
            Chronological catalog sync runs across the selected WSUS scope
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.histories.slice(0, 6).map((item) => {
            const meta = getSyncStatusMeta(item.status);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1 border-l-2 pl-3 sm:flex-row sm:items-center sm:justify-between border-border"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {item.status === "succeeded" ? (
                      <CheckCircle2 className="size-3.5 text-emerald-500" />
                    ) : (
                      <AlertCircle
                        className={
                          item.status === "failed"
                            ? "size-3.5 text-rose-500"
                            : "size-3.5 text-amber-500"
                        }
                      />
                    )}
                    <span className="text-xs font-semibold">{item.serverName}</span>
                    <StatusBadge label={meta.label} tone={meta.tone} showDot={false} />
                    <span className="text-xs text-muted-foreground capitalize">
                      ({item.triggerType})
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.errorMessage ??
                      `Received ${item.updatesReceived} updates (${item.newUpdates} new) in ${formatDuration(item.durationSeconds)}`}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatDateTime(item.startedAt)}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={filteredHistories}
        initialPageSize={20}
        searchPlaceholder="Search server name or error message..."
        toolbar={
          <Select value={statusFilter} onValueChange={(v) => v !== null && setStatusFilter(v)}>
            <SelectTrigger size="sm" className="w-36">
              <SelectValue>
                {statusFilter === "all"
                  ? "All Sync States"
                  : getSyncStatusMeta(statusFilter as SyncRow["status"]).label}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sync States</SelectItem>
              <SelectItem value="succeeded">Succeeded</SelectItem>
              <SelectItem value="warning">Warning</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <Dialog
        open={Boolean(inspectRow)}
        onOpenChange={(open) => {
          if (!open) setInspectRow(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Synchronization Error Details</DialogTitle>
            <DialogDescription>
              {inspectRow?.serverName} · {formatDateTime(inspectRow?.startedAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-md border bg-muted/40 p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Error Code</p>
              <p className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                {inspectRow?.errorCode ?? "N/A"}
              </p>
            </div>
            <div className="rounded-md border bg-muted/40 p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Diagnostic Output</p>
              <p className="text-xs leading-relaxed">{inspectRow?.errorMessage}</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
