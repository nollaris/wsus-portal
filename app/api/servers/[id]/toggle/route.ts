import { NextRequest, NextResponse } from "next/server";
import { getWsusRepository } from "@/server/repositories";
import { wsusServerToggleSchema } from "@/lib/validations/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => ({}));
    const parsed = wsusServerToggleSchema.safeParse(body);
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
    const existing = await repo.getServerById(id);
    if (!existing) {
      return NextResponse.json({ error: "WSUS server not found" }, { status: 404 });
    }

    const nextEnabled =
      parsed.data.enabled !== undefined
        ? parsed.data.enabled
        : !existing.monitoringEnabled;

    const updated = await repo.updateServer(id, {
      monitoringEnabled: nextEnabled,
    });
    if (!updated) {
      return NextResponse.json({ error: "WSUS server not found" }, { status: 404 });
    }

    return NextResponse.json({ server: updated });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to toggle WSUS server",
      },
      { status: 400 }
    );
  }
}
