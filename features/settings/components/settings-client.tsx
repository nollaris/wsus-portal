"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Activity, Database, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { WsusSourcesTab } from "@/features/settings/components/wsus-sources-tab";
import type { CollectorStatusOverview } from "@/features/settings/types";
import { formatDateTime, formatDuration, formatRelativeTime } from "@/lib/formatters";
import type { DataSourceInfo, MonitoringThresholds, SiteServerHealthRow } from "@/types/wsus";

const settingsFormSchema = z.object({
  complianceTargetPercent: z.number().min(50).max(100),
  warningThresholdPercent: z.number().min(30).max(99),
  criticalThresholdPercent: z.number().min(10).max(95),
  staleClientDays: z.number().int().min(1).max(90),
  notReportingHours: z.number().int().min(1).max(720),
  syncIntervalHours: z.number().int().min(1).max(168),
  autoApproveSecurityUpdates: z.boolean(),
  autoApproveCriticalUpdates: z.boolean(),
  notifyOnSyncFailure: z.boolean(),
  notifyOnComplianceDrop: z.boolean(),
  notifyOnClientOffline: z.boolean(),
  wsusIntegrationMode: z.enum(["demo", "powershell", "wsus-api", "dotnet-service"]),
  wsusServiceEndpoint: z.string().trim().max(256),
  refreshIntervalSeconds: z.number().int().min(15).max(3600),
});

type SettingsFormValues = z.infer<typeof settingsFormSchema>;

function getCollectorTone(status: CollectorStatusOverview["collectorStatus"]) {
  switch (status) {
    case "active":
      return { label: "Active", tone: "success" as const };
    case "degraded":
      return { label: "Degraded", tone: "danger" as const };
    case "disabled":
      return { label: "Disabled", tone: "neutral" as const };
    case "idle":
    default:
      return { label: "Idle", tone: "info" as const };
  }
}

