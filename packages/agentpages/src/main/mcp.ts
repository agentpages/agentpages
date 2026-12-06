import { createAgentServer } from "@agentpages/mcp";
import type { Agent, Store } from "@agentpages/server";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { refusal } from "../http/refusal.js";
import type { Route } from "../http/site.js";

export interface McpContext {
  origin: string;
  store: Store;
  agentOf: (request: Request) => Promise<Agent | undefined>;
}

/** MCP, for an agent that proves who it is. A browser may call it only from the main origin. */
export const mcpAnswer = ({ origin, store, agentOf }: McpContext): Route["answer"] => {
  const serverFor = createAgentServer(store);
  const { maxRequestBytes: maxRequestBodySize } = store.capability.limits;
  return async (request) => {
    if ((request.headers.get("origin") ?? origin) !== origin) return refusal(403);
    const agent = await agentOf(request);
    if (agent === undefined) return refusal(401, { "www-authenticate": "Bearer" });
    return createMcpHandler(() => serverFor(agent), { maxRequestBodySize }).fetch(request);
  };
};
