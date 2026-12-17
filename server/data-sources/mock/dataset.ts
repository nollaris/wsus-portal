import type {
  ActivityEventType,
  ActivityLogRecord,
  ActivityStatus,
  ApprovalStatus,
  ClientStatus,
  ComputerGroupRecord,
  ComputerRecord,
  ComputerUpdateStatusRecord,
  ConnectionStatus,
  InstallationStatus,
  MonitoringSnapshotRecord,
  MsrcSeverity,
  ServerSyncState,
  SynchronizationHistoryRecord,
  SyncStatus,
  SystemSettingRecord,
  UpdateClassificationRecord,
  UpdateRecord,
  WsusDataset,
  WsusServerRecord,
} from "@/types/wsus";

const BASE_TIMESTAMP = Date.UTC(2026, 11, 17, 9, 0, 0); // 2026-12-17T09:00:00Z
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function isoOffset(msOffset: number): string {
  return new Date(BASE_TIMESTAMP + msOffset).toISOString();
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeUuid(namespace: number, index: number): string {
  const nsHex = namespace.toString(16).padStart(4, "0");
  const idxHex = index.toString(16).padStart(12, "0");
  return `a0000000-${nsHex}-4000-8000-${idxHex}`;
}

interface ServerSeedSpec {
  name: string;
  hostname: string;
  ipAddress: string;
  port: number;
  useSsl: boolean;
  serverVersion: string;
  description: string;
  location: string;
  monitoringEnabled: boolean;
  connectionStatus: ConnectionStatus;
  lastConnectedOffsetHours: number | null;
  lastSyncOffsetHours: number | null;
  lastSyncStatus: ServerSyncState;
  nextSyncOffsetHours: number;
  syncIntervalHours: number;
  clientCount: number;
  subnetPrefix: string;
  sitePrefix: string;
  healthBias: number; // higher = better compliance & reporting
}

const SERVER_SPECS: ServerSeedSpec[] = [
  {
    name: "PT1-WSUS01",
    hostname: "pt1-wsus01.corp.local",
    ipAddress: "10.10.12.21",
    port: 8531,
    useSsl: true,
    serverVersion: "10.0.20348.2760",
    description: "Primary upstream WSUS server for Plant 1 & Bangkok HQ workloads",
    location: "Plant 1 — Bangkok HQ",
    monitoringEnabled: true,
    connectionStatus: "connected",
    lastConnectedOffsetHours: -0.2,
    lastSyncOffsetHours: -2.4,
    lastSyncStatus: "succeeded",
    nextSyncOffsetHours: 9.6,
    syncIntervalHours: 12,
    clientCount: 42,
    subnetPrefix: "10.10",
    sitePrefix: "PT1",
    healthBias: 0.97,
  },
  {
    name: "PT2-WSUS01",
    hostname: "pt2-wsus01.corp.local",
    ipAddress: "10.20.12.21",
    port: 8531,
    useSsl: true,
    serverVersion: "10.0.20348.2760",
    description: "Downstream replica WSUS server for Plant 2 manufacturing lines",
    location: "Plant 2 — Chonburi",
    monitoringEnabled: true,
    connectionStatus: "connected",
    lastConnectedOffsetHours: -0.4,
    lastSyncOffsetHours: -4.1,
    lastSyncStatus: "succeeded",
    nextSyncOffsetHours: 7.9,
    syncIntervalHours: 12,
    clientCount: 34,
    subnetPrefix: "10.20",
    sitePrefix: "PT2",
    healthBias: 0.94,
  },
  {
    name: "PT3-WSUS01",
    hostname: "pt3-wsus01.corp.local",
    ipAddress: "10.30.12.21",
    port: 8530,
    useSsl: false,
    serverVersion: "10.0.17763.6414",
    description: "Downstream WSUS server for Plant 3 industrial automation & office endpoints",
    location: "Plant 3 — Rayong",
    monitoringEnabled: true,
    connectionStatus: "degraded",
    lastConnectedOffsetHours: -1.5,
    lastSyncOffsetHours: -18.5,
    lastSyncStatus: "failed",
    nextSyncOffsetHours: 5.5,
    syncIntervalHours: 24,
    clientCount: 30,
    subnetPrefix: "10.30",
    sitePrefix: "PT3",
    healthBias: 0.74,
  },
  {
    name: "PTS-WSUS01",
    hostname: "pts-wsus01.corp.local",
    ipAddress: "10.40.12.21",
    port: 8531,
    useSsl: true,
    serverVersion: "10.0.20348.2760",
    description: "Regional WSUS distribution server for Southern Logistics & DC",
    location: "South Regional DC — Hat Yai",
    monitoringEnabled: true,
    connectionStatus: "connected",
    lastConnectedOffsetHours: -0.3,
    lastSyncOffsetHours: -3.2,
    lastSyncStatus: "warning",
    nextSyncOffsetHours: 8.8,
    syncIntervalHours: 12,
    clientCount: 28,
    subnetPrefix: "10.40",
    sitePrefix: "PTS",
    healthBias: 0.92,
  },
  {
    name: "PTW-WSUS01",
    hostname: "ptw-wsus01.corp.local",
    ipAddress: "10.50.12.21",
    port: 8531,
    useSsl: true,
    serverVersion: "10.0.26100.2161",
    description: "Autonomous WSUS server for Western Distribution & DR site",
    location: "West Warehouse & DR — Nakhon Pathom",
    monitoringEnabled: true,
    connectionStatus: "connected",
    lastConnectedOffsetHours: -0.6,
    lastSyncOffsetHours: -5.8,
    lastSyncStatus: "succeeded",
    nextSyncOffsetHours: 18.2,
    syncIntervalHours: 24,
    clientCount: 26,
    subnetPrefix: "10.50",
    sitePrefix: "PTW",
    healthBias: 0.96,
  },
];

const GROUP_TEMPLATES = [
  { name: "Domain Controllers", description: "Active Directory domain controllers and DNS servers" },
  { name: "Production Servers", description: "Tier-1 production application and file servers" },
  { name: "Database & ERP", description: "SQL Server, PostgreSQL, and ERP database hosts" },
  { name: "Application Servers", description: "Middleware, IIS, and line-of-business app nodes" },
  { name: "Enterprise Workstations", description: "Corporate Windows 10 and Windows 11 endpoints" },
  { name: "Pilot & Staging", description: "Early-ring validation and QA systems" },
];

const CLASSIFICATIONS_SEED: Array<{ slug: string; name: string; description: string }> = [
  {
    slug: "security-updates",
    name: "Security Updates",
    description: "Broadly released fixes for product-specific security vulnerabilities",
  },
  {
    slug: "critical-updates",
    name: "Critical Updates",
    description: "Broadly released fixes for critical non-security bugs and stability issues",
  },
  {
    slug: "definition-updates",
    name: "Definition Updates",
    description: "Antivirus and security intelligence definition updates for Microsoft Defender",
  },
  {
    slug: "updates",
    name: "Updates",
    description: "Recommended non-security cumulative and reliability improvements",
  },
  {
    slug: "update-rollups",
    name: "Update Rollups",
    description: "Tested cumulative sets of hotfixes, security updates, and critical fixes",
  },
  {
    slug: "feature-packs",
    name: "Feature Packs",
    description: "New product functionality distributed outside standard product releases",
  },
  {
    slug: "service-packs",
    name: "Service Packs",
    description: "Tested cumulative collections of all hotfixes and updates for a product",
  },
  {
    slug: "drivers",
    name: "Drivers",
    description: "Hardware device driver updates published via Windows Update catalog",
  },
  {
    slug: "upgrades",
    name: "Upgrades",
    description: "Major Windows feature upgrades and OS version transitions",
  },
];

interface OsProfile {
  operatingSystem: string;
  osVersion: string;
  osBuild: string;
  isServer: boolean;
  productMatch: string;
}

const OS_PROFILES: OsProfile[] = [
  {
    operatingSystem: "Windows Server 2022 Datacenter",
    osVersion: "21H2",
    osBuild: "20348.2849",
    isServer: true,
    productMatch: "Windows Server 2022",
  },
  {
    operatingSystem: "Windows Server 2019 Standard",
    osVersion: "1809",
    osBuild: "17763.6532",
    isServer: true,
    productMatch: "Windows Server 2019",
  },
  {
    operatingSystem: "Windows Server 2025 Standard",
    osVersion: "24H2",
    osBuild: "26100.2605",
    isServer: true,
    productMatch: "Windows Server 2025",
  },
  {
    operatingSystem: "Windows 11 Enterprise",
    osVersion: "24H2",
    osBuild: "26100.2605",
    isServer: false,
    productMatch: "Windows 11",
  },
  {
    operatingSystem: "Windows 11 Pro",
    osVersion: "23H2",
    osBuild: "22631.4602",
    isServer: false,
    productMatch: "Windows 11",
  },
  {
    operatingSystem: "Windows 10 Enterprise LTSC",
    osVersion: "21H2",
    osBuild: "19044.5247",
    isServer: false,
    productMatch: "Windows 10",
  },
];

interface UpdateTemplate {
  kbNumber: string;
  title: string;
  classificationSlug: string;
  product: string;
  architecture: string;
  msrcSeverity: MsrcSeverity;
  daysAgo: number;
  isSuperseded: boolean;
  defaultApproval: ApprovalStatus;
  description: string;
}

function buildUpdateCatalog(): UpdateTemplate[] {
  const templates: UpdateTemplate[] = [
    {
      kbNumber: "KB5048685",
      title: "2026-12 Cumulative Update for Windows Server 2022 (x64)",
      classificationSlug: "security-updates",
      product: "Windows Server 2022",
      architecture: "x64",
      msrcSeverity: "Critical",
      daysAgo: 5,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Addresses critical remote code execution and elevation of privilege vulnerabilities in Windows kernel and SMB.",
    },
    {
      kbNumber: "KB5048661",
      title: "2026-12 Cumulative Update for Windows Server 2019 (x64)",
      classificationSlug: "security-updates",
      product: "Windows Server 2019",
      architecture: "x64",
      msrcSeverity: "Critical",
      daysAgo: 5,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Monthly security and quality rollup for Windows Server 2019 systems.",
    },
    {
      kbNumber: "KB5048667",
      title: "2026-12 Cumulative Update for Windows 11 Version 24H2 & Server 2025",
      classificationSlug: "security-updates",
      product: "Windows 11",
      architecture: "x64",
      msrcSeverity: "Critical",
      daysAgo: 5,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Resolves critical security flaws in Win32k, Kerberos, and TCP/IP stack.",
    },
    {
      kbNumber: "KB5048652",
      title: "2026-12 Cumulative Update for Windows 10 Enterprise LTSC 21H2",
      classificationSlug: "security-updates",
      product: "Windows 10",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 6,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Security update addressing TLS, Hyper-V, and Windows Installer vulnerabilities.",
    },
    {
      kbNumber: "KB5048239",
      title: "2026-12 Security Update for Microsoft .NET Framework 4.8.1",
      classificationSlug: "security-updates",
      product: "Microsoft .NET Framework",
      architecture: "All",
      msrcSeverity: "Important",
      daysAgo: 7,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Addresses denial-of-service and information disclosure vulnerabilities in .NET runtime.",
    },
    {
      kbNumber: "KB5047981",
      title: "2026-12 Servicing Stack Update for Windows Server 2022",
      classificationSlug: "critical-updates",
      product: "Windows Server 2022",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 9,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Improves reliability of the Windows Update component servicing stack.",
    },
    {
      kbNumber: "KB5047982",
      title: "2026-12 Servicing Stack Update for Windows Server 2019",
      classificationSlug: "critical-updates",
      product: "Windows Server 2019",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 9,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Critical servicing stack reliability update required prior to cumulative updates.",
    },
    {
      kbNumber: "KB2267602",
      title: "Security Intelligence Update for Microsoft Defender Antivirus — v1.421.842.0",
      classificationSlug: "definition-updates",
      product: "Microsoft Defender Antivirus",
      architecture: "All",
      msrcSeverity: "Unspecified",
      daysAgo: 1,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Latest threat signatures and behavioral detection definitions for Defender.",
    },
    {
      kbNumber: "KB2267601",
      title: "Security Intelligence Update for Microsoft Defender Antivirus — v1.421.710.0",
      classificationSlug: "definition-updates",
      product: "Microsoft Defender Antivirus",
      architecture: "All",
      msrcSeverity: "Unspecified",
      daysAgo: 3,
      isSuperseded: true,
      defaultApproval: "declined",
      description: "Superseded Microsoft Defender intelligence package.",
    },
    {
      kbNumber: "KB890830",
      title: "Windows Malicious Software Removal Tool x64 — Dec 2026",
      classificationSlug: "critical-updates",
      product: "Windows",
      architecture: "x64",
      msrcSeverity: "Moderate",
      daysAgo: 5,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Checks computers for infections by specific prevalent malicious software.",
    },
    {
      kbNumber: "KB5046617",
      title: "2026-11 Cumulative Update for Windows Server 2022 (x64)",
      classificationSlug: "security-updates",
      product: "Windows Server 2022",
      architecture: "x64",
      msrcSeverity: "Critical",
      daysAgo: 35,
      isSuperseded: true,
      defaultApproval: "approved",
      description: "November monthly security cumulative update superseded by KB5048685.",
    },
    {
      kbNumber: "KB5046615",
      title: "2026-11 Cumulative Update for Windows Server 2019 (x64)",
      classificationSlug: "security-updates",
      product: "Windows Server 2019",
      architecture: "x64",
      msrcSeverity: "Critical",
      daysAgo: 35,
      isSuperseded: true,
      defaultApproval: "approved",
      description: "November monthly security cumulative update superseded by KB5048661.",
    },
    {
      kbNumber: "KB5046633",
      title: "2026-11 Cumulative Update for Windows 11 Version 23H2",
      classificationSlug: "security-updates",
      product: "Windows 11",
      architecture: "x64",
      msrcSeverity: "Critical",
      daysAgo: 34,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Addresses elevation of privilege in Windows Graphics and BitLocker.",
    },
    {
      kbNumber: "KB5046542",
      title: "2026-11 Cumulative Update for Windows 10 Enterprise",
      classificationSlug: "security-updates",
      product: "Windows 10",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 34,
      isSuperseded: true,
      defaultApproval: "approved",
      description: "November security update for Windows 10 Enterprise endpoints.",
    },
    {
      kbNumber: "KB5047441",
      title: "2026-12 Dynamic Safe OS Update for Windows Recovery Environment",
      classificationSlug: "critical-updates",
      product: "Windows Server 2022",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 8,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Updates WinRE partition to address BitLocker bypass vulnerability.",
    },
    {
      kbNumber: "KB5048104",
      title: "2026-12 Update for Microsoft SQL Server 2022 CU16",
      classificationSlug: "update-rollups",
      product: "SQL Server 2022",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 10,
      isSuperseded: false,
      defaultApproval: "not_approved",
      description: "Cumulative update package 16 for SQL Server 2022 database engines.",
    },
    {
      kbNumber: "KB5047211",
      title: "2026-11 Update Rollup for System Center Operations Agent",
      classificationSlug: "update-rollups",
      product: "System Center",
      architecture: "x64",
      msrcSeverity: "Moderate",
      daysAgo: 21,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Improves agent telemetry heartbeat reliability and memory usage.",
    },
    {
      kbNumber: "KB5048320",
      title: "2026-12 Preview Cumulative Update for Windows 11 24H2",
      classificationSlug: "updates",
      product: "Windows 11",
      architecture: "x64",
      msrcSeverity: "Low",
      daysAgo: 4,
      isSuperseded: false,
      defaultApproval: "not_approved",
      description: "Optional non-security quality fixes for File Explorer and Task Manager.",
    },
    {
      kbNumber: "KB5048315",
      title: "2026-12 Reliability Update for Windows Server 2025",
      classificationSlug: "updates",
      product: "Windows Server 2025",
      architecture: "x64",
      msrcSeverity: "Low",
      daysAgo: 6,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Addresses failover clustering storage timeout under heavy I/O.",
    },
    {
      kbNumber: "KB5047890",
      title: "Windows Server 2022 Hotpatching Readiness Feature Pack",
      classificationSlug: "feature-packs",
      product: "Windows Server 2022",
      architecture: "x64",
      msrcSeverity: "Unspecified",
      daysAgo: 18,
      isSuperseded: false,
      defaultApproval: "not_approved",
      description: "Adds telemetry hooks for Azure Arc enabled hotpatch management.",
    },
    {
      kbNumber: "KB5045501",
      title: "Microsoft Edge WebView2 Runtime Feature Pack 131.0",
      classificationSlug: "feature-packs",
      product: "Microsoft Edge",
      architecture: "x64",
      msrcSeverity: "Moderate",
      daysAgo: 25,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Enterprise WebView2 runtime compatibility and security baseline.",
    },
    {
      kbNumber: "KB5044902",
      title: "Microsoft ODBC Driver 18 Service Pack 4 for SQL Server",
      classificationSlug: "service-packs",
      product: "SQL Server 2022",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 42,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Service pack updating TLS 1.3 cipher negotiation and connection pooling.",
    },
    {
      kbNumber: "KB5043881",
      title: "Windows Assessment and Deployment Kit Service Pack 2",
      classificationSlug: "service-packs",
      product: "Windows",
      architecture: "x64",
      msrcSeverity: "Low",
      daysAgo: 55,
      isSuperseded: false,
      defaultApproval: "not_approved",
      description: "Updated WinPE servicing binaries and deployment utilities.",
    },
    {
      kbNumber: "KB5048401",
      title: "Intel(R) Ethernet Connection I219-LM Network Driver 12.19.2.61",
      classificationSlug: "drivers",
      product: "Intel Network Drivers",
      architecture: "x64",
      msrcSeverity: "Low",
      daysAgo: 12,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Resolves sporadic link drop during power state transitions.",
    },
    {
      kbNumber: "KB5048418",
      title: "VMware PVSCSSCI & VMXNET3 Enterprise Driver Update 9.12.4.0",
      classificationSlug: "drivers",
      product: "VMware Virtual Hardware",
      architecture: "x64",
      msrcSeverity: "Important",
      daysAgo: 14,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Improves paravirtual storage queue depth and RSS throughput.",
    },
    {
      kbNumber: "KB5048900",
      title: "Feature Upgrade to Windows 11 Version 24H2 (Business Editions)",
      classificationSlug: "upgrades",
      product: "Windows 11",
      architecture: "x64",
      msrcSeverity: "Unspecified",
      daysAgo: 15,
      isSuperseded: false,
      defaultApproval: "not_approved",
      description: "In-place feature upgrade package for eligible Windows 10/11 endpoints.",
    },
    {
      kbNumber: "KB5048912",
      title: "Enablement Package for Windows 11 Version 23H2 to 24H2",
      classificationSlug: "upgrades",
      product: "Windows 11",
      architecture: "x64",
      msrcSeverity: "Unspecified",
      daysAgo: 20,
      isSuperseded: false,
      defaultApproval: "approved",
      description: "Fast enablement package activating 24H2 features on staged endpoints.",
    },
  ];

  // Expand catalog deterministically to 75 distinct update templates across classifications
  const extraClassifications = [
    { slug: "security-updates", sev: "Critical" as MsrcSeverity, prefix: "Security Update for" },
    { slug: "critical-updates", sev: "Important" as MsrcSeverity, prefix: "Critical Fix for" },
    { slug: "updates", sev: "Moderate" as MsrcSeverity, prefix: "Quality Improvement for" },
    { slug: "update-rollups", sev: "Important" as MsrcSeverity, prefix: "Cumulative Rollup for" },
    { slug: "definition-updates", sev: "Unspecified" as MsrcSeverity, prefix: "Threat Definition Update for" },
    { slug: "drivers", sev: "Low" as MsrcSeverity, prefix: "Verified Hardware Driver for" },
  ];

  const extraProducts = [
    "Windows Server 2022",
    "Windows Server 2019",
    "Windows Server 2025",
    "Windows 11",
    "Windows 10",
    "Microsoft .NET 8.0",
    "Microsoft Edge",
    "Microsoft Defender Antivirus",
  ];

  for (let i = templates.length; i < 75; i++) {
    const cls = extraClassifications[i % extraClassifications.length];
    const prod = extraProducts[i % extraProducts.length];
    const kbNum = `KB504${1000 + i * 37}`;
    const daysAgo = 3 + ((i * 3) % 75);
    const isSuperseded = i % 9 === 0;
    const defaultApproval: ApprovalStatus = isSuperseded
      ? "declined"
      : i % 5 === 0
        ? "not_approved"
        : "approved";

    templates.push({
      kbNumber: kbNum,
      title: `${cls.prefix} ${prod} (${kbNum})`,
      classificationSlug: cls.slug,
      product: prod,
      architecture: i % 7 === 0 ? "All" : "x64",
      msrcSeverity: cls.sev,
      daysAgo,
      isSuperseded,
      defaultApproval,
      description: `Enterprise patch package ${kbNum} targeting ${prod} systems to remediate reliability and security findings.`,
    });
  }

  return templates;
}

const UPDATE_ERROR_CATALOG: Array<{ code: string; message: string }> = [
  {
    code: "0x800F081F",
    message: "CBS_E_SOURCE_MISSING: Component store source files could not be found.",
  },
  {
    code: "0x8024200B",
    message: "WU_E_UH_INSTALLERFAILURE: The installer failed to install one or more updates.",
  },
  {
    code: "0x80070643",
    message: "ERROR_INSTALL_FAILURE: Fatal error during installation (WinRE / MSI package).",
  },
  {
    code: "0x800F0922",
    message: "CBS_E_INSTALLERS_FAILED: Insufficient reserved system partition space or network timeout.",
  },
  {
    code: "0x8024402F",
    message: "WU_E_PT_ECP_SUCCEEDED_WITH_ERRORS: External cab processing failed during download.",
  },
];

let cachedDataset: WsusDataset | null = null;

export function generateDemoDataset(): WsusDataset {
  if (cachedDataset) {
    return structuredClone(cachedDataset);
  }

  const rng = createRng(20261217);

  // 1. Classifications
  const classifications: UpdateClassificationRecord[] = CLASSIFICATIONS_SEED.map((c, idx) => ({
    id: makeUuid(1, idx + 1),
    slug: c.slug,
    name: c.name,
    description: c.description,
  }));
  const clsBySlug = new Map(classifications.map((c) => [c.slug, c]));

  // 2. Servers
  const servers: WsusServerRecord[] = SERVER_SPECS.map((spec, idx) => ({
    id: makeUuid(2, idx + 1),
    name: spec.name,
    hostname: spec.hostname,
    ipAddress: spec.ipAddress,
    port: spec.port,
    useSsl: spec.useSsl,
    serverVersion: spec.serverVersion,
    description: spec.description,
    location: spec.location,
    monitoringEnabled: spec.monitoringEnabled,
    connectionStatus: spec.connectionStatus,
    lastConnectedAt:
      spec.lastConnectedOffsetHours !== null
        ? isoOffset(spec.lastConnectedOffsetHours * HOUR_MS)
        : null,
    lastSyncAt:
      spec.lastSyncOffsetHours !== null
        ? isoOffset(spec.lastSyncOffsetHours * HOUR_MS)
        : null,
    lastSyncStatus: spec.lastSyncStatus,
    nextScheduledSyncAt: isoOffset(spec.nextSyncOffsetHours * HOUR_MS),
    syncIntervalHours: spec.syncIntervalHours,
    createdAt: isoOffset(-180 * DAY_MS),
    updatedAt: isoOffset(-0.5 * HOUR_MS),
  }));

  // 3. Computer Groups (6 per server = 30 groups)
  const computerGroups: ComputerGroupRecord[] = [];
  let groupCounter = 1;
  for (const server of servers) {
    for (const tpl of GROUP_TEMPLATES) {
      computerGroups.push({
        id: makeUuid(3, groupCounter++),
        serverId: server.id,
        name: tpl.name,
        description: `${tpl.description} (${server.name})`,
        createdAt: isoOffset(-160 * DAY_MS),
      });
    }
  }

  // 4. Computers (160 clients across 5 servers)
  const computers: ComputerRecord[] = [];
  let compCounter = 1;
  const rolePrefixes = ["DC", "APP", "SQL", "WEB", "FILE", "WKS", "ENG", "POS"];

  for (let sIdx = 0; sIdx < SERVER_SPECS.length; sIdx++) {
    const spec = SERVER_SPECS[sIdx];
    const server = servers[sIdx];
    const serverGroups = computerGroups.filter((g) => g.serverId === server.id);

    for (let i = 0; i < spec.clientCount; i++) {
      const r = rng();
      const group = serverGroups[i % serverGroups.length];
      const isServerGroup =
        group.name === "Domain Controllers" ||
        group.name === "Production Servers" ||
        group.name === "Database & ERP" ||
        group.name === "Application Servers";

      const serverProfiles = OS_PROFILES.filter((p) => p.isServer);
      const clientProfiles = OS_PROFILES.filter((p) => !p.isServer);
      const osProfile = isServerGroup
        ? serverProfiles[i % serverProfiles.length]
        : clientProfiles[i % clientProfiles.length];

      const roleTag = isServerGroup
        ? rolePrefixes[i % 5]
        : rolePrefixes[5 + (i % 3)];
      const hostNum = String(i + 1).padStart(3, "0");
      const computerName = `${spec.sitePrefix}-${roleTag}-${hostNum}`;
      const fqdn = `${computerName.toLowerCase()}.corp.local`;
      const vlan = isServerGroup ? 20 + (i % 4) : 50 + (i % 8);
      const octet4 = 15 + ((i * 7) % 220);
      const ipAddress = `${spec.subnetPrefix}.${vlan}.${octet4}`;

      // Determine realistic clientStatus weighted by server healthBias
      let clientStatus: ClientStatus = "reporting";
      if (r > spec.healthBias + 0.04) {
        clientStatus = "error";
      } else if (r > spec.healthBias - 0.01) {
        clientStatus = "not_reporting";
      } else if (r > spec.healthBias - 0.05) {
        clientStatus = "stale";
      } else if (i === spec.clientCount - 1 && sIdx === 2) {
        clientStatus = "never_reported";
      }

      let lastReportMs: number | null = -Math.round((0.5 + rng() * 14) * HOUR_MS);
      let lastSyncMs: number | null = -Math.round((0.2 + rng() * 10) * HOUR_MS);
      let lastContactMs: number | null = -Math.round((0.1 + rng() * 6) * HOUR_MS);

      if (clientStatus === "stale") {
        lastReportMs = -Math.round((8 + rng() * 10) * DAY_MS);
        lastSyncMs = -Math.round((6 + rng() * 8) * DAY_MS);
        lastContactMs = -Math.round((4 + rng() * 5) * DAY_MS);
      } else if (clientStatus === "not_reporting") {
        lastReportMs = -Math.round((2 + rng() * 5) * DAY_MS);
        lastSyncMs = -Math.round((2 + rng() * 4) * DAY_MS);
        lastContactMs = -Math.round((1 + rng() * 3) * DAY_MS);
      } else if (clientStatus === "never_reported") {
        lastReportMs = null;
        lastSyncMs = null;
        lastContactMs = -Math.round((15 + rng() * 15) * DAY_MS);
      } else if (clientStatus === "error") {
        lastReportMs = -Math.round((4 + rng() * 36) * HOUR_MS);
        lastSyncMs = -Math.round((3 + rng() * 24) * HOUR_MS);
        lastContactMs = -Math.round((1 + rng() * 12) * HOUR_MS);
      }

      const rebootRequired =
        clientStatus === "never_reported"
          ? false
          : rng() < (1 - spec.healthBias) * 1.1 + 0.08;

      computers.push({
        id: makeUuid(4, compCounter++),
        serverId: server.id,
        groupId: group.id,
        computerName,
        fqdn,
        ipAddress,
        operatingSystem: osProfile.operatingSystem,
        osVersion: osProfile.osVersion,
        osBuild: osProfile.osBuild,
        architecture: "x64",
        lastStatusReportAt: lastReportMs !== null ? isoOffset(lastReportMs) : null,
        lastSyncAt: lastSyncMs !== null ? isoOffset(lastSyncMs) : null,
        lastContactAt: lastContactMs !== null ? isoOffset(lastContactMs) : null,
        clientStatus,
        rebootRequired,
        createdAt: isoOffset(-120 * DAY_MS),
        updatedAt: isoOffset(-1 * HOUR_MS),
      });
    }
  }

  // 5. Updates (distribute 45-55 relevant updates per server from 75-update catalog)
  const catalog = buildUpdateCatalog();
  const updates: UpdateRecord[] = [];
  let updateCounter = 1;

  for (let sIdx = 0; sIdx < servers.length; sIdx++) {
    const server = servers[sIdx];
    for (let uIdx = 0; uIdx < catalog.length; uIdx++) {
      // Every server gets the first 27 core updates + staggered subset of the remaining catalog
      if (uIdx >= 27 && (uIdx + sIdx) % 3 === 0) continue;

      const tpl = catalog[uIdx];
      const cls = clsBySlug.get(tpl.classificationSlug) ?? classifications[0];

      // Slight variation in approval on PT3-WSUS01 (degraded/lagging)
      let approvalStatus = tpl.defaultApproval;
      if (sIdx === 2 && uIdx % 8 === 0 && approvalStatus === "approved") {
        approvalStatus = "not_approved";
      }

      updates.push({
        id: makeUuid(5, updateCounter++),
        serverId: server.id,
        classificationId: cls.id,
        externalUpdateId: `wsus-${server.name.toLowerCase()}-${tpl.kbNumber.toLowerCase()}-${uIdx + 1}`,
        kbNumber: tpl.kbNumber,
        title: tpl.title,
        product: tpl.product,
        architecture: tpl.architecture,
        msrcSeverity: tpl.msrcSeverity,
        releaseDate: isoOffset(-tpl.daysAgo * DAY_MS),
        approvalStatus,
        isSuperseded: tpl.isSuperseded,
        description: tpl.description,
        createdAt: isoOffset(-tpl.daysAgo * DAY_MS),
        updatedAt: isoOffset(-2 * HOUR_MS),
      });
    }
  }

  // 6. ComputerUpdateStatuses (link computers to updates on their WSUS server)
  const computerUpdateStatuses: ComputerUpdateStatusRecord[] = [];
  let statusCounter = 1;

  const updatesByServer = new Map<string, UpdateRecord[]>();
  for (const upd of updates) {
    const arr = updatesByServer.get(upd.serverId) ?? [];
    arr.push(upd);
    updatesByServer.set(upd.serverId, arr);
  }

  const serverBiasMap = new Map(
    servers.map((s, idx) => [s.id, SERVER_SPECS[idx].healthBias])
  );

  for (const comp of computers) {
    const serverUpdates = updatesByServer.get(comp.serverId) ?? [];
    const bias = serverBiasMap.get(comp.serverId) ?? 0.88;
    const isWinServer = comp.operatingSystem.includes("Server");
    const compSkillOffset = (rng() - 0.5) * 0.12; // per-client compliance variation

    // Each client evaluates ~24 updates on its server
    let evaluated = 0;
    for (const upd of serverUpdates) {
      if (evaluated >= 24) break;
      // Match OS relevance or cross-platform products
      const prod = upd.product;
      const isGeneric =
        prod.includes("Defender") ||
        prod.includes(".NET") ||
        prod.includes("Edge") ||
        prod === "Windows" ||
        prod.includes("System Center") ||
        prod.includes("Intel") ||
        prod.includes("VMware");
      const osMatches =
        (isWinServer && prod.includes("Server")) ||
        (!isWinServer && (prod.includes("Windows 11") || prod.includes("Windows 10")));

      if (!isGeneric && !osMatches) continue;
      evaluated++;

      let installationStatus: InstallationStatus;
      let installedAt: string | null = null;
      let lastAttemptAt: string | null = null;
      let errorCode: string | null = null;
      let errorMessage: string | null = null;

      if (upd.isSuperseded || upd.approvalStatus === "declined") {
        installationStatus = "not_applicable";
      } else if (comp.clientStatus === "never_reported") {
        installationStatus = "pending";
      } else if (!isGeneric && !comp.operatingSystem.includes(prod.replace(" Enterprise", ""))) {
        // Specific OS version mismatch -> Not Applicable for subset
        if (rng() < 0.72) {
          installationStatus = "not_applicable";
        } else {
          installationStatus = "installed";
          installedAt = isoOffset(-(1 + Math.floor(rng() * 14)) * DAY_MS);
          lastAttemptAt = installedAt;
        }
      } else {
        const effectiveRate = Math.max(
          0.42,
          Math.min(
            0.99,
            bias +
              compSkillOffset * 0.5 -
              (comp.clientStatus === "error" ? 0.25 : 0) -
              (comp.clientStatus === "not_reporting" ? 0.14 : 0) -
              (comp.clientStatus === "stale" ? 0.1 : 0)
          )
        );
        const roll = rng();

        if (upd.approvalStatus === "not_approved") {
          installationStatus = roll < 0.7 ? "not_applicable" : "pending";
          lastAttemptAt = isoOffset(-Math.round(rng() * 48 * HOUR_MS));
        } else if (roll < effectiveRate - 0.02) {
          if (comp.rebootRequired && rng() < 0.14) {
            installationStatus = "installed_pending_reboot";
          } else {
            installationStatus = "installed";
          }
          installedAt = isoOffset(-Math.round((0.5 + rng() * 20) * DAY_MS));
          lastAttemptAt = installedAt;
        } else if (roll < effectiveRate + 0.02) {
          installationStatus = "needed";
          lastAttemptAt = isoOffset(-Math.round((2 + rng() * 48) * HOUR_MS));
        } else if (roll < effectiveRate + 0.04) {
          installationStatus = "pending";
          lastAttemptAt = isoOffset(-Math.round((1 + rng() * 24) * HOUR_MS));
        } else {
          installationStatus = "failed";
          const err = UPDATE_ERROR_CATALOG[Math.floor(rng() * UPDATE_ERROR_CATALOG.length)];
          errorCode = err.code;
          errorMessage = err.message;
          lastAttemptAt = isoOffset(-Math.round((1 + rng() * 36) * HOUR_MS));
        }
      }

      computerUpdateStatuses.push({
        id: makeUuid(6, statusCounter++),
        serverId: comp.serverId,
        computerId: comp.id,
        updateId: upd.id,
        installationStatus,
        installedAt,
        lastAttemptAt,
        errorCode,
        errorMessage,
        updatedAt: lastAttemptAt ?? isoOffset(-12 * HOUR_MS),
      });
    }
  }

  // 7. SynchronizationHistory (14 days x 5 servers = 70 runs)
  const syncHistories: SynchronizationHistoryRecord[] = [];
  let syncCounter = 1;

  for (let day = 13; day >= 0; day--) {
    for (let sIdx = 0; sIdx < servers.length; sIdx++) {
      const server = servers[sIdx];
      const spec = SERVER_SPECS[sIdx];
      const isLatest = day === 0;

      let status: SyncStatus = "succeeded";
      if (isLatest) {
        status =
          spec.lastSyncStatus === "never" || spec.lastSyncStatus === "running"
            ? "succeeded"
            : spec.lastSyncStatus;
      } else {
        const roll = rng();
        if (sIdx === 2 && roll < 0.35) {
          status = "failed";
        } else if (roll < 0.1) {
          status = "failed";
        } else if (roll < 0.24) {
          status = "warning";
        }
      }

      const startOffset =
        isLatest && spec.lastSyncOffsetHours !== null
          ? spec.lastSyncOffsetHours * HOUR_MS
          : -(day * DAY_MS + (3 + sIdx) * HOUR_MS);
      const durationSeconds =
        status === "failed"
          ? 42 + Math.floor(rng() * 90)
          : 115 + Math.floor(rng() * 290);
      const completedOffset = startOffset + durationSeconds * 1000;

      const updatesReceived =
        status === "failed" ? 0 : 12 + Math.floor(rng() * 45);
      const newUpdates =
        status === "failed" ? 0 : Math.floor(updatesReceived * (0.15 + rng() * 0.25));
      const revisedUpdates =
        status === "failed" ? 0 : Math.floor(updatesReceived * 0.35);
      const expiredUpdates = status === "failed" ? 0 : Math.floor(rng() * 5);

      let errorCode: string | null = null;
      let errorMessage: string | null = null;
      if (status === "failed") {
        errorCode = sIdx === 2 ? "0x80072EE2" : "0x8024401C";
        errorMessage =
          sIdx === 2
            ? "WebException: Upstream synchronization timed out connecting to PT1-WSUS01:8531."
            : "SoapException: Microsoft Update catalog metadata transfer interrupted.";
      } else if (status === "warning") {
        errorCode = "0x8024402C";
        errorMessage = "Partial metadata sync completed; 2 driver cab files deferred to next cycle.";
      }

      syncHistories.push({
        id: makeUuid(7, syncCounter++),
        serverId: server.id,
        startedAt: isoOffset(startOffset),
        completedAt: isoOffset(completedOffset),
        durationSeconds,
        status,
        triggerType: day % 5 === 0 && sIdx === 0 ? "manual" : "scheduled",
        updatesReceived,
        newUpdates,
        revisedUpdates,
        expiredUpdates,
        errorCode,
        errorMessage,
      });
    }
  }

  // 8. MonitoringSnapshots (14 days x 5 servers = 70 snapshots; Day 0 matches live computed metrics!)
  const monitoringSnapshots: MonitoringSnapshotRecord[] = [];
  let snapCounter = 1;

  for (let sIdx = 0; sIdx < servers.length; sIdx++) {
    const server = servers[sIdx];
    const srvClients = computers.filter((c) => c.serverId === server.id);
    const mandatoryIds = new Set(
      updates
        .filter(
          (u) =>
            u.serverId === server.id &&
            u.approvalStatus === "approved" &&
            !u.isSuperseded
        )
        .map((u) => u.id)
    );
    const srvStatuses = computerUpdateStatuses.filter(
      (st) => st.serverId === server.id && mandatoryIds.has(st.updateId)
    );

    const liveTotalClients = srvClients.length;
    const liveReportingClients = srvClients.filter(
      (c) => c.clientStatus === "reporting"
    ).length;
    const liveNotReporting = liveTotalClients - liveReportingClients;

    const liveInstalled = srvStatuses.filter(
      (st) =>
        st.installationStatus === "installed" ||
        st.installationStatus === "installed_pending_reboot"
    ).length;
    const livePending = srvStatuses.filter(
      (st) =>
        st.installationStatus === "needed" || st.installationStatus === "pending"
    ).length;
    const liveFailed = srvStatuses.filter(
      (st) => st.installationStatus === "failed"
    ).length;
    const liveRequired = liveInstalled + livePending + liveFailed;
    const liveCompliance =
      liveRequired > 0 ? Number(((liveInstalled / liveRequired) * 100).toFixed(1)) : 100;

    for (let day = 13; day >= 0; day--) {
      const snapshotDate = new Date(BASE_TIMESTAMP - day * DAY_MS);
      snapshotDate.setUTCHours(0, 0, 0, 0);

      if (day === 0) {
        monitoringSnapshots.push({
          id: makeUuid(8, snapCounter++),
          serverId: server.id,
          snapshotDate: snapshotDate.toISOString(),
          totalClients: liveTotalClients,
          reportingClients: liveReportingClients,
          notReportingClients: liveNotReporting,
          installedUpdates: liveInstalled,
          pendingUpdates: livePending,
          failedUpdates: liveFailed,
          complianceRate: liveCompliance,
        });
      } else {
        // Historical progression improving gradually toward current live metrics
        const drift = (day / 14) * (sIdx === 2 ? -2.5 : -6.2) + (rng() - 0.5) * 1.4;
        const complianceRate = Number(
          Math.max(55, Math.min(98.5, liveCompliance + drift)).toFixed(1)
        );
        const reportingDelta = Math.round((day / 14) * -3 + (rng() - 0.5) * 2);
        const reportingClients = Math.max(
          1,
          Math.min(liveTotalClients, liveReportingClients + reportingDelta)
        );
        const notReportingClients = liveTotalClients - reportingClients;
        const failedUpdates = Math.max(
          0,
          Math.round(liveFailed * (1 + (day / 20) * (rng() * 0.6)))
        );
        const pendingUpdates = Math.max(
          0,
          Math.round(livePending * (1 + (day / 18) * 0.35))
        );
        const installedUpdates = Math.max(
          10,
          Math.round(liveInstalled * (1 - day * 0.008))
        );

        monitoringSnapshots.push({
          id: makeUuid(8, snapCounter++),
          serverId: server.id,
          snapshotDate: snapshotDate.toISOString(),
          totalClients: liveTotalClients,
          reportingClients,
          notReportingClients,
          installedUpdates,
          pendingUpdates,
          failedUpdates,
          complianceRate,
        });
      }
    }
  }

  // 9. ActivityLogs (65 rich events covering all 8 required event types)
  const activityLogs: ActivityLogRecord[] = [];
  let logCounter = 1;

  const failedStatuses = computerUpdateStatuses.filter(
    (st) => st.installationStatus === "failed"
  );
  const nonReportingComputers = computers.filter(
    (c) => c.clientStatus === "not_reporting" || c.clientStatus === "error"
  );

  const eventTemplates: Array<{
    eventType: ActivityEventType;
    status: ActivityStatus;
    makeEntry: (i: number) => {
      serverId: string | null;
      computerId: string | null;
      description: string;
      details: string;
    };
  }> = [
    {
      eventType: "server_connected",
      status: "success",
      makeEntry: (i) => {
        const srv = servers[i % servers.length];
        return {
          serverId: srv.id,
          computerId: null,
          description: `Heartbeat verified with ${srv.name} (${srv.hostname}:${srv.port})`,
          details: `SSL=${srv.useSsl ? "Enabled" : "Disabled"}, Version=${srv.serverVersion}`,
        };
      },
    },
    {
      eventType: "server_disconnected",
      status: "error",
      makeEntry: () => {
        const srv = servers[2];
        return {
          serverId: srv.id,
          computerId: null,
          description: `Transient RPC timeout on ${srv.name} (${srv.ipAddress})`,
          details: `Port ${srv.port} unreachable for 90s; marked degraded until retry succeeded.`,
        };
      },
    },
    {
      eventType: "sync_started",
      status: "info",
      makeEntry: (i) => {
        const srv = servers[i % servers.length];
        return {
          serverId: srv.id,
          computerId: null,
          description: `Catalog synchronization started on ${srv.name}`,
          details: `Scheduled 12h/24h metadata sync initiated against upstream catalog.`,
        };
      },
    },
    {
      eventType: "sync_completed",
      status: "success",
      makeEntry: (i) => {
        const srv = servers[i % servers.length];
        return {
          serverId: srv.id,
          computerId: null,
          description: `Catalog synchronization completed on ${srv.name}`,
          details: `Received ${18 + (i % 25)} catalog revisions and ${3 + (i % 9)} new updates.`,
        };
      },
    },
    {
      eventType: "sync_failed",
      status: "error",
      makeEntry: () => {
        const srv = servers[2];
        return {
          serverId: srv.id,
          computerId: null,
          description: `Upstream synchronization failed on ${srv.name}`,
          details: `Error 0x80072EE2: Connection to PT1-WSUS01:8531 timed out after 48s.`,
        };
      },
    },
    {
      eventType: "client_status_changed",
      status: "warning",
      makeEntry: (i) => {
        const comp =
          nonReportingComputers[i % Math.max(1, nonReportingComputers.length)] ??
          computers[i % computers.length];
        return {
          serverId: comp.serverId,
          computerId: comp.id,
          description: `Client ${comp.computerName} transitioned to ${comp.clientStatus.replace("_", " ")}`,
          details: `IP ${comp.ipAddress}, OS ${comp.operatingSystem}`,
        };
      },
    },
    {
      eventType: "update_installation_failed",
      status: "error",
      makeEntry: (i) => {
        const st = failedStatuses[i % Math.max(1, failedStatuses.length)];
        const comp = computers.find((c) => c.id === st?.computerId) ?? computers[0];
        const upd = updates.find((u) => u.id === st?.updateId) ?? updates[0];
        return {
          serverId: comp.serverId,
          computerId: comp.id,
          description: `${upd.kbNumber} failed on ${comp.computerName} (${st?.errorCode ?? "0x800F081F"})`,
          details: st?.errorMessage ?? "Windows Update installer returned non-zero exit code.",
        };
      },
    },
    {
      eventType: "configuration_changed",
      status: "info",
      makeEntry: (i) => {
        const srv = servers[i % servers.length];
        return {
          serverId: srv.id,
          computerId: null,
          description: `Auto-approval & compliance threshold policy updated for ${srv.name}`,
          details: `Compliance target set to 90%; Critical & Security auto-approval verified.`,
        };
      },
    },
  ];

  for (let i = 0; i < 64; i++) {
    const tpl = eventTemplates[i % eventTemplates.length];
    const entry = tpl.makeEntry(i);
    activityLogs.push({
      id: makeUuid(9, logCounter++),
      timestamp: isoOffset(-(i * 2.5 + 0.3) * HOUR_MS),
      eventType: tpl.eventType,
      serverId: entry.serverId,
      computerId: entry.computerId,
      description: entry.description,
      status: tpl.status,
      details: entry.details,
    });
  }

  // 10. SystemSettings
  const settingsSeed: Array<{
    key: string;
    value: string;
    category: string;
    description: string;
  }> = [
    {
      key: "complianceTargetPercent",
      value: "90",
      category: "compliance",
      description: "Target patch compliance rate (%) across managed servers",
    },
    {
      key: "warningThresholdPercent",
      value: "80",
      category: "compliance",
      description: "Minimum compliance (%) before marking warning status",
    },
    {
      key: "criticalThresholdPercent",
      value: "65",
      category: "compliance",
      description: "Compliance (%) below which servers or clients are flagged critical",
    },
    {
      key: "staleClientDays",
      value: "7",
      category: "monitoring",
      description: "Days without status report before a client is classified as Stale",
    },
    {
      key: "notReportingHours",
      value: "24",
      category: "monitoring",
      description: "Hours without WSUS heartbeat before marking client Not Reporting",
    },
    {
      key: "syncIntervalHours",
      value: "12",
      category: "synchronization",
      description: "Default automatic WSUS synchronization schedule interval (hours)",
    },
    {
      key: "autoApproveSecurityUpdates",
      value: "true",
      category: "approvals",
      description: "Automatically stage Security Updates for Pilot & Production approval",
    },
    {
      key: "autoApproveCriticalUpdates",
      value: "true",
      category: "approvals",
      description: "Automatically stage Critical Updates upon catalog sync",
    },
    {
      key: "notifyOnSyncFailure",
      value: "true",
      category: "notifications",
      description: "Raise notification banner when any WSUS server synchronization fails",
    },
    {
      key: "notifyOnComplianceDrop",
      value: "true",
      category: "notifications",
      description: "Alert administrators when server compliance drops below warning threshold",
    },
    {
      key: "notifyOnClientOffline",
      value: "true",
      category: "notifications",
      description: "Alert when managed endpoints stop reporting beyond threshold",
    },
    {
      key: "wsusIntegrationMode",
      value: "demo",
      category: "integration",
      description: "Active WSUS connector mode (demo | powershell | wsus-api | dotnet-service)",
    },
    {
      key: "wsusServiceEndpoint",
      value: "https://wsus-collector.corp.local:8443/api/v1",
      category: "integration",
      description: "External .NET / PowerShell WSUS collector endpoint for live environments",
    },
    {
      key: "refreshIntervalSeconds",
      value: "60",
      category: "monitoring",
      description: "Dashboard auto-refresh polling interval in seconds",
    },
  ];

  const systemSettings: SystemSettingRecord[] = settingsSeed.map((s, idx) => ({
    id: makeUuid(10, idx + 1),
    key: s.key,
    value: s.value,
    category: s.category,
    description: s.description,
    updatedAt: isoOffset(-3 * DAY_MS),
  }));

  cachedDataset = {
    servers,
    computerGroups,
    computers,
    classifications,
    updates,
    computerUpdateStatuses,
    syncHistories,
    monitoringSnapshots,
    activityLogs,
    systemSettings,
  };

  return structuredClone(cachedDataset);
}
