"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Filter, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatRelativeTime,
  getComplianceLevelMeta,
  getConnectionStatusMeta,
  getSyncStatusMeta,
} from "@/lib/format";
import type { ActivityLogRecord, ServerHealthSummary } from "@/types/wsus";
import { getActivityEventLabel, getActivityStatusMeta } from "@/lib/format";

export function ServerHealthOverview({
  servers,
  selectedServerId,
  recentLogs,
}: {
  servers: ServerHealthSummary[];
  selectedServerId: string;
  recentLogs: Array<ActivityLogRecord & { serverName: string | null; computerName: string | null }>;
}) {
  const router = useRouter();
  const [focusedServerId, setFocusedServerId] = React.useState<string>("all");
  const [isPending, startTransition] = React.useTransition();

  const visibleServers =
    focusedServerId === "all"
      ? servers
      : servers.filter((s) => s.id === focusedServerId);

  const selectedFocusLabel =
    focusedServerId === "all"
      ? "All Servers"
      : servers.find((s) => s.id === focusedServerId)?.name ?? "All Servers";

  async function scopeGlobalToServer(serverId: string) {
    await fetch("/api/context/server", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serverId }),
    });
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2 shadow-none">
        <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">WSUS Server Health Overview</CardTitle>
            <CardDescription className="text-xs">
              Live server connectivity, synchronization health, client load, and compliance
            </CardDescription>
          </div>

          {servers.length > 1 && (
            <div className="flex items-center gap-2">
              <Filter className="size-3.5 text-muted-foreground" />
              <Select
                value={focusedServerId}
                onValueChange={(val) => {
                  if (val !== null) setFocusedServerId(val);
                }}
              >
                <SelectTrigger size="sm" className="w-44 text-xs">
                  <SelectValue>{selectedFocusLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Servers ({servers.length})</SelectItem>
                  {servers.map((srv) => (
                    <SelectItem key={srv.id} value={srv.id}>
                      {srv.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardHeader>

        <CardContent className="px-0 pb-0">
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="px-3 text-xs">Server</TableHead>
                  <TableHead className="px-3 text-xs">Status</TableHead>
                  <TableHead className="px-3 text-xs">Last Sync</TableHead>
                  <TableHead className="px-3 text-xs text-right">Clients</TableHead>
                  <TableHead className="px-3 text-xs text-right">Reporting</TableHead>
                  <TableHead className="px-3 text-xs text-right">Failed</TableHead>
                  <TableHead className="px-3 text-xs text-right">Pending</TableHead>
                  <TableHead className="px-3 text-xs w-36">Compliance</TableHead>
                  <TableHead className="px-3 text-xs text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleServers.map((srv) => {
                  const connMeta = getConnectionStatusMeta(srv.connectionStatus);
                  const syncMeta = getSyncStatusMeta(srv.lastSyncStatus);
                  const compMeta = getComplianceLevelMeta(srv.complianceLevel);

                  return (
                    <TableRow key={srv.id}>
                      <TableCell className="px-3 py-2.5">
                        <div className="flex flex-col">
                          <Link
                            href={`/servers/${srv.id}`}
                            className="font-medium text-foreground hover:underline inline-flex items-center gap-1"
                          >
                            <Server className="size-3.5 text-muted-foreground" />
                            {srv.name}
                          </Link>
                          <span className="text-[11px] text-muted-foreground">
                            v{srv.serverVersion}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <StatusBadge label={connMeta.label} tone={connMeta.tone} />
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="flex flex-col gap-0.5">
                          <StatusBadge
                            label={syncMeta.label}
                            tone={syncMeta.tone}
                            showDot={false}
                            className="w-fit"
                          />
                          <span className="text-[11px] text-muted-foreground">
                            {formatRelativeTime(srv.lastSyncAt)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums font-medium">
                        {srv.totalClients}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                        {srv.reportingClients}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                        {srv.failedClients}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400">
                        {srv.pendingUpdates}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium tabular-nums">
                              {srv.complianceRate.toFixed(1)}%
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {compMeta.label}
                            </span>
                          </div>
                          <Progress value={srv.complianceRate} className="h-1.5" />
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {selectedServerId !== srv.id && (
                            <Button
                              variant="ghost"
                              size="xs"
                              disabled={isPending}
                              onClick={() => scopeGlobalToServer(srv.id)}
                            >
                              Focus
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="xs"
                            render={<Link href={`/servers/${srv.id}`} />}
                            nativeButton={false}
                          >
                            Details
                            <ArrowUpRight className="size-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-sm font-semibold">Recent System Activity</CardTitle>
            <CardDescription className="text-xs">
              Latest sync, client, and update events
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="xs"
            render={<Link href="/activity-logs" />}
            nativeButton={false}
          >
            View all
            <ArrowUpRight className="size-3" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {recentLogs.map((log) => {
            const meta = getActivityStatusMeta(log.status);
            return (
              <div
                key={log.id}
                className="flex items-start justify-between gap-3 border-b pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      label={getActivityEventLabel(log.eventType)}
                      tone={meta.tone}
                      className="text-[10px] px-1.5 py-0"
                    />
                    {log.serverName && (
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {log.serverName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-foreground line-clamp-2">{log.description}</p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0 whitespace-nowrap">
                  {formatRelativeTime(log.timestamp)}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
