import { prisma } from "@/server/db/prisma";
import { generateDemoDataset } from "@/server/data-sources/mock/dataset";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env may already be loaded in environment
  }
}

export async function seedDatabase(): Promise<void> {
  const dataset = generateDemoDataset();

  // Clear existing data in foreign-key safe order
  await prisma.activityLog.deleteMany();
  await prisma.computerUpdateStatus.deleteMany();
  await prisma.synchronizationHistory.deleteMany();
  await prisma.monitoringSnapshot.deleteMany();
  await prisma.computer.deleteMany();
  await prisma.update.deleteMany();
  await prisma.computerGroup.deleteMany();
  await prisma.updateClassification.deleteMany();
  await prisma.wsusServer.deleteMany();
  await prisma.systemSetting.deleteMany();

  await prisma.updateClassification.createMany({
    data: dataset.classifications,
  });

  await prisma.wsusServer.createMany({
    data: dataset.servers.map((s) => ({
      ...s,
      lastConnectedAt: s.lastConnectedAt ? new Date(s.lastConnectedAt) : null,
      lastSyncAt: s.lastSyncAt ? new Date(s.lastSyncAt) : null,
      nextScheduledSyncAt: s.nextScheduledSyncAt ? new Date(s.nextScheduledSyncAt) : null,
      createdAt: new Date(s.createdAt),
      updatedAt: new Date(s.updatedAt),
    })),
  });

  await prisma.computerGroup.createMany({
    data: dataset.computerGroups.map((g) => ({
      ...g,
      createdAt: new Date(g.createdAt),
    })),
  });

  await prisma.computer.createMany({
    data: dataset.computers.map((c) => ({
      ...c,
      lastStatusReportAt: c.lastStatusReportAt ? new Date(c.lastStatusReportAt) : null,
      lastSyncAt: c.lastSyncAt ? new Date(c.lastSyncAt) : null,
      lastContactAt: c.lastContactAt ? new Date(c.lastContactAt) : null,
      createdAt: new Date(c.createdAt),
      updatedAt: new Date(c.updatedAt),
    })),
  });

  await prisma.update.createMany({
    data: dataset.updates.map((u) => ({
      ...u,
      releaseDate: new Date(u.releaseDate),
      createdAt: new Date(u.createdAt),
      updatedAt: new Date(u.updatedAt),
    })),
  });

  // Insert statuses in batches for clean PostgreSQL performance
  const chunkSize = 500;
  for (let i = 0; i < dataset.computerUpdateStatuses.length; i += chunkSize) {
    const slice = dataset.computerUpdateStatuses.slice(i, i + chunkSize);
    await prisma.computerUpdateStatus.createMany({
      data: slice.map((st) => ({
        ...st,
        installedAt: st.installedAt ? new Date(st.installedAt) : null,
        lastAttemptAt: st.lastAttemptAt ? new Date(st.lastAttemptAt) : null,
        updatedAt: new Date(st.updatedAt),
      })),
    });
  }

  await prisma.synchronizationHistory.createMany({
    data: dataset.syncHistories.map((sh) => ({
      ...sh,
      startedAt: new Date(sh.startedAt),
      completedAt: sh.completedAt ? new Date(sh.completedAt) : null,
    })),
  });

  await prisma.monitoringSnapshot.createMany({
    data: dataset.monitoringSnapshots.map((ms) => ({
      ...ms,
      snapshotDate: new Date(ms.snapshotDate),
    })),
  });

  await prisma.activityLog.createMany({
    data: dataset.activityLogs.map((log) => ({
      ...log,
      timestamp: new Date(log.timestamp),
    })),
  });

  await prisma.systemSetting.createMany({
    data: dataset.systemSettings.map((setting) => ({
      ...setting,
      updatedAt: new Date(setting.updatedAt),
    })),
  });

  console.log(
    `Seeded WSUS Portal DB: ${dataset.servers.length} servers, ${dataset.computerGroups.length} groups, ` +
      `${dataset.computers.length} clients, ${dataset.updates.length} updates, ` +
      `${dataset.computerUpdateStatuses.length} update statuses, ${dataset.syncHistories.length} sync runs.`
  );
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith("seed.ts");

if (isDirectExecution) {
  seedDatabase()
    .then(async () => {
      await prisma.$disconnect();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("Failed to seed database:", error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
