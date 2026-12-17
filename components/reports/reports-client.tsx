"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, SortableHeader } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { formatDateTime } from "@/lib/format";
import type { ReportPayload, ReportType } from "@/types/wsus";

const REPORT_TYPES: Array<{ value: ReportType; label: string; category: string }> = [
  { value: "client-status", label: "Client Status Report", category: "Endpoints" },
  { value: "update-compliance", label: "Update Compliance Report", category: "Compliance" },
  {
    value: "missing-security-updates",
    label: "Missing Security Updates Report",
    category: "Security",
  },
  { value: "failed-updates", label: "Failed Update Report", category: "Incidents" },
  { value: "non-reporting-clients", label: "Non-Reporting Client Report", category: "Endpoints" },
  { value: "wsus-server-health", label: "WSUS Server Health Report", category: "Infrastructure" },
  { value: "patch-deployment", label: "Patch Deployment Report", category: "Updates" },
];

type ReportRow = Record<string, string | number | boolean>;

export function ReportsClient({
  initialReport,
  servers,
  groups,
  selectedServerId,
  scopeLabel,
}: {
  initialReport: ReportPayload;
  servers: Array<{ id: string; name: string }>;
  groups: string[];
  selectedServerId: string;
  scopeLabel: string;
}) {
  const [report, setReport] = React.useState<ReportPayload>(initialReport);
  const [reportType, setReportType] = React.useState<ReportType>(initialReport.type);
  const [serverFilter, setServerFilter] = React.useState<string>(selectedServerId || "all");
  const [groupFilter, setGroupFilter] = React.useState<string>("all");
  const [fromDate, setFromDate] = React.useState<string>("");
  const [toDate, setToDate] = React.useState<string>("");
  const [loading, setLoading] = React.useState(false);

  async function refreshPreview(next: {
    type?: ReportType;
    serverId?: string;
    groupId?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const t = next.type ?? reportType;
    const s = next.serverId ?? serverFilter;
    const g = next.groupId ?? groupFilter;
    const f = next.fromDate ?? fromDate;
    const to = next.toDate ?? toDate;

    const params = new URLSearchParams({ type: t });
    if (s !== "all") params.set("serverId", s);
    if (g !== "all") params.set("groupId", g);
    if (f) params.set("fromDate", f);
    if (to) params.set("toDate", to);

    setLoading(true);
    try {
      const res = await fetch(`/api/reports/preview?${params.toString()}`);
      if (!res.ok) {
        toast.error("Failed to generate report preview");
        return;
      }
      const payload = (await res.json()) as ReportPayload;
      setReport(payload);
    } finally {
      setLoading(false);
    }
  }

  function buildExportUrl(format: "csv" | "xlsx"): string {
    const params = new URLSearchParams({ type: reportType, format });
    if (serverFilter !== "all") params.set("serverId", serverFilter);
    if (groupFilter !== "all") params.set("groupId", groupFilter);
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);
    return `/api/reports/export?${params.toString()}`;
  }

  function applyQuickRange(days: number | null) {
    if (days === null) {
      setFromDate("");
      setToDate("");
      void refreshPreview({ fromDate: "", toDate: "" });
      return;
    }
    const end = new Date();
    const start = new Date(end.getTime() - days * 86_400_000);
    const f = start.toISOString().slice(0, 10);
    const t = end.toISOString().slice(0, 10);
    setFromDate(f);
    setToDate(t);
    void refreshPreview({ fromDate: f, toDate: t });
  }

  const columns: ColumnDef<ReportRow>[] = React.useMemo(
    () =>
      report.columns.map((col) => ({
        accessorKey: col.key,
        header: ({ column }) => <SortableHeader column={column} title={col.label} />,
        cell: ({ row }) => {
          const val = row.original[col.key];
          return (
            <span className="text-xs whitespace-nowrap max-w-xs truncate block" title={String(val ?? "")}>
              {String(val ?? "—")}
            </span>
          );
        },
      })),
    [report.columns]
  );

  const chartConfig: ChartConfig = {
    primary: { label: report.chartLabels.primary, color: "var(--chart-2)" },
    ...(report.chartLabels.secondary
      ? { secondary: { label: report.chartLabels.secondary, color: "var(--chart-3)" } }
      : {}),
  };

  const selectedReportLabel =
    REPORT_TYPES.find((r) => r.value === reportType)?.label ?? "Client Status Report";
  const selectedServerName =
    serverFilter === "all"
      ? "All WSUS Servers"
      : servers.find((s) => s.id === serverFilter)?.name ?? "All WSUS Servers";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Generate audit-ready WSUS compliance, missing security update, and operational health reports."
        scopeLabel={scopeLabel}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<a href={buildExportUrl("csv")} download />}
              nativeButton={false}
            >
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              render={<a href={buildExportUrl("xlsx")} download />}
              nativeButton={false}
            >
              <FileSpreadsheet className="size-3.5" />
              Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="size-3.5" />
              Print Report
            </Button>
          </>
        }
      />

      {/* Report Builder & Filters */}
      <Card className="shadow-none" data-print-hide="true">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Report Configuration & Filters</CardTitle>
          <CardDescription className="text-xs">
            Select a report template and scope filters before exporting or printing
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5 lg:col-span-2">
            <Label className="text-xs">Report Template</Label>
            <Select
              value={reportType}
              onValueChange={(v) => {
                if (v !== null) {
                  const nextType = v as ReportType;
                  setReportType(nextType);
                  void refreshPreview({ type: nextType });
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{selectedReportLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {REPORT_TYPES.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span>{item.label}</span>
                      <span className="text-[11px] text-muted-foreground">{item.category}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">WSUS Server</Label>
            <Select
              value={serverFilter}
              onValueChange={(v) => {
                if (v !== null) {
                  setServerFilter(v);
                  void refreshPreview({ serverId: v });
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{selectedServerName}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All WSUS Servers</SelectItem>
                {servers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Computer Group</Label>
            <Select
              value={groupFilter}
              onValueChange={(v) => {
                if (v !== null) {
                  setGroupFilter(v);
                  void refreshPreview({ groupId: v });
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{groupFilter === "all" ? "All Groups" : groupFilter}</SelectValue>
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

          <div className="space-y-1.5">
            <Label className="text-xs">Quick Date Range</Label>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => applyQuickRange(null)}>
                All
              </Button>
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => applyQuickRange(7)}>
                7d
              </Button>
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => applyQuickRange(30)}>
                30d
              </Button>
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => applyQuickRange(90)}>
                90d
              </Button>
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2 lg:col-span-5 flex flex-wrap items-end gap-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="rep-from" className="text-xs">
                From Date
              </Label>
              <Input
                id="rep-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-8 w-40 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rep-to" className="text-xs">
                To Date
              </Label>
              <Input
                id="rep-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-8 w-40 text-xs"
              />
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => refreshPreview({})}
            >
              {loading ? "Generating..." : "Apply Filters"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Printable Report Header */}
      <div className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">{report.title}</h2>
            <p className="text-xs text-muted-foreground">{report.description}</p>
          </div>
          <span className="text-xs text-muted-foreground">
            Generated: {formatDateTime(report.generatedAt)}
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {report.summary.map((item) => (
            <Card key={item.label} className="shadow-none">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="text-2xl font-semibold tabular-nums mt-0.5">{item.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {report.chartData.length > 0 && (
          <Card className="shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">{report.title} — Visualization</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-56 w-full aspect-auto">
                <BarChart data={report.chartData} margin={{ left: 0, right: 12, top: 8 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis tickLine={false} axisLine={false} width={40} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="primary" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                  {report.chartLabels.secondary && (
                    <Bar dataKey="secondary" fill="var(--color-secondary)" radius={[4, 4, 0, 0]} />
                  )}
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        <DataTable
          columns={columns}
          data={report.rows}
          initialPageSize={20}
          searchPlaceholder="Filter rows within generated report..."
        />
      </div>
    </div>
  );
}
