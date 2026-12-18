import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const NAV_SKELETON_SLOTS = [
  "nav-1",
  "nav-2",
  "nav-3",
  "nav-4",
  "nav-5",
  "nav-6",
  "nav-7",
  "nav-8",
  "nav-9",
] as const;

const KPI_SKELETON_SLOTS = [
  "kpi-1",
  "kpi-2",
  "kpi-3",
  "kpi-4",
  "kpi-5",
  "kpi-6",
  "kpi-7",
  "kpi-8",
] as const;

const CHART_SKELETON_SLOTS = ["chart-1", "chart-2", "chart-3", "chart-4"] as const;
const TABLE_KPI_SLOTS = ["tkpi-1", "tkpi-2", "tkpi-3", "tkpi-4"] as const;

export function ShellSkeleton() {
  return (
    <div className="flex min-h-svh w-full bg-background">
      <div className="hidden w-64 border-r bg-sidebar p-4 md:flex md:flex-col md:gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-9 w-full" />
        <div className="space-y-2 pt-2">
          {NAV_SKELETON_SLOTS.map((slot) => (
            <Skeleton key={slot} className="h-8 w-full" />
          ))}
        </div>
      </div>
      <div className="flex-1 flex flex-col">
        <div className="h-14 border-b px-4 flex items-center justify-between">
          <Skeleton className="h-5 w-48" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
        <div className="p-6 space-y-6">
          <DashboardSkeleton />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b pb-4">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {KPI_SKELETON_SLOTS.map((slot) => (
          <Card key={slot} className="shadow-none">
            <CardContent className="p-4 space-y-3">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {CHART_SKELETON_SLOTS.map((slot) => (
          <Card key={slot} className="shadow-none">
            <CardHeader>
              <Skeleton className="h-5 w-44" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-56 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function TablePageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b pb-4">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TABLE_KPI_SLOTS.map((slot) => (
          <Skeleton key={slot} className="h-24 w-full rounded-lg" />
        ))}
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    </div>
  );
}
