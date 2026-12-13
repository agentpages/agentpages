import { type DeckEditor, type DeckReadParams, type DeckReadResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { pageRead } from "../live/tools.js";
import { type Handler, ok, parsed } from "../pipeline/index.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";
import { deckModels } from "./deck.js";
import { heldNow } from "./held.js";
import { changesSince } from "./since.js";

const { deck_read: SCHEMAS } = TOOL_SCHEMAS;

/** `deck_read`: what a deck says now, or what changed in it. */
export const deckRead = (editor: DeckEditor): Handler<DeckReadParams, DeckReadResult, Agent> =>
  pageRead<DeckReadParams, DeckReadResult>(SCHEMAS, async (context, tx) => {
    const { deps, params: { view }, target: page } = context;
    const models = await deckModels(tx, page);
    if (!models.ok) return models;
    const holding = { deps, page, models: models.value, editor };
    const text = view.kind === "since" ? await changesSince(tx, { context, holding, since: view.seq }) : editor.read(await heldNow(tx, holding), view);
    return text.ok ? ok(parsed(SCHEMAS.result, { seq: await seqOf(tx, pageScope(page.info.pageId)), text: text.value })) : text;
  });
