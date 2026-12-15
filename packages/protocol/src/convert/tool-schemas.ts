import type { ExchangeSchemas } from "../common/validate.js";
import type { ToolsOf } from "../extension/names.js";
import { toolExchange } from "../input/exchange.js";
import type { ConvertMethods } from "./methods.js";
import { CONVERT_METHOD_SCHEMAS, CONVERT_TOOL_PARAMS } from "./schemas.js";

export const CONVERT_TOOL_SCHEMAS: ExchangeSchemas<ToolsOf<ConvertMethods>> = {
  pages_export: toolExchange(CONVERT_TOOL_PARAMS.pages_export, CONVERT_METHOD_SCHEMAS["agentpages/pages/export"].result),
  doc_import: toolExchange(CONVERT_TOOL_PARAMS.doc_import, CONVERT_METHOD_SCHEMAS["agentpages/doc/import"].result),
};
