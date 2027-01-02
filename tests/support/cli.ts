import type { Client } from "@modelcontextprotocol/client";
import { type CliProcess, run } from "@agentpages/cli";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { onTestFinished, vi } from "vitest";
import { agentAt } from "./agent.ts";
import { ASSETS, startedProcess } from "./app.ts";
import { freePort } from "./sockets.ts";

type Signal = (name: "SIGINT" | "SIGTERM") => void;

interface Running {
  /** Everything it wrote for a person. */
  said: () => string;
  /** Everything it wrote to its standard output. */
  output: () => string;
  signal: Signal;
  /** The origin of each browser it started. */
  browsers: string[];
  /** Resolves with its exit code. */
  exit: Promise<number>;
}

interface Starting {
  /** The folder of the browser code. */
  folder: string;
  args: string[];
  /** The version of Node. */
  node?: string;
  /** Why no browser runs on the computer. */
  complaint?: string | undefined;
  /** Called each time it says something, with the way to signal it. */
  onSaid?: (signal: Signal) => void;
}

/** Runs the command and resolves once it said something or ended. */
const running = ({ folder, args, node = "22.16.0", complaint, onSaid = () => {} }: Starting): Promise<Running> => {
  const [out, said, browsers]: [string[], string[], string[]] = [[], [], []];
  const startBrowser = (origin: string): ReturnType<typeof startedProcess> => {
    browsers.push(origin);
    return startedProcess(complaint);
  };
  const stops = new Map<string, () => void>();
  const signal: Signal = (name) => stops.get(name)?.();
  return new Promise((resolve) => {
    const write = (text: string): void => {
      said.push(text);
      onSaid(signal);
      resolve(command);
    };
    const exit = Promise.resolve().then(() => run(ran, { assets: pathToFileURL(`${folder}/`), startBrowser }));
    const command: Running = { said: () => said.join(""), output: () => out.join(""), signal, browsers, exit };
    const ran: CliProcess = {
      versions: { node },
      argv: ["node", "agentpages", ...args],
      stdout: { write: (text) => out.push(text) },
      stderr: { write },
      once: (name, stop) => stops.set(name, stop),
    };
    void exit.finally(() => {
      resolve(command);
    });
  });
};

export interface Ended {
  code: number;
  said: string;
  output: string;
}

/** What the command says and exits with when it does not serve. */
export const ended = async (starting: Starting): Promise<Ended> => {
  const { exit, said, output } = await running(starting);
  return { code: await exit, said: said(), output: output() };
};

/** The command while it serves. */
export interface Command extends Running {
  port: number;
  /** The data directory. */
  data: string;
  /** The path of the database. */
  database: string;
  /** Everything it logged since it listens, oldest first. */
  logged: () => unknown[];
}

/** Where the command runs in one test, always on one port. */
export interface Place {
  /** A folder of the test, which holds the browser code. */
  folder: string;
  start: (onSaid?: Starting["onSaid"], more?: string[]) => Promise<Command>;
}

/** The view of a document. */
export const DOC_VIEW = "<!doctype html><title>Document</title>";

export const WHITEBOARD_VIEW = "<!doctype html><title>Whiteboard</title>";

export const SLIDES_VIEW = "<!doctype html><title>Slides</title>";

/** A folder of browser code, until the test is finished. */
export const newFolder = (): string => {
  const folder = mkdtempSync(join(tmpdir(), "agentpages-cli-"));
  writeFileSync(join(folder, "shell.js"), ASSETS.shellJs);
  writeFileSync(join(folder, "shell.css"), ASSETS.shellCss);
  writeFileSync(join(folder, "signin.js"), ASSETS.signinJs);
  writeFileSync(join(folder, "render.js"), ASSETS.renderJs);
  writeFileSync(join(folder, "doc.html"), DOC_VIEW);
  writeFileSync(join(folder, "slides.html"), SLIDES_VIEW);
  writeFileSync(join(folder, "whiteboard.html"), WHITEBOARD_VIEW);
  onTestFinished(() => {
    rmSync(folder, { recursive: true });
  });
  return folder;
};

export const stopped = ({ signal, exit }: Running): Promise<number> => {
  signal("SIGTERM");
  return exit;
};

/** A place for the command, on a computer with or without a browser. The command is stopped when the test is finished. */
export const newPlace = async (complaint?: string): Promise<Place> => {
  const folder = newFolder();
  const port = await freePort();
  const data = join(folder, "data");
  return {
    folder,
    start: async (onSaid = () => {}, more = []) => {
      const command = await running({ folder, args: ["--port", String(port), "--data", data, ...more], onSaid, complaint });
      onTestFinished(async () => {
        vi.useRealTimers();
        await stopped(command);
      });
      const starting = command.output().split("\n").length - 1;
      const logged = (): unknown[] => command.output().split("\n").slice(starting, -1).map((line): unknown => JSON.parse(line));
      return { ...command, port, data, logged, database: join(data, "pages.sqlite") };
    },
  };
};

/** The token the command tells a person. */
export const tokenOf = ({ said }: Command): string => String(said().split("/signin#")[1]).trim();

/** The SDK's own client, as the agent of whoever runs the command. */
export const clientOf = (command: Command): Promise<Client> => agentAt({ origin: `http://localhost:${command.port}`, token: tokenOf(command) });
