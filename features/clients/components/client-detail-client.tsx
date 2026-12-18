"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, ArrowUpRight, RotateCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatShortDate,
  getApprovalStatusMeta,
  getClientStatusMeta,
  getComplianceLevelMeta,
  getInstallationStatusMeta,
} from "@/lib/formatters";
import type { ClientDetailData, ClientUpdateDetail } from "@/types/wsus";

export function ClientDetailClient({ data }: { data: ClientDetailData }) {
  const { client, updates } = data;
  const statusMeta = getClientStatusMeta(client.clientStatus);
  const compMeta = getComplianceLevelMeta(client.complianceLevel);

  const installedUpdates = updates.filter(
    (u) =>
      u.installationStatus === "installed" ||
      u.installationStatus === "installed_pending_reboot"
  );
  const missingUpdates = updates.filter(
    (u) => u.installationStatus === "needed" || u.installationStatus === "pending"
  );
  const failedUpdates = updates.filter((u) => u.installationStatus === "failed");

  const updateColumns: ColumnDef<ClientUpdateDetail>[] = [
    {
      accessorKey: "kbNumber",
      header: ({ column }) => <SortableHeader column={column} title="KB" />,
      cell: ({ row }) => (
        <Link
          href={`/updates/${encodeURIComponent(row.original.canonicalUpdateId ?? row.original.kbNumber)}`}
          className="font-mono text-xs font-semibold hover:underline inline-flex items-center gap-1"
        >
          {row.original.kbNumber}
          <ArrowUpRight className="size-3" />
        </Link>
      ),
    },
    {
      accessorKey: "title",
      header: ({ column }) => <SortableHeader column={column} title="Update Title" />,
      cell: ({ row }) => (
        <div className="min-w-64 max-w-lg space-y-0.5 whitespace-normal">
          <p className="font-medium text-sm whitespace-normal break-words [overflow-wrap:anywhere]">
            {row.original.title}
          </p>
          <p className="text-xs text-muted-foreground whitespace-normal break-words">
            {row.original.classificationName} · {row.original.product} ({row.original.architecture})
          </p>
        </div>
      ),
    },
    {
      accessorKey: "approvalStatus",
      header: "Approval",
      cell: ({ row }) => {
        const meta = getApprovalStatusMeta(row.original.approvalStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} showDot={false} />;
      },
    },
    {
      accessorKey: "installationStatus",
      header: "Status",
      cell: ({ row }) => {
        const meta = getInstallationStatusMeta(row.original.installationStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "releaseDate",
      header: ({ column }) => <SortableHeader column={column} title="Released" />,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {formatShortDate(row.original.releaseDate)}
        </span>
      ),
    },
    {
      id: "timestampOrError",
      header: "Attempt / Error Details",
      cell: ({ row }) => {
        const u = row.original;
        if (u.errorCode) {
          return (
            <div className="max-w-xs space-y-0.5">
              <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                {u.errorCode}
              </span>
              <p className="text-[11px] text-muted-foreground line-clamp-1">
                {u.errorMessage}
              </p>
            </div>
          );
        }
        return (
          <span className="text-xs text-muted-foreground">
            {u.installedAt
              ? `Installed ${formatDateTime(u.installedAt)}`
              : u.lastAttemptAt
                ? `Checked ${formatDateTime(u.lastAttemptAt)}`
                : "Pending evaluation"}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={client.computerName}
        description={`${client.fqdn} · ${client.operatingSystem}${client.osBuild ? ` (${client.osBuild})` : ""}`}
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/clients" />}
            nativeButton={false}
          >
            <ArrowLeft className="size-3.5" />
            Back to Clients
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="shadow-none lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Endpoint Telemetry</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">WSUS Server</p>
              <Link
                href={`/events?tab=sync&server=${client.serverId}`}
                className="font-medium hover:underline"
              >
                {client.serverName}
              </Link>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Computer Groups</p>
              {client.groupNames && client.groupNames.length > 0 ? (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {client.groupNames.map((group) => (
                    <Badge key={group} variant="secondary" className="text-xs font-normal">
                      {group}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="font-medium text-muted-foreground">-</p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">IP / Architecture</p>
              <p className="font-mono text-xs">
                {client.ipAddress} ({client.architecture})
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Client Status</p>
              <div className="pt-0.5 flex items-center gap-2">
                <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                {client.rebootRequired && (
                  <Badge variant="outline" className="text-xs text-sky-600 dark:text-sky-400">
                    <RotateCw className="size-3" />
                    Reboot Required
                  </Badge>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Last Status Report</p>
              <p className="text-xs font-medium">{formatDateTime(client.lastStatusReportAt)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Last Sync / Contact</p>
              <p className="text-xs font-medium">{formatDateTime(client.lastSyncAt)}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Compliance Summary</CardTitle>
            <CardDescription className="text-xs">
              {client.installedUpdates} of {client.requiredUpdates} required updates installed
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-3xl font-semibold tabular-nums">
                {client.complianceRate.toFixed(1)}%
              </span>
              <StatusBadge label={compMeta.label} tone={compMeta.tone} />
            </div>
            <Progress value={client.complianceRate} className="h-2" />
            <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
              <div className="rounded-md border p-2">
                <p className="text-muted-foreground">Installed</p>
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {installedUpdates.length}
                </p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-muted-foreground">Missing</p>
                <p className="font-semibold text-amber-600 dark:text-amber-400">
                  {missingUpdates.length}
                </p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-muted-foreground">Failed</p>
                <p className="font-semibold text-rose-600 dark:text-rose-400">
                  {failedUpdates.length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="missing" className="space-y-4">
        <TabsList>
          <TabsTrigger value="missing">Missing Updates ({missingUpdates.length})</TabsTrigger>
          <TabsTrigger value="failed">Failed Updates ({failedUpdates.length})</TabsTrigger>
          <TabsTrigger value="installed">Installed Updates ({installedUpdates.length})</TabsTrigger>
          <TabsTrigger value="history">Full Update History ({updates.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="missing">
          <DataTable
            columns={updateColumns}
            data={missingUpdates}
            getRowId={(row) => row.statusId}
            searchPlaceholder="Search missing KBs..."
            emptyTitle="No missing updates"
            emptyDescription="This endpoint has no pending or needed patches."
          />
        </TabsContent>

        <TabsContent value="failed">
          <DataTable
            columns={updateColumns}
            data={failedUpdates}
            getRowId={(row) => row.statusId}
            searchPlaceholder="Search failed KBs or error codes..."
            emptyTitle="No failed updates"
            emptyDescription="Zero failed patch installations recorded for this endpoint."
          />
        </TabsContent>

        <TabsContent value="installed">
          <DataTable
            columns={updateColumns}
            data={installedUpdates}
            getRowId={(row) => row.statusId}
            searchPlaceholder="Search installed KBs..."
          />
        </TabsContent>

        <TabsContent value="history">
          <DataTable
            columns={updateColumns}
            data={updates}
            getRowId={(row) => row.statusId}
            searchPlaceholder="Search update history..."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
