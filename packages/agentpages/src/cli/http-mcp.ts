import {
  isJSONRPCErrorResponse,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  type JSONRPCMessage,
  parseJSONRPCMessage,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";

const MCP_NAME_FIELDS: Record<string, string> = {
  "tools/call": "name",
  "prompts/get": "name",
  "resources/read": "uri",
  "tasks/get": "taskId",
  "tasks/update": "taskId",
  "tasks/cancel": "taskId",
};

const PLAIN_HEADER_VALUE = /^[\u0021-\u007E](?:[\u0020-\u007E]*[\u0021-\u007E])?$/u;

const META_KEY = "_meta";

const PING: JSONRPCMessage = { jsonrpc: "2.0", id: 0, method: "ping" };

export interface McpEndpoint {
  origin: string;
  token: string;
}

export interface McpPost {
  message: JSONRPCMessage;
  signal: AbortSignal;
  onMessage: (reply: JSONRPCMessage) => void;
}

export type ProbeOutcome = { kind: "ready" } | { kind: "down" } | { kind: "conflict"; status: number };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const mediaTypeOf = (response: Response): string => {
  const [essence = ""] = (response.headers.get("content-type") ?? "").split(";");
  return essence.trim().toLowerCase();
};

const encodeHeaderValue = (value: string): string =>
  value !== "" && PLAIN_HEADER_VALUE.test(value) && !value.startsWith("=?base64?")
    ? value
    : `=?base64?${Buffer.from(value, "utf8").toString("base64")}?=`;

const nameHeaderFor = (method: string, params: Record<string, unknown>): Record<string, string> => {
  const field = Object.hasOwn(MCP_NAME_FIELDS, method) ? MCP_NAME_FIELDS[method] : undefined;
  const raw = field === undefined ? undefined : params[field];
  return typeof raw === "string" ? { "mcp-name": encodeHeaderValue(raw) } : {};
};

const modernHeadersFor = (message: JSONRPCMessage): Record<string, string> => {
  if (!isJSONRPCRequest(message) || !isRecord(message.params)) return {};
  const meta = message.params[META_KEY];
  if (!isRecord(meta)) return {};
  const version = meta[PROTOCOL_VERSION_META_KEY];
  if (typeof version !== "string") return {};
  return { "mcp-protocol-version": version, "mcp-method": message.method, ...nameHeaderFor(message.method, message.params) };
};

const headersFor = (message: JSONRPCMessage, token: string): Record<string, string> => ({
  authorization: `Bearer ${token}`,
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  ...modernHeadersFor(message),
});

interface SseState {
  pending: string;
  data: string[];
  onMessage: (reply: JSONRPCMessage) => void;
}

const flushSse = (state: SseState): void => {
  if (state.data.length === 0) return;
  const payload = state.data.join("\n");
  state.data.length = 0;
  state.onMessage(parseJSONRPCMessage(JSON.parse(payload)));
};

const consumeSseLine = (state: SseState, rawLine: string): void => {
  const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
  if (line === "") flushSse(state);
  else if (line.startsWith("data:")) state.data.push(line.slice(line.startsWith("data: ") ? 6 : 5));
};

const drainSse = (state: SseState, end: boolean): void => {
  const lines = state.pending.split("\n");
  state.pending = end ? "" : (lines.pop() ?? "");
  for (const line of lines) consumeSseLine(state, line);
  if (end) flushSse(state);
};

const pumpSse = async (reader: ReadableStreamDefaultReader<Uint8Array>, { decoder, state }: { decoder: TextDecoder; state: SseState }): Promise<void> => {
  const { done, value } = await reader.read();
  if (done) {
    state.pending += decoder.decode();
    drainSse(state, true);
    return;
  }
  state.pending += decoder.decode(value, { stream: true });
  drainSse(state, false);
  await pumpSse(reader, { decoder, state });
};

const readSse = async (body: ReadableStream<Uint8Array>, onMessage: (reply: JSONRPCMessage) => void): Promise<void> => {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  const state: SseState = { pending: "", data: [], onMessage };
  try {
    await pumpSse(reader, { decoder, state });
  } finally {
    await reader.cancel().catch(() => {});
  }
};

const emitJson = (value: unknown, onMessage: (reply: JSONRPCMessage) => void): void => {
  const items = Array.isArray(value) ? value : [value];
  for (const item of items) onMessage(parseJSONRPCMessage(item));
};

const deliverResponse = async (response: Response, onMessage: (reply: JSONRPCMessage) => void): Promise<void> => {
  if (response.status === 202) {
    await response.body?.cancel();
    return;
  }
  const type = mediaTypeOf(response);
  if (type === "text/event-stream" && response.body !== null) {
    await readSse(response.body, onMessage);
    return;
  }
  if (type === "application/json") {
    emitJson(await response.json(), onMessage);
    return;
  }
  await response.body?.cancel();
  throw new Error(`Unexpected response from /mcp (HTTP ${response.status})`);
};

const forwardError = async (response: Response, { message, onMessage }: Omit<McpPost, "signal">): Promise<boolean> => {
  if (mediaTypeOf(response) !== "application/json" || !isJSONRPCRequest(message)) {
    await response.body?.cancel();
    return false;
  }
  try {
    const parsed = parseJSONRPCMessage(await response.json());
    if (!isJSONRPCErrorResponse(parsed)) return false;
    onMessage({ ...parsed, id: parsed.id ?? message.id });
    return true;
  } catch {
    return false;
  }
};

/** Posts one MCP JSON-RPC message to `/mcp` and delivers every reply message from JSON or SSE. */
export const postMcp = async ({ origin, token }: McpEndpoint, { message, signal, onMessage }: McpPost): Promise<void> => {
  const response = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: headersFor(message, token),
    body: JSON.stringify(message),
    signal,
  });
  if (response.ok) {
    await deliverResponse(response, onMessage);
    return;
  }
  if (!(await forwardError(response, { message, onMessage }))) {
    throw new Error(`Server returned HTTP ${response.status}`);
  }
};

/** Checks whether `/mcp` on `origin` is ready and accepts `token`. */
export const probeServer = async ({ origin, token }: McpEndpoint, signal: AbortSignal): Promise<ProbeOutcome> => {
  let response: Response;
  try {
    response = await fetch(`${origin}/mcp`, {
      method: "POST",
      headers: headersFor(PING, token),
      body: JSON.stringify(PING),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return { kind: "down" };
  }
  if (response.status !== 200) {
    await response.body?.cancel();
    return { kind: "conflict", status: response.status };
  }
  try {
    const replies: JSONRPCMessage[] = [];
    await deliverResponse(response, (reply) => {
      replies.push(reply);
    });
    return replies.some((reply) => isJSONRPCResultResponse(reply) && reply.id === 0) ? { kind: "ready" } : { kind: "conflict", status: 200 };
  } catch {
    return { kind: "conflict", status: 200 };
  }
};
