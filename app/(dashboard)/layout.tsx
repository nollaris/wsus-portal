import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ShellSkeleton } from "@/components/shared/page-skeletons";

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}
