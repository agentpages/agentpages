import type { Capability, DeckEditor } from "@agentpages/protocol";
import { type BoardToolHandlers, boardToolsOf } from "../boards/operations.js";
import { type DeckToolHandlers, deckToolsOf } from "../decks/operations.js";
import { type DocToolHandlers, docToolsOf } from "../documents/operations.js";

export type EditingToolHandlers = DocToolHandlers & DeckToolHandlers & BoardToolHandlers;

/** The tools that edit live documents, of those whose models the Store advertises. */
export const editingTools = (capability: Capability, decks: DeckEditor | undefined): Partial<EditingToolHandlers> => ({
  ...docToolsOf(capability),
  ...deckToolsOf(capability, decks),
  ...boardToolsOf(capability),
});
