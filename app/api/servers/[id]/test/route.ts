import { NextRequest, NextResponse } from "next/server";
import { getWsusRepository } from "@/server/repositories";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const repo = await getWsusRepository();
  const result = await repo.testServerConnection(id);
  if (!result) {
    return NextResponse.json({ error: "WSUS server not found" }, { status: 404 });
  }
  return NextResponse.json(result);
}
