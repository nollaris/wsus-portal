import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ServersClient } from "@/components/servers/servers-client";
import { getServersOverview } from "@/lib/services/wsus-service";

async function ServersContent() {
  await connection();
  const servers = await getServersOverview();
  return <ServersClient servers={servers} />;
}

export default function ServersPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ServersContent />
    </Suspense>
  );
}
