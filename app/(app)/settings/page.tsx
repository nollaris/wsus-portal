import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { SettingsClient } from "@/features/settings/components/settings-client";
import { getSettingsOverview } from "@/features/settings/services/settings-service";
import { getDataSourceStatus } from "@/server/repositories";

async function SettingsContent() {
  await connection();
  const [overview, dataSource] = await Promise.all([
    getSettingsOverview(),
    getDataSourceStatus(),
  ]);

  return (
    <SettingsClient
      thresholds={overview.thresholds}
      dataSource={dataSource}
      servers={overview.servers}
      collector={overview.collector}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
