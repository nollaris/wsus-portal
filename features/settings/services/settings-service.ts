import { computeSiteServerHealth, parseThresholds } from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  MonitoringThresholds,
  SiteServerHealthRow,
  SystemSettingRecord,
} from "@/features/settings/types";

export async function getSettingsOverview(): Promise<{
  thresholds: MonitoringThresholds;
  settings: SystemSettingRecord[];
  servers: SiteServerHealthRow[];
}> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const servers = computeSiteServerHealth(dataset, thresholds);
  return {
    thresholds,
    settings: dataset.systemSettings,
    servers,
  };
}
