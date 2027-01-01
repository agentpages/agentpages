import {
  isJSONRPCErrorResponse,
  isJSONRPCNotification,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  type JSONRPCMessage,
  ReadBuffer,
  serializeMessage,
} from "@modelcontextprotocol/server";
import { CAPABILITY } from "../app/capability.js";
import { messageOf } from "./attempt.js";
import { postMcp } from "./http-mcp.js";
import type { Output } from "./log.js";
import type { CliInput } from "./process.js";

const MAX_BUFFER_BYTES = CAPABILITY.limits.maxRequestBytes + 65_536;

interface StdioHandlers {
  onMessage: (message: JSONRPCMessage) => void;
  onEnd: () => void;
}

export interface StdioReader {
  start: (handlers: StdioHandlers) => void;
  close: () => void;
  hasBuffered: () => boolean;
  isEnded: () => boolean;
}

export interface ReaderOptions {
  stdout: Output;
  stderr: Output;
  onIdleEnd: () => void;
}

interface DrainState {
  buffer: ReadBuffer;
  stderr: Output;
  deliver: (message: JSONRPCMessage) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const nextMessage = ({ buffer, stderr }: DrainState): JSONRPCMessage | null | "error" => {
  try {
    return buffer.readMessage();
  } catch (error) {
    stderr.write(`agentpages: ${messageOf(error)}\n`);
    return "error";
  }
};

const drainMessages = (state: DrainState): void => {
  let message = nextMessage(state);
  while (message !== null) {
    if (message !== "error") state.deliver(message);
    message = nextMessage(state);
  }
};

const toBuffer = (chunk: Uint8Array | string): Buffer => (Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));

interface InputListeners {
  onData: (chunk: Uint8Array | string) => void;
  onEnd: () => void;
  onError: (error: Error) => void;
}

const bindInput = (stdin: CliInput, { onData, onEnd, onError }: InputListeners): (() => void) => {
  stdin.on("data", onData);
  stdin.on("end", onEnd);
  stdin.on("close", onEnd);
  stdin.on("error", onError);
  return () => {
    stdin.off("data", onData);
    stdin.off("end", onEnd);
    stdin.off("close", onEnd);
    stdin.off("error", onError);
    stdin.pause();
  };
};

