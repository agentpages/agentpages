import type { Capability } from "@agentpages/protocol";
import { type BoardToolHandlers, boardToolsOf } from "../boards/operations.js";
import { type DeckToolHandlers, deckToolsOf } from "../decks/operations.js";
import { type DocToolHandlers, docToolsOf } from "../documents/operations.js";
import type { Ports } from "../ports/ports.js";

export type EditingToolHandlers = DocToolHandlers & DeckToolHandlers & BoardToolHandlers;

export type EditingPorts = Pick<Ports, "decks" | "renderer">;

/** The tools that edit live documents, of those whose models the Store advertises. */
export const editingTools = (capability: Capability, { decks, renderer }: EditingPorts): Partial<EditingToolHandlers> => ({
  ...docToolsOf(capability),
  ...deckToolsOf(capability, { editor: decks, renderer }),
  ...boardToolsOf(capability),
});
