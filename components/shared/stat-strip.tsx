import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { StatusDot } from "@/components/shared/status-badge";
import type { SemanticTone } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { FleetStatMetric, SemanticStatus } from "@/types/wsus";

const STATUS_TO_TONE: Record<SemanticStatus, SemanticTone> = {
  success: "success",
  warning: "warning",
  danger: "danger",
  info: "info",
  neutral: "neutral",
};

export function StatStrip({
  items,
  columns = 6,
}: {
  items: FleetStatMetric[];
  columns?: 3 | 4 | 6;
}) {
  const gridClass =
    columns === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : columns === 4
        ? "grid-cols-2 lg:grid-cols-4"
        : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-6";

  return (
    <section
      aria-label="Key Fleet Metrics"
      className={cn(
        "grid overflow-hidden rounded-lg border bg-card divide-y sm:divide-y-0 sm:divide-x",
        gridClass
      )}
    >
      {items.map((item) => {
        const content = (
          <div className="flex flex-col justify-between gap-1.5 p-3.5 h-full transition-colors hover:bg-muted/35">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground truncate">
                <StatusDot tone={STATUS_TO_TONE[item.status]} />
                {item.label}
              </span>
              {item.href && (
                <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground opacity-60" />
              )}
            </div>
            <div className="text-xl font-semibold tracking-tight tabular-nums text-foreground">
              {item.value}
            </div>
            <p className="text-[11px] text-muted-foreground line-clamp-1">{item.subValue}</p>
          </div>
        );

        if (item.href) {
          return (
            <Link key={item.id} href={item.href} className="block focus:outline-none">
              {content}
            </Link>
          );
        }
        return <div key={item.id}>{content}</div>;
      })}
    </section>
  );
}
