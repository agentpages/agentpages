import type { Capability, RenderLimits } from "@agentpages/protocol";
import type { HoldLimits } from "@agentpages/server";
import { ADAPTERS } from "./adapters.js";

/** What the Store of the server advertises. */
export const CAPABILITY: Omit<Capability, "version" | "render"> = {
  limits: {
    requestTimeoutMs: 30_000,
    maxWaitMs: 25_000,
    syncIntervalMs: 5000,
    exportTimeoutMs: 30_000,
    maxHtmlBytes: 1_048_576,
    maxSchemaBytes: 65_536,
    opRetentionSeconds: 86_400,
    commitRetentionSeconds: 604_800,
    maxThreadEntries: 100,
    maxRequestBytes: 16_777_216,
  },
  state: { maxDocumentBytes: 262_144, maxUpdateBytes: 262_144, maxLiveBytes: 33_554_432, maxOpsPerCommit: 100, liveChanges: true, models: [...ADAPTERS.models.keys()] },
  identity: {},
  files: { maxFileBytes: 10_485_760 },
  presence: { maxDataBytes: 1024, maxViews: 100 },
};

/** Each takes a connection and no more. Who finds no room asks once a second. */
export const HOLD_LIMITS: HoldLimits = { perPage: 1000, total: 10_000 };

/** Of a picture that is larger, a model sees a smaller copy. */
export const RENDER_LIMITS: RenderLimits = { maxWidth: 1568, maxHeight: 1568, settleTimeoutMs: 10_000 };
