import * as React from "react";
import { connection } from "next/server";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getDataSourceStatus, getWsusRepository } from "@/lib/repositories";
import { resolveSelectedServerId } from "@/lib/server/selected-server";
import { getNotifications } from "@/lib/services/wsus-service";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export async function DashboardShell({ children }: { children: React.ReactNode }) {
  await connection();

  const [repo, dataSource, selectedServerId] = await Promise.all([
    getWsusRepository(),
    getDataSourceStatus(),
    resolveSelectedServerId(),
  ]);

  const [servers, notifications] = await Promise.all([
    repo.getServers(),
    getNotifications(selectedServerId),
  ]);

  const navServers = servers.map((s) => ({
    id: s.id,
    name: s.name,
    location: s.location,
    connectionStatus: s.connectionStatus,
  }));

  const refreshedAt = new Date().toISOString();

  return (
    <SidebarProvider>
      <AppSidebar
        servers={navServers}
        selectedServerId={selectedServerId}
        dataSource={dataSource}
      />
      <SidebarInset>
        <AppHeader
          servers={navServers}
          selectedServerId={selectedServerId}
          notifications={notifications}
          refreshedAt={refreshedAt}
        />
        <div className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
