import { createBoardDocument } from "@agentpages/board";
import { createDeckDocument, createDeckEditor, createSlideDocument } from "@agentpages/deck";
import { proseModel } from "@agentpages/prose";
import { BOARD, type Capability, DECK, type DeckEditor, type LiveModel, PROSE, type RenderLimits, SLIDE } from "@agentpages/protocol";

const DECKS = { deck: createDeckDocument({ maxSlides: 500, maxStyles: 200 }), slide: createSlideDocument({ maxElements: 500 }) };

/** What edits and reads the decks of the server. */
export const DECK_EDITOR: DeckEditor = createDeckEditor(DECKS);

/** What the live documents of the server are. */
export const MODELS: ReadonlyMap<string, LiveModel> = new Map([
  [PROSE, proseModel],
  [DECK, DECKS.deck.model],
  [SLIDE, DECKS.slide.model],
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
  state: { maxDocumentBytes: 262_144, maxUpdateBytes: 262_144, maxLiveBytes: 33_554_432, maxOpsPerCommit: 2000, liveChanges: true, models: [...MODELS.keys()] },
  identity: {},
  files: { maxFileBytes: 10_485_760 },
};

/** Of a picture that is larger, a model sees a smaller copy. */
export const RENDER_LIMITS: RenderLimits = { maxWidth: 1568, maxHeight: 1568, settleTimeoutMs: 10_000 };
