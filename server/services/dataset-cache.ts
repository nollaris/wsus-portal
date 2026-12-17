import { cache } from "react";
import { getWsusRepository } from "@/server/repositories";
import type { WsusDataset } from "@/types/wsus";

export const getCachedFullDataset = cache(async (): Promise<WsusDataset> => {
  const repo = await getWsusRepository();
  return repo.getFullDataset();
});
