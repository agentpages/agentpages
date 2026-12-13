import { type Capability, largestWindow, TOOL_DESCRIPTIONS, TOOL_VISIBILITY, type ToolName, toolInputSchema } from "@agentpages/protocol";
import type { Store } from "@agentpages/server";
import type { ListToolsResult, Tool } from "@modelcontextprotocol/server";

/** What this Store adds to the description of a tool, for limits its caller has to know. */
const extras = ({ render }: Capability): Partial<Record<ToolName, string>> =>
  render === undefined ? {} : { pages_render: ` ${largestWindow(render)}` };

const listed = (name: ToolName, extra: Partial<Record<ToolName, string>>): Tool => ({
  name,
  description: `${TOOL_DESCRIPTIONS[name]}${extra[name] ?? ""}`,
  inputSchema: toolInputSchema(name),
  _meta: { ui: { visibility: TOOL_VISIBILITY } },
});

/** The tools of a Store as `tools/list` returns them. */
export const listTools = ({ tools, capability }: Store): ListToolsResult => {
  const extra = extras(capability);
  return { tools: tools.map((name) => listed(name, extra)) };
};
