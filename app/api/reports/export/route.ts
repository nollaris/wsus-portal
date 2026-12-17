import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import ExcelJS from "exceljs";
import { getReportData } from "@/server/services/monitoring-service";
import { reportQuerySchema } from "@/lib/validations/schemas";

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = value === undefined ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  await connection();
  const sp = request.nextUrl.searchParams;
  const parsed = reportQuerySchema.safeParse({
    type: sp.get("type") ?? "client-status",
    serverId: sp.get("serverId") ?? undefined,
    groupId: sp.get("groupId") ?? undefined,
    fromDate: sp.get("fromDate") ?? undefined,
    toDate: sp.get("toDate") ?? undefined,
    format: sp.get("format") ?? "csv",
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid report query parameters" }, { status: 400 });
  }

  const { type, serverId, groupId, fromDate, toDate, format = "csv" } = parsed.data;
  const report = await getReportData(type, { serverId, groupId, fromDate, toDate });
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "WSUS Monitoring Dashboard";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Report");
    sheet.columns = report.columns.map((col) => ({
      header: col.label,
      key: col.key,
      width: Math.max(16, Math.min(42, col.label.length + 10)),
    }));

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEFF3F8" },
    };

    for (const row of report.rows) {
      sheet.addRow(row);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="wsus-${type}-${dateStamp}.xlsx"`,
      },
    });
  }

  const headerLine = report.columns.map((c) => escapeCsvCell(c.label)).join(",");
  const dataLines = report.rows.map((row) =>
    report.columns.map((c) => escapeCsvCell(row[c.key])).join(",")
  );
  const csvContent = "\uFEFF" + [headerLine, ...dataLines].join("\r\n");

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wsus-${type}-${dateStamp}.csv"`,
    },
  });
}
