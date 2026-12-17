"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { KpiMetric } from "@/types/wsus";

const STATUS_BORDER: Record<KpiMetric["status"], string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-sky-500",
  neutral: "bg-zinc-400",
};

const SPARK_COLOR: Record<KpiMetric["status"], string> = {
  success: "var(--chart-1)",
  info: "var(--chart-2)",
  warning: "var(--chart-3)",
  danger: "var(--chart-4)",
  neutral: "var(--chart-5)",
};

export function KpiCard({ metric }: { metric: KpiMetric }) {
  const sparkData = metric.sparkline.map((value, idx) => ({ idx, value }));
  const TrendIcon =
    metric.trendDirection === "up"
      ? ArrowUpRight
      : metric.trendDirection === "down"
        ? ArrowDownRight
        : ArrowRight;

  return (
    <Card className="relative overflow-hidden border bg-card py-0 shadow-none">
      <div className={cn("absolute inset-y-0 left-0 w-1", STATUS_BORDER[metric.status])} />
      <CardContent className="p-4 pl-5">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">{metric.label}</p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                {metric.displayValue}
              </span>
            </div>
          </div>

          <div className="h-10 w-20 shrink-0 opacity-85">
            {sparkData.length > 1 && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sparkData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={SPARK_COLOR[metric.status]}
                    strokeWidth={1.75}
                    fill={SPARK_COLOR[metric.status]}
                    fillOpacity={0.14}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              metric.isPositiveTrend
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            )}
          >
            <TrendIcon className="size-3.5" />
            {metric.deltaLabel}
          </span>
          <span className="text-muted-foreground truncate">{metric.subtitle}</span>
        </div>
      </CardContent>
    </Card>
  );
}
