import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getReportData } from "@/lib/services/wsus-service";
import { reportQuerySchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  await connection();
  const sp = request.nextUrl.searchParams;
  const parsed = reportQuerySchema.safeParse({
    type: sp.get("type") ?? "client-status",
    serverId: sp.get("serverId") ?? undefined,
    groupId: sp.get("groupId") ?? undefined,
    fromDate: sp.get("fromDate") ?? undefined,
    toDate: sp.get("toDate") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid report parameters" }, { status: 400 });
  }

  const { type, serverId, groupId, fromDate, toDate } = parsed.data;
  const report = await getReportData(type, { serverId, groupId, fromDate, toDate });
  return NextResponse.json(report);
}
