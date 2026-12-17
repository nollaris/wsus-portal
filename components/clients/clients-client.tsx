"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight, Monitor, RotateCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatRelativeTime,
  getClientStatusMeta,
  getComplianceLevelMeta,
} from "@/lib/format";
import type { ClientSummary } from "@/types/wsus";

export function ClientsClient({
  clients,
  servers,
  groups,
  operatingSystems,
  scopeLabel,
  initialStatus = "all",
  initialRebootOnly = false,
}: {
  clients: ClientSummary[];
  servers: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; name: string; serverId: string }>;
  operatingSystems: string[];
  scopeLabel: string;
  initialStatus?: string;
  initialRebootOnly?: boolean;
}) {
  const [serverFilter, setServerFilter] = React.useState<string>("all");
  const [osFilter, setOsFilter] = React.useState<string>("all");
  const [groupFilter, setGroupFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>(initialStatus);
  const [complianceFilter, setComplianceFilter] = React.useState<string>("all");
  const [rebootOnly, setRebootOnly] = React.useState<boolean>(initialRebootOnly);

  const uniqueGroupNames = React.useMemo(
    () => [...new Set(groups.map((g) => g.name))].sort(),
    [groups]
  );

  const filtered = React.useMemo(() => {
    return clients.filter((c) => {
      if (serverFilter !== "all" && c.serverId !== serverFilter) return false;
      if (osFilter !== "all" && c.operatingSystem !== osFilter) return false;
      if (groupFilter !== "all" && c.groupName !== groupFilter) return false;
      if (statusFilter !== "all" && c.clientStatus !== statusFilter) return false;
      if (complianceFilter !== "all" && c.complianceLevel !== complianceFilter) return false;
      if (rebootOnly && !c.rebootRequired) return false;
      return true;
    });
  }, [
    clients,
    serverFilter,
    osFilter,
    groupFilter,
    statusFilter,
    complianceFilter,
    rebootOnly,
  ]);

  const reportingCount = filtered.filter((c) => c.clientStatus === "reporting").length;
  const nonReportingCount = filtered.length - reportingCount;
  const rebootCount = filtered.filter((c) => c.rebootRequired).length;
  const compliantCount = filtered.filter((c) => c.complianceLevel === "compliant").length;

  const columns: ColumnDef<ClientSummary>[] = [
    {
      accessorKey: "computerName",
      header: ({ column }) => <SortableHeader column={column} title="Computer Name" />,
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="space-y-0.5">
            <Link
              href={`/clients/${c.id}`}
              className="font-medium text-foreground hover:underline inline-flex items-center gap-1.5"
            >
              <Monitor className="size-3.5 text-muted-foreground" />
              {c.computerName}
            </Link>
            <p className="font-mono text-[11px] text-muted-foreground">{c.ipAddress}</p>
          </div>
        );
      },
    },
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="WSUS Server" />,
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <p className="text-xs font-medium">{row.original.serverName}</p>
          <p className="text-[11px] text-muted-foreground">{row.original.groupName}</p>
        </div>
      ),
    },
    {
      accessorKey: "operatingSystem",
      header: ({ column }) => <SortableHeader column={column} title="Operating System" />,
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <p className="text-xs font-medium">{row.original.operatingSystem}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {row.original.osVersion} (Build {row.original.osBuild})
          </p>
        </div>
      ),
    },
    {
      accessorKey: "clientStatus",
      header: ({ column }) => <SortableHeader column={column} title="Reporting Status" />,
      cell: ({ row }) => {
        const c = row.original;
        const meta = getClientStatusMeta(c.clientStatus);
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <StatusBadge label={meta.label} tone={meta.tone} />
              {c.rebootRequired && (
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 border-sky-500/30 text-sky-600 dark:text-sky-400"
                >
                  <RotateCw className="size-2.5" />
                  Reboot
                </Badge>
              )}
            </div>
            <p
              className="text-[11px] text-muted-foreground"
              title={`Last report: ${formatDateTime(c.lastStatusReportAt)} | Sync: ${formatDateTime(c.lastSyncAt)}`}
            >
              Report: {formatRelativeTime(c.lastStatusReportAt)}
            </p>
          </div>
        );
      },
    },
    {
      id: "patchCounts",
      header: "Updates (Inst / Miss / Fail)",
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="flex items-center gap-1.5 text-xs tabular-nums">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {c.installedUpdates}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="font-medium text-amber-600 dark:text-amber-400">
              {c.missingUpdates}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="font-medium text-rose-600 dark:text-rose-400">
              {c.failedUpdates}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: "complianceRate",
      header: ({ column }) => <SortableHeader column={column} title="Compliance" />,
      cell: ({ row }) => {
        const c = row.original;
        const compMeta = getComplianceLevelMeta(c.complianceLevel);
        return (
          <div className="w-32 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold tabular-nums">{c.complianceRate.toFixed(1)}%</span>
              <StatusBadge
                label={compMeta.label}
                tone={compMeta.tone}
                showDot={false}
                className="text-[10px] px-1.5 py-0"
              />
            </div>
            <Progress value={c.complianceRate} className="h-1.5" />
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="text-right">
          <Button
            variant="outline"
            size="xs"
            render={<Link href={`/clients/${row.original.id}`} />}
            nativeButton={false}
          >
            Inspect
            <ArrowUpRight className="size-3" />
          </Button>
        </div>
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
        title="Client Management"
        description="Monitor Windows endpoints, reporting heartbeats, OS builds, and patch compliance."
        scopeLabel={scopeLabel}
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Filtered Endpoints</p>
            <p className="text-2xl font-semibold tabular-nums">{filtered.length}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {compliantCount} meeting compliance SLA
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Reporting Clients</p>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {reportingCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Active WSUS heartbeat</p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Not Reporting / Stale / Error</p>
            <p className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {nonReportingCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Requires endpoint triage</p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Reboot Required</p>
            <p className="text-2xl font-semibold tabular-nums text-sky-600 dark:text-sky-400">
              {rebootCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Awaiting restart window</p>
          </CardContent>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        initialPageSize={20}
        searchPlaceholder="Search computer name, IP, OS..."
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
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

            <Select value={osFilter} onValueChange={(v) => v !== null && setOsFilter(v)}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue>{osFilter === "all" ? "All Operating Systems" : osFilter}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Operating Systems</SelectItem>
                {operatingSystems.map((os) => (
                  <SelectItem key={os} value={os}>
                    {os}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={groupFilter} onValueChange={(v) => v !== null && setGroupFilter(v)}>
              <SelectTrigger size="sm" className="w-40">
                <SelectValue>{groupFilter === "all" ? "All Groups" : groupFilter}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Groups</SelectItem>
                {uniqueGroupNames.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(v) => v !== null && setStatusFilter(v)}>
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>
                  {statusFilter === "all"
                    ? "All Reporting"
                    : getClientStatusMeta(statusFilter as ClientSummary["clientStatus"]).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Reporting</SelectItem>
                <SelectItem value="reporting">Reporting</SelectItem>
                <SelectItem value="not_reporting">Not Reporting</SelectItem>
                <SelectItem value="stale">Stale</SelectItem>
                <SelectItem value="never_reported">Never Reported</SelectItem>
                <SelectItem value="error">Error</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={complianceFilter}
              onValueChange={(v) => v !== null && setComplianceFilter(v)}
            >
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>
                  {complianceFilter === "all"
                    ? "All Compliance"
                    : getComplianceLevelMeta(complianceFilter as ClientSummary["complianceLevel"])
                        .label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Compliance</SelectItem>
                <SelectItem value="compliant">Compliant</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="non_compliant">Non-Compliant</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant={rebootOnly ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs"
              onClick={() => setRebootOnly((prev) => !prev)}
            >
              <RotateCw className="size-3" />
              Reboot Pending
            </Button>
          </div>
        }
      />
    </div>
  );
}
