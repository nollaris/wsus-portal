import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getWsusRepository } from "@/lib/repositories";
import { getSettingsData } from "@/lib/services/wsus-service";
import { systemSettingsSchema } from "@/lib/validation/schemas";

export async function GET() {
  await connection();
  const data = await getSettingsData();
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const parsed = systemSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const entries = Object.entries(parsed.data).map(([key, value]) => ({
      key,
      value: String(value),
    }));

    const repo = await getWsusRepository();
    await repo.updateSettings(entries);
    const updated = await getSettingsData();
    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save settings" },
      { status: 400 }
    );
  }
}
