import type { Capability, DeckEditor } from "@agentpages/protocol";
import { type BoardToolHandlers, boardToolsOf } from "../boards/operations.js";
import { type DeckToolHandlers, deckToolsOf } from "../decks/operations.js";
import { type DocToolHandlers, docToolsOf } from "../documents/operations.js";

export type EditingToolHandlers = DocToolHandlers & DeckToolHandlers & BoardToolHandlers;

/** What renders pages and makes the files of documents, and who edits decks. */
type EditingMaking = Parameters<typeof docToolsOf>[1] & { decks?: DeckEditor | undefined };

/** The tools that edit live documents, of those whose models the Store advertises. */
export const editingTools = (capability: Capability, { decks, ...making }: EditingMaking): Partial<EditingToolHandlers> => ({
  ...docToolsOf(capability, making),
  ...deckToolsOf(capability, { editor: decks, rendering: making.renderer && { renderer: making.renderer, queue: making.queue } }),
  ...boardToolsOf(capability),
});
