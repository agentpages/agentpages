import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { exactOrigin } from "../frame/origin.js";
import { attempt } from "./attempt.js";

export interface Flags {
  command: "serve" | "mcp" | "signin";
  help: boolean;
  port: number;
  /** Where browsers and agents reach the server. */
  origin: string;
  /** The absolute path of the data directory. */
  data: string;
  /** How long the server holds a request at most, in milliseconds. */
  maxWaitMs: number;
}

const SHARED_OPTIONS = {
  help: { type: "boolean", default: false },
  port: { type: "string", default: "4747" },
  data: { type: "string", default: join(homedir(), ".agentpages") },
  "max-wait": { type: "string", default: "25" },
} as const;

const SERVE_OPTIONS = {
  ...SHARED_OPTIONS,
  origin: { type: "string" },
} as const;

const portOf = (text: string): number => {
  const port = Number(text);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new RangeError(`--port is a number from 1 to 65535, not '${text}'.`);
  return port;
};

/** A request the server holds is answered before its sender gives it up, after 30 seconds. */
const maxWaitMsOf = (text: string): number => {
  const seconds = Number(text);
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 29) throw new RangeError(`--max-wait is a number of seconds from 0 to 29, not '${text}'.`);
  return seconds * 1000;
};

/** Without a proxy in front, the server is this computer's own, at its port. */
const originOf = (text: string | undefined, port: number): string =>
  text === undefined ? new URL(`http://localhost:${port}`).origin : attempt("--origin cannot be used", () => exactOrigin(text));

const sharedFlagsOf = (args: string[], command: "mcp" | "signin"): Flags => {
  const { values } = attempt(`Run agentpages ${command} --help`, () => parseArgs({ args, options: SHARED_OPTIONS }));
  const port = portOf(values.port);
  return { command, help: values.help, port, origin: originOf(undefined, port), data: resolve(values.data), maxWaitMs: maxWaitMsOf(values["max-wait"]) };
};

const serveFlagsOf = (args: string[]): Flags => {
  const { values } = attempt("Run agentpages --help", () => parseArgs({ args, options: SERVE_OPTIONS }));
  const port = portOf(values.port);
  return { command: "serve", help: values.help, port, origin: originOf(values.origin, port), data: resolve(values.data), maxWaitMs: maxWaitMsOf(values["max-wait"]) };
};

/** The flags of the command line. It throws when they are not valid. */
export const flagsOf = (args: string[]): Flags => {
  if (args[0] === "mcp") return sharedFlagsOf(args.slice(1), "mcp");
  if (args[0] === "signin") return sharedFlagsOf(args.slice(1), "signin");
  return serveFlagsOf(args);
};

const mcpHelpOn = ({ port, data, maxWaitMs }: Omit<Flags, "help">): string => `Connects an MCP client over stdio to the local agentpages server.

Usage: agentpages mcp [--port <number>] [--data <directory>] [--max-wait <seconds>]

  --port      The port of the local server: ${port}
  --data      The directory of the pages and the secrets: ${data}
  --max-wait  How long the server holds a waiting page request, in seconds: ${maxWaitMs / 1000}
  --help      Show this
`;

const signinHelpOn = ({ port, data }: Omit<Flags, "help">): string => `Prints the browser sign-in link for the local agentpages server.

Usage: agentpages signin [--port <number>] [--data <directory>]

  --port      The port of the local server: ${port}
  --data      The directory of the pages and the secrets: ${data}
  --help      Show this
`;

const serveHelpOn = ({ port, origin, data, maxWaitMs }: Omit<Flags, "help">): string => `Serves the pages that agents publish, on this computer.

Usage: agentpages [--port <number>] [--origin <url>] [--data <directory>] [--max-wait <seconds>]
       agentpages mcp [--port <number>] [--data <directory>] [--max-wait <seconds>]
       agentpages signin [--port <number>] [--data <directory>]

  --port      The port to listen on: ${port}
  --origin    Where browsers and agents reach it, when a proxy with TLS is in front: ${origin}
  --data      The directory of the pages and the secrets: ${data}
  --max-wait  How long it holds a request of a page that waits for a change, for a proxy that cuts off sooner: ${maxWaitMs / 1000}
  --help      Show this
`;

/** How to use the command, and what its flags are now. */
export const helpOn = (flags: Omit<Flags, "help">): string => {
  if (flags.command === "mcp") return mcpHelpOn(flags);
  if (flags.command === "signin") return signinHelpOn(flags);
  return serveHelpOn(flags);
};
