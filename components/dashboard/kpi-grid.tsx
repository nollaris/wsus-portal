"use client";

import { KpiCard } from "@/components/shared/kpi-card";
import type { KpiMetric } from "@/types/wsus";

export function KpiGrid({ kpis }: { kpis: KpiMetric[] }) {
  return (
    <section aria-label="Global WSUS Key Performance Indicators">
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((metric) => (
          <KpiCard key={metric.id} metric={metric} />
        ))}
      </div>
    </section>
  );
}
