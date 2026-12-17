"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Database,
  LayoutDashboard,
  Monitor,
  PackageCheck,
  Settings,
  ShieldCheck,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { MONITORING_ROUTES, SYSTEM_ROUTES } from "@/lib/constants";
import type { DataSourceInfo } from "@/types/wsus";

const NAV_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  clients: Monitor,
  updates: PackageCheck,
  compliance: ShieldCheck,
  events: Activity,
  settings: Settings,
};

export function AppSidebar({ dataSource }: { dataSource: DataSourceInfo }) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <Sidebar collapsible="icon" data-print-hide="true">
      <SidebarHeader className="px-3 py-3 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-3">
        <Link
          href="/"
          aria-label="WSUS Central Home"
          className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0"
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ShieldCheck className="size-4" />
          </div>
          <div className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">
              WSUS Central
            </span>
            <span className="truncate text-[11px] text-muted-foreground">Fleet Monitoring</span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="pt-1">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {MONITORING_ROUTES.map((item) => {
                const Icon = NAV_ICONS[item.key] ?? LayoutDashboard;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={isActive(item.href)}
                      tooltip={item.title}
                    >
                      <Icon className="size-4" />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="pt-1">
          <SidebarGroupContent>
            <SidebarMenu>
              {SYSTEM_ROUTES.map((item) => {
                const Icon = NAV_ICONS[item.key] ?? Settings;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={isActive(item.href)}
                      tooltip={item.title}
                    >
                      <Icon className="size-4" />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-3">
        <div
          className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:justify-center"
          title={dataSource.active === "prisma" ? "PostgreSQL (LIVE DB)" : "Demo Mock (DEMO)"}
        >
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Database className="size-3.5 shrink-0" />
            <span className="truncate group-data-[collapsible=icon]:hidden">
              {dataSource.active === "prisma" ? "PostgreSQL" : "Demo Mock"}
            </span>
          </div>
          <Badge
            variant="outline"
            className="text-[10px] px-1.5 py-0 group-data-[collapsible=icon]:hidden"
          >
            {dataSource.active === "prisma" ? "LIVE DB" : "DEMO"}
          </Badge>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
