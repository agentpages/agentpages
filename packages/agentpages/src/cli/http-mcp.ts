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

const DEFAULT_PROBE_TIMEOUT_MS = 2000;

const PING: JSONRPCMessage = { jsonrpc: "2.0", id: 0, method: "ping" };

export interface McpEndpoint {
  origin: string;
  token: string;
  protocolVersion?: string;
}

export interface McpPost {
  message: JSONRPCMessage;
  signal: AbortSignal;
  onMessage: (reply: JSONRPCMessage) => void;
}

export interface ProbeOptions {
  signal: AbortSignal;
  timeoutMs?: number;
}

export type ProbeOutcome = { kind: "ready" } | { kind: "down" } | { kind: "timeout" } | { kind: "conflict"; status: number };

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

const versionHeaderFor = (message: JSONRPCMessage, protocolVersion: string | undefined): Record<string, string> => {
  const modern = modernHeadersFor(message);
  if (Object.keys(modern).length > 0) return modern;
  const isInitialize = isJSONRPCRequest(message) && message.method === "initialize";
  return protocolVersion !== undefined && !isInitialize ? { "mcp-protocol-version": protocolVersion } : {};
};

const headersFor = (message: JSONRPCMessage, { token, protocolVersion }: Omit<McpEndpoint, "origin">): Record<string, string> => ({
  authorization: `Bearer ${token}`,
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  ...versionHeaderFor(message, protocolVersion),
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
export const postMcp = async ({ origin, token, protocolVersion }: McpEndpoint, { message, signal, onMessage }: McpPost): Promise<void> => {
  const response = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: headersFor(message, { token, ...(protocolVersion === undefined ? {} : { protocolVersion }) }),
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

interface ProbeSignals {
  signal: AbortSignal;
  probeAbort: AbortController;
  combined: AbortSignal;
}

const classifyFetchError = (error: unknown, { signal, probeAbort }: ProbeSignals): ProbeOutcome => {
  if (signal.aborted) throw error;
  return probeAbort.signal.aborted ? { kind: "timeout" } : { kind: "down" };
};

const readOrConflict = async (read: () => Promise<ProbeOutcome | "agentpages">, signals: ProbeSignals): Promise<ProbeOutcome | "agentpages"> => {
  try {
    return await read();
  } catch (error) {
    return signals.signal.aborted || signals.probeAbort.signal.aborted ? classifyFetchError(error, signals) : { kind: "conflict", status: 200 };
  }
};

const fetchOk200 = async (request: [string, RequestInit], signals: ProbeSignals): Promise<ProbeOutcome | Response> => {
  let response: Response;
  try {
    response = await fetch(request[0], { ...request[1], signal: signals.combined });
  } catch (error) {
    return classifyFetchError(error, signals);
  }
  if (response.status !== 200) {
    await response.body?.cancel();
    return { kind: "conflict", status: response.status };
  }
  return response;
};

const readSignInOutcome = async (response: Response, signals: ProbeSignals): Promise<ProbeOutcome | "agentpages"> => {
  if (mediaTypeOf(response) !== "text/html") {
    await response.body?.cancel();
    return { kind: "conflict", status: 200 };
  }
  return readOrConflict(async () => ((await response.text()).includes("/assets/signin.js") ? "agentpages" : { kind: "conflict", status: 200 }), signals);
};

const fetchSignIn = async (origin: string, signals: ProbeSignals): Promise<ProbeOutcome | "agentpages"> => {
  const result = await fetchOk200([`${origin}/signin`, { method: "GET" }], signals);
  return result instanceof Response ? readSignInOutcome(result, signals) : result;
};

const pingMcp = async ({ origin, token }: McpEndpoint, signals: ProbeSignals): Promise<ProbeOutcome> => {
  const result = await fetchOk200([`${origin}/mcp`, { method: "POST", headers: headersFor(PING, { token }), body: JSON.stringify(PING) }], signals);
  if (!(result instanceof Response)) return result;
  const outcome = await readOrConflict(async () => {
    const replies: JSONRPCMessage[] = [];
    await deliverResponse(result, (reply) => {
      replies.push(reply);
    });
    return replies.some((reply) => isJSONRPCResultResponse(reply) && reply.id === 0) ? { kind: "ready" } : { kind: "conflict", status: 200 };
  }, signals);
  return outcome === "agentpages" ? { kind: "conflict", status: 200 } : outcome;
};

/** Verifies an agentpages server via `GET /signin` before sending the bearer token to `POST /mcp`. */
export const probeServer = async (endpoint: McpEndpoint, { signal, timeoutMs = DEFAULT_PROBE_TIMEOUT_MS }: ProbeOptions): Promise<ProbeOutcome> => {
  const probeAbort = new AbortController();
  const timer = setTimeout(() => {
    probeAbort.abort();
  }, timeoutMs);
  const signals: ProbeSignals = { signal, probeAbort, combined: AbortSignal.any([signal, probeAbort.signal]) };
  try {
    const identity = await fetchSignIn(endpoint.origin, signals);
    return identity === "agentpages" ? await pingMcp(endpoint, signals) : identity;
  } finally {
    clearTimeout(timer);
  }
};
