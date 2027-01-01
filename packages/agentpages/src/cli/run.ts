import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { attempt, messageOf } from "./attempt.js";
import { type Flags, flagsOf, helpOn } from "./flags.js";
import { type McpOptions, runMcp } from "./mcp.js";
import { checkNode } from "./node.js";
import type { CliProcess } from "./process.js";
import { secretsAt } from "./secrets.js";
import { type ServeOptions, serve } from "./serve.js";

export type Browser = Pick<ServeOptions, "assets" | "startBrowser"> & Pick<McpOptions, "entry" | "startServer" | "openBrowser">;

const printSignIn = (process: CliProcess, { origin, data }: Omit<Flags, "help">): void => {
  const secrets = attempt(`The data directory ${data} cannot be used`, () => {
    mkdirSync(data, { recursive: true, mode: 0o700 });
    return secretsAt(join(data, "secrets.json"));
  });
  process.stdout.write(`${origin}/signin#${secrets.token}\n`);
};

/**
 * The command `agentpages`, with the folder its browser code was built into and the way to start a browser. It serves until it gets a signal,
 * relays MCP over stdio with `mcp`, or prints the browser sign-in link with `signin`, and resolves with its exit code.
 */
export const run = async (process: CliProcess, browser: Browser): Promise<number> => {
  try {
    checkNode(process.versions.node);
    const { help, ...flags } = flagsOf(process.argv.slice(2));
    if (help) process.stdout.write(helpOn(flags));
    else if (flags.command === "signin") printSignIn(process, flags);
    else if (flags.command === "mcp") await runMcp(process, { ...flags, ...browser });
    else await serve(process, { ...flags, ...browser });
    return 0;
  } catch (error) {
    process.stderr.write(`agentpages: ${messageOf(error)}\n`);
    return 1;
  }
};
