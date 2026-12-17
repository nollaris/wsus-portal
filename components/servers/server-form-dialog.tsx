"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { WsusServerRecord } from "@/types/wsus";

const serverFormSchema = z.object({
  name: z.string().trim().min(2, "Server name must be at least 2 characters").max(64),
  hostname: z.string().trim().min(2, "Hostname / FQDN is required").max(128),
  ipAddress: z
    .string()
    .trim()
    .regex(
      /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/,
      "Enter a valid IPv4 address"
    ),
  port: z.number().int().min(1, "Min port 1").max(65535, "Max port 65535"),
  useSsl: z.boolean(),
  serverVersion: z.string().trim().min(2, "Server version is required").max(48),
  location: z.string().trim().min(2, "Location / Site is required").max(120),
  description: z.string().trim().max(500),
  monitoringEnabled: z.boolean(),
  syncIntervalHours: z.number().int().min(1).max(168),
});

type ServerFormValues = z.infer<typeof serverFormSchema>;

export function ServerFormDialog({
  open,
  onOpenChange,
  editingServer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingServer: WsusServerRecord | null;
  onSaved: () => void;
}) {
  const isEdit = Boolean(editingServer);

  const form = useForm<ServerFormValues>({
    resolver: zodResolver(serverFormSchema),
    defaultValues: {
      name: "",
      hostname: "",
      ipAddress: "",
      port: 8531,
      useSsl: true,
      serverVersion: "10.0.20348.2760",
      location: "",
      description: "",
      monitoringEnabled: true,
      syncIntervalHours: 12,
    },
  });

  React.useEffect(() => {
    if (open) {
      if (editingServer) {
        form.reset({
          name: editingServer.name,
          hostname: editingServer.hostname,
          ipAddress: editingServer.ipAddress,
          port: editingServer.port,
          useSsl: editingServer.useSsl,
          serverVersion: editingServer.serverVersion,
          location: editingServer.location,
          description: editingServer.description,
          monitoringEnabled: editingServer.monitoringEnabled,
          syncIntervalHours: editingServer.syncIntervalHours,
        });
      } else {
        form.reset({
          name: "",
          hostname: "",
          ipAddress: "",
          port: 8531,
          useSsl: true,
          serverVersion: "10.0.20348.2760",
          location: "",
          description: "",
          monitoringEnabled: true,
          syncIntervalHours: 12,
        });
      }
    }
  }, [open, editingServer, form]);

  async function onSubmit(values: ServerFormValues) {
    const endpoint = isEdit ? `/api/servers/${editingServer!.id}` : "/api/servers";
    const method = isEdit ? "PATCH" : "POST";

    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast.error(data.error ?? "Failed to save WSUS server");
      return;
    }

    toast.success(
      isEdit ? `Updated ${values.name}` : `Added WSUS server ${values.name}`
    );
    onOpenChange(false);
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${editingServer?.name}` : "Add WSUS Server"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update WSUS server connection endpoints, SSL mode, and monitoring schedule."
              : "Register a new Windows Server Update Services host for multi-server monitoring."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="srv-name">Server Name</Label>
              <Input id="srv-name" placeholder="PT4-WSUS01" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="srv-location">Location / Site</Label>
              <Input
                id="srv-location"
                placeholder="Plant 4 — Rayong"
                {...form.register("location")}
              />
              {form.formState.errors.location && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.location.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="srv-host">Hostname / FQDN</Label>
              <Input
                id="srv-host"
                placeholder="pt4-wsus01.corp.local"
                {...form.register("hostname")}
              />
              {form.formState.errors.hostname && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.hostname.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="srv-ip">IP Address</Label>
              <Input id="srv-ip" placeholder="10.60.12.21" {...form.register("ipAddress")} />
              {form.formState.errors.ipAddress && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.ipAddress.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="srv-port">Port</Label>
              <Input
                id="srv-port"
                type="number"
                {...form.register("port", { valueAsNumber: true })}
              />
              {form.formState.errors.port && (
                <p className="text-xs text-destructive">{form.formState.errors.port.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="srv-sync">Sync Interval (hrs)</Label>
              <Input
                id="srv-sync"
                type="number"
                {...form.register("syncIntervalHours", { valueAsNumber: true })}
              />
              {form.formState.errors.syncIntervalHours && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.syncIntervalHours.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="srv-ver">Server Version</Label>
              <Input
                id="srv-ver"
                placeholder="10.0.20348.2760"
                {...form.register("serverVersion")}
              />
              {form.formState.errors.serverVersion && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.serverVersion.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="srv-desc">Description</Label>
            <Textarea
              id="srv-desc"
              rows={2}
              placeholder="Downstream WSUS replica server..."
              {...form.register("description")}
            />
          </div>

          <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
            <Controller
              control={form.control}
              name="useSsl"
              render={({ field }) => (
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="srv-ssl"
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      form.setValue("port", checked ? 8531 : 8530);
                    }}
                  />
                  <Label htmlFor="srv-ssl" className="text-xs cursor-pointer">
                    Use SSL / TLS (HTTPS)
                  </Label>
                </div>
              )}
            />

            <Controller
              control={form.control}
              name="monitoringEnabled"
              render={({ field }) => (
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="srv-mon"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                  <Label htmlFor="srv-mon" className="text-xs cursor-pointer">
                    Enable Active Monitoring
                  </Label>
                </div>
              )}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting
                ? "Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Register Server"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
