"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Database, RotateCcw, Save, ShieldAlert } from "lucide-react";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import type { DataSourceInfo, MonitoringThresholds } from "@/types/wsus";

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

const INTEGRATION_LABELS: Record<SettingsFormValues["wsusIntegrationMode"], string> = {
  demo: "Demo Mode (Simulated WSUS Telemetry)",
  powershell: "PowerShell UpdateServices Module",
  "wsus-api": "Microsoft.UpdateServices.Administration (.NET API)",
  "dotnet-service": "Dedicated .NET Collector Service",
};

export function SettingsClient({
  thresholds,
  dataSource,
}: {
  thresholds: MonitoringThresholds;
  dataSource: DataSourceInfo;
}) {
  const router = useRouter();
  const [resetting, setResetting] = React.useState(false);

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

  async function handleResetDemo() {
    setResetting(true);
    try {
      const res = await fetch("/api/settings/reset", { method: "POST" });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to reset demo dataset");
        return;
      }
      toast.success(data.message ?? "Demo dataset restored");
      router.refresh();
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        description="Configure compliance SLA thresholds, client health timeouts, alerting, and WSUS connector integration."
      />

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Tabs defaultValue="general" className="space-y-4">
          <TabsList>
            <TabsTrigger value="general">General & Data Source</TabsTrigger>
            <TabsTrigger value="compliance">Monitoring & Thresholds</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="integration">WSUS Integration</TabsTrigger>
            <TabsTrigger value="demo">Demo Dataset</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-4">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Database className="size-4 text-muted-foreground" />
                  Active Repository & Database Adapter
                </CardTitle>
                <CardDescription className="text-xs">
                  Runtime data access layer using Repository Pattern (Prisma PostgreSQL Adapter + Mock Fallback)
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3 text-sm">
                <div className="rounded-md border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">Active Source</p>
                  <StatusBadge
                    label={dataSource.active === "prisma" ? "PostgreSQL (PrismaPg)" : "Demo Mock Repository"}
                    tone={dataSource.active === "prisma" ? "success" : "info"}
                  />
                </div>
                <div className="rounded-md border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">Configured Mode</p>
                  <p className="font-mono text-xs font-semibold uppercase">{dataSource.mode}</p>
                </div>
                <div className="rounded-md border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">PostgreSQL Connectivity</p>
                  <StatusBadge
                    label={dataSource.databaseConnected ? "Connected" : "Fallback Active"}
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
                <CardTitle className="text-sm font-semibold">Dashboard Polling & Defaults</CardTitle>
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
                  <Label htmlFor="set-sync-int">Default Sync Interval (hours)</Label>
                  <Input
                    id="set-sync-int"
                    type="number"
                    {...form.register("syncIntervalHours", { valueAsNumber: true })}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="compliance" className="space-y-4">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Compliance SLA Thresholds</CardTitle>
                <CardDescription className="text-xs">
                  Used dynamically to classify servers and clients into Compliant, Warning, Non-Compliant, or Critical states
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
                <CardTitle className="text-sm font-semibold">
                  Endpoint Reporting & Auto-Approval Policies
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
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
                </div>

                <div className="grid gap-3 sm:grid-cols-2 pt-2">
                  <Controller
                    control={form.control}
                    name="autoApproveSecurityUpdates"
                    render={({ field }) => (
                      <div className="flex items-center justify-between rounded-md border p-3">
                        <div>
                          <Label htmlFor="set-auto-sec" className="text-xs font-medium">
                            Auto-Approve Security Updates
                          </Label>
                          <p className="text-[11px] text-muted-foreground">
                            Stage Security patches for Pilot & Production groups
                          </p>
                        </div>
                        <Switch
                          id="set-auto-sec"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </div>
                    )}
                  />
                  <Controller
                    control={form.control}
                    name="autoApproveCriticalUpdates"
                    render={({ field }) => (
                      <div className="flex items-center justify-between rounded-md border p-3">
                        <div>
                          <Label htmlFor="set-auto-crit" className="text-xs font-medium">
                            Auto-Approve Critical Updates
                          </Label>
                          <p className="text-[11px] text-muted-foreground">
                            Automatically approve Critical fixes after sync
                          </p>
                        </div>
                        <Switch
                          id="set-auto-crit"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </div>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="notifications">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Alerting Rules</CardTitle>
                <CardDescription className="text-xs">
                  Controls which infrastructure events appear in the top Notification Center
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
                          Raise an immediate alert when any WSUS upstream sync fails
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
                          Alert when a WSUS server drops below the warning threshold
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
                          Pending Reboots & Offline Endpoints
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Surface alerts for endpoints awaiting reboot or silent beyond threshold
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
          </TabsContent>

          <TabsContent value="integration">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Future WSUS Integration Connector
                </CardTitle>
                <CardDescription className="text-xs">
                  Select how external WSUS servers ingest telemetry into PostgreSQL without modifying the UI layer
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Controller
                  control={form.control}
                  name="wsusIntegrationMode"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Collector Protocol</Label>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          if (v !== null) {
                            field.onChange(v as SettingsFormValues["wsusIntegrationMode"]);
                          }
                        }}
                      >
                        <SelectTrigger className="w-full sm:w-96">
                          <SelectValue>{INTEGRATION_LABELS[field.value]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(INTEGRATION_LABELS).map(([key, label]) => (
                            <SelectItem key={key} value={key}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                />

                <div className="space-y-1.5">
                  <Label htmlFor="set-endpoint">External Collector Service URL</Label>
                  <Input
                    id="set-endpoint"
                    placeholder="https://wsus-collector.corp.local:8443/api/v1"
                    {...form.register("wsusServiceEndpoint")}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Implemented via `WsusExternalProvider` interface in `lib/repositories/wsus-integration.ts`.
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="demo">
            <Card className="shadow-none border-amber-500/30">
              <CardHeader>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <ShieldAlert className="size-4 text-amber-500" />
                  Restore Demo Dataset
                </CardTitle>
                <CardDescription className="text-xs">
                  Resets the active repository (PostgreSQL or Mock Memory) back to the 5 WSUS servers, 160 endpoints, and 3,840 update status baseline.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AlertDialog>
                  <AlertDialogTrigger
                    render={<Button type="button" variant="destructive" size="sm" />}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset Demo Data
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Restore Demo Baseline?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Any servers added, edited, deleted, or update approvals modified in this
                        environment will be replaced with the original 5-server enterprise demo
                        dataset.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        variant="destructive"
                        disabled={resetting}
                        onClick={handleResetDemo}
                      >
                        {resetting ? "Restoring..." : "Restore Baseline"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="flex justify-end border-t pt-4">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            <Save className="size-3.5" />
            {form.formState.isSubmitting ? "Saving Configuration..." : "Save Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
