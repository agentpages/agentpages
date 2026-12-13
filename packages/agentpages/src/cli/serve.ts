import { type RenderProcess, whyNot } from "@agentpages/renderer";
import type { Clock } from "@agentpages/storage";
import { open } from "../app/open.js";
import { readAssets } from "./assets.js";
import { attend } from "./attend.js";
import { openData } from "./data.js";
import type { Flags } from "./flags.js";
import { logTo } from "./log.js";
import { partsWith } from "./parts.js";
import type { CliProcess } from "./process.js";

const clock: Clock = { now: () => Date.now() };

export interface ServeOptions extends Omit<Flags, "help"> {
  /** The folder of the browser code. */
  assets: URL;
  /** Starts the process of one picture of a page of an origin. */
  startBrowser: (origin: string) => RenderProcess;
}

/** Serves what the data directory keeps, until the process is told to stop. */
export const serve = async (process: CliProcess, { port, origin, data, maxWaitMs, assets, startBrowser }: ServeOptions): Promise<void> => {
  const logger = logTo(process.stdout);
  const browser = readAssets(assets);
  const { secrets, ...kept } = openData(data, clock);
  try {
    const problem = await whyNot(startBrowser(origin));
    if (problem !== undefined) logger.log({ at: new Date(clock.now()).toISOString(), source: "browser", cause: problem });
    const app = await open({ ...kept, origin, clock, logger, ...partsWith(secrets, maxWaitMs), ...browser, ...(problem === undefined && { startBrowser: () => startBrowser(origin) }) });
    await attend(app, { process, logger, port, origin, data, problem, token: secrets.token });
  } finally {
    kept.storage.close();
  }
};
