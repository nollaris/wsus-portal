"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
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

  async function handleTestConnection(srv: SiteServerHealthRow) {
    setBusyId(srv.id);
    try {
      const res = await fetch(`/api/servers/${srv.id}/test`, { method: "POST" });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (data.success) toast.success(data.message ?? `Connected to ${srv.name}`);
      else toast.error(data.message ?? `Connection failed for ${srv.name}`);
      router.refresh();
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
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleMonitoring(srv: SiteServerHealthRow, nextVal: boolean) {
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
      toast.success(`${srv.name} monitoring ${nextVal ? "enabled" : "disabled"}`);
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
        toast.error(`Failed to delete ${deletingServer.name}`);
        return;
      }
      toast.success(`Removed ${deletingServer.name}`);
      setDeletingServer(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<SiteServerHealthRow>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => <SortableHeader column={column} title="WSUS Server" />,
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
      header: "Endpoint",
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
      accessorKey: "connectionStatus",
      header: "Status",
      cell: ({ row }) => {
        const meta = getConnectionStatusMeta(row.original.connectionStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "lastSyncStatus",
      header: "Last Sync",
      cell: ({ row }) => {
        const meta = getSyncStatusMeta(row.original.lastSyncStatus);
        return (
          <div className="space-y-0.5">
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
              disabled={isBusy}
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
              title="Edit Data Source"
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={() => setDeletingServer(srv)}
              title="Remove Data Source"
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
            <CardTitle className="text-sm font-semibold">WSUS Data Sources</CardTitle>
            <CardDescription className="text-xs">
              Configure upstream and downstream WSUS servers feeding telemetry into the central
              monitoring platform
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
            Add WSUS Source
          </Button>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={servers}
            getRowId={(row) => row.id}
            hidePagination
            searchPlaceholder="Filter configured WSUS sources..."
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
            <AlertDialogTitle>Remove WSUS Source {deletingServer?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This disconnects {deletingServer?.name} ({deletingServer?.hostname}) and removes its
              ingested client and update telemetry from central monitoring.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={busyId === deletingServer?.id}
            >
              Remove Source
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
