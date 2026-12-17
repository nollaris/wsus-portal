"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Server } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusDot } from "@/components/shared/status-badge";
import { getConnectionStatusMeta } from "@/lib/format";
import type { ConnectionStatus } from "@/types/wsus";

export interface NavServerItem {
  id: string;
  name: string;
  location: string;
  connectionStatus: ConnectionStatus;
}

export function ServerSelector({
  servers,
  selectedServerId,
  compact = false,
}: {
  servers: NavServerItem[];
  selectedServerId: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const selectedServer = servers.find((s) => s.id === selectedServerId);
  const selectedLabel = selectedServer
    ? selectedServer.name
    : `All Servers (${servers.length})`;

  async function handleSelect(nextValue: string | null) {
    if (nextValue === null || nextValue === selectedServerId) return;
    await fetch("/api/context/server", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serverId: nextValue }),
    });
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <Select value={selectedServerId} onValueChange={handleSelect} disabled={isPending}>
      <SelectTrigger
        size={compact ? "sm" : "default"}
        aria-label="Global WSUS Server Selector"
        className={compact ? "w-44 bg-background" : "w-full bg-background"}
      >
        <div className="flex items-center gap-2 min-w-0 truncate">
          {selectedServer ? (
            <StatusDot tone={getConnectionStatusMeta(selectedServer.connectionStatus).tone} />
          ) : (
            <Server className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <SelectValue className="truncate font-medium">{selectedLabel}</SelectValue>
        </div>
      </SelectTrigger>
      <SelectContent align="start" className="min-w-56">
        <SelectItem value="all">
          <div className="flex items-center gap-2">
            <Server className="size-3.5 text-muted-foreground" />
            <span>All Servers ({servers.length})</span>
          </div>
        </SelectItem>
        {servers.map((srv) => {
          const meta = getConnectionStatusMeta(srv.connectionStatus);
          return (
            <SelectItem key={srv.id} value={srv.id}>
              <div className="flex items-center gap-2">
                <StatusDot tone={meta.tone} />
                <span className="font-medium">{srv.name}</span>
                <span className="text-xs text-muted-foreground truncate max-w-28">
                  {srv.location.split("—")[0].trim()}
                </span>
              </div>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
