import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getWsusRepository } from "@/server/repositories";
import { wsusServerUpdateSchema } from "@/lib/validations/schemas";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const repo = await getWsusRepository();
  const server = await repo.getServerById(id);
  if (!server) {
    return NextResponse.json({ error: "WSUS server not found" }, { status: 404 });
  }
  return NextResponse.json({ server });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = wsusServerUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const repo = await getWsusRepository();
    const server = await repo.updateServer(id, parsed.data);
    if (!server) {
      return NextResponse.json({ error: "WSUS server not found" }, { status: 404 });
    }
    return NextResponse.json({ server });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update WSUS server";
    const status = message.toLowerCase().includes("already uses") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const repo = await getWsusRepository();
  const deleted = await repo.deleteServer(id);
  if (!deleted) {
    return NextResponse.json({ error: "WSUS server not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
