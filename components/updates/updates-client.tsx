"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight, Check, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  formatShortDate,
  getApprovalStatusMeta,
  getInstallationStatusMeta,
} from "@/lib/format";
import type { ApprovalStatus, UpdateSummary } from "@/types/wsus";

export function UpdatesClient({
  updates,
  classifications,
  servers,
  scopeLabel,
  initialClassification = "all",
  initialStatus = "all",
}: {
  updates: UpdateSummary[];
  classifications: Array<{ id: string; name: string; slug: string }>;
  servers: Array<{ id: string; name: string }>;
  scopeLabel: string;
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
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const latestMs = updates.reduce((max, u) => {
      const ms = Date.parse(u.releaseDate);
      return ms > max ? ms : max;
    }, 0);

    return updates.filter((u) => {
      if (serverFilter !== "all" && u.serverId !== serverFilter) return false;
      if (
        classificationFilter !== "all" &&
        u.classificationSlug !== classificationFilter
      ) {
        return false;
      }
      if (approvalFilter !== "all" && u.approvalStatus !== approvalFilter) return false;
      if (installFilter !== "all" && u.overallInstallationStatus !== installFilter) {
        return false;
      }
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

  async function handleSetApproval(upd: UpdateSummary, approvalStatus: ApprovalStatus) {
    setBusyId(upd.id);
    try {
      const res = await fetch(`/api/updates/${upd.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalStatus }),
      });
      if (!res.ok) {
        toast.error(`Failed to update approval for ${upd.kbNumber}`);
        return;
      }
      toast.success(`${upd.kbNumber} marked as ${approvalStatus.replace("_", " ")}`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<UpdateSummary>[] = [
    {
      accessorKey: "kbNumber",
      header: ({ column }) => <SortableHeader column={column} title="KB / Title" />,
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="max-w-md space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={`/updates/${u.id}`}
                className="font-mono text-xs font-semibold text-foreground hover:underline"
              >
                {u.kbNumber}
              </Link>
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
            </div>
            <Link
              href={`/updates/${u.id}`}
              className="block text-sm font-medium line-clamp-1 hover:underline"
            >
              {u.title}
            </Link>
            <p className="text-xs text-muted-foreground">
              {u.serverName} · {u.product} ({u.architecture})
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "classificationName",
      header: ({ column }) => <SortableHeader column={column} title="Classification" />,
      cell: ({ row }) => <span className="text-xs">{row.original.classificationName}</span>,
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
      accessorKey: "approvalStatus",
      header: ({ column }) => <SortableHeader column={column} title="Approval" />,
      cell: ({ row }) => {
        const meta = getApprovalStatusMeta(row.original.approvalStatus);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      accessorKey: "overallInstallationStatus",
      header: "Deployment",
      cell: ({ row }) => {
        const u = row.original;
        const meta = getInstallationStatusMeta(u.overallInstallationStatus);
        return (
          <div className="space-y-0.5">
            <StatusBadge label={meta.label} tone={meta.tone} showDot={false} />
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {u.complianceRate.toFixed(0)}% ({u.installedCount}/{u.requiredCount})
            </p>
          </div>
        );
      },
    },
    {
      id: "counts",
      header: "Inst / Need / Fail / N/A",
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="flex items-center gap-1.5 text-xs tabular-nums">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {u.installedCount}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="font-medium text-amber-600 dark:text-amber-400">
              {u.neededCount + u.pendingCount}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="font-medium text-rose-600 dark:text-rose-400">
              {u.failedCount}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="text-muted-foreground">{u.notApplicableCount}</span>
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const u = row.original;
        const isBusy = busyId === u.id;
        return (
          <div className="flex items-center justify-end gap-1">
            {u.approvalStatus !== "approved" && (
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={isBusy}
                onClick={() => handleSetApproval(u, "approved")}
                title="Approve Update"
                aria-label={`Approve ${u.kbNumber}`}
                className="text-emerald-600 hover:text-emerald-700"
              >
                <Check className="size-3.5" />
              </Button>
            )}
            {u.approvalStatus !== "declined" && (
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={isBusy}
                onClick={() => handleSetApproval(u, "declined")}
                title="Decline Update"
                aria-label={`Decline ${u.kbNumber}`}
                className="text-rose-600 hover:text-rose-700"
              >
                <XCircle className="size-3.5" />
              </Button>
            )}
            <Button
              variant="outline"
              size="xs"
              render={<Link href={`/updates/${u.id}`} />}
              nativeButton={false}
            >
              Details
              <ArrowUpRight className="size-3" />
            </Button>
          </div>
        );
      },
    },
  ];

  const approvedCount = filtered.filter((u) => u.approvalStatus === "approved").length;
  const pendingReviewCount = filtered.filter((u) => u.approvalStatus === "not_approved").length;
  const failingUpdatesCount = filtered.filter((u) => u.failedCount > 0).length;
  const supersededCount = filtered.filter((u) => u.isSuperseded).length;

  const selectedServerName =
    serverFilter === "all"
      ? "All Servers"
      : servers.find((s) => s.id === serverFilter)?.name ?? "All Servers";

  const selectedClsName =
    classificationFilter === "all"
      ? "All Classifications"
      : classifications.find((c) => c.slug === classificationFilter)?.name ?? "All Classifications";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Update Management"
        description="Track Windows patch catalog, KB approvals, installation distribution, and superseded packages."
        scopeLabel={scopeLabel}
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Catalog Updates</p>
            <p className="text-2xl font-semibold tabular-nums">{filtered.length}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {supersededCount} superseded packages
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Approved Updates</p>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {approvedCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Active deployment policy</p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Awaiting Approval</p>
            <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {pendingReviewCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Not approved in WSUS</p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Updates With Failures</p>
            <p className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {failingUpdatesCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Reported client install errors</p>
          </CardContent>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        initialPageSize={20}
        searchPlaceholder="Search KB number, title, or product..."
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
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>
                  {approvalFilter === "all"
                    ? "All Approvals"
                    : getApprovalStatusMeta(approvalFilter as ApprovalStatus).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Approvals</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="not_approved">Not Approved</SelectItem>
                <SelectItem value="declined">Declined</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={installFilter}
              onValueChange={(v) => v !== null && setInstallFilter(v)}
            >
              <SelectTrigger size="sm" className="w-36">
                <SelectValue>
                  {installFilter === "all"
                    ? "All Install States"
                    : getInstallationStatusMeta(
                        installFilter as UpdateSummary["overallInstallationStatus"]
                      ).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Install States</SelectItem>
                <SelectItem value="installed">Installed</SelectItem>
                <SelectItem value="needed">Needed</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="not_applicable">Not Applicable</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={releaseWindow}
              onValueChange={(v) => v !== null && setReleaseWindow(v)}
            >
              <SelectTrigger size="sm" className="w-32">
                <SelectValue>
                  {releaseWindow === "all" ? "Any Date" : `Last ${releaseWindow}d`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any Date</SelectItem>
                <SelectItem value="7">Last 7 Days</SelectItem>
                <SelectItem value="30">Last 30 Days</SelectItem>
                <SelectItem value="90">Last 90 Days</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant={hideSuperseded ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs"
              onClick={() => setHideSuperseded((prev) => !prev)}
            >
              Hide Superseded
            </Button>
          </div>
        }
      />
    </div>
  );
}
