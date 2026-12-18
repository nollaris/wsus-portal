import { prisma } from "@/server/db/prisma";
import { PrismaWsusRepository } from "@/server/data-sources/postgresql/prisma-wsus-repository";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env may already be loaded in environment
  }
}

export async function seedDatabase(): Promise<void> {
  const repo = new PrismaWsusRepository();
  await repo.resetDemoData();

  const [servers, updates, statuses] = await Promise.all([
    prisma.wsusServer.count(),
    prisma.update.count(),
    prisma.computerUpdateStatus.count(),
  ]);

  console.log(
    `Seeded WSUS Portal DB (canonical schema): ${servers} servers, ${updates} canonical updates, ${statuses} update statuses.`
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
