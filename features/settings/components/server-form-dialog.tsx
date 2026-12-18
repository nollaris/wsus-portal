"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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

const serverFormSchema = z
  .object({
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
    apiBaseUrl: z
      .string()
      .trim()
      .min(1, "API Base URL is required")
      .max(256)
      .refine(
        (val) => {
          try {
            const parsed = new URL(val);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
          } catch {
            return false;
          }
        },
        { message: "Enter a valid http:// or https:// URL" }
      ),
    apiKey: z.string().trim().max(256),
    clearApiKey: z.boolean(),
    serverVersion: z.string().trim().min(2, "Server version is required").max(48),
    location: z.string().trim().min(2, "Location / Site is required").max(120),
    description: z.string().trim().max(500),
    monitoringEnabled: z.boolean(),
    syncIntervalHours: z.number().int().min(1).max(168),
  })
  .superRefine((vals, ctx) => {
    if (vals.apiKey && vals.apiKey.length < 8) {
      ctx.addIssue({
        code: "custom",
        path: ["apiKey"],
        message: "API key must be at least 8 characters",
      });
    }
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
  const hasStoredKey = Boolean(editingServer?.apiKeyConfigured);

  const form = useForm<ServerFormValues>({
    resolver: zodResolver(serverFormSchema),
    defaultValues: {
      name: "",
      hostname: "",
      ipAddress: "",
      port: 8530,
      useSsl: false,
      apiBaseUrl: "",
      apiKey: "",
      clearApiKey: false,
      serverVersion: "10.0.20348.6016",
      location: "",
      description: "",
      monitoringEnabled: true,
      syncIntervalHours: 1,
    },
  });

  React.useEffect(() => {
    if (open) {
      if (editingServer) {
        const fallbackUrl = `${editingServer.useSsl ? "https" : "http"}://${editingServer.ipAddress || editingServer.hostname}:${editingServer.port}/wsusapi`;
        form.reset({
          name: editingServer.name,
          hostname: editingServer.hostname,
          ipAddress: editingServer.ipAddress,
          port: editingServer.port,
          useSsl: editingServer.useSsl,
          apiBaseUrl: editingServer.apiBaseUrl ?? fallbackUrl,
          apiKey: "",
          clearApiKey: false,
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
          port: 8530,
          useSsl: false,
          apiBaseUrl: "",
          apiKey: "",
          clearApiKey: false,
          serverVersion: "10.0.20348.6016",
          location: "",
          description: "",
          monitoringEnabled: true,
          syncIntervalHours: 1,
        });
      }
    }
  }, [open, editingServer, form]);

  async function onSubmit(values: ServerFormValues) {
    const endpoint = isEdit ? `/api/servers/${editingServer!.id}` : "/api/servers";
    const method = isEdit ? "PATCH" : "POST";

    const payload: Record<string, unknown> = {
      name: values.name,
      hostname: values.hostname,
      ipAddress: values.ipAddress,
      port: values.port,
      useSsl: values.useSsl,
      apiBaseUrl: values.apiBaseUrl,
      serverVersion: values.serverVersion,
      location: values.location,
      description: values.description,
      monitoringEnabled: values.monitoringEnabled,
      syncIntervalHours: values.syncIntervalHours,
    };

    if (values.apiKey.trim().length > 0) {
      payload.apiKey = values.apiKey.trim();
    } else if (isEdit && values.clearApiKey) {
      payload.clearApiKey = true;
    }

    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${editingServer?.name}` : "Add WSUS Server"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update WSUS server endpoint URL, encrypted API credentials, and monitoring state."
              : "Register a WSUS REST API endpoint with encrypted API credentials stored in PostgreSQL."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="srv-name">Server Name</Label>
              <Input id="srv-name" placeholder="SVPLDWSUS4WS" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="srv-location">Location / Site</Label>
              <Input
                id="srv-location"
                placeholder="PLD Site"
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
                placeholder="svpldwsus4ws.corp.local"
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
              <Input id="srv-ip" placeholder="10.102.254.32" {...form.register("ipAddress")} />
              {form.formState.errors.ipAddress && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.ipAddress.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="srv-api-url">API Base URL</Label>
            <Input
              id="srv-api-url"
              placeholder="http://10.102.254.32:8530/wsusapi"
              {...form.register("apiBaseUrl")}
            />
            {form.formState.errors.apiBaseUrl && (
              <p className="text-xs text-destructive">
                {form.formState.errors.apiBaseUrl.message}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="srv-api-key" className="flex items-center gap-1.5 text-xs font-medium">
                <KeyRound className="size-3.5 text-muted-foreground" />
                WSUS API Key (X-Api-Key)
              </Label>
              {isEdit && (
                <Badge
                  variant={hasStoredKey ? "secondary" : "outline"}
                  className={
                    hasStoredKey
                      ? "text-[10px] gap-1 text-emerald-700 dark:text-emerald-400"
                      : "text-[10px] text-amber-600 dark:text-amber-400"
                  }
                >
                  {hasStoredKey && <ShieldCheck className="size-3" />}
                  {hasStoredKey ? "API Key is configured" : "Not configured"}
                </Badge>
              )}
            </div>
            <Input
              id="srv-api-key"
              type="password"
              autoComplete="new-password"
              placeholder={
                isEdit
                  ? "Leave blank to keep current API key"
                  : "Enter X-Api-Key credential (encrypted at rest)"
              }
              {...form.register("apiKey")}
            />
            {form.formState.errors.apiKey && (
              <p className="text-xs text-destructive">{form.formState.errors.apiKey.message}</p>
            )}
            {isEdit && hasStoredKey && (
              <Controller
                control={form.control}
                name="clearApiKey"
                render={({ field }) => (
                  <div className="flex items-center justify-between pt-1">
                    <Label htmlFor="srv-clear-key" className="text-xs text-muted-foreground cursor-pointer">
                      Clear stored encrypted API key
                    </Label>
                    <Switch
                      id="srv-clear-key"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </div>
                )}
              />
            )}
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
              <Label htmlFor="srv-sync">Upstream Sync (hrs)</Label>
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
                placeholder="10.0.20348.6016"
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
              placeholder="Primary WSUS site server..."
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
                    Enable Server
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
