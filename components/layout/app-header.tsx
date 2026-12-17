"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Info,
  Laptop,
  Monitor,
  Moon,
  Package,
  RefreshCw,
  Search,
  Server,
  Settings,
  Sun,
  User,
} from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import type { GlobalSearchResult, NotificationItem } from "@/types/wsus";
import { ServerSelector, type NavServerItem } from "./server-selector";

const ROUTE_LABELS: Record<string, string> = {
  servers: "WSUS Servers",
  clients: "Client Management",
  updates: "Update Management",
  compliance: "Compliance",
  synchronization: "Synchronization",
  reports: "Reports & Analytics",
  "activity-logs": "Activity Logs",
  settings: "Settings",
};

const emptySubscribe = () => () => {};

export function AppHeader({
  servers,
  selectedServerId,
  notifications,
  refreshedAt,
}: {
  servers: NavServerItem[];
  selectedServerId: string;
  notifications: NotificationItem[];
  refreshedAt: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { setTheme, theme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [isRefreshing, startRefresh] = React.useTransition();
  const [readIds, setReadIds] = React.useState<Set<string>>(() => new Set());

  // Global search state
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchLoading, setSearchLoading] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<GlobalSearchResult>({
    servers: [],
    clients: [],
    updates: [],
  });

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  React.useEffect(() => {
    if (!searchOpen) return;
    const q = searchQuery.trim();
    if (!q) return;

    const handle = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&serverId=${encodeURIComponent(selectedServerId)}`
        );
        if (res.ok) {
          const data = (await res.json()) as GlobalSearchResult;
          setSearchResults(data);
        }
      } finally {
        setSearchLoading(false);
      }
    }, 180);

    return () => clearTimeout(handle);
  }, [searchQuery, searchOpen, selectedServerId]);

  const segments = pathname.split("/").filter(Boolean);
  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length;

  function resolveSegmentLabel(segment: string, idx: number): string {
    if (ROUTE_LABELS[segment]) return ROUTE_LABELS[segment];
    if (idx === 1 && segments[0] === "servers") {
      const srv = servers.find((s) => s.id === segment);
      return srv ? srv.name : "Server Details";
    }
    if (idx === 1 && segments[0] === "clients") return "Client Details";
    if (idx === 1 && segments[0] === "updates") return "Update Details";
    return segment;
  }

  return (
    <header
      className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80"
      data-print-hide="true"
    >
      <div className="flex items-center gap-2 min-w-0">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-1 h-4" />
        <Breadcrumb className="hidden sm:block">
          <BreadcrumbList>
            <BreadcrumbItem>
              {segments.length === 0 ? (
                <BreadcrumbPage>Dashboard</BreadcrumbPage>
              ) : (
                <BreadcrumbLink render={<Link href="/" />}>Dashboard</BreadcrumbLink>
              )}
            </BreadcrumbItem>
            {segments.map((seg, idx) => {
              const href = "/" + segments.slice(0, idx + 1).join("/");
              const isLast = idx === segments.length - 1;
              const label = resolveSegmentLabel(seg, idx);
              return (
                <React.Fragment key={href}>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage className="max-w-48 truncate">{label}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink render={<Link href={href} />}>{label}</BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-2">
        {/* Global Server Selector */}
        <div className="hidden lg:block">
          <ServerSelector servers={servers} selectedServerId={selectedServerId} compact />
        </div>

        {/* Global Search Dialog */}
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-2 text-muted-foreground font-normal px-2.5"
              />
            }
          >
            <Search className="size-3.5" />
            <span className="hidden md:inline">Search servers, clients, KBs...</span>
            <kbd className="hidden xl:inline-flex h-5 items-center rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
              Ctrl K
            </kbd>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
            <DialogHeader className="sr-only">
              <DialogTitle>Global WSUS Search</DialogTitle>
              <DialogDescription>
                Search WSUS servers, managed clients, and KB updates.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center border-b px-3 py-2.5">
              <Search className="mr-2 size-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (!val.trim()) {
                    setSearchResults({ servers: [], clients: [], updates: [] });
                  }
                }}
                placeholder="Type computer name, IP, KB number, or WSUS server..."
                className="border-0 shadow-none focus-visible:ring-0 px-0 h-8"
                autoFocus
              />
            </div>
            <ScrollArea className="max-h-80 p-3">
              {!searchQuery.trim() ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Search across all WSUS servers, 160+ managed endpoints, and KB packages.
                </p>
              ) : searchLoading ? (
                <p className="py-6 text-center text-xs text-muted-foreground">Searching...</p>
              ) : searchResults.servers.length === 0 &&
                searchResults.clients.length === 0 &&
                searchResults.updates.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No results matched &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                <div className="space-y-4">
                  {searchResults.servers.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        WSUS Servers
                      </p>
                      {searchResults.servers.map((srv) => (
                        <Link
                          key={srv.id}
                          href={`/servers/${srv.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <Server className="size-3.5 text-muted-foreground" />
                            {srv.name}
                          </span>
                          <span className="text-xs text-muted-foreground">{srv.location}</span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {searchResults.clients.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Clients
                      </p>
                      {searchResults.clients.map((c) => (
                        <Link
                          key={c.id}
                          href={`/clients/${c.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <Monitor className="size-3.5 text-muted-foreground" />
                            {c.computerName}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {c.ipAddress} · {c.serverName}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {searchResults.updates.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Updates
                      </p>
                      {searchResults.updates.map((u) => (
                        <Link
                          key={u.id}
                          href={`/updates/${u.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Package className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="font-mono text-xs font-semibold shrink-0">
                              {u.kbNumber}
                            </span>
                            <span className="truncate">{u.title}</span>
                          </span>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {u.serverName}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </ScrollArea>
          </DialogContent>
        </Dialog>

        {/* Last Data Refresh */}
        <div
          className="hidden xl:flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
          title={`Last refreshed at ${formatDateTime(refreshedAt)}`}
        >
          <Clock className="size-3" />
          <span>Updated {formatRelativeTime(refreshedAt)}</span>
        </div>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={isRefreshing}
          aria-label="Refresh dashboard data"
          title="Refresh data"
        >
          <RefreshCw className={isRefreshing ? "size-4 animate-spin" : "size-4"} />
        </Button>

        {/* Notification Center */}
        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="relative"
                aria-label="Notification Center"
              />
            }
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-semibold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between border-b px-3 py-2.5">
              <div>
                <p className="text-sm font-semibold">Notifications</p>
                <p className="text-xs text-muted-foreground">
                  {unreadCount} active alert{unreadCount === 1 ? "" : "s"}
                </p>
              </div>
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setReadIds(new Set(notifications.map((n) => n.id)))}
                >
                  Mark all read
                </Button>
              )}
            </div>
            <ScrollArea className="max-h-72">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1 py-8 text-center">
                  <CheckCircle2 className="size-5 text-emerald-500" />
                  <p className="text-xs font-medium">All WSUS servers healthy</p>
                </div>
              ) : (
                <div className="divide-y">
                  {notifications.map((item) => {
                    const isRead = readIds.has(item.id);
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() =>
                          setReadIds((prev) => new Set([...prev, item.id]))
                        }
                        className="flex items-start gap-2.5 px-3 py-2.5 text-xs hover:bg-muted/50 transition-colors"
                      >
                        {item.severity === "error" ? (
                          <AlertTriangle className="size-4 shrink-0 text-rose-500 mt-0.5" />
                        ) : item.severity === "warning" ? (
                          <AlertTriangle className="size-4 shrink-0 text-amber-500 mt-0.5" />
                        ) : (
                          <Info className="size-4 shrink-0 text-sky-500 mt-0.5" />
                        )}
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className={isRead ? "font-normal text-muted-foreground" : "font-medium"}>
                              {item.title}
                            </p>
                            {!isRead && <span className="size-1.5 rounded-full bg-sky-500 shrink-0" />}
                          </div>
                          <p className="text-muted-foreground line-clamp-2">{item.description}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </PopoverContent>
        </Popover>

        {/* Theme Toggle */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-sm" aria-label="Toggle theme" />
            }
          >
            {mounted ? (
              theme === "dark" ? (
                <Moon className="size-4" />
              ) : theme === "light" ? (
                <Sun className="size-4" />
              ) : (
                <Laptop className="size-4" />
              )
            ) : (
              <Sun className="size-4" />
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Theme</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => setTheme("light")}>
                <Sun className="size-4" />
                <span>Light</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setTheme("dark")}>
                <Moon className="size-4" />
                <span>Dark</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setTheme("system")}>
                <Laptop className="size-4" />
                <span>System</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="sm" className="h-8 gap-2 px-2">
                <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <User className="size-3.5" />
                </span>
                <span className="hidden md:inline text-xs font-medium">SecOps Admin</span>
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">Enterprise Patch Admin</span>
                  <span className="text-[11px] font-normal text-muted-foreground">
                    secops@corp.local
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push("/servers")}>
                <Server className="size-4" />
                <span>Manage WSUS Servers</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/activity-logs")}>
                <Clock className="size-4" />
                <span>Audit & Activity Logs</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/settings")}>
                <Settings className="size-4" />
                <span>Monitoring Settings</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
