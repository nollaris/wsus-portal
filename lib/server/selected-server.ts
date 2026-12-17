import { cookies } from "next/headers";
import { getWsusRepository } from "@/lib/repositories";

export const SELECTED_SERVER_COOKIE = "wsus_selected_server";

export async function resolveSelectedServerId(
  searchParamsServer?: string | string[]
): Promise<string> {
  const repo = await getWsusRepository();
  const servers = await repo.getServers();
  const validIds = new Set(servers.map((s) => s.id));

  const queryParam = Array.isArray(searchParamsServer)
    ? searchParamsServer[0]
    : searchParamsServer;

  if (queryParam === "all") return "all";
  if (queryParam && validIds.has(queryParam)) return queryParam;

  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(SELECTED_SERVER_COOKIE)?.value;
  if (cookieVal && validIds.has(cookieVal)) {
    return cookieVal;
  }

  return "all";
}