const reportOversized = (error: unknown, { stdout, stderr }: Pick<ReaderOptions, "stdout" | "stderr">): void => {
  const detail = messageOf(error);
  stderr.write(`agentpages: ${detail}\n`);
  stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32_600, message: detail } })}\n`);
};

/** Attaches stdin listeners immediately so messages arriving during server startup are queued rather than lost. */
export const openStdioReader = (stdin: CliInput, { stdout, stderr, onIdleEnd }: ReaderOptions): StdioReader => {
  const buffer = new ReadBuffer({ maxBufferSize: MAX_BUFFER_BYTES });
  const queue: JSONRPCMessage[] = [];
  let handlers: StdioHandlers | undefined;
  let ended = stdin.readableEnded === true;
  const deliver = (message: JSONRPCMessage): void => {
    if (handlers === undefined) queue.push(message);
    else handlers.onMessage(message);
  };
  const onData = (chunk: Uint8Array | string): void => {
    try {
      buffer.append(toBuffer(chunk));
    } catch (error) {
      reportOversized(error, { stdout, stderr });
      return;
    }
    drainMessages({ buffer, stderr, deliver });
  };
  const onEnd = (): void => {
    if (ended) return;
    onData("\n");
    ended = true;
    if (handlers !== undefined) handlers.onEnd();
    else if (queue.length === 0) onIdleEnd();
  };
  const close = bindInput(stdin, { onData, onEnd, onError: (error) => { stderr.write(`agentpages: ${messageOf(error)}\n`); } });
  return {
    start: (next) => {
      handlers = next;
      for (const message of queue.splice(0)) next.onMessage(message);
      if (ended) next.onEnd();
    },
    close,
    hasBuffered: () => queue.length > 0,
    isEnded: () => ended,
  };
};

export interface RelayOptions {
  reader: StdioReader;
  stdout: Output;
  stderr: Output;
  origin: string;
  token: string;
  signal: AbortSignal;
}

interface RelayState {
  origin: string;
  token: string;
  stdout: Output;
  stderr: Output;
  signal: AbortSignal;
  pending: Map<string | number, AbortController>;
  protocolVersion?: string;
}

const reportFailure = (message: JSONRPCMessage, { error, stdout, stderr }: { error: unknown; stdout: Output; stderr: Output }): void => {
  const detail = messageOf(error);
  stderr.write(`agentpages: ${detail}\n`);
  if (isJSONRPCRequest(message)) {
    stdout.write(serializeMessage({ jsonrpc: "2.0", id: message.id, error: { code: -32_603, message: detail } }));
  }
};

const cancelRequest = (pending: Map<string | number, AbortController>, message: JSONRPCMessage): boolean => {
  if (!isJSONRPCNotification(message) || message.method !== "notifications/cancelled" || !isRecord(message.params)) return false;
  const { requestId } = message.params;
  if (typeof requestId === "string" || typeof requestId === "number") {
    pending.get(requestId)?.abort();
    pending.delete(requestId);
  }
  return true;
};

const rememberVersion = (state: RelayState, [method, reply]: [string, JSONRPCMessage]): void => {
  if (method === "initialize" && isJSONRPCResultResponse(reply) && isRecord(reply.result) && typeof reply.result.protocolVersion === "string") {
    state.protocolVersion = reply.result.protocolVersion;
  }
};

const endpointOf = ({ origin, token, protocolVersion }: RelayState) => ({
  origin,
  token,
  ...(protocolVersion === undefined ? {} : { protocolVersion }),
});

const sendRequest = async (message: Extract<JSONRPCMessage, { id: string | number; method: string }>, state: RelayState): Promise<void> => {
  state.pending.get(message.id)?.abort();
  const requestAbort = new AbortController();
  state.pending.set(message.id, requestAbort);
  const requestSignal = AbortSignal.any([state.signal, requestAbort.signal]);
  const status = { replied: false };
  const onReply = (reply: JSONRPCMessage): void => {
    if (requestSignal.aborted) return;
    if ((isJSONRPCResultResponse(reply) || isJSONRPCErrorResponse(reply)) && reply.id === message.id) {
      if (status.replied) return;
      status.replied = true;
      rememberVersion(state, [message.method, reply]);
    }
    state.stdout.write(serializeMessage(reply));
  };
  try {
    await postMcp(endpointOf(state), { message, signal: requestSignal, onMessage: onReply });
    if (!status.replied && !requestSignal.aborted) reportFailure(message, { error: new Error("Server closed the response without an answer."), stdout: state.stdout, stderr: state.stderr });
  } catch (error) {
    if (requestSignal.aborted) return;
    if (status.replied) state.stderr.write(`agentpages: ${messageOf(error)}\n`);
    else reportFailure(message, { error, stdout: state.stdout, stderr: state.stderr });
  } finally {
    if (state.pending.get(message.id) === requestAbort) state.pending.delete(message.id);
  }
};

const forwardMessage = (message: JSONRPCMessage, state: RelayState): Promise<void> => {
  if (cancelRequest(state.pending, message)) return Promise.resolve();
  if (isJSONRPCRequest(message)) return sendRequest(message, state);
  return postMcp(endpointOf(state), {
    message,
    signal: state.signal,
    onMessage: (reply) => {
      if (!state.signal.aborted) state.stdout.write(serializeMessage(reply));
    },
  }).catch((error: unknown) => {
    if (!state.signal.aborted) state.stderr.write(`agentpages: ${messageOf(error)}\n`);
  });
};

/** Relays every MCP message from `reader` to `POST /mcp` until stdin drains or `signal` aborts. */
export const relayStdio = ({ reader, stdout, stderr, origin, token, signal }: RelayOptions): Promise<void> => {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const state: RelayState = { origin, token, stdout, stderr, signal, pending: new Map() };
    const inFlight = new Set<Promise<void>>();
    let ended = false;
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const onMessage = (message: JSONRPCMessage): void => {
      const task = forwardMessage(message, state).finally(() => {
        inFlight.delete(task);
        if (ended && inFlight.size === 0) finish();
      });
      inFlight.add(task);
    };
    signal.addEventListener("abort", finish, { once: true });
    reader.start({
      onMessage,
      onEnd: () => {
        ended = true;
        if (inFlight.size === 0) finish();
      },
    });
  });
};
