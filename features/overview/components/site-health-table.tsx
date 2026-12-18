"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Lock, LockOpen, Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
  formatDateTime,
  formatRelativeTime,
  getComplianceLevelMeta,
  getConnectionStatusMeta,
  getSyncStatusMeta,
} from "@/lib/formatters";
import type { SiteServerHealthRow } from "@/features/overview/types";

export function SiteHealthTable({ servers }: { servers: SiteServerHealthRow[] }) {
  const [selected, setSelected] = React.useState<SiteServerHealthRow | null>(null);

  return (
    <>
      <Card className="shadow-none">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">
              Site &amp; WSUS Server Health
            </CardTitle>
            <CardDescription className="text-xs">
              Read-only health summary across all {servers.length} WSUS data sources — click any
              row to inspect site diagnostics
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="xs"
            render={<Link href="/events" />}
            nativeButton={false}
          >
            Events &amp; Sync
            <ArrowUpRight className="size-3" />
          </Button>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="px-3 text-xs">Site</TableHead>
                  <TableHead className="px-3 text-xs">WSUS Server</TableHead>
                  <TableHead className="px-3 text-xs">Connection</TableHead>
                  <TableHead className="px-3 text-xs">Last Sync</TableHead>
                  <TableHead className="px-3 text-xs text-right">Clients</TableHead>
                  <TableHead className="px-3 text-xs text-right">Reporting</TableHead>
                  <TableHead className="px-3 text-xs text-right">Missing Sec</TableHead>
                  <TableHead className="px-3 text-xs text-right">Failed</TableHead>
                  <TableHead className="px-3 text-xs w-36">Patch Compliance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {servers.map((srv) => {
                  const connMeta = getConnectionStatusMeta(srv.connectionStatus);
                  const syncMeta = getSyncStatusMeta(srv.lastSyncStatus);
                  const compMeta = getComplianceLevelMeta(srv.complianceLevel);

                  return (
                    <TableRow
                      key={srv.id}
                      onClick={() => setSelected(srv)}
                      className="cursor-pointer hover:bg-muted/50"
                    >
                      <TableCell className="px-3 py-2.5">
                        {srv.siteCode ? (
                          <Badge variant="outline" className="font-mono text-xs">
                            {srv.siteCode}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground inline-flex items-center gap-1.5">
                            <Server className="size-3.5 text-muted-foreground" />
                            {srv.name}
                          </span>
                          {srv.location && (
                            <span className="text-[11px] text-muted-foreground">
                              {srv.location}
                            </span>
                          )}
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
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        <span className="font-medium">{srv.reportingClients}</span>{" "}
                        <span className="text-xs text-muted-foreground">
                          ({srv.reportingRate.toFixed(0)}%)
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                        {srv.missingSecurityUpdates}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400 font-medium">
                        {srv.failedInstallations}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold tabular-nums">
                              {srv.patchDeploymentRate.toFixed(1)}%
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {compMeta.label}
                            </span>
                          </div>
                          <Progress value={srv.patchDeploymentRate} className="h-1.5" />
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

      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent className="sm:max-w-md overflow-y-auto">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <span>{selected.name}</span>
                </SheetTitle>
                <SheetDescription>{selected.location || "-"}</SheetDescription>
              </SheetHeader>

              <div className="space-y-4 px-4 pb-6 text-sm">
                <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Connection</p>
                    <div className="pt-1">
                      <StatusBadge
                        label={getConnectionStatusMeta(selected.connectionStatus).label}
                        tone={getConnectionStatusMeta(selected.connectionStatus).tone}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Last Sync</p>
                    <div className="pt-1">
                      <StatusBadge
                        label={getSyncStatusMeta(selected.lastSyncStatus).label}
                        tone={getSyncStatusMeta(selected.lastSyncStatus).tone}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Endpoint</p>
                    <p className="font-mono pt-0.5 flex items-center gap-1">
                      {selected.useSsl ? (
                        <Lock className="size-3 text-emerald-500" />
                      ) : (
                        <LockOpen className="size-3 text-amber-500" />
                      )}
                      {selected.hostname}:{selected.port}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">IP / Version</p>
                    <p className="font-mono pt-0.5">
                      {selected.ipAddress} · v{selected.serverVersion}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Last Synced At</p>
                    <p className="pt-0.5">{formatDateTime(selected.lastSyncAt)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Next Scheduled</p>
                    <p className="pt-0.5">{formatRelativeTime(selected.nextScheduledSyncAt)}</p>
                  </div>
                </div>

                {selected.lastSyncError && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                    <p className="font-semibold mb-1">Latest Synchronization Error</p>
                    <p>{selected.lastSyncError}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md border p-2.5">
                    <p className="text-muted-foreground">Reporting Clients</p>
                    <p className="text-base font-semibold tabular-nums">
                      {selected.reportingClients} / {selected.totalClients} (
                      {selected.reportingRate.toFixed(1)}%)
                    </p>
                  </div>
                  <div className="rounded-md border p-2.5">
                    <p className="text-muted-foreground">Patch Compliance</p>
                    <p className="text-base font-semibold tabular-nums">
                      {selected.patchDeploymentRate.toFixed(1)}%
                    </p>
                  </div>
                  <div className="rounded-md border p-2.5">
                    <p className="text-muted-foreground">Missing Security</p>
                    <p className="text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      {selected.missingSecurityUpdates}
                    </p>
                  </div>
                  <div className="rounded-md border p-2.5">
                    <p className="text-muted-foreground">Failed Installs</p>
                    <p className="text-base font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {selected.failedInstallations}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    render={<Link href={`/clients?server=${selected.id}`} />}
                    nativeButton={false}
                  >
                    Filter Clients from {selected.name}
                    <ArrowUpRight className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    render={<Link href={`/events?tab=sync&server=${selected.id}`} />}
                    nativeButton={false}
                  >
                    View Sync History &amp; Events
                    <ArrowUpRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
