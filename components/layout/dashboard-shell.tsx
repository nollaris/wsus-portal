import * as React from "react";
import { connection } from "next/server";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getDataSourceStatus } from "@/server/repositories";
import { getHeaderNotifications } from "@/server/services/monitoring-service";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export async function DashboardShell({ children }: { children: React.ReactNode }) {
  await connection();

  const [dataSource, notifications] = await Promise.all([
    getDataSourceStatus(),
    getHeaderNotifications(),
  ]);

  const refreshedAt = new Date().toISOString();

  return (
    <SidebarProvider>
      <AppSidebar dataSource={dataSource} />
      <SidebarInset>
        <AppHeader notifications={notifications} refreshedAt={refreshedAt} />
        <div className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
