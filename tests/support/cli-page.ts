import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { clientOf, type Command } from "./cli.ts";
import { op, PAGE, resultOf } from "./store.ts";

/** Publishes a page that anyone with its link may read, and resolves with the link. */
export const publish = async (command: Command, content: Record<string, unknown>): Promise<string> => {
  const agent = await clientOf(command);
  await agent.callTool({ name: "pages_publish", arguments: { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content } });
  const { structuredContent } = await agent.callTool({ name: "pages_set_access", arguments: { opId: op(2), pageId: PAGE, access: "link-read" } });
  await agent.close();
  return resultOf(TOOL_SCHEMAS.pages_set_access.result, { kind: "result", result: structuredContent }).url;
};
