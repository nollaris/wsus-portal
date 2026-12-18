import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { EventsSyncClient } from "@/features/events/components/events-sync-client";
import { getEventsSyncOverview } from "@/features/events/services/events-service";

async function EventsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParams;
  const data = await getEventsSyncOverview();

  const initialTab = sp.tab === "events" ? "events" : "sync";
  const initialServer = typeof sp.server === "string" ? sp.server : "all";
  const initialStatus = typeof sp.status === "string" ? sp.status : "all";

  return (
    <EventsSyncClient
      data={data}
      initialTab={initialTab}
      initialServer={initialServer}
      initialStatus={initialStatus}
    />
  );
}

export default function EventsPage({ searchParams }: PageProps<"/events">) {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <EventsContent searchParams={searchParams} />
    </Suspense>
  );
}
