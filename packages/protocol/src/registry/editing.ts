import { BOARD_TOOL_PARAMS } from "../boards/schemas.js";
import { BOARD_TOOL_SCHEMAS } from "../boards/tool-schemas.js";
import type { BoardTools } from "../boards/tools.js";
import type { Raw } from "../common/schemas.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { DOC_TOOL_PARAMS } from "../documents/schemas.js";
import { DOC_TOOL_SCHEMAS } from "../documents/tool-schemas.js";
import type { DocTools } from "../documents/tools.js";

/** The tools that edit live documents. */
type LiveTools = DocTools & BoardTools;

export const LIVE_TOOL_PARAMS: { readonly [T in keyof LiveTools]: Raw<unknown> } = { ...DOC_TOOL_PARAMS, ...BOARD_TOOL_PARAMS };

export const LIVE_TOOL_SCHEMAS: ExchangeSchemas<LiveTools> = { ...DOC_TOOL_SCHEMAS, ...BOARD_TOOL_SCHEMAS };
