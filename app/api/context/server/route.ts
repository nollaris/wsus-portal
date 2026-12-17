import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SELECTED_SERVER_COOKIE } from "@/lib/server/selected-server";

const bodySchema = z.object({
  serverId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid serverId" }, { status: 400 });
    }

    const response = NextResponse.json({ selectedServerId: parsed.data.serverId });
    response.cookies.set(SELECTED_SERVER_COOKIE, parsed.data.serverId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "lax",
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
