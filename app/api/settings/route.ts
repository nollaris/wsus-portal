import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getWsusRepository } from "@/server/repositories";
import { parseThresholds } from "@/server/services/aggregation";
import { systemSettingsSchema } from "@/lib/validations/schemas";

export async function GET() {
  await connection();
  const repo = await getWsusRepository();
  const settings = await repo.getSettings();
  return NextResponse.json({
    thresholds: parseThresholds(settings),
    settings,
  });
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
    const settings = await repo.updateSettings(entries);
    return NextResponse.json({
      thresholds: parseThresholds(settings),
      settings,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save settings" },
      { status: 400 }
    );
  }
}
