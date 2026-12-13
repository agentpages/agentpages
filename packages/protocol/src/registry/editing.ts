import { BOARD_TOOL_PARAMS } from "../boards/schemas.js";
import type { BoardTools } from "../boards/tools.js";
import type { Raw } from "../common/schemas.js";
import { DECK_TOOL_PARAMS } from "../decks/schemas.js";
import type { DeckTools } from "../decks/tools.js";
import { DOC_TOOL_PARAMS } from "../documents/schemas.js";
import type { DocTools } from "../documents/tools.js";

/** The tools that edit live documents. */
export type LiveTools = DocTools & DeckTools & BoardTools;

export const LIVE_TOOL_PARAMS: { readonly [T in keyof LiveTools]: Raw<unknown> } = { ...DOC_TOOL_PARAMS, ...DECK_TOOL_PARAMS, ...BOARD_TOOL_PARAMS };
