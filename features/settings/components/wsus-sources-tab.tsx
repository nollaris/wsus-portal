"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  KeyRound,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerFormDialog } from "@/features/settings/components/server-form-dialog";
import {
  formatRelativeTime,
  getConnectionStatusMeta,
  getSyncStatusMeta,
} from "@/lib/formatters";
import type { SiteServerHealthRow } from "@/types/wsus";

export function WsusSourcesTab({ servers }: { servers: SiteServerHealthRow[] }) {
  const router = useRouter();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingServer, setEditingServer] = React.useState<SiteServerHealthRow | null>(null);
  const [deletingServer, setDeletingServer] = React.useState<SiteServerHealthRow | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");

  const filteredServers = React.useMemo(() => {
    if (statusFilter === "all") return servers;
    if (statusFilter === "enabled") return servers.filter((s) => s.monitoringEnabled);
    if (statusFilter === "disabled") return servers.filter((s) => !s.monitoringEnabled);
    return servers.filter((s) => s.connectionStatus === statusFilter);
  }, [servers, statusFilter]);

  async function handleTestConnection(srv: SiteServerHealthRow) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}/test`, { method: "POST" });
      const data = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? `Connection test failed for ${srv.name}`);
      } else if (data.success) {
        toast.success(data.message ?? `Connected to ${srv.name}`);
      } else {
        toast.error(data.message ?? `Connection failed for ${srv.name}`);
      }
      router.refresh();
    } catch {
      toast.error(`Unable to reach portal API for ${srv.name}`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleTriggerSync(srv: SiteServerHealthRow) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}/sync`, { method: "POST" });
      if (!res.ok) {
        toast.error(`Failed to trigger sync for ${srv.name}`);
        return;
      }
      toast.success(`Synchronization completed on ${srv.name}`);
      router.refresh();
    } catch {
      toast.error(`Sync request failed for ${srv.name}`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleMonitoring(srv: SiteServerHealthRow, nextVal: boolean) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}/toggle`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextVal }),
      });
      if (!res.ok) {
        toast.error(`Unable to update status for ${srv.name}`);
        return;
      }
      toast.success(`${srv.name} ${nextVal ? "enabled" : "disabled"}`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingServer) return;
    setBusyId(deletingServer.id);
    try {
      const res = await fetch(`/api/servers/${deletingServer.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(`Failed to deactivate ${deletingServer.name}`);
        return;
      }
      toast.success(`Deactivated ${deletingServer.name} (historical data preserved)`);
      setDeletingServer(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<SiteServerHealthRow>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => <SortableHeader column={column} title="Server Name" />,
      cell: ({ row }) => {
        const srv = row.original;
        return (
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-medium">
              <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                {srv.siteCode}
              </Badge>
              <Server className="size-3.5 text-muted-foreground" />
              <span>{srv.name}</span>
            </div>
            <p className="text-xs text-muted-foreground">{srv.location}</p>
          </div>
        );
      },
    },
    {
      accessorKey: "hostname",
      header: ({ column }) => <SortableHeader column={column} title="Hostname" />,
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
            <p className="font-mono text-[11px] text-muted-foreground">{srv.ipAddress}</p>
          </div>
        );
      },
    },
    {
      accessorKey: "apiBaseUrl",
      header: "API URL",
      cell: ({ row }) => {
        const srv = row.original;
        const displayUrl =
          srv.apiBaseUrl ??
          `${srv.useSsl ? "https" : "http"}://${srv.ipAddress || srv.hostname}:${srv.port}/wsusapi`;
        return (
          <span className="font-mono text-xs text-muted-foreground break-all max-w-56 block">
            {displayUrl}
          </span>
        );
      },
    },
    {
      id: "apiKeyConfigured",
      header: "API Key",
      cell: ({ row }) => {
        const configured = Boolean(row.original.apiKeyConfigured || row.original.apiKeyEnvRef);
        return (
          <Badge
            variant={configured ? "secondary" : "outline"}
            className={
              configured
                ? "text-[11px] gap-1 text-emerald-700 dark:text-emerald-400"
                : "text-[11px] gap-1 text-amber-600 dark:text-amber-400"
            }
          >
            <KeyRound className="size-3" />
            {row.original.apiKeyConfigured
              ? "Configured"
              : row.original.apiKeyEnvRef
                ? "Env Fallback"
                : "Not Configured"}
          </Badge>
        );
      },
    },
    {
      accessorKey: "connectionStatus",
      header: ({ column }) => <SortableHeader column={column} title="Status" />,
      cell: ({ row }) => {
        const srv = row.original;
        const meta = getConnectionStatusMeta(srv.connectionStatus);
        return (
          <div className="space-y-0.5 max-w-44">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {srv.lastError && (
              <p
                className="text-[11px] text-destructive truncate"
                title={srv.lastError}
              >
                {srv.lastError}
              </p>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "lastConnectedAt",
      header: ({ column }) => <SortableHeader column={column} title="Last Connected" />,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatRelativeTime(row.original.lastConnectedAt)}
        </span>
      ),
    },
    {
      accessorKey: "lastSyncAt",
      header: ({ column }) => <SortableHeader column={column} title="Last Sync" />,
      cell: ({ row }) => {
        const meta = getSyncStatusMeta(row.original.lastSyncStatus);
        return (
          <div className="space-y-0.5 whitespace-nowrap">
            <StatusBadge label={meta.label} tone={meta.tone} showDot={false} />
            <p className="text-[11px] text-muted-foreground">
              {formatRelativeTime(row.original.lastSyncAt)}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "monitoringEnabled",
      header: "Enabled",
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
      header: "",
      cell: ({ row }) => {
        const srv = row.original;
        const isBusy = busyId === srv.id;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => handleTestConnection(srv)}
              title="Test Connection"
            >
              <Wifi className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isBusy || !srv.monitoringEnabled}
              onClick={() => handleTriggerSync(srv)}
              title="Run Manual Sync"
            >
              <RefreshCw className={isBusy ? "size-3.5 animate-spin" : "size-3.5"} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => {
                setEditingServer(srv);
                setFormOpen(true);
              }}
              title="Edit Server"
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => setDeletingServer(srv)}
              title="Deactivate Server"
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <Card className="shadow-none">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div>
            <CardTitle className="text-sm font-semibold">WSUS Server Connections</CardTitle>
            <CardDescription className="text-xs">
              Manage WSUS server endpoints and API credentials. Configure, test, and monitor
              connections for all registered WSUS servers.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingServer(null);
              setFormOpen(true);
            }}
          >
            <Plus className="size-4" />
            Add WSUS Server
          </Button>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={filteredServers}
            getRowId={(row) => row.id}
            initialPageSize={10}
            searchPlaceholder="Search server name, hostname, IP, or API URL..."
            emptyTitle="No WSUS servers registered"
            emptyDescription="Add a WSUS server endpoint and API key to start central monitoring."
            toolbar={
              <Select
                value={statusFilter}
                onValueChange={(v) => v !== null && setStatusFilter(v)}
              >
                <SelectTrigger size="sm" className="w-40">
                  <SelectValue>
                    {statusFilter === "all"
                      ? "All Connections"
                      : statusFilter === "enabled"
                        ? "Enabled Only"
                        : statusFilter === "disabled"
                          ? "Disabled Only"
                          : getConnectionStatusMeta(
                              statusFilter as SiteServerHealthRow["connectionStatus"]
                            ).label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Connections</SelectItem>
                  <SelectItem value="enabled">Enabled Only</SelectItem>
                  <SelectItem value="disabled">Disabled Only</SelectItem>
                  <SelectItem value="connected">Connected</SelectItem>
                  <SelectItem value="auth_failed">Auth Failed</SelectItem>
                  <SelectItem value="timeout">Timeout</SelectItem>
                  <SelectItem value="server_unavailable">Server Unavailable</SelectItem>
                </SelectContent>
              </Select>
            }
          />
        </CardContent>
      </Card>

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
            <AlertDialogTitle>Deactivate WSUS Server {deletingServer?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This disables synchronization for {deletingServer?.name} ({deletingServer?.hostname})
              and removes it from active server lists while preserving all historical computers,
              updates, and compliance snapshots.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={busyId === deletingServer?.id}
            >
              Deactivate Server
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
