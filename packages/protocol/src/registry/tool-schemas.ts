import { COMMENTS_TOOL_SCHEMAS } from "../comments/tool-schemas.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { CONVERT_TOOL_SCHEMAS } from "../convert/tool-schemas.js";
import { FILES_TOOL_SCHEMAS } from "../files/tool-schemas.js";
import { PAGES_TOOL_SCHEMAS } from "../pages/tool-schemas.js";
import { RENDER_TOOL_SCHEMAS } from "../render/tool-schemas.js";
import { STATE_TOOL_SCHEMAS } from "../state/tool-schemas.js";
import { TYPES_TOOL_SCHEMAS } from "../types/tool-schemas.js";
import { LIVE_TOOL_SCHEMAS } from "./editing-schemas.js";
import type { Tools } from "./tools.js";

export const TOOL_SCHEMAS: ExchangeSchemas<Tools> = {
  ...STATE_TOOL_SCHEMAS,
  ...FILES_TOOL_SCHEMAS,
  ...CONVERT_TOOL_SCHEMAS,
  ...PAGES_TOOL_SCHEMAS,
  ...COMMENTS_TOOL_SCHEMAS,
  ...RENDER_TOOL_SCHEMAS,
  ...TYPES_TOOL_SCHEMAS,
  ...LIVE_TOOL_SCHEMAS,
};
