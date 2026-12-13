import type { ExchangeSchemas } from "../common/validate.js";
import type { ToolsOf } from "../extension/names.js";
import { toolExchange } from "../input/exchange.js";
import type { FilesMethods } from "./methods.js";
import { FILES_METHOD_SCHEMAS, FILES_TOOL_PARAMS } from "./schemas.js";

export const FILES_TOOL_SCHEMAS: ExchangeSchemas<ToolsOf<FilesMethods>> = {
  files_put: toolExchange(FILES_TOOL_PARAMS.files_put, FILES_METHOD_SCHEMAS["agentpages/files/put"].result),
  files_get: toolExchange(FILES_TOOL_PARAMS.files_get, FILES_METHOD_SCHEMAS["agentpages/files/get"].result),
  files_list: toolExchange(FILES_TOOL_PARAMS.files_list, FILES_METHOD_SCHEMAS["agentpages/files/list"].result),
  files_delete: toolExchange(FILES_TOOL_PARAMS.files_delete, FILES_METHOD_SCHEMAS["agentpages/files/delete"].result),
};
