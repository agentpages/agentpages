import { Client, type Transport } from "@modelcontextprotocol/client";
import { ReadBuffer, serializeMessage } from "@modelcontextprotocol/server";
import { type BackgroundServer, type Browser, type CliProcess, run } from "@agentpages/cli";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import { onTestFinished } from "vitest";
import { type Revision, startedProcess } from "./app.ts";
import { newFolder } from "./cli.ts";
import { freePort } from "./sockets.ts";

export interface McpRun {
  stdin: PassThrough;
  stdoutLines: string[];
  stderrText: () => string;
  signal: (name: "SIGINT" | "SIGTERM") => void;
  exit: Promise<number>;
}

export interface McpRunOptions extends Partial<Pick<Browser, "entry" | "startServer" | "openBrowser">> {
  folder: string;
  args: string[];
  initialInput?: string;
  endImmediately?: boolean;
}

const createSignalHub = (): { once: CliProcess["once"]; off: NonNullable<CliProcess["off"]>; signal: McpRun["signal"] } => {
  const stops = new Map<string, Set<() => void>>();
  return {
    once: (name, stop) => {
      const listeners = stops.get(name) ?? new Set<() => void>();
      listeners.add(stop);
      stops.set(name, listeners);
    },
    off: (name, stop) => {
      stops.get(name)?.delete(stop);
    },
    signal: (name) => {
      for (const stop of stops.get(name) ?? []) stop();
    },
  };
};

const launchProcess = (options: McpRunOptions, onOutput: (text: string) => void): { stdin: PassThrough; mcp: McpRun } => {
  const stdin = new PassThrough();
  const stdoutLines: string[] = [];
  const stderr: string[] = [];
  const hub = createSignalHub();
  if (options.initialInput !== undefined) stdin.write(options.initialInput);
  if (options.endImmediately === true) stdin.end();
  const ran: CliProcess = {
    versions: { node: "22.16.0" },
    argv: ["node", "agentpages", "mcp", ...options.args],
    stdin,
    stdout: {
      write: (text) => {
        stdoutLines.push(text);
        onOutput(text);
      },
    },
    stderr: {
      write: (text) => {
        stderr.push(text);
      },
    },
    once: hub.once,
    off: hub.off,
  };
  const exit = run(ran, {
    assets: pathToFileURL(`${options.folder}/`),
    startBrowser: () => startedProcess(),
    ...(options.entry === undefined ? {} : { entry: options.entry }),
    ...(options.startServer === undefined ? {} : { startServer: options.startServer }),
    ...(options.openBrowser === undefined ? {} : { openBrowser: options.openBrowser }),
  });
  return { stdin, mcp: { stdin, stdoutLines, stderrText: () => stderr.join(""), signal: hub.signal, exit } };
};

export const startMcpRun = (options: McpRunOptions): McpRun => launchProcess(options, () => {}).mcp;

const streamTransport = (stdin: PassThrough): { transport: Transport; pushOutput: (text: string) => void } => {
  const buffer = new ReadBuffer();
  const transport: Transport = {
    start: () => Promise.resolve(),
    send: (message) => {
      stdin.write(serializeMessage(message));
      return Promise.resolve();
    },
    close: () => {
      stdin.end();
      return Promise.resolve();
    },
  };
  const pushOutput = (text: string): void => {
    buffer.append(Buffer.from(text));
    let message = buffer.readMessage();
    while (message !== null) {
      transport.onmessage?.(message);
      message = buffer.readMessage();
    }
  };
  return { transport, pushOutput };
};

export const connectOverStdio = async (options: McpRunOptions, revision: Revision = "2026-07-28"): Promise<{ client: Client; mcp: McpRun }> => {
  const holder: { push: (text: string) => void } = { push: () => {} };
  const { stdin, mcp } = launchProcess(options, (text) => {
    holder.push(text);
  });
  const { transport, pushOutput } = streamTransport(stdin);
  holder.push = pushOutput;
  const client = new Client({ name: "stdio-agent", version: "1.0.0" }, revision === "2026-07-28" ? { versionNegotiation: { mode: "auto" } } : {});
  await client.connect(transport);
  onTestFinished(async () => {
    stdin.end();
    await mcp.exit;
  });
  return { client, mcp };
};

export interface FakeServerHooks {
  calls: (readonly string[])[];
  detached: () => number;
  startServer: (args: readonly string[]) => BackgroundServer;
  stopAll: () => Promise<void>;
}

const fakeBackgroundServer = (folder: string): FakeServerHooks => {
  const calls: (readonly string[])[] = [];
  const stoppers: (() => Promise<void>)[] = [];
  let detached = 0;
  const startServer = (args: readonly string[]): BackgroundServer => {
    calls.push(args);
    const hub = createSignalHub();
    const ran: CliProcess = {
      versions: { node: "22.16.0" },
      argv: ["node", "agentpages", ...args],
      stdout: { write: () => {} },
      stderr: { write: () => {} },
      once: hub.once,
      off: hub.off,
    };
    const exited = run(ran, { assets: pathToFileURL(`${folder}/`), startBrowser: () => startedProcess() });
    const stop = async (): Promise<void> => {
      hub.signal("SIGTERM");
      await exited;
    };
    stoppers.push(stop);
    onTestFinished(stop);
    return {
      exited,
      detach: () => {
        detached += 1;
      },
    };
  };
  const stopAll = async (): Promise<void> => {
    await Promise.all(stoppers.splice(0).map((stop) => stop()));
  };
  return { calls, detached: () => detached, startServer, stopAll };
};

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export const parsedLines = (lines: string[]): Record<string, unknown>[] =>
  lines
    .join("")
    .split("\n")
    .filter((line) => line !== "")
    .map((line): Record<string, unknown> => {
      const value: unknown = JSON.parse(line);
      if (!isRecord(value)) throw new Error(`Expected JSON object line, got ${line}`);
      return value;
    });

export const mcpArgs = (port: number, data: string): string[] => ["--port", String(port), "--data", data];

export const newMcpSetup = async (name: string): Promise<{ folder: string; port: number; data: string; server: FakeServerHooks }> => {
  const folder = newFolder();
  const port = await freePort();
  return { folder, port, data: join(folder, name), server: fakeBackgroundServer(folder) };
};

export const mcpOutcome = async (mcp: McpRun): Promise<{ code: number; stdout: string[]; stderr: string }> => ({
  code: await mcp.exit,
  stdout: mcp.stdoutLines,
  stderr: mcp.stderrText(),
});

export const jsonLine = (message: Record<string, unknown>): string => `${JSON.stringify(message)}\n`;
