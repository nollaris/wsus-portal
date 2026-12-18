import { prisma, getPgPool } from "@/server/db/prisma";
import {
  detectUpdateArchitecture,
  normalizeComputerArchitecture,
} from "@/server/services/architecture";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env may already be loaded
  }
}

async function main(): Promise<void> {
  // 1. Reconcile Update.architecture using strict metadata detection (no x64 fallback)
  const updates = await prisma.update.findMany({
    select: {
      id: true,
      title: true,
      product: true,
      architecture: true,
    },
  });

  let updatesUpdated = 0;
  const updateArchCounts = new Map<string, number>();

  for (const upd of updates) {
    const detected = detectUpdateArchitecture({
      title: upd.title,
      productTitles: upd.product ? [upd.product] : undefined,
    });
    updateArchCounts.set(detected, (updateArchCounts.get(detected) ?? 0) + 1);

    if (upd.architecture !== detected) {
      await prisma.update.update({
        where: { id: upd.id },
        data: { architecture: detected },
      });
      updatesUpdated++;
    }
  }

  // 2. Reconcile Computer.architecture:
  //    - Normalize verified values (where clientVersion was fetched from WSUS detail API)
  //    - Mark computers with clientVersion === null as UNKNOWN (they had defaulted to "x64" without WSUS evidence)
  const computers = await prisma.computer.findMany({
    select: {
      id: true,
      architecture: true,
      clientVersion: true,
    },
  });

  let computersUpdated = 0;
  const computerArchCounts = new Map<string, number>();

  for (const comp of computers) {
    const nextArch = comp.clientVersion
      ? normalizeComputerArchitecture(comp.architecture)
      : "UNKNOWN";
    computerArchCounts.set(nextArch, (computerArchCounts.get(nextArch) ?? 0) + 1);

    if (comp.architecture !== nextArch) {
      await prisma.computer.update({
        where: { id: comp.id },
        data: { architecture: nextArch },
      });
      computersUpdated++;
    }
  }

  console.log("=== Architecture Reconciliation Complete ===");
  console.log(`Updates inspected: ${updates.length}, updated: ${updatesUpdated}`);
  console.log("Update architectures:", Object.fromEntries(updateArchCounts));
  console.log(`Computers inspected: ${computers.length}, updated: ${computersUpdated}`);
  console.log("Computer architectures:", Object.fromEntries(computerArchCounts));
}

main()
  .then(async () => {
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Reconciliation failed:", err);
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(1);
  });
