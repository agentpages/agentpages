import { isJSONRPCRequest, type JSONRPCMessage, ReadBuffer, serializeMessage } from "@modelcontextprotocol/server";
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
  stderr: Output;
  onIdleEnd: () => void;
}

interface DrainState {
  buffer: ReadBuffer;
  stderr: Output;
  deliver: (message: JSONRPCMessage) => void;
}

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

/** Attaches stdin listeners immediately so messages arriving during server startup are queued rather than lost. */
export const openStdioReader = (stdin: CliInput, { stderr, onIdleEnd }: ReaderOptions): StdioReader => {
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
      stderr.write(`agentpages: ${messageOf(error)}\n`);
      return;
    }
    drainMessages({ buffer, stderr, deliver });
  };
  const onEnd = (): void => {
    if (ended) return;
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

const reportFailure = (message: JSONRPCMessage, { error, stdout, stderr }: { error: unknown; stdout: Output; stderr: Output }): void => {
  const detail = messageOf(error);
  stderr.write(`agentpages: ${detail}\n`);
  if (isJSONRPCRequest(message)) {
    stdout.write(serializeMessage({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: detail } }));
  }
};

/** Relays every MCP message from `reader` to `POST /mcp` until stdin drains or `signal` aborts. */
export const relayStdio = ({ reader, stdout, stderr, origin, token, signal }: RelayOptions): Promise<void> => {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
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
      const task = postMcp({ origin, token }, { message, signal, onMessage: (reply) => { stdout.write(serializeMessage(reply)); } })
        .catch((error: unknown) => {
          if (!signal.aborted) reportFailure(message, { error, stdout, stderr });
        })
        .finally(() => {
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
