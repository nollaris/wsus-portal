import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getSettingsOverview } from "@/features/settings/services/settings-service";
import { getWsusRepository } from "@/server/repositories";
import { wsusServerCreateSchema } from "@/lib/validations/schemas";

export async function GET() {
  await connection();
  try {
    const { servers } = await getSettingsOverview();
    return NextResponse.json({ servers });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load WSUS servers" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const parsed = wsusServerCreateSchema.safeParse(body);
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
    const server = await repo.createServer(parsed.data);
    return NextResponse.json({ server }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create WSUS server";
    const status = message.toLowerCase().includes("already exists") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
