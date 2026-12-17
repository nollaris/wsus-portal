import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { globalSearch } from "@/server/services/monitoring-service";

export async function GET(request: NextRequest) {
  await connection();
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const results = await globalSearch(q);
  return NextResponse.json(results);
}
