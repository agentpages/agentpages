import { BOARD_TOOL_PARAMS, BOARD_TOOL_SCHEMAS } from "../boards/schemas.js";
import type { BoardTools } from "../boards/tools.js";
import type { Raw } from "../common/schemas.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { DECK_TOOL_PARAMS, DECK_TOOL_SCHEMAS } from "../decks/schemas.js";
import type { DeckTools } from "../decks/tools.js";
import { DOC_TOOL_PARAMS, DOC_TOOL_SCHEMAS } from "../documents/schemas.js";
import type { DocTools } from "../documents/tools.js";

/** The tools that edit live documents. */
type LiveTools = DocTools & DeckTools & BoardTools;

export const LIVE_TOOL_PARAMS: { readonly [T in keyof LiveTools]: Raw<unknown> } = { ...DOC_TOOL_PARAMS, ...DECK_TOOL_PARAMS, ...BOARD_TOOL_PARAMS };

export const LIVE_TOOL_SCHEMAS: ExchangeSchemas<LiveTools> = { ...DOC_TOOL_SCHEMAS, ...DECK_TOOL_SCHEMAS, ...BOARD_TOOL_SCHEMAS };
