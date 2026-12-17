import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CriticalIssueItem } from "@/features/overview/types";

export function CriticalIssuesBanner({ issues }: { issues: CriticalIssueItem[] }) {
  if (issues.length === 0) {
    return (
      <section
        aria-label="Fleet Health Status"
        className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-4 py-2.5 text-xs"
      >
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>All WSUS servers are connected, synchronized, and operating within SLA targets.</span>
        </div>
      </section>
    );
  }

  const hasCritical = issues.some((i) => i.severity === "critical");

  return (
    <section
      aria-label="Critical Issues Requiring Attention"
      className={cn(
        "rounded-lg border p-3.5",
        hasCritical
          ? "border-rose-500/30 bg-rose-500/5"
          : "border-amber-500/30 bg-amber-500/5"
      )}
    >
      <div className="flex items-center gap-2 mb-2.5">
        <AlertTriangle
          className={cn(
            "size-4 shrink-0",
            hasCritical ? "text-rose-500" : "text-amber-500"
          )}
        />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Action Required — Active Fleet Issues ({issues.length})
        </h2>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {issues.map((issue) => (
          <div
            key={issue.id}
            className="flex items-center justify-between gap-3 rounded-md border bg-card/90 px-3 py-2"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-2 rounded-full shrink-0",
                    issue.severity === "critical" ? "bg-rose-500" : "bg-amber-500"
                  )}
                />
                <p className="text-xs font-semibold text-foreground truncate">{issue.title}</p>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">{issue.detail}</p>
            </div>
            <Button
              variant="outline"
              size="xs"
              className="shrink-0"
              render={<Link href={issue.href} />}
              nativeButton={false}
            >
              {issue.actionLabel}
              <ArrowRight className="size-3" />
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
