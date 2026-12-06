import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { attempt } from "./attempt.js";

export interface Flags {
  help: boolean;
  port: number;
  /** The absolute path of the data directory. */
  data: string;
}

const OPTIONS = {
  help: { type: "boolean", default: false },
  port: { type: "string", default: "4747" },
  data: { type: "string", default: join(homedir(), ".agentpages") },
} as const;

const portOf = (text: string): number => {
  const port = Number(text);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new RangeError(`--port is a number from 1 to 65535, not '${text}'.`);
  return port;
};

/** The flags of the command line. It throws when they are not valid. */
export const flagsOf = (args: string[]): Flags => {
  const { values } = attempt("Run agentpages --help", () => parseArgs({ args, options: OPTIONS }));
  return { help: values.help, port: portOf(values.port), data: resolve(values.data) };
};

/** How to use the command, and what its flags are now. */
export const helpOn = ({ port, data }: Omit<Flags, "help">): string => `Serves the pages that agents publish, on this computer.

Usage: agentpages [--port <number>] [--data <directory>]

  --port  The port to listen on: ${port}
  --data  The directory of the pages and the secrets: ${data}
  --help  Show this
`;
