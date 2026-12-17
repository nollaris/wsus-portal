"use client";

import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ReportType } from "@/types/wsus";

export function ExportMenu({
  reportType,
  serverId,
  label = "Export",
}: {
  reportType: ReportType;
  serverId?: string;
  label?: string;
}) {
  const buildHref = (format: "csv" | "xlsx") => {
    const params = new URLSearchParams({ type: reportType, format });
    if (serverId && serverId !== "all") {
      params.set("serverId", serverId);
    }
    return `/api/reports/export?${params.toString()}`;
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm" className="h-8 gap-1.5" data-print-hide="true" />
        }
      >
        <Download className="size-3.5" />
        <span>{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          onClick={() => {
            window.location.href = buildHref("csv");
          }}
        >
          <Download className="size-4" />
          <span>Export CSV</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            window.location.href = buildHref("xlsx");
          }}
        >
          <FileSpreadsheet className="size-4" />
          <span>Export Excel (.xlsx)</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.print()}>
          <Printer className="size-4" />
          <span>Print View</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
