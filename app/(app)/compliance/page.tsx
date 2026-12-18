import { Suspense } from "react";
import { connection } from "next/server";
import { TablePageSkeleton } from "@/components/shared/page-skeletons";
import { ComplianceClient } from "@/features/compliance/components/compliance-client";
import { getComplianceOverview } from "@/features/compliance/services/compliance-service";

async function ComplianceContent() {
  await connection();
  const data = await getComplianceOverview();
  return <ComplianceClient data={data} />;
}

export default function CompliancePage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ComplianceContent />
    </Suspense>
  );
}
