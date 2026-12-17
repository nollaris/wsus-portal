"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  formatRelativeTime,
  getActivityEventLabel,
  getActivityStatusMeta,
} from "@/lib/format";
import type { ActivityEventType, ActivityLogView, ActivityStatus } from "@/types/wsus";

const EVENT_TYPES: ActivityEventType[] = [
  "server_connected",
  "server_disconnected",
  "sync_started",
  "sync_completed",
  "sync_failed",
  "client_status_changed",
  "update_installation_failed",
  "configuration_changed",
];

export function ActivityLogsClient({
  logs,
  servers,
  scopeLabel,
}: {
  logs: ActivityLogView[];
  servers: Array<{ id: string; name: string }>;
  scopeLabel: string;
}) {
  const [eventFilter, setEventFilter] = React.useState<string>("all");
  const [serverFilter, setServerFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [rangeFilter, setRangeFilter] = React.useState<string>("all");
  const [inspectLog, setInspectLog] = React.useState<ActivityLogView | null>(null);

  const filtered = React.useMemo(() => {
    const latestMs = logs.reduce((max, l) => {
      const ms = Date.parse(l.timestamp);
      return ms > max ? ms : max;
    }, 0);

    return logs.filter((log) => {
      if (eventFilter !== "all" && log.eventType !== eventFilter) return false;
      if (serverFilter !== "all" && log.serverId !== serverFilter) return false;
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (rangeFilter !== "all" && latestMs > 0) {
        const hours = rangeFilter === "24h" ? 24 : rangeFilter === "7d" ? 168 : 720;
        const cutoff = latestMs - hours * 3_600_000;
        if (Date.parse(log.timestamp) < cutoff) return false;
      }
      return true;
    });
  }, [logs, eventFilter, serverFilter, statusFilter, rangeFilter]);

  const errorCount = filtered.filter((l) => l.status === "error").length;
  const warningCount = filtered.filter((l) => l.status === "warning").length;
  const syncEventCount = filtered.filter((l) => l.eventType.startsWith("sync_")).length;

  const columns: ColumnDef<ActivityLogView>[] = [
    {
      accessorKey: "timestamp",
      header: ({ column }) => <SortableHeader column={column} title="Timestamp" />,
      cell: ({ row }) => (
        <div className="space-y-0.5 whitespace-nowrap">
          <p className="text-xs font-medium">{formatDateTime(row.original.timestamp)}</p>
          <p className="text-[11px] text-muted-foreground">
            {formatRelativeTime(row.original.timestamp)}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "eventType",
      header: ({ column }) => <SortableHeader column={column} title="Event Type" />,
      cell: ({ row }) => (
        <span className="text-xs font-medium whitespace-nowrap">
          {getActivityEventLabel(row.original.eventType)}
        </span>
      ),
    },
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="Server" />,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.serverName ?? "Global System"}
        </span>
      ),
    },
    {
      accessorKey: "computerName",
      header: "Computer",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.computerName ?? "—"}</span>
      ),
    },
    {
      accessorKey: "description",
      header: "Description",
      cell: ({ row }) => (
        <p className="text-xs max-w-md line-clamp-2">{row.original.description}</p>
      ),
    },
    {
      accessorKey: "status",
      header: ({ column }) => <SortableHeader column={column} title="Status" />,
      cell: ({ row }) => {
        const meta = getActivityStatusMeta(row.original.status);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      id: "details",
      header: "",
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setInspectLog(row.original)}
          className="text-xs"
        >
          <Eye className="size-3.5" />
          Details
        </Button>
      ),
    },
  ];

  const selectedServerName =
    serverFilter === "all"
      ? "All Servers"
      : servers.find((s) => s.id === serverFilter)?.name ?? "All Servers";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Logs"
        description="Immutable audit trail of WSUS connectivity, synchronization cycles, client transitions, and policy changes."
        scopeLabel={scopeLabel}
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Filtered Events</p>
            <p className="text-2xl font-semibold tabular-nums">{filtered.length}</p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Error Events</p>
            <p className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {errorCount}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Warning Events</p>
            <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {warningCount}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sync Operations</p>
            <p className="text-2xl font-semibold tabular-nums text-sky-600 dark:text-sky-400">
              {syncEventCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        initialPageSize={20}
        searchPlaceholder="Search description, computer, or server..."
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={eventFilter} onValueChange={(v) => v !== null && setEventFilter(v)}>
              <SelectTrigger size="sm" className="w-48">
                <SelectValue>
                  {eventFilter === "all"
                    ? "All Event Types"
                    : getActivityEventLabel(eventFilter as ActivityEventType)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Event Types</SelectItem>
                {EVENT_TYPES.map((ev) => (
                  <SelectItem key={ev} value={ev}>
                    {getActivityEventLabel(ev)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {servers.length > 1 && (
              <Select
                value={serverFilter}
                onValueChange={(v) => v !== null && setServerFilter(v)}
              >
                <SelectTrigger size="sm" className="w-36">
                  <SelectValue>{selectedServerName}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Servers</SelectItem>
                  {servers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={statusFilter} onValueChange={(v) => v !== null && setStatusFilter(v)}>
              <SelectTrigger size="sm" className="w-32">
                <SelectValue>
                  {statusFilter === "all"
                    ? "All Statuses"
                    : getActivityStatusMeta(statusFilter as ActivityStatus).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="info">Info</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="error">Error</SelectItem>
              </SelectContent>
            </Select>

            <Select value={rangeFilter} onValueChange={(v) => v !== null && setRangeFilter(v)}>
              <SelectTrigger size="sm" className="w-32">
                <SelectValue>
                  {rangeFilter === "all"
                    ? "All Time"
                    : rangeFilter === "24h"
                      ? "Last 24h"
                      : rangeFilter === "7d"
                        ? "Last 7 Days"
                        : "Last 30 Days"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Time</SelectItem>
                <SelectItem value="24h">Last 24h</SelectItem>
                <SelectItem value="7d">Last 7 Days</SelectItem>
                <SelectItem value="30d">Last 30 Days</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      <Dialog
        open={Boolean(inspectLog)}
        onOpenChange={(open) => {
          if (!open) setInspectLog(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {inspectLog ? getActivityEventLabel(inspectLog.eventType) : "Event Details"}
            </DialogTitle>
            <DialogDescription>
              {formatDateTime(inspectLog?.timestamp)} ·{" "}
              {inspectLog?.serverName ?? "Global System"}
            </DialogDescription>
          </DialogHeader>
          {inspectLog && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-md border p-3">
                <span className="text-xs text-muted-foreground">Status</span>
                <StatusBadge
                  label={getActivityStatusMeta(inspectLog.status).label}
                  tone={getActivityStatusMeta(inspectLog.status).tone}
                />
              </div>
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Summary</p>
                <p className="text-xs font-medium">{inspectLog.description}</p>
              </div>
              <div className="rounded-md border bg-muted/40 p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Technical Details</p>
                <p className="font-mono text-xs leading-relaxed">
                  {inspectLog.details ?? "No additional diagnostic payload recorded."}
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
