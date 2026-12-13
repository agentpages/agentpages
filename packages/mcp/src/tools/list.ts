import { type Capability, largestWindow, TOOL_DESCRIPTIONS, TOOL_VISIBILITY, type ToolName, toolInputSchema } from "@agentpages/protocol";
import type { Store } from "@agentpages/server";
import type { ListToolsResult, Tool } from "@modelcontextprotocol/server";

/** What a tool does, with the limits of this Store that its caller has to know. */
const described = (name: ToolName, { render }: Capability): string =>
  name === "pages_render" && render !== undefined ? `${TOOL_DESCRIPTIONS[name]} ${largestWindow(render)}` : TOOL_DESCRIPTIONS[name];

const listed = (name: ToolName, capability: Capability): Tool => ({
  name,
  description: described(name, capability),
  inputSchema: toolInputSchema(name),
  _meta: { ui: { visibility: TOOL_VISIBILITY } },
});

/** The tools of a Store as `tools/list` returns them. */
export const listTools = ({ tools, capability }: Store): ListToolsResult => ({ tools: tools.map((name) => listed(name, capability)) });