export function SettingsClient({
  thresholds,
  dataSource,
  servers,
  collector,
}: {
  thresholds: MonitoringThresholds;
  dataSource: DataSourceInfo;
  servers: SiteServerHealthRow[];
  collector: CollectorStatusOverview;
}) {
  const router = useRouter();

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: thresholds,
  });

  async function onSubmit(values: SettingsFormValues) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast.error(data.error ?? "Failed to update settings");
      return;
    }
    toast.success("Monitoring configuration saved");
    router.refresh();
  }

  const collectorBadge = getCollectorTone(collector.collectorStatus);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage WSUS server connections, monitoring SLA thresholds, refresh intervals, database connectivity, and background data collection."
      />

      <Tabs defaultValue="sources" className="space-y-4">
        <TabsList>
          <TabsTrigger value="sources">WSUS Data Sources ({servers.length})</TabsTrigger>
          <TabsTrigger value="general">Database &amp; Refresh</TabsTrigger>
          <TabsTrigger value="compliance">Monitoring Thresholds</TabsTrigger>
          <TabsTrigger value="notifications">Alerts</TabsTrigger>
          <TabsTrigger value="collector">Collector</TabsTrigger>
        </TabsList>

        <TabsContent value="sources">
          <WsusSourcesTab servers={servers} />
        </TabsContent>

        <TabsContent value="general">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Database className="size-4 text-muted-foreground" />
                  PostgreSQL Adapter &amp; Repository Status
                </CardTitle>
                <CardDescription className="text-xs">
                  Inspect the active PostgreSQL Prisma adapter state and configured runtime data
                  source mode.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3 text-sm">
                <div className="rounded-md border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">Active Source</p>
                  <StatusBadge
                    label={
                      dataSource.active === "prisma"
                        ? "PostgreSQL (PrismaPg)"
                        : "Fallback Repository"
                    }
                    tone={dataSource.active === "prisma" ? "success" : "info"}
                  />
                </div>
                <div className="rounded-md border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">WSUS_DATA_SOURCE</p>
                  <p className="font-mono text-xs font-semibold uppercase">{dataSource.mode}</p>
                </div>
                <div className="rounded-md border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">Database Health</p>
                  <StatusBadge
                    label={dataSource.databaseConnected ? "Connected" : "Unavailable"}
                    tone={dataSource.databaseConnected ? "success" : "warning"}
                  />
                </div>
                <div className="sm:col-span-3 rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
                  {dataSource.message}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Refresh &amp; Sync Cadence</CardTitle>
                <CardDescription className="text-xs">
                  Configure dashboard auto-refresh polling and default upstream WSUS catalog
                  synchronization cadence.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-refresh">UI Refresh Interval (seconds)</Label>
                  <Input
                    id="set-refresh"
                    type="number"
                    {...form.register("refreshIntervalSeconds", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-sync-int">Default WSUS Sync Interval (hours)</Label>
                  <Input
                    id="set-sync-int"
                    type="number"
                    {...form.register("syncIntervalHours", { valueAsNumber: true })}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                <Save className="size-3.5" />
                Save Configuration
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="compliance">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Compliance SLA Thresholds</CardTitle>
                <CardDescription className="text-xs">
                  Determines Compliant, Warning, Non-Compliant, and Critical classification across
                  Overview, Clients, and Compliance
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="set-target">Compliant Target (%)</Label>
                  <Input
                    id="set-target"
                    type="number"
                    {...form.register("complianceTargetPercent", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-warn">Warning Threshold (%)</Label>
                  <Input
                    id="set-warn"
                    type="number"
                    {...form.register("warningThresholdPercent", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-crit">Critical Threshold (%)</Label>
                  <Input
                    id="set-crit"
                    type="number"
                    {...form.register("criticalThresholdPercent", { valueAsNumber: true })}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Endpoint Reporting Timeouts</CardTitle>
                <CardDescription className="text-xs">
                  Define inactivity thresholds used to classify endpoints as Not Reporting or Stale
                  during WSUS telemetry ingestion.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-notrep">Not Reporting Threshold (hours)</Label>
                  <Input
                    id="set-notrep"
                    type="number"
                    {...form.register("notReportingHours", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-stale">Stale Client Threshold (days)</Label>
                  <Input
                    id="set-stale"
                    type="number"
                    {...form.register("staleClientDays", { valueAsNumber: true })}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                <Save className="size-3.5" />
                Save Thresholds
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="notifications">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Central Alerting Rules</CardTitle>
                <CardDescription className="text-xs">
                  Controls active alerts surfaced in the Header Notification Bell
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Controller
                  control={form.control}
                  name="notifyOnSyncFailure"
                  render={({ field }) => (
                    <div className="flex items-center justify-between rounded-md border p-3">
                      <div>
                        <Label htmlFor="notif-sync" className="text-sm font-medium">
                          Synchronization Failures
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Alert when any WSUS server upstream sync fails
                        </p>
                      </div>
                      <Switch
                        id="notif-sync"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </div>
                  )}
                />
                <Controller
                  control={form.control}
                  name="notifyOnComplianceDrop"
                  render={({ field }) => (
                    <div className="flex items-center justify-between rounded-md border p-3">
                      <div>
                        <Label htmlFor="notif-comp" className="text-sm font-medium">
                          Compliance Threshold Drops
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Alert when a site drops below the warning compliance threshold
                        </p>
                      </div>
                      <Switch
                        id="notif-comp"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </div>
                  )}
                />
                <Controller
                  control={form.control}
                  name="notifyOnClientOffline"
                  render={({ field }) => (
                    <div className="flex items-center justify-between rounded-md border p-3">
                      <div>
                        <Label htmlFor="notif-client" className="text-sm font-medium">
                          Pending Reboots &amp; Offline Endpoints
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Surface alerts for endpoints awaiting reboot or exceeding heartbeat timeout
                        </p>
                      </div>
                      <Switch
                        id="notif-client"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </div>
                  )}
                />
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                <Save className="size-3.5" />
                Save Alert Rules
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="collector" className="space-y-4">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Activity className="size-4 text-muted-foreground" />
                Background Data Collector
              </CardTitle>
              <CardDescription className="text-xs">
                Monitor and manage background data collection from registered WSUS servers.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3 text-sm">
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Collector Status</p>
                <StatusBadge label={collectorBadge.label} tone={collectorBadge.tone} />
              </div>
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Worker Architecture</p>
                <p className="font-mono text-xs font-semibold">
                  {collector.workerMode === "standalone-worker"
                    ? "Standalone Worker (Advisory Lock)"
                    : "Fallback"}
                </p>
              </div>
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Sync Interval</p>
                <p className="font-semibold text-xs">
                  Every {collector.syncIntervalMinutes} minutes ({collector.activeServersCount} enabled)
                </p>
              </div>
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Last Run</p>
                <p className="text-xs font-medium">{formatRelativeTime(collector.lastRunAt)}</p>
              </div>
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Next Scheduled Run</p>
                <p className="text-xs font-medium">{formatRelativeTime(collector.nextRunAt)}</p>
              </div>
              <div className="rounded-md border p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Jobs (Last 24h)</p>
                <p className="text-xs font-medium tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {collector.successfulJobs} succeeded
                  </span>
                  {" · "}
                  <span className="text-rose-600 dark:text-rose-400">
                    {collector.failedJobs} failed
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Recent Collector Runs</CardTitle>
              <CardDescription className="text-xs">
                Latest background and manual synchronization executions reading dynamic server
                configurations from PostgreSQL.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="px-3 text-xs">WSUS Server</TableHead>
                      <TableHead className="px-3 text-xs">Mode</TableHead>
                      <TableHead className="px-3 text-xs">Status</TableHead>
                      <TableHead className="px-3 text-xs">Started</TableHead>
                      <TableHead className="px-3 text-xs text-right">Duration</TableHead>
                      <TableHead className="px-3 text-xs text-right">Updates / Statuses</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {collector.recentRuns.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                          No collector runs recorded yet. Start the worker with{" "}
                          <span className="font-mono">pnpm worker:sync</span>.
                        </TableCell>
                      </TableRow>
                    ) : (
                      collector.recentRuns.map((run) => (
                        <TableRow key={run.id}>
                          <TableCell className="px-3 py-2 text-xs font-medium">
                            {run.serverName}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs capitalize">
                            {run.syncMode}
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            <StatusBadge
                              label={run.status}
                              tone={
                                run.status === "succeeded"
                                  ? "success"
                                  : run.status === "partial"
                                    ? "warning"
                                    : run.status === "running"
                                      ? "info"
                                      : "danger"
                              }
                            />
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">
                            {formatDateTime(run.startedAt)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right tabular-nums text-xs">
                            {formatDuration(Math.round(run.durationMs / 1000))}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right tabular-nums text-xs">
                            {run.updatesSynced} / {run.statusesSynced}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
