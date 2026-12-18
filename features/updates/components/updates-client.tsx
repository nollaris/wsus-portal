"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { SlidersHorizontal, X } from "lucide-react";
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
  formatShortDate,
  getApprovalConsensusMeta,
  getInstallationStatusMeta,
} from "@/lib/formatters";
import type {
  AggregatedUpdateSummary,
  ApprovalConsensus,
  FleetStatMetric,
} from "@/types/wsus";

export function UpdatesClient({
  updates,
  classifications,
  servers,
  initialClassification = "all",
  initialStatus = "all",
}: {
  updates: AggregatedUpdateSummary[];
  classifications: Array<{ id: string; name: string; slug: string }>;
  servers: Array<{ id: string; name: string; siteCode: string }>;
  initialClassification?: string;
  initialStatus?: string;
}) {
  const router = useRouter();
  const [serverFilter, setServerFilter] = React.useState<string>("all");
  const [classificationFilter, setClassificationFilter] = React.useState<string>(
    initialClassification
  );
  const [approvalFilter, setApprovalFilter] = React.useState<string>("all");
  const [installFilter, setInstallFilter] = React.useState<string>(initialStatus);
  const [releaseWindow, setReleaseWindow] = React.useState<string>("all");
  const [hideSuperseded, setHideSuperseded] = React.useState<boolean>(false);

  const filtered = React.useMemo(() => {
    const latestMs = updates.reduce((max, u) => {
      const ms = Date.parse(u.releaseDate);
      return ms > max ? ms : max;
    }, 0);

    return updates.filter((u) => {
      if (
        serverFilter !== "all" &&
        !u.perServer.some((ps) => ps.serverId === serverFilter)
      ) {
        return false;
      }
      if (
        classificationFilter !== "all" &&
        u.classificationSlug !== classificationFilter
      ) {
        return false;
      }
      if (approvalFilter !== "all" && u.approvalConsensus !== approvalFilter) return false;
      if (installFilter !== "all" && u.overallStatus !== installFilter) return false;
      if (hideSuperseded && u.isSuperseded) return false;
      if (releaseWindow !== "all" && latestMs > 0) {
        const days = Number(releaseWindow);
        const cutoff = latestMs - days * 86_400_000;
        if (Date.parse(u.releaseDate) < cutoff) return false;
      }
      return true;
    });
  }, [
    updates,
    serverFilter,
    classificationFilter,
    approvalFilter,
    installFilter,
    releaseWindow,
    hideSuperseded,
  ]);

  const approvedCount = filtered.filter(
    (u) => u.approvalConsensus === "all_approved" || u.approvalConsensus === "partial"
  ).length;
  const failingKbs = filtered.filter((u) => u.failedCount > 0).length;
  const supersededCount = filtered.filter((u) => u.isSuperseded).length;

  const stats: FleetStatMetric[] = [
    {
      id: "unique-kbs",
      label: "Unique KB Packages",
      value: String(filtered.length),
      subValue: `${supersededCount} superseded across catalog`,
      status: "info",
    },
    {
      id: "approved-kbs",
      label: "Approved Packages",
      value: String(approvedCount),
      subValue: `${filtered.filter((u) => u.approvalConsensus === "not_approved").length} awaiting review`,
      status: "success",
    },
    {
      id: "failing-kbs",
      label: "KBs With Failures",
      value: String(failingKbs),
      subValue: `${filtered.reduce((a, u) => a + u.failedCount, 0)} total failed host installs`,
      status: failingKbs === 0 ? "success" : "danger",
    },
    {
      id: "fleet-deployment",
      label: "Catalog Deployment",
      value: `${(() => {
        const req = filtered.reduce((a, u) => a + u.requiredCount, 0);
        const inst = filtered.reduce((a, u) => a + u.installedCount, 0);
        return req > 0 ? ((inst / req) * 100).toFixed(1) : "100.0";
      })()}%`,
      subValue: "Weighted across deduplicated fleet targets",
      status: "info",
    },
  ];

  const extraFilterCount =
    (serverFilter !== "all" ? 1 : 0) +
    (installFilter !== "all" ? 1 : 0) +
    (releaseWindow !== "all" ? 1 : 0) +
    (hideSuperseded ? 1 : 0);

  const columns: ColumnDef<AggregatedUpdateSummary>[] = [
    {
      accessorKey: "kbNumber",
      header: ({ column }) => <SortableHeader column={column} title="KB / Update Title" />,
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="min-w-72 max-w-lg space-y-1 whitespace-normal">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-semibold text-foreground">
                {u.kbNumber}
              </span>
              {u.msrcSeverity !== "Unspecified" && (
                <Badge
                  variant="outline"
                  className={
                    u.msrcSeverity === "Critical"
                      ? "text-[10px] px-1.5 py-0 border-rose-500/30 text-rose-600 dark:text-rose-400"
                      : u.msrcSeverity === "Important"
                        ? "text-[10px] px-1.5 py-0 border-amber-500/30 text-amber-600 dark:text-amber-400"
                        : "text-[10px] px-1.5 py-0"
                  }
                >
                  {u.msrcSeverity}
                </Badge>
              )}
              {u.isSuperseded && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                  Superseded
                </Badge>
              )}
              <span className="text-[11px] text-muted-foreground">
                · {u.serversCount} WSUS servers
              </span>
            </div>
            <p className="text-sm font-medium whitespace-normal break-words [overflow-wrap:anywhere]">
              {u.title}
            </p>
            <p className="text-xs text-muted-foreground whitespace-normal break-words">
              {u.classificationName} · {u.product} ({u.architecture})
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "releaseDate",
      header: ({ column }) => <SortableHeader column={column} title="Released" />,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatShortDate(row.original.releaseDate)}
        </span>
      ),
    },
    {
      accessorKey: "approvalConsensus",
      header: ({ column }) => <SortableHeader column={column} title="Approval" />,
      cell: ({ row }) => {
        const meta = getApprovalConsensusMeta(row.original.approvalConsensus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "requiredCount",
      header: ({ column }) => <SortableHeader column={column} title="Required" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium">{row.original.requiredCount}</span>
      ),
    },
    {
      accessorKey: "installedCount",
      header: ({ column }) => <SortableHeader column={column} title="Installed" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {row.original.installedCount}
        </span>
      ),
    },
    {
      accessorKey: "failedCount",
      header: ({ column }) => <SortableHeader column={column} title="Failed" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-medium text-rose-600 dark:text-rose-400">
          {row.original.failedCount}
        </span>
      ),
    },
    {
      accessorKey: "notApplicableCount",
      header: ({ column }) => <SortableHeader column={column} title="N/A" />,
      cell: ({ row }) => (
        <span className="tabular-nums text-xs text-muted-foreground">
          {row.original.notApplicableCount}
        </span>
      ),
    },
    {
      accessorKey: "deploymentRate",
      header: ({ column }) => <SortableHeader column={column} title="Deployment" />,
      cell: ({ row }) => {
        const u = row.original;
        const meta = getInstallationStatusMeta(u.overallStatus);
        return (
          <div className="w-32 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold tabular-nums">{u.deploymentRate.toFixed(0)}%</span>
              <StatusBadge
                label={meta.label}
                tone={meta.tone}
                showDot={false}
                className="text-[10px] px-1.5 py-0"
              />
            </div>
            <Progress value={u.deploymentRate} className="h-1.5" />
          </div>
        );
      },
    },
  ];

  const selectedClsName =
    classificationFilter === "all"
      ? "All Classifications"
      : classifications.find((c) => c.slug === classificationFilter)?.name ??
        "All Classifications";

  const selectedServerName =
    serverFilter === "all"
      ? "All Servers"
      : servers.find((s) => s.id === serverFilter)?.name ?? "All Servers";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Updates"
        description="Deduplicated fleet-wide Windows patch catalog across all WSUS servers — click any KB row to view affected endpoints."
        actions={<ExportMenu reportType="patch-deployment" />}
      />

      <StatStrip items={stats} columns={4} />

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(row) => row.canonicalUpdateId ?? row.kbNumber}
        initialPageSize={20}
        searchPlaceholder="Search KB number, update title, or product..."
        onRowClick={(row) =>
          router.push(`/updates/${encodeURIComponent(row.canonicalUpdateId ?? row.kbNumber)}`)
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={classificationFilter}
              onValueChange={(v) => v !== null && setClassificationFilter(v)}
            >
              <SelectTrigger size="sm" className="w-44">
                <SelectValue>{selectedClsName}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classifications</SelectItem>
                {classifications.map((c) => (
                  <SelectItem key={c.id} value={c.slug}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={approvalFilter}
              onValueChange={(v) => v !== null && setApprovalFilter(v)}
            >
              <SelectTrigger size="sm" className="w-40">
                <SelectValue>
                  {approvalFilter === "all"
                    ? "All Approvals"
                    : getApprovalConsensusMeta(approvalFilter as ApprovalConsensus).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Approvals</SelectItem>
                <SelectItem value="all_approved">Approved</SelectItem>
                <SelectItem value="partial">Partial Approval</SelectItem>
                <SelectItem value="not_approved">Not Approved</SelectItem>
                <SelectItem value="declined">Declined</SelectItem>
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
                  <Label className="text-xs">Source WSUS Server</Label>
                  <Select
                    value={serverFilter}
                    onValueChange={(v) => v !== null && setServerFilter(v)}
                  >
                    <SelectTrigger size="sm" className="w-full">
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
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Deployment Status</Label>
                  <Select
                    value={installFilter}
                    onValueChange={(v) => v !== null && setInstallFilter(v)}
                  >
                    <SelectTrigger size="sm" className="w-full">
                      <SelectValue>
                        {installFilter === "all"
                          ? "All Deployment States"
                          : getInstallationStatusMeta(
                              installFilter as AggregatedUpdateSummary["overallStatus"]
                            ).label}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Deployment States</SelectItem>
                      <SelectItem value="installed">Installed</SelectItem>
                      <SelectItem value="needed">Needed</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="failed">Failed</SelectItem>
                      <SelectItem value="not_applicable">Not Applicable</SelectItem>
                      <SelectItem value="unknown">Unknown</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Release Window</Label>
                  <Select
                    value={releaseWindow}
                    onValueChange={(v) => v !== null && setReleaseWindow(v)}
                  >
                    <SelectTrigger size="sm" className="w-full">
                      <SelectValue>
                        {releaseWindow === "all" ? "Any Release Date" : `Last ${releaseWindow} Days`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any Release Date</SelectItem>
                      <SelectItem value="7">Last 7 Days</SelectItem>
                      <SelectItem value="30">Last 30 Days</SelectItem>
                      <SelectItem value="90">Last 90 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Label htmlFor="upd-hide-sup" className="text-xs cursor-pointer">
                    Hide Superseded Updates
                  </Label>
                  <Switch
                    id="upd-hide-sup"
                    checked={hideSuperseded}
                    onCheckedChange={setHideSuperseded}
                  />
                </div>

                {(extraFilterCount > 0 ||
                  classificationFilter !== "all" ||
                  approvalFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="xs"
                    className="w-full justify-center text-xs"
                    onClick={() => {
                      setServerFilter("all");
                      setClassificationFilter("all");
                      setApprovalFilter("all");
                      setInstallFilter("all");
                      setReleaseWindow("all");
                      setHideSuperseded(false);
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
