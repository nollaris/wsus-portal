import { NextRequest, NextResponse } from "next/server";
import { getWsusRepository } from "@/lib/repositories";
import { updateApprovalSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = updateApprovalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid approval status", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const repo = await getWsusRepository();
    const update = await repo.updateApprovalStatus(id, parsed.data.approvalStatus);
    if (!update) {
      return NextResponse.json({ error: "Update not found" }, { status: 404 });
    }
    return NextResponse.json({ update });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update approval" },
      { status: 400 }
    );
  }
}
