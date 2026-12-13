import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { exactOrigin } from "../frame/origin.js";
import { attempt } from "./attempt.js";

export interface Flags {
  help: boolean;
  port: number;
  /** Where browsers and agents reach the server. */
  origin: string;
  /** The absolute path of the data directory. */
  data: string;
}

const OPTIONS = {
  help: { type: "boolean", default: false },
  port: { type: "string", default: "4747" },
  origin: { type: "string" },
  data: { type: "string", default: join(homedir(), ".agentpages") },
} as const;

const portOf = (text: string): number => {
  const port = Number(text);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new RangeError(`--port is a number from 1 to 65535, not '${text}'.`);
  return port;
};

/** Without a proxy in front, the server is this computer's own, at its port. */
const originOf = (text: string | undefined, port: number): string =>
  text === undefined ? new URL(`http://localhost:${port}`).origin : attempt("--origin cannot be used", () => exactOrigin(text));

/** The flags of the command line. It throws when they are not valid. */
export const flagsOf = (args: string[]): Flags => {
  const { values } = attempt("Run agentpages --help", () => parseArgs({ args, options: OPTIONS }));
  const port = portOf(values.port);
  return { help: values.help, port, origin: originOf(values.origin, port), data: resolve(values.data) };
};

/** How to use the command, and what its flags are now. */
export const helpOn = ({ port, origin, data }: Omit<Flags, "help">): string => `Serves the pages that agents publish, on this computer.

Usage: agentpages [--port <number>] [--origin <url>] [--data <directory>]

  --port    The port to listen on: ${port}
  --origin  Where browsers and agents reach it, when a proxy with TLS is in front: ${origin}
  --data    The directory of the pages and the secrets: ${data}
  --help    Show this
`;
