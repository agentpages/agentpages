import type { Answer } from "@agentpages/protocol";
import type { Store, ToolCall } from "@agentpages/server";

/** What a Store answers to a tool call. Nothing when it throws, which says nothing of what it threw. */
export const asked = async (store: Store, call: ToolCall): Promise<Answer | undefined> => {
  try {
    return await store.call(call);
  } catch {
    return undefined;
  }
};
