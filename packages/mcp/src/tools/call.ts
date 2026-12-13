import { type Answer, type Failure, failure, insteadOf, received, type ToolError, toToolError } from "@agentpages/protocol";
import type { Agent, Store } from "@agentpages/server";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { asked } from "../store/ask.js";

/** A call as it arrives. Nothing of it is known to be as MCP says. */
interface Arrived {
  store: Store;
  params: Record<string, unknown>;
  principal: Agent;
}

/** A refusal of a call that no tool of the Store saw, or that the Store did not answer. */
const refused = (error: "InvalidParams" | "Internal", describe: (requestId: string) => string): ToolError => {
  const requestId = crypto.randomUUID();
  const failed: Failure = failure({ error, requestId, message: describe(requestId) });
  return toToolError(failed);
};

const failed = (): ToolError =>
  refused("Internal", (requestId) => `This is not a mistake in your call: the server failed. Do not repeat the call. Tell your person, with requestId ${requestId}.`);

const unnamed = (name: unknown, { tools }: Store): ToolError =>
  refused("InvalidParams", () => `name: ${name === undefined ? "missing. It" : `it is ${received(name)}, and`} must be the name of a tool: ${tools.join(", ")}.`);

const unknown = (name: string, { tools }: Store): ToolError => refused("InvalidParams", () => `There is no tool ${name}. ${insteadOf(name, tools)} tools/list has what each takes.`);

/** What MCP makes of the answer of a Store: its result, or its failure as a tool error. */
const resultOf = ({ store }: Arrived, { name, answer }: { name: string; answer: Answer }): CallToolResult => {
  if (answer.kind === "failure") return { ...toToolError(answer.failure) };
  if (answer.kind === "unknown-method") return { ...unknown(name, store) };
  const image: CallToolResult["content"] = answer.image === undefined ? [] : [{ type: "image", ...answer.image }];
  return { structuredContent: answer.result, content: [{ type: "text", text: JSON.stringify(answer.result) }, ...image] };
};

/**
 * Answers a call of a tool. Whatever is wrong with it, the answer is the result of a tool: a model sees that, and many
 * clients keep a JSON-RPC error from it. A Store that throws says nothing of what it threw.
 */
export const answerCall = async (arrived: Arrived): Promise<CallToolResult> => {
  const { store, params: { name, arguments: input = {} }, principal } = arrived;
  if (typeof name !== "string") return { ...unnamed(name, store) };
  const answer = await asked(store, { tool: name, input, principal });
  return answer === undefined ? { ...failed() } : resultOf(arrived, { name, answer });
};
