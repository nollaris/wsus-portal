"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Activity,
  ArrowUpRight,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatRelativeTime,
  getConnectionStatusMeta,
  getSyncStatusMeta,
} from "@/lib/format";
import type { ServerHealthSummary } from "@/types/wsus";
import { ServerFormDialog } from "./server-form-dialog";

export function ServersClient({ servers }: { servers: ServerHealthSummary[] }) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [sslFilter, setSslFilter] = React.useState<string>("all");
  const [monitoringFilter, setMonitoringFilter] = React.useState<string>("all");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingServer, setEditingServer] = React.useState<ServerHealthSummary | null>(null);
  const [deletingServer, setDeletingServer] = React.useState<ServerHealthSummary | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filteredServers = React.useMemo(() => {
    return servers.filter((srv) => {
      if (statusFilter !== "all" && srv.connectionStatus !== statusFilter) return false;
      if (sslFilter === "ssl" && !srv.useSsl) return false;
      if (sslFilter === "plain" && srv.useSsl) return false;
      if (monitoringFilter === "enabled" && !srv.monitoringEnabled) return false;
      if (monitoringFilter === "disabled" && srv.monitoringEnabled) return false;
      return true;
    });
  }, [servers, statusFilter, sslFilter, monitoringFilter]);

  async function handleTestConnection(srv: ServerHealthSummary) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}/test`, { method: "POST" });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (data.success) {
        toast.success(data.message ?? `Connected to ${srv.name}`);
      } else {
        toast.error(data.message ?? `Connection test failed for ${srv.name}`);
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleTriggerSync(srv: ServerHealthSummary) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}/sync`, { method: "POST" });
      if (!res.ok) {
        toast.error(`Failed to trigger sync for ${srv.name}`);
        return;
      }
      toast.success(`Catalog synchronization completed on ${srv.name}`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleMonitoring(srv: ServerHealthSummary, nextVal: boolean) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monitoringEnabled: nextVal }),
      });
      if (!res.ok) {
        toast.error(`Unable to update monitoring state for ${srv.name}`);
        return;
      }
      toast.success(
        `${srv.name} monitoring ${nextVal ? "enabled" : "disabled"}`
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingServer) return;
    setBusyId(deletingServer.id);
    try {
      const res = await fetch(`/api/servers/${deletingServer.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error(`Failed to delete ${deletingServer.name}`);
        return;
      }
      toast.success(`Removed ${deletingServer.name} from monitoring`);
      setDeletingServer(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<ServerHealthSummary>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => <SortableHeader column={column} title="Server" />,
      cell: ({ row }) => {
        const srv = row.original;
        return (
          <div className="space-y-0.5">
            <Link
              href={`/servers/${srv.id}`}
              className="font-medium text-foreground hover:underline inline-flex items-center gap-1.5"
            >
              <Server className="size-3.5 text-muted-foreground" />
              {srv.name}
            </Link>
            <p className="text-xs text-muted-foreground">{srv.location}</p>
          </div>
        );
      },
    },
    {
      accessorKey: "hostname",
      header: ({ column }) => <SortableHeader column={column} title="Endpoint" />,
      cell: ({ row }) => {
        const srv = row.original;
        return (
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-mono text-xs">
              {srv.useSsl ? (
                <Lock className="size-3 text-emerald-500" />
              ) : (
                <LockOpen className="size-3 text-amber-500" />
              )}
              <span>
                {srv.hostname}:{srv.port}
              </span>
            </div>
            <p className="font-mono text-[11px] text-muted-foreground">
              {srv.ipAddress} · v{srv.serverVersion}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "connectionStatus",
      header: ({ column }) => <SortableHeader column={column} title="Connection" />,
      cell: ({ row }) => {
        const srv = row.original;
        const meta = getConnectionStatusMeta(srv.connectionStatus);
        return (
          <div className="space-y-0.5">
            <StatusBadge label={meta.label} tone={meta.tone} />
            <p className="text-[11px] text-muted-foreground">
              {formatRelativeTime(srv.lastConnectedAt)}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "lastSyncStatus",
      header: ({ column }) => <SortableHeader column={column} title="Last Sync" />,
      cell: ({ row }) => {
        const srv = row.original;
        const meta = getSyncStatusMeta(srv.lastSyncStatus);
        return (
          <div className="space-y-0.5" title={formatDateTime(srv.lastSyncAt)}>
            <StatusBadge label={meta.label} tone={meta.tone} showDot={false} />
            <p className="text-[11px] text-muted-foreground">
              {formatRelativeTime(srv.lastSyncAt)}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "totalClients",
      header: ({ column }) => <SortableHeader column={column} title="Clients" />,
      cell: ({ row }) => {
        const srv = row.original;
        return (
          <div className="tabular-nums text-xs">
            <span className="font-semibold text-sm">{srv.totalClients}</span>
            <p className="text-muted-foreground">{srv.reportingClients} reporting</p>
          </div>
        );
      },
    },
    {
      accessorKey: "complianceRate",
      header: ({ column }) => <SortableHeader column={column} title="Compliance" />,
      cell: ({ row }) => {
        const srv = row.original;
        return (
          <div className="w-28 space-y-1">
            <span className="text-xs font-medium tabular-nums">
              {srv.complianceRate.toFixed(1)}%
            </span>
            <Progress value={srv.complianceRate} className="h-1.5" />
          </div>
        );
      },
    },
    {
      accessorKey: "monitoringEnabled",
      header: "Monitoring",
      cell: ({ row }) => {
        const srv = row.original;
        return (
          <Switch
            checked={srv.monitoringEnabled}
            disabled={busyId === srv.id}
            onCheckedChange={(checked) => handleToggleMonitoring(srv, checked)}
            aria-label={`Toggle monitoring for ${srv.name}`}
          />
        );
      },
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => {
        const srv = row.original;
        const isBusy = busyId === srv.id;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => handleTestConnection(srv)}
              title="Test Connection"
              aria-label={`Test connection to ${srv.name}`}
            >
              <Wifi className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => handleTriggerSync(srv)}
              title="Synchronize Now"
              aria-label={`Synchronize ${srv.name}`}
            >
              <RefreshCw className={isBusy ? "size-3.5 animate-spin" : "size-3.5"} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => {
                setEditingServer(srv);
                setFormOpen(true);
              }}
              title="Edit Server"
              aria-label={`Edit ${srv.name}`}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => setDeletingServer(srv)}
              title="Delete Server"
              aria-label={`Delete ${srv.name}`}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href={`/servers/${srv.id}`} />}
              nativeButton={false}
            >
              View
              <ArrowUpRight className="size-3" />
            </Button>
          </div>
        );
      },
    },
  ];

  const connectedCount = servers.filter((s) => s.connectionStatus === "connected").length;
  const degradedCount = servers.filter(
    (s) => s.connectionStatus === "degraded" || s.connectionStatus === "disconnected"
  ).length;
  const sslCount = servers.filter((s) => s.useSsl).length;
  const totalClients = servers.reduce((a, s) => a + s.totalClients, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="WSUS Server Management"
        description="Configure, test, and monitor multi-site Windows Server Update Services infrastructure."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditingServer(null);
              setFormOpen(true);
            }}
          >
            <Plus className="size-4" />
            Add WSUS Server
          </Button>
        }
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Registered Servers</p>
              <p className="text-2xl font-semibold tabular-nums">{servers.length}</p>
            </div>
            <Server className="size-5 text-muted-foreground" />
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Healthy Connections</p>
              <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {connectedCount}
              </p>
            </div>
            <Activity className="size-5 text-emerald-500" />
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Degraded / Offline</p>
              <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {degradedCount}
              </p>
            </div>
            <Wifi className="size-5 text-amber-500" />
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">SSL Secured / Clients</p>
              <p className="text-2xl font-semibold tabular-nums">
                {sslCount}/{servers.length}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  ({totalClients})
                </span>
              </p>
            </div>
            <Lock className="size-5 text-sky-500" />
          </CardContent>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filteredServers}
        searchPlaceholder="Search server name, hostname, IP, or site..."
        toolbar={
          <>
            <Select
              value={statusFilter}
              onValueChange={(v) => v !== null && setStatusFilter(v)}
            >
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>
                  {statusFilter === "all" ? "All Statuses" : getConnectionStatusMeta(statusFilter as ServerHealthSummary["connectionStatus"]).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="connected">Connected</SelectItem>
                <SelectItem value="degraded">Degraded</SelectItem>
                <SelectItem value="disconnected">Disconnected</SelectItem>
                <SelectItem value="unknown">Unknown</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sslFilter} onValueChange={(v) => v !== null && setSslFilter(v)}>
              <SelectTrigger size="sm" className="w-32">
                <SelectValue>
                  {sslFilter === "all"
                    ? "All Protocols"
                    : sslFilter === "ssl"
                      ? "SSL / TLS"
                      : "HTTP Only"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Protocols</SelectItem>
                <SelectItem value="ssl">SSL / TLS</SelectItem>
                <SelectItem value="plain">HTTP Only</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={monitoringFilter}
              onValueChange={(v) => v !== null && setMonitoringFilter(v)}
            >
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>
                  {monitoringFilter === "all"
                    ? "All Monitoring"
                    : monitoringFilter === "enabled"
                      ? "Enabled"
                      : "Disabled"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Monitoring</SelectItem>
                <SelectItem value="enabled">Enabled</SelectItem>
                <SelectItem value="disabled">Disabled</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      <ServerFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingServer={editingServer}
        onSaved={() => router.refresh()}
      />

      <AlertDialog
        open={Boolean(deletingServer)}
        onOpenChange={(open) => {
          if (!open) setDeletingServer(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete WSUS Server {deletingServer?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes {deletingServer?.name} ({deletingServer?.hostname}) and all associated
              client, update, and synchronization telemetry from the monitoring inventory.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={busyId === deletingServer?.id}
            >
              Delete Server
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
