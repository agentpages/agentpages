import { messageOf } from "./attempt.js";
import { flagsOf, helpOn } from "./flags.js";
import { checkNode } from "./node.js";
import type { CliProcess } from "./process.js";
import { serve } from "./serve.js";

/**
 * The command `agentpages`, with the folder its browser code was built into. It serves until it gets a signal, and
 * resolves with its exit code.
 */
export const run = async (process: CliProcess, assets: URL): Promise<number> => {
  try {
    checkNode(process.versions.node);
    const { help, ...flags } = flagsOf(process.argv.slice(2));
    if (help) process.stdout.write(helpOn(flags));
    else await serve(process, { ...flags, assets });
    return 0;
  } catch (error) {
    process.stderr.write(`agentpages: ${messageOf(error)}\n`);
    return 1;
  }
};
