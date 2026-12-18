import { prisma, getPgPool } from "@/server/db/prisma";
import { DEFAULT_MONITORING_THRESHOLDS } from "@/lib/constants";
import {
  encryptApiKey,
  isEncryptionKeyConfigured,
} from "@/server/security/credential-crypto";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env may already be loaded
  }
}

const DEFAULT_SETTINGS: Array<{
  key: string;
  value: string;
  category: string;
  description: string;
}> = [
  {
    key: "complianceTargetPercent",
    value: String(DEFAULT_MONITORING_THRESHOLDS.complianceTargetPercent),
    category: "thresholds",
    description: "Target fleet patch compliance percentage SLA",
  },
  {
    key: "warningThresholdPercent",
    value: String(DEFAULT_MONITORING_THRESHOLDS.warningThresholdPercent),
    category: "thresholds",
    description: "Warning compliance threshold percentage",
  },
  {
    key: "criticalThresholdPercent",
    value: String(DEFAULT_MONITORING_THRESHOLDS.criticalThresholdPercent),
    category: "thresholds",
    description: "Critical compliance threshold percentage",
  },
  {
    key: "staleClientDays",
    value: String(DEFAULT_MONITORING_THRESHOLDS.staleClientDays),
    category: "thresholds",
    description: "Days without status report before client is marked stale",
  },
  {
    key: "notReportingHours",
    value: String(DEFAULT_MONITORING_THRESHOLDS.notReportingHours),
    category: "thresholds",
    description: "Hours without status report before client is marked not reporting",
  },
  {
    key: "syncIntervalHours",
    value: "1",
    category: "sync",
    description: "Default WSUS upstream synchronization cadence",
  },
  {
    key: "wsusIntegrationMode",
    value: "wsus-api",
    category: "integration",
    description: "Active WSUS connector mode",
  },
  {
    key: "wsusServiceEndpoint",
    value: "http://10.102.254.32:8530/wsusapi",
    category: "integration",
    description: "Primary WSUS RESTful API base URL",
  },
  {
    key: "refreshIntervalSeconds",
    value: String(DEFAULT_MONITORING_THRESHOLDS.refreshIntervalSeconds),
    category: "general",
    description: "UI refresh interval in seconds",
  },
];

async function main(): Promise<void> {
  const plainApiKey = process.env.API_KEY?.trim();
  const apiKeyEncrypted =
    plainApiKey && isEncryptionKeyConfigured()
      ? encryptApiKey(plainApiKey, 1)
      : undefined;

  const server = await prisma.wsusServer.upsert({
    where: { name: "SVPLDWSUS4WS" },
    create: {
      name: "SVPLDWSUS4WS",
      hostname: "svpldwsus4ws.paolohospital.local",
      ipAddress: "10.102.254.32",
      port: 8530,
      useSsl: false,
      apiBaseUrl: "http://10.102.254.32:8530/wsusapi",
      apiKeyEnvRef: "API_KEY",
      apiKeyEncrypted: apiKeyEncrypted ?? null,
      serverVersion: "10.0.20348.6016",
      description: "Primary WSUS Site Server (Paolo Hospital)",
      location: "PLD Site",
      monitoringEnabled: true,
      connectionStatus: "unknown",
      lastSyncStatus: "never",
      syncIntervalHours: 1,
      syncIntervalMinutes: 5,
    },
    update: {
      ipAddress: "10.102.254.32",
      port: 8530,
      useSsl: false,
      apiBaseUrl: "http://10.102.254.32:8530/wsusapi",
      apiKeyEnvRef: "API_KEY",
      ...(apiKeyEncrypted ? { apiKeyEncrypted } : {}),
      monitoringEnabled: true,
      syncIntervalMinutes: 5,
    },
  });

  for (const setting of DEFAULT_SETTINGS) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      create: setting,
      update: {},
    });
  }

  console.log(`Registered real WSUS server: ${server.name} (${server.id})`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Failed to seed real WSUS server:", err);
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(1);
  });
