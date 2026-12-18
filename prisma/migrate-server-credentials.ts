import { prisma, getPgPool } from "@/server/db/prisma";
import { encryptApiKey, isEncryptionKeyConfigured } from "@/server/security/credential-crypto";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env may already be loaded
  }
}

async function main(): Promise<void> {
  if (!isEncryptionKeyConfigured()) {
    throw new Error(
      "WSUS_CREDENTIAL_ENCRYPTION_KEY must be set before migrating credentials."
    );
  }

  const servers = await prisma.wsusServer.findMany({
    where: {
      deletedAt: null,
      apiKeyEncrypted: null,
    },
    select: {
      id: true,
      name: true,
      apiKeyEnvRef: true,
      apiKeyVersion: true,
    },
  });

  if (servers.length === 0) {
    console.log("All active WSUS servers already have encrypted credentials stored.");
    return;
  }

  let migrated = 0;
  for (const srv of servers) {
    const envName = srv.apiKeyEnvRef || "API_KEY";
    const plainKey = process.env[envName]?.trim();
    if (!plainKey) {
      console.warn(
        `[migrate-credentials] Skipping ${srv.name}: env ${envName} is empty.`
      );
      continue;
    }

    const encrypted = encryptApiKey(plainKey, srv.apiKeyVersion || 1);
    await prisma.wsusServer.update({
      where: { id: srv.id },
      data: {
        apiKeyEncrypted: encrypted,
      },
    });
    migrated++;
    console.log(`[migrate-credentials] Encrypted API key for ${srv.name}.`);
  }

  console.log(`Credential migration complete: ${migrated}/${servers.length} server(s) updated.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Credential migration failed:", err instanceof Error ? err.message : err);
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(1);
  });
