"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, ArrowUpRight, Lock, LockOpen, RefreshCw, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatDuration,
  formatRelativeTime,
  getActivityEventLabel,
  getActivityStatusMeta,
  getClientStatusMeta,
  getComplianceLevelMeta,
  getConnectionStatusMeta,
  getSyncStatusMeta,
} from "@/lib/format";
import type {
  ActivityLogRecord,
  ClientSummary,
  ServerDetailData,
  SynchronizationHistoryRecord,
} from "@/types/wsus";

export function ServerDetailClient({ data }: { data: ServerDetailData }) {
  const router = useRouter();
  const [busyAction, setBusyAction] = React.useState<"test" | "sync" | null>(null);
  const { server, groups, clients, syncHistories, activityLogs } = data;

  const connMeta = getConnectionStatusMeta(server.connectionStatus);
  const syncMeta = getSyncStatusMeta(server.lastSyncStatus);
  const compMeta = getComplianceLevelMeta(server.complianceLevel);

  async function handleTest() {
    setBusyAction("test");
    try {
      const res = await fetch(`/api/servers/${server.id}/test`, { method: "POST" });
      const payload = (await res.json()) as { success?: boolean; message?: string };
      if (payload.success) toast.success(payload.message ?? "Connection succeeded");
      else toast.error(payload.message ?? "Connection failed");
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSync() {
    setBusyAction("sync");
    try {
      const res = await fetch(`/api/servers/${server.id}/sync`, { method: "POST" });
      if (!res.ok) {
        toast.error("Failed to start synchronization");
        return;
      }
      toast.success(`Synchronization completed on ${server.name}`);
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  const clientColumns: ColumnDef<ClientSummary>[] = [
    {
      accessorKey: "computerName",
      header: ({ column }) => <SortableHeader column={column} title="Computer" />,
      cell: ({ row }) => (
        <Link href={`/clients/${row.original.id}`} className="font-medium hover:underline">
          {row.original.computerName}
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
      header: ({ column }) => <SortableHeader column={column} title="Operating System" />,
    },
    {
      accessorKey: "groupName",
      header: "Group",
    },
    {
      accessorKey: "clientStatus",
      header: "Reporting",
      cell: ({ row }) => {
        const meta = getClientStatusMeta(row.original.clientStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "complianceRate",
      header: ({ column }) => <SortableHeader column={column} title="Compliance" />,
      cell: ({ row }) => (
        <span className="font-medium tabular-nums">
          {row.original.complianceRate.toFixed(1)}%
        </span>
      ),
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
          Details <ArrowUpRight className="size-3" />
        </Button>
      ),
    },
  ];

  const syncColumns: ColumnDef<SynchronizationHistoryRecord>[] = [
    {
      accessorKey: "startedAt",
      header: ({ column }) => <SortableHeader column={column} title="Started At" />,
      cell: ({ row }) => formatDateTime(row.original.startedAt),
    },
    {
      accessorKey: "status",
      header: "Status",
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
      header: "Duration",
      cell: ({ row }) => formatDuration(row.original.durationSeconds),
    },
    {
      accessorKey: "updatesReceived",
      header: "Received",
      cell: ({ row }) => <span className="tabular-nums">{row.original.updatesReceived}</span>,
    },
    {
      accessorKey: "newUpdates",
      header: "New",
      cell: ({ row }) => <span className="tabular-nums">{row.original.newUpdates}</span>,
    },
    {
      accessorKey: "errorMessage",
      header: "Notes / Error",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground line-clamp-1">
          {row.original.errorMessage ?? "Completed cleanly"}
        </span>
      ),
    },
  ];

  const logColumns: ColumnDef<ActivityLogRecord>[] = [
    {
      accessorKey: "timestamp",
      header: "Timestamp",
      cell: ({ row }) => formatDateTime(row.original.timestamp),
    },
    {
      accessorKey: "eventType",
      header: "Event",
      cell: ({ row }) => getActivityEventLabel(row.original.eventType),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const meta = getActivityStatusMeta(row.original.status);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "description",
      header: "Description",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={server.name}
        description={server.description || `${server.hostname} — ${server.location}`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/servers" />}
              nativeButton={false}
            >
              <ArrowLeft className="size-3.5" />
              Back to Servers
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busyAction !== null}
              onClick={handleTest}
            >
              <Wifi className="size-3.5" />
              {busyAction === "test" ? "Testing..." : "Test Connection"}
            </Button>
            <Button size="sm" disabled={busyAction !== null} onClick={handleSync}>
              <RefreshCw className={busyAction === "sync" ? "size-3.5 animate-spin" : "size-3.5"} />
              {busyAction === "sync" ? "Synchronizing..." : "Sync Now"}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="shadow-none lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Server Specification & Status</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Server ID</p>
              <p className="font-mono text-xs truncate" title={server.id}>
                {server.id}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Hostname / Port</p>
              <p className="font-mono text-xs flex items-center gap-1">
                {server.useSsl ? (
                  <Lock className="size-3 text-emerald-500" />
                ) : (
                  <LockOpen className="size-3 text-amber-500" />
                )}
                {server.hostname}:{server.port}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">IP Address</p>
              <p className="font-mono text-xs">{server.ipAddress}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Connection Status</p>
              <div className="pt-0.5">
                <StatusBadge label={connMeta.label} tone={connMeta.tone} />
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Last Sync Status</p>
              <div className="pt-0.5 flex items-center gap-2">
                <StatusBadge label={syncMeta.label} tone={syncMeta.tone} />
                <span className="text-xs text-muted-foreground">
                  {formatRelativeTime(server.lastSyncAt)}
                </span>
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">WSUS Version / Site</p>
              <p className="text-xs font-medium">
                v{server.serverVersion} · {server.location}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Compliance & Workload</CardTitle>
            <CardDescription className="text-xs">
              Calculated from {server.totalClients} managed endpoints
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-3xl font-semibold tabular-nums">
                {server.complianceRate.toFixed(1)}%
              </span>
              <StatusBadge label={compMeta.label} tone={compMeta.tone} />
            </div>
            <Progress value={server.complianceRate} className="h-2" />
            <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
              <div className="rounded-md border p-2">
                <p className="text-muted-foreground">Reporting</p>
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {server.reportingClients}/{server.totalClients}
                </p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-muted-foreground">Pending</p>
                <p className="font-semibold text-amber-600 dark:text-amber-400">
                  {server.pendingUpdates}
                </p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-muted-foreground">Failed</p>
                <p className="font-semibold text-rose-600 dark:text-rose-400">
                  {server.failedUpdates}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="clients" className="space-y-4">
        <TabsList>
          <TabsTrigger value="clients">Managed Clients ({clients.length})</TabsTrigger>
          <TabsTrigger value="groups">Computer Groups ({groups.length})</TabsTrigger>
          <TabsTrigger value="sync">Sync History ({syncHistories.length})</TabsTrigger>
          <TabsTrigger value="logs">Activity Logs ({activityLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="clients">
          <DataTable
            columns={clientColumns}
            data={clients}
            searchPlaceholder="Search client name, IP, or OS..."
          />
        </TabsContent>

        <TabsContent value="groups">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((grp) => (
              <Card key={grp.id} className="shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">{grp.name}</CardTitle>
                  <CardDescription className="text-xs">{grp.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{grp.clientCount} endpoints</span>
                    <span className="font-medium tabular-nums">
                      {grp.complianceRate.toFixed(1)}% compliant
                    </span>
                  </div>
                  <Progress value={grp.complianceRate} className="h-1.5" />
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="sync">
          <DataTable
            columns={syncColumns}
            data={syncHistories}
            searchPlaceholder="Search sync history..."
          />
        </TabsContent>

        <TabsContent value="logs">
          <DataTable
            columns={logColumns}
            data={activityLogs}
            searchPlaceholder="Search server logs..."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
