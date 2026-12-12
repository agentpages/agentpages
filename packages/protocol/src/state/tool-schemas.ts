import type { ExchangeSchemas } from "../common/validate.js";
import type { ToolsOf } from "../extension/names.js";
import { toolExchange } from "../input/exchange.js";
import type { StateMethods } from "./methods.js";
import { STATE_METHOD_SCHEMAS, STATE_TOOL_PARAMS } from "./schemas.js";

export const STATE_TOOL_SCHEMAS: ExchangeSchemas<ToolsOf<StateMethods>> = {
  state_get: toolExchange(STATE_TOOL_PARAMS.state_get, STATE_METHOD_SCHEMAS["agentpages/state/get"].result),
  state_list: toolExchange(STATE_TOOL_PARAMS.state_list, STATE_METHOD_SCHEMAS["agentpages/state/list"].result),
  state_commit: toolExchange(STATE_TOOL_PARAMS.state_commit, STATE_METHOD_SCHEMAS["agentpages/state/commit"].result),
  state_commits: toolExchange(STATE_TOOL_PARAMS.state_commits, STATE_METHOD_SCHEMAS["agentpages/state/commits"].result),
  state_history: toolExchange(STATE_TOOL_PARAMS.state_history, STATE_METHOD_SCHEMAS["agentpages/state/history"].result),
};
