import type { Clock } from "@agentpages/storage";
import { open } from "../app/open.js";
import { readAssets } from "./assets.js";
import { attend } from "./attend.js";
import { openData } from "./data.js";
import type { Flags } from "./flags.js";
import { logTo } from "./log.js";
import type { CliProcess } from "./process.js";
import { TYPES } from "./types.js";

const clock: Clock = { now: () => Date.now() };

export interface Serving extends Omit<Flags, "help"> {
  /** The folder of the browser code. */
  assets: URL;
}

/** Serves what the data directory keeps, until the process is told to stop. */
export const serve = async (process: CliProcess, { port, data, ...folders }: Serving): Promise<void> => {
  const { origin } = new URL(`http://localhost:${port}`);
  const logger = logTo(process.stdout);
  const assets = readAssets(folders.assets);
  const { secrets, storage } = openData(data, clock);
  try {
    const app = await open({ storage, origin, secrets, clock, logger, assets, types: TYPES });
    await attend(app, { process, logger, port, origin, data, token: secrets.token });
  } finally {
    storage.close();
  }
};
