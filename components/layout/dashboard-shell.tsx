import * as React from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getDataSourceStatus } from "@/server/repositories";
import { getHeaderNotifications } from "@/server/services/monitoring-service";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export async function DashboardShell({ children }: { children: React.ReactNode }) {
  await connection();

  const [cookieStore, dataSource, notifications] = await Promise.all([
    cookies(),
    getDataSourceStatus(),
    getHeaderNotifications(),
  ]);

  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";
  const refreshedAt = new Date().toISOString();

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar dataSource={dataSource} />
      <SidebarInset>
        <AppHeader notifications={notifications} refreshedAt={refreshedAt} />
        <div className="flex-1 min-w-0 p-4 md:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
