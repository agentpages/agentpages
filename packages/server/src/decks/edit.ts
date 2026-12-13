import { type DeckEditor, type DeckEditParams, type DeckEditResult, type StateLimits, TOOL_SCHEMAS } from "@agentpages/protocol";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { type Handler, mutation, ok, parsed } from "../pipeline/index.js";
import { committed } from "./commit.js";
import { deckModels } from "./deck.js";
import { heldNow } from "./held.js";

const { deck_edit: SCHEMAS } = TOOL_SCHEMAS;

/** `deck_edit` of a Store with these limits: one commit of every op, over however many slides, or none. */
export const deckEdit = (editor: DeckEditor, limits: StateLimits): Handler<DeckEditParams, DeckEditResult, Agent> =>
  mutation<DeckEditParams, Page, DeckEditResult>(SCHEMAS, {
    target: existingPage(NEED.write),
    remembers: ({ pageId }) => rememberedBy(pageId),
    created: ({ seq }) => ({ seq }),
    run: async (context, tx) => {
      const { deps, params: { ops }, target: page } = context;
      const models = await deckModels(tx, page);
      if (!models.ok) return models;
      const edited = editor.edit(await heldNow(tx, { deps, page, models: models.value }), ops);
      if (!edited.ok) return edited;
      const { writes, text, notices } = edited.value;
      const seq = await committed(tx, { context, limits, writes });
      return seq.ok ? ok(parsed(SCHEMAS.result, { seq: seq.value, text, notices })) : seq;
    },
  });
