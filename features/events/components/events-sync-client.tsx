"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertCircle, Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { ExportMenu } from "@/components/shared/export-menu";
import { PageHeader } from "@/components/shared/page-header";
import { StatStrip } from "@/components/shared/stat-strip";
import { StatusBadge } from "@/components/shared/status-badge";
import { ACTIVITY_EVENT_TYPES } from "@/lib/constants";
import {
  formatDateTime,
  formatDuration,
  formatRelativeTime,
  getActivityEventLabel,
  getActivityStatusMeta,
  getConnectionStatusMeta,
  getSyncStatusMeta,
} from "@/lib/formatters";
import type { ActivityLogView, ActivitySyncOverviewData } from "@/features/events/types";
import type {
  ActivityEventType,
  ActivityStatus,
  FleetStatMetric,
  SynchronizationHistoryRecord,
} from "@/types/wsus";

type SyncRow = SynchronizationHistoryRecord & { serverName: string; siteCode: string };

export function EventsSyncClient({
  data,
  initialTab = "sync",
  initialServer = "all",
  initialStatus = "all",
}: {
  data: ActivitySyncOverviewData;
  initialTab?: "sync" | "events";
  initialServer?: string;
  initialStatus?: string;
}) {
  const [serverFilter, setServerFilter] = React.useState<string>(initialServer);
  const [syncStatusFilter, setSyncStatusFilter] = React.useState<string>(initialStatus);
  const [eventTypeFilter, setEventTypeFilter] = React.useState<string>("all");
  const [eventStatusFilter, setEventStatusFilter] = React.useState<string>("all");
  const [rangeFilter, setRangeFilter] = React.useState<string>("all");

  const [inspectSync, setInspectSync] = React.useState<SyncRow | null>(null);
  const [inspectLog, setInspectLog] = React.useState<ActivityLogView | null>(null);

  const filteredServerStatuses = React.useMemo(() => {
    if (serverFilter === "all") return data.serverStatuses;
    return data.serverStatuses.filter((s) => s.id === serverFilter);
  }, [data.serverStatuses, serverFilter]);

  const filteredSyncs = React.useMemo(() => {
    return data.syncHistories.filter((h) => {
      if (serverFilter !== "all" && h.serverId !== serverFilter) return false;
      if (syncStatusFilter !== "all" && h.status !== syncStatusFilter) return false;
      return true;
    });
  }, [data.syncHistories, serverFilter, syncStatusFilter]);

  const filteredLogs = React.useMemo(() => {
    const latestMs = data.activityLogs.reduce((max, l) => {
      const ms = Date.parse(l.timestamp);
      return ms > max ? ms : max;
    }, 0);

    return data.activityLogs.filter((log) => {
      if (serverFilter !== "all" && log.serverId !== serverFilter) return false;
      if (eventTypeFilter !== "all" && log.eventType !== eventTypeFilter) return false;
      if (eventStatusFilter !== "all" && log.status !== eventStatusFilter) return false;
      if (rangeFilter !== "all" && latestMs > 0) {
        const hours = rangeFilter === "24h" ? 24 : rangeFilter === "7d" ? 168 : 720;
        const cutoff = latestMs - hours * 3_600_000;
        if (Date.parse(log.timestamp) < cutoff) return false;
      }
      return true;
    });
  }, [data.activityLogs, serverFilter, eventTypeFilter, eventStatusFilter, rangeFilter]);

  const { summary } = data;

  const stats: FleetStatMetric[] = [
    {
      id: "connected-servers",
      label: "Connected Servers",
      value: `${summary.connectedServers} / ${summary.totalServers}`,
      subValue: `Last sync: ${formatRelativeTime(summary.lastSyncAt)}`,
      status: summary.connectedServers === summary.totalServers ? "success" : "warning",
    },
    {
      id: "failed-syncs",
      label: "Failed Synchronizations",
      value: String(summary.failedSyncs),
      subValue: "Last 14 days across all WSUS servers",
      status: summary.failedSyncs === 0 ? "success" : "danger",
    },
    {
      id: "sync-warnings",
      label: "Sync Warnings / Avg Time",
      value: `${summary.warningSyncs} warn`,
      subValue: `Avg duration: ${formatDuration(summary.avgSyncDurationSeconds)}`,
      status: summary.warningSyncs === 0 ? "success" : "warning",
    },
    {
      id: "error-events",
      label: "Error Events",
      value: String(summary.errorEvents),
      subValue: `${data.activityLogs.length} total monitoring events`,
      status: summary.errorEvents === 0 ? "success" : "danger",
    },
  ];

  const syncColumns: ColumnDef<SyncRow>[] = [
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="Site / Server" />,
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
            {row.original.siteCode}
          </Badge>
          <span className="text-xs font-medium">{row.original.serverName}</span>
        </div>
      ),
    },
    {
      accessorKey: "startedAt",
      header: ({ column }) => <SortableHeader column={column} title="Started At" />,
      cell: ({ row }) => (
        <div className="space-y-0.5 whitespace-nowrap">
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
      header: "Received / New",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs">
          {row.original.updatesReceived}{" "}
          <span className="text-sky-600 dark:text-sky-400">(+{row.original.newUpdates})</span>
        </span>
      ),
    },
    {
      id: "diagnostics",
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
          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertCircle className="size-3.5" />
            {item.errorCode ?? "Error"} — click row
          </span>
        );
      },
    },
  ];

  const logColumns: ColumnDef<ActivityLogView>[] = [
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
  ];

  const selectedServerName =
    serverFilter === "all"
      ? "All Sites / Servers"
      : data.servers.find((s) => s.id === serverFilter)?.name ?? "All Sites / Servers";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Events & Sync"
        description="Unified WSUS server connectivity, catalog synchronization history, and operational event logs."
        actions={<ExportMenu reportType="wsus-server-health" serverId={serverFilter} />}
      />

      <StatStrip items={stats} columns={4} />

      <Tabs defaultValue={initialTab} className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="sync">
              Sync &amp; Server Health ({filteredSyncs.length})
            </TabsTrigger>
            <TabsTrigger value="events">
              Monitoring Events ({filteredLogs.length})
            </TabsTrigger>
          </TabsList>

          <Select
            value={serverFilter}
            onValueChange={(v) => v !== null && setServerFilter(v)}
          >
            <SelectTrigger size="sm" className="w-44">
              <SelectValue>{selectedServerName}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sites / Servers</SelectItem>
              {data.servers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.siteCode} · {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <TabsContent value="sync" className="space-y-4">
          {/* Compact Read-Only WSUS Server Sync Status */}
          <Card className="shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Current WSUS Synchronization Posture
              </CardTitle>
              <CardDescription className="text-xs">
                Manage or trigger manual WSUS source syncs under Settings → WSUS Data Sources
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="px-3 text-xs">Site</TableHead>
                      <TableHead className="px-3 text-xs">Server</TableHead>
                      <TableHead className="px-3 text-xs">Connection</TableHead>
                      <TableHead className="px-3 text-xs">Last Sync</TableHead>
                      <TableHead className="px-3 text-xs text-right">Duration</TableHead>
                      <TableHead className="px-3 text-xs text-right">New Updates</TableHead>
                      <TableHead className="px-3 text-xs">Next Scheduled</TableHead>
                      <TableHead className="px-3 text-xs">Latest Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredServerStatuses.map((srv) => {
                      const connMeta = getConnectionStatusMeta(srv.connectionStatus);
                      const syncMeta = getSyncStatusMeta(srv.lastSyncStatus);
                      return (
                        <TableRow key={srv.id}>
                          <TableCell className="px-3 py-2">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {srv.siteCode}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <Server className="size-3.5 text-muted-foreground" />
                              {srv.name}
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            <StatusBadge label={connMeta.label} tone={connMeta.tone} />
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                label={syncMeta.label}
                                tone={syncMeta.tone}
                                showDot={false}
                              />
                              <span className="text-[11px] text-muted-foreground">
                                {formatRelativeTime(srv.lastSyncAt)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right tabular-nums text-xs">
                            {formatDuration(srv.lastDurationSeconds)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right tabular-nums text-xs text-sky-600 dark:text-sky-400">
                            +{srv.lastNewUpdates}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs text-muted-foreground">
                            {formatRelativeTime(srv.nextScheduledSyncAt)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs text-muted-foreground max-w-xs truncate">
                            {srv.lastSyncError ?? "Healthy catalog sync"}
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
            columns={syncColumns}
            data={filteredSyncs}
            getRowId={(row) => row.id}
            initialPageSize={20}
            searchPlaceholder="Search sync history or error message..."
            onRowClick={(row) => {
              if (row.errorMessage) setInspectSync(row);
            }}
            toolbar={
              <Select
                value={syncStatusFilter}
                onValueChange={(v) => v !== null && setSyncStatusFilter(v)}
              >
                <SelectTrigger size="sm" className="w-36">
                  <SelectValue>
                    {syncStatusFilter === "all"
                      ? "All Sync States"
                      : getSyncStatusMeta(syncStatusFilter as SyncRow["status"]).label}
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
        </TabsContent>

        <TabsContent value="events">
          <DataTable
            columns={logColumns}
            data={filteredLogs}
            getRowId={(row) => row.id}
            initialPageSize={20}
            searchPlaceholder="Search event description, host, or server..."
            onRowClick={(row) => setInspectLog(row)}
            toolbar={
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={eventTypeFilter}
                  onValueChange={(v) => v !== null && setEventTypeFilter(v)}
                >
                  <SelectTrigger size="sm" className="w-48">
                    <SelectValue>
                      {eventTypeFilter === "all"
                        ? "All Event Types"
                        : getActivityEventLabel(eventTypeFilter as ActivityEventType)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Event Types</SelectItem>
                    {ACTIVITY_EVENT_TYPES.map((ev) => (
                      <SelectItem key={ev} value={ev}>
                        {getActivityEventLabel(ev)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={eventStatusFilter}
                  onValueChange={(v) => v !== null && setEventStatusFilter(v)}
                >
                  <SelectTrigger size="sm" className="w-32">
                    <SelectValue>
                      {eventStatusFilter === "all"
                        ? "All Statuses"
                        : getActivityStatusMeta(eventStatusFilter as ActivityStatus).label}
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

                <Select
                  value={rangeFilter}
                  onValueChange={(v) => v !== null && setRangeFilter(v)}
                >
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
        </TabsContent>
      </Tabs>

      {/* Sync Error Dialog */}
      <Dialog
        open={Boolean(inspectSync)}
        onOpenChange={(open) => {
          if (!open) setInspectSync(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Synchronization Diagnostics</DialogTitle>
            <DialogDescription>
              {inspectSync?.serverName} · {formatDateTime(inspectSync?.startedAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-md border bg-muted/40 p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Error Code</p>
              <p className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                {inspectSync?.errorCode ?? "N/A"}
              </p>
            </div>
            <div className="rounded-md border bg-muted/40 p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Diagnostic Output</p>
              <p className="text-xs leading-relaxed">{inspectSync?.errorMessage}</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Activity Event Details Dialog */}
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
