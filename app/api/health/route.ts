import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getDataSourceStatus, getWsusRepository } from "@/server/repositories";

export async function GET() {
  await connection();
  try {
    const [dataSource, repo] = await Promise.all([
      getDataSourceStatus(),
      getWsusRepository(),
    ]);
    const servers = await repo.getServers();
    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      dataSource,
      serversCount: servers.length,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}
