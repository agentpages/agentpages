import type { HostCapability } from "@agentpages/protocol";

/** What the Store of the server advertises. */
export const CAPABILITY: Omit<HostCapability, "version"> = {
  limits: {
    requestTimeoutMs: 30_000,
    syncIntervalMs: 5000,
    exportTimeoutMs: 30_000,
    maxHtmlBytes: 1_048_576,
    maxSchemaBytes: 65_536,
    opRetentionSeconds: 86_400,
    commitRetentionSeconds: 604_800,
    maxThreadEntries: 100,
    maxRequestBytes: 16_777_216,
  },
  state: { maxDocumentBytes: 262_144, maxUpdateBytes: 1_048_576, maxLiveBytes: 4_194_304, maxOpsPerCommit: 100, maxTreeDepth: 64, liveChanges: true, models: [] },
  identity: {},
  files: { maxFileBytes: 10_485_760 },
};
