"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Monitor, RotateCw, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { ExportMenu } from "@/components/shared/export-menu";
import { PageHeader } from "@/components/shared/page-header";
import { StatStrip } from "@/components/shared/stat-strip";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatDateTime,
  formatRelativeTime,
  getClientStatusMeta,
  getComplianceLevelMeta,
} from "@/lib/formatters";
import type { ClientSummary, FleetStatMetric } from "@/types/wsus";

export function ClientsClient({
  clients,
  servers,
  groups,
  operatingSystems,
  initialServer = "all",
  initialStatus = "all",
  initialCompliance = "all",
  initialRebootOnly = false,
}: {
  clients: ClientSummary[];
  servers: Array<{ id: string; name: string; siteCode: string }>;
  groups: string[];
  operatingSystems: string[];
  initialServer?: string;
  initialStatus?: string;
  initialCompliance?: string;
  initialRebootOnly?: boolean;
}) {
  const router = useRouter();
  const [serverFilter, setServerFilter] = React.useState<string>(initialServer);
  const [osFilter, setOsFilter] = React.useState<string>("all");
  const [groupFilter, setGroupFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>(initialStatus);
  const [complianceFilter, setComplianceFilter] = React.useState<string>(initialCompliance);
  const [rebootOnly, setRebootOnly] = React.useState<boolean>(initialRebootOnly);

  const filtered = React.useMemo(() => {
    return clients.filter((c) => {
      if (serverFilter !== "all" && c.serverId !== serverFilter) return false;
      if (osFilter !== "all" && c.operatingSystem !== osFilter) return false;
      if (groupFilter !== "all" && !(c.groupNames ?? []).includes(groupFilter)) return false;
      if (statusFilter !== "all") {
        if (statusFilter === "not_reporting") {
          if (c.clientStatus === "reporting") return false;
        } else if (c.clientStatus !== statusFilter) {
          return false;
        }
      }
      if (complianceFilter !== "all") {
        if (complianceFilter === "non_compliant") {
          if (c.complianceLevel === "compliant") return false;
        } else if (c.complianceLevel !== complianceFilter) {
          return false;
        }
      }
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

  const stats: FleetStatMetric[] = [
    {
      id: "matched-clients",
      label: "Matched Endpoints",
      value: String(filtered.length),
      subValue: `${compliantCount} compliant (${filtered.length > 0 ? ((compliantCount / filtered.length) * 100).toFixed(0) : 0}%)`,
      status: "info",
    },
    {
      id: "reporting",
      label: "Reporting",
      value: String(reportingCount),
      subValue: "Active WSUS heartbeat",
      status: "success",
    },
    {
      id: "non-reporting",
      label: "Not Reporting / Error",
      value: String(nonReportingCount),
      subValue: "Stale, offline, or client error",
      status: nonReportingCount === 0 ? "success" : "danger",
    },
    {
      id: "reboot-pending",
      label: "Reboot Required",
      value: String(rebootCount),
      subValue: "Awaiting maintenance restart",
      status: rebootCount === 0 ? "success" : "warning",
    },
  ];

  const extraFilterCount =
    (osFilter !== "all" ? 1 : 0) +
    (groupFilter !== "all" ? 1 : 0) +
    (rebootOnly ? 1 : 0);

  const columns: ColumnDef<ClientSummary>[] = [
    {
      accessorKey: "computerName",
      header: ({ column }) => <SortableHeader column={column} title="Computer Name" />,
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="space-y-0.5">
            <span className="font-medium text-foreground inline-flex items-center gap-1.5">
              <Monitor className="size-3.5 text-muted-foreground" />
              {c.computerName}
            </span>
            <p className="font-mono text-[11px] text-muted-foreground">{c.ipAddress}</p>
          </div>
        );
      },
    },
    {
      accessorKey: "serverName",
      header: ({ column }) => <SortableHeader column={column} title="Server" />,
      cell: ({ row }) => (
        <span className="text-xs font-medium">{row.original.serverName}</span>
      ),
    },
    {
      accessorKey: "operatingSystem",
      header: ({ column }) => <SortableHeader column={column} title="Operating System" />,
      cell: ({ row }) => {
        const versionMeta = [row.original.osVersion, row.original.osBuild]
          .filter(Boolean)
          .join(" · ");
        return (
          <div className="space-y-0.5 whitespace-normal">
            <p className="text-xs font-medium">{row.original.operatingSystem}</p>
            {versionMeta && (
              <p className="font-mono text-[11px] text-muted-foreground">{versionMeta}</p>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "groupName",
      header: ({ column }) => <SortableHeader column={column} title="Computer Groups" />,
      cell: ({ row }) => {
        const groupList = row.original.groupNames ?? [];
        if (groupList.length === 0) {
          return <span className="text-xs text-muted-foreground">-</span>;
        }
        return (
          <div className="flex flex-wrap gap-1 max-w-60 whitespace-normal">
            {groupList.map((group) => (
              <Badge
                key={`${row.original.serverId}:${row.original.id}:${group}`}
                variant="secondary"
                className="text-[11px] font-normal px-1.5 py-0"
              >
                {group}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      accessorKey: "clientStatus",
      header: ({ column }) => <SortableHeader column={column} title="Reporting" />,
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
              title={`Last report: ${formatDateTime(c.lastStatusReportAt)}`}
            >
              {formatRelativeTime(c.lastStatusReportAt)}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "missingUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Missing" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium text-amber-600 dark:text-amber-400">
          {row.original.missingUpdates}
        </span>
      ),
    },
    {
      accessorKey: "failedUpdates",
      header: ({ column }) => <SortableHeader column={column} title="Failed" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium text-rose-600 dark:text-rose-400">
          {row.original.failedUpdates}
        </span>
      ),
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
  ];

  const selectedServerLabel =
    serverFilter === "all"
      ? "All Servers"
      : servers.find((s) => s.id === serverFilter)?.name ?? "All Servers";

  const reportingFilterLabel =
    statusFilter === "all"
      ? "All Reporting"
      : statusFilter === "not_reporting"
        ? "Not Reporting"
        : getClientStatusMeta(statusFilter as ClientSummary["clientStatus"]).label;

  const complianceFilterLabel =
    complianceFilter === "all"
      ? "All Compliance"
      : complianceFilter === "non_compliant"
        ? "Below SLA"
        : getComplianceLevelMeta(complianceFilter as ClientSummary["complianceLevel"]).label;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clients"
        description="Unified Windows endpoint inventory across all WSUS sites — click any host row for patch details."
        actions={<ExportMenu reportType="client-status" serverId={serverFilter} />}
      />

      <StatStrip items={stats} columns={4} />

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(row) => `${row.serverId}:${row.id}`}
        initialPageSize={20}
        searchPlaceholder="Search computer name, IP, or OS..."
        onRowClick={(row) => router.push(`/clients/${row.id}`)}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={serverFilter}
              onValueChange={(v) => v !== null && setServerFilter(v)}
            >
              <SelectTrigger size="sm" className="w-40">
                <SelectValue>{selectedServerLabel}</SelectValue>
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

            <Select value={statusFilter} onValueChange={(v) => v !== null && setStatusFilter(v)}>
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>{reportingFilterLabel}</SelectValue>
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
                <SelectValue>{complianceFilterLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Compliance</SelectItem>
                <SelectItem value="non_compliant">Below SLA</SelectItem>
                <SelectItem value="compliant">Compliant</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger
                render={<Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs" />}
              >
                <SlidersHorizontal className="size-3.5" />
                <span>More Filters</span>
                {extraFilterCount > 0 && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                    {extraFilterCount}
                  </Badge>
                )}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-3 p-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Operating System</Label>
                  <Select value={osFilter} onValueChange={(v) => v !== null && setOsFilter(v)}>
                    <SelectTrigger size="sm" className="w-full">
                      <SelectValue>
                        {osFilter === "all" ? "All Operating Systems" : osFilter}
                      </SelectValue>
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
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Computer Group</Label>
                  <Select
                    value={groupFilter}
                    onValueChange={(v) => v !== null && setGroupFilter(v)}
                  >
                    <SelectTrigger size="sm" className="w-full">
                      <SelectValue>
                        {groupFilter === "all" ? "All Groups" : groupFilter}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Groups</SelectItem>
                      {groups.map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Label htmlFor="cli-reboot" className="text-xs cursor-pointer">
                    Reboot Pending Only
                  </Label>
                  <Switch
                    id="cli-reboot"
                    checked={rebootOnly}
                    onCheckedChange={setRebootOnly}
                  />
                </div>

                {(extraFilterCount > 0 ||
                  serverFilter !== "all" ||
                  statusFilter !== "all" ||
                  complianceFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="xs"
                    className="w-full justify-center text-xs"
                    onClick={() => {
                      setServerFilter("all");
                      setOsFilter("all");
                      setGroupFilter("all");
                      setStatusFilter("all");
                      setComplianceFilter("all");
                      setRebootOnly(false);
                    }}
                  >
                    <X className="size-3" />
                    Reset All Filters
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>
        }
      />
    </div>
  );
}
