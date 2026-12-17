"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ChevronRight,
  Database,
  FileBarChart2,
  LayoutDashboard,
  Monitor,
  PackageCheck,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/shared/status-badge";
import { getConnectionStatusMeta } from "@/lib/format";
import type { DataSourceInfo } from "@/types/wsus";
import { ServerSelector, type NavServerItem } from "./server-selector";

interface NavSubItem {
  title: string;
  href: string;
}

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  subItems?: NavSubItem[];
}

export function AppSidebar({
  servers,
  selectedServerId,
  dataSource,
}: {
  servers: NavServerItem[];
  selectedServerId: string;
  dataSource: DataSourceInfo;
}) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const mainNav: NavItem[] = [
    { title: "Dashboard", href: "/", icon: LayoutDashboard },
    {
      title: "WSUS Servers",
      href: "/servers",
      icon: Server,
      subItems: [
        { title: "All Servers", href: "/servers" },
        ...servers.slice(0, 5).map((s) => ({
          title: s.name,
          href: `/servers/${s.id}`,
        })),
      ],
    },
    {
      title: "Client Management",
      href: "/clients",
      icon: Monitor,
      subItems: [
        { title: "All Clients", href: "/clients" },
        { title: "Non-Reporting", href: "/clients?status=not_reporting" },
        { title: "Reboot Required", href: "/clients?reboot=true" },
      ],
    },
    {
      title: "Update Management",
      href: "/updates",
      icon: PackageCheck,
      subItems: [
        { title: "All Updates", href: "/updates" },
        { title: "Security Updates", href: "/updates?classification=security-updates" },
        { title: "Failed Installations", href: "/updates?status=failed" },
      ],
    },
    { title: "Compliance", href: "/compliance", icon: ShieldCheck },
    { title: "Synchronization", href: "/synchronization", icon: RefreshCw },
  ];

  const opsNav: NavItem[] = [
    { title: "Reports & Analytics", href: "/reports", icon: FileBarChart2 },
    { title: "Activity Logs", href: "/activity-logs", icon: Activity },
    { title: "Settings", href: "/settings", icon: Settings },
  ];

  return (
    <Sidebar collapsible="icon" data-print-hide="true">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-3">
        <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ShieldCheck className="size-4" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold tracking-tight text-sidebar-foreground">
              WSUS Monitor
            </span>
            <span className="text-[11px] text-muted-foreground">Enterprise Patch Ops</span>
          </div>
        </Link>

        <div className="pt-2 group-data-[collapsible=icon]:hidden">
          <ServerSelector servers={servers} selectedServerId={selectedServerId} />
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Monitoring & Operations</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNav.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;

                if (item.subItems && item.subItems.length > 0) {
                  return (
                    <Collapsible
                      key={item.href}
                      defaultOpen={active}
                      className="group/collapsible"
                    >
                      <SidebarMenuItem>
                        <div className="flex items-center">
                          <SidebarMenuButton
                            render={<Link href={item.href} />}
                            isActive={active}
                            tooltip={item.title}
                            className="flex-1"
                          >
                            <Icon className="size-4" />
                            <span>{item.title}</span>
                          </SidebarMenuButton>
                          <CollapsibleTrigger
                            aria-label={`Toggle ${item.title} submenu`}
                            className="mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:hidden"
                          >
                            <ChevronRight className="size-3.5 transition-transform duration-150 group-data-[open]/collapsible:rotate-90" />
                          </CollapsibleTrigger>
                        </div>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.subItems.map((sub) => {
                              const srvMatch = servers.find((s) => `/servers/${s.id}` === sub.href);
                              return (
                                <SidebarMenuSubItem key={sub.href}>
                                  <SidebarMenuSubButton
                                    render={<Link href={sub.href} />}
                                    isActive={pathname === sub.href}
                                  >
                                    {srvMatch && (
                                      <StatusDot
                                        tone={
                                          getConnectionStatusMeta(srvMatch.connectionStatus).tone
                                        }
                                      />
                                    )}
                                    <span>{sub.title}</span>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                }

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={active}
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

        <SidebarSeparator />

        <SidebarGroup>
          <SidebarGroupLabel>Governance & Audit</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {opsNav.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={active}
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

      <SidebarFooter className="border-t border-sidebar-border p-3 group-data-[collapsible=icon]:p-2">
        <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:justify-center">
          <div className="flex items-center gap-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
            <Database className="size-3.5 shrink-0" />
            <span className="truncate">
              {dataSource.active === "prisma" ? "PostgreSQL" : "Demo Mode"}
            </span>
          </div>
          <Badge
            variant="outline"
            className="text-[10px] px-1.5 py-0 group-data-[collapsible=icon]:hidden"
          >
            {dataSource.active === "prisma" ? "LIVE DB" : "MOCK"}
          </Badge>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
