import { BOARD_TOOL_SCHEMAS } from "../boards/tool-schemas.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { DECK_TOOL_SCHEMAS } from "../decks/tool-schemas.js";
import { DOC_TOOL_SCHEMAS } from "../documents/tool-schemas.js";
import type { LiveTools } from "./editing.js";

export const LIVE_TOOL_SCHEMAS: ExchangeSchemas<LiveTools> = { ...DOC_TOOL_SCHEMAS, ...DECK_TOOL_SCHEMAS, ...BOARD_TOOL_SCHEMAS };
