import { BOARD_TOOL_PARAMS } from "../boards/schemas.js";
import { COMMENTS_TOOL_PARAMS } from "../comments/schemas.js";
import type { Raw } from "../common/schemas.js";
import { DOC_TOOL_PARAMS } from "../documents/schemas.js";
import { FILES_TOOL_PARAMS } from "../files/schemas.js";
import { PAGES_TOOL_PARAMS } from "../pages/schemas.js";
import { RENDER_TOOL_PARAMS } from "../render/schemas.js";
import { STATE_TOOL_PARAMS } from "../state/schemas.js";
import { TYPES_TOOL_PARAMS } from "../types/schemas.js";
import type { ToolName } from "./tools.js";

/** The params of each tool as the list of tools shows them. */
export const TOOL_PARAMS: { readonly [T in ToolName]: Raw<unknown> } = {
  ...STATE_TOOL_PARAMS,
  ...FILES_TOOL_PARAMS,
  ...PAGES_TOOL_PARAMS,
  ...COMMENTS_TOOL_PARAMS,
  ...RENDER_TOOL_PARAMS,
  ...TYPES_TOOL_PARAMS,
  ...DOC_TOOL_PARAMS,
  ...BOARD_TOOL_PARAMS,
};
