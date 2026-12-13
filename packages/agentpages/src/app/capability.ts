import { createBoardDocument } from "@agentpages/board";
import { createDeckDocument, createSlideDocument } from "@agentpages/deck";
import { proseModel } from "@agentpages/prose";
import { BOARD, type Capability, DECK, type LiveModel, PROSE, type RenderLimits, SLIDE } from "@agentpages/protocol";

/** What the live documents of the server are. */
export const MODELS: ReadonlyMap<string, LiveModel> = new Map([
  [PROSE, proseModel],
  [DECK, createDeckDocument({ maxSlides: 500, maxStyles: 200 }).model],
  [SLIDE, createSlideDocument({ maxElements: 500 }).model],
  [BOARD, createBoardDocument({ maxElements: 5000 }).model],
]);

/** What the Store of the server advertises. */
export const CAPABILITY: Omit<Capability, "version" | "render"> = {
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
  state: { maxDocumentBytes: 262_144, maxUpdateBytes: 262_144, maxLiveBytes: 33_554_432, maxOpsPerCommit: 100, liveChanges: true, models: [...MODELS.keys()] },
  identity: {},
  files: { maxFileBytes: 10_485_760 },
};

/** Of a picture that is larger, a model sees a smaller copy. */
export const RENDER_LIMITS: RenderLimits = { maxWidth: 1568, maxHeight: 1568, settleTimeoutMs: 10_000 };
