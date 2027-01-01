import { ensureServer, openOnce } from "./ensure.js";
import type { Flags } from "./flags.js";
import { type CliProcess, onStop } from "./process.js";
import { openStdioReader, relayStdio, type StdioReader } from "./relay.js";
import { type BackgroundServer, openSystemBrowser, spawnServer } from "./spawn.js";

export interface McpOptions extends Omit<Flags, "help" | "command"> {
  /** Path to the `agentpages` bin script spawned in the background when no server is running. */
  entry?: string;
  /** Starts the local server in the background when it is not running. */
  startServer?: (args: readonly string[]) => BackgroundServer;
  /** Opens the first-use sign-in URL in the browser. */
  openBrowser?: (url: string) => void | Promise<void>;
}

interface Session {
  options: McpOptions;
  reader: StdioReader;
  signal: AbortSignal;
}

const serveSession = async (process: CliProcess, { options, reader, signal }: Session): Promise<void> => {
  if (reader.isEnded() && !reader.hasBuffered()) return;
  const startServer = options.startServer ?? spawnServer(options.entry ?? String(process.argv[1]));
  const openBrowser = options.openBrowser ?? openSystemBrowser;
  const secrets = await ensureServer({ ...options, startServer, signal });
  if (secrets === undefined || signal.aborted) return;
  openOnce({ data: options.data, origin: options.origin, token: secrets.token, openBrowser, stderr: process.stderr });
  await relayStdio({ reader, stdout: process.stdout, stderr: process.stderr, origin: options.origin, token: secrets.token, signal });
};

/** Ensures the local server runs, opens the browser signed in on first use, and relays MCP over stdio. */
export const runMcp = async (process: CliProcess, options: McpOptions): Promise<void> => {
  if (process.stdin === undefined) throw new Error("Standard input is not available.");
  const abort = new AbortController();
  const unstop = onStop(process, () => {
    abort.abort();
  });
  const reader = openStdioReader(process.stdin, {
    stdout: process.stdout,
    stderr: process.stderr,
    onIdleEnd: () => {
      abort.abort();
    },
  });
  try {
    await serveSession(process, { options, reader, signal: abort.signal });
  } finally {
    reader.close();
    unstop();
  }
};
