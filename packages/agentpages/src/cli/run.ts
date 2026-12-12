import { messageOf } from "./attempt.js";
import { flagsOf, helpOn } from "./flags.js";
import { checkNode } from "./node.js";
import type { CliProcess } from "./process.js";
import { type ServeOptions, serve } from "./serve.js";

export type Browser = Pick<ServeOptions, "assets" | "startBrowser">;

/**
 * The command `agentpages`, with the folder its browser code was built into and the way to start a browser. It serves until it gets a signal, and
 * resolves with its exit code.
 */
export const run = async (process: CliProcess, browser: Browser): Promise<number> => {
  try {
    checkNode(process.versions.node);
    const { help, ...flags } = flagsOf(process.argv.slice(2));
    if (help) process.stdout.write(helpOn(flags));
    else await serve(process, { ...flags, ...browser });
    return 0;
  } catch (error) {
    process.stderr.write(`agentpages: ${messageOf(error)}\n`);
    return 1;
  }
};
