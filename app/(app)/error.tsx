"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6">
      <Card className="max-w-md w-full shadow-none">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-rose-500/10 text-rose-500">
            <AlertTriangle className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Unable to load WSUS monitoring data</h2>
            <p className="text-sm text-muted-foreground">
              {error.message || "An unexpected error occurred while loading this view."}
            </p>
          </div>
          <Button onClick={reset} size="sm" className="gap-2">
            <RotateCcw className="size-3.5" />
            Retry
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
