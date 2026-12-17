import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { globalSearch } from "@/lib/services/wsus-service";

export async function GET(request: NextRequest) {
  await connection();
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const serverId = request.nextUrl.searchParams.get("serverId") ?? undefined;
  const results = await globalSearch(q, serverId);
  return NextResponse.json(results);
}
