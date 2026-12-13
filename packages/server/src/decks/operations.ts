import { type Capability, DECK, type DeckEditor, type DeckTools, SLIDE, WORDS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Handler } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { deckEdit } from "./edit.js";
import { deckRead } from "./read.js";

export type DeckToolHandlers = { readonly [T in keyof DeckTools]: Handler<DeckTools[T]["params"], DeckTools[T]["result"], Agent> };

const hasDecks = (models: readonly string[]): boolean => [DECK, SLIDE, WORDS].every((model) => models.includes(model));

/** The tools of decks, of a Store that advertises their models. Such a Store has who edits them. */
export const deckToolsOf = ({ state }: Capability, { editor, renderer }: { editor: DeckEditor | undefined; renderer: Renderer | undefined }): Partial<DeckToolHandlers> => {
  if (state === undefined || !hasDecks(state.models)) return {};
  if (editor === undefined) throw new RangeError(`The Store has the models ${DECK}, ${SLIDE} and ${WORDS}, and no decks to edit them with.`);
  return { deck_edit: deckEdit({ editor, limits: state, renderer }), deck_read: deckRead(editor) };
};
