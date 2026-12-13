import type { Answer } from "@agentpages/protocol";
import type { Store, ToolCall } from "@agentpages/server";

/** What a Store answers to a tool call. Nothing when it throws, which says nothing of what it threw. */
export const asked = (store: Store, call: ToolCall): Promise<Answer | undefined> => store.call(call).catch(() => undefined);
