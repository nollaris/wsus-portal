import * as React from "react";
import { Badge } from "@/components/ui/badge";

export function PageHeader({
  title,
  description,
  scopeLabel,
  actions,
}: {
  title: string;
  description: string;
  scopeLabel?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground break-words [overflow-wrap:anywhere]">
            {title}
          </h1>
          {scopeLabel && (
            <Badge variant="outline" className="text-xs font-normal">
              Scope: {scopeLabel}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2" data-print-hide="true">
          {actions}
        </div>
      )}
    </div>
  );
}
