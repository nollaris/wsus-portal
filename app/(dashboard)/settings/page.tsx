import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { SettingsClient } from "@/components/settings/settings-client";
import { getDataSourceStatus } from "@/lib/repositories";
import { getSettingsData } from "@/lib/services/wsus-service";

async function SettingsContent() {
  await connection();
  const [settingsData, dataSource] = await Promise.all([
    getSettingsData(),
    getDataSourceStatus(),
  ]);

  return (
    <SettingsClient
      thresholds={settingsData.thresholds}
      dataSource={dataSource}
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
