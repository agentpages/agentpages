import { type DeckEditor, type DeckEditParams, type DeckEditResult, type StateLimits, TOOL_SCHEMAS } from "@agentpages/protocol";
import { stagedPageEdit } from "../live/tools.js";
import { type Handler, ok, parsed } from "../pipeline/index.js";
import type { Agent } from "../access/principal.js";
import type { Rendering } from "../render/operations.js";
import { committed } from "./commit.js";
import { deckModels } from "./deck.js";
import { heldNow } from "./held.js";
import { EDIT_MEMORY, lookedAt, type StoredEdit } from "./look.js";

const { deck_edit: SCHEMAS } = TOOL_SCHEMAS;

interface DeckEditing {
  editor: DeckEditor;
  limits: StateLimits;
  rendering: Rendering | undefined;
}

/** `deck_edit` of a Store with these limits: one commit of every op, over however many slides, or none. */
export const deckEdit = ({ editor, limits, rendering }: DeckEditing): Handler<DeckEditParams, DeckEditResult, Agent> =>
  stagedPageEdit<DeckEditParams, StoredEdit, DeckEditResult>(SCHEMAS, {
    memory: EDIT_MEMORY,
    run: async (context, tx) => {
      const { deps, params: { ops }, target: page } = context;
      const models = await deckModels(tx, page);
      if (!models.ok) return models;
      const edited = editor.edit(await heldNow(tx, { deps, page, models: models.value, editor }), ops);
      if (!edited.ok) return edited;
      const { writes, text, notices, slides } = edited.value;
      const seq = await committed(tx, { context, limits, writes });
      return seq.ok ? ok({ result: parsed(SCHEMAS.result, { seq: seq.value, text, notices }), committed: seq.value, slides, page: page.info }) : seq;
    },
    answer: (made) => lookedAt(made, rendering),
  });
