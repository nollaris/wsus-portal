import { NextResponse } from "next/server";
import { getWsusRepository } from "@/server/repositories";

export async function POST() {
  try {
    const repo = await getWsusRepository();
    await repo.resetDemoData();
    return NextResponse.json({
      reset: true,
      dataSource: repo.kind,
      message: "Demo dataset restored to initial baseline.",
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to reset demo dataset" },
      { status: 500 }
    );
  }
}
