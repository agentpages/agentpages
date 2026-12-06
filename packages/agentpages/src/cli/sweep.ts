import { causeOf } from "../app/log.js";
import type { App } from "../app/options.js";
import type { CliLogger } from "./log.js";

const PAUSE_MS = 60_000;

/** One sweep. One that failed is logged and cleared nothing. */
const pass = async (app: App, logger: CliLogger): Promise<number> => {
  try {
    return await app.sweep();
  } catch (error) {
    logger.log({ at: new Date().toISOString(), source: "sweep", cause: causeOf(error) });
    return 0;
  }
};

/** Sweeps until it is stopped: again at once while there is something to clear, and else a minute later. */
export const sweeping = (app: App, logger: CliLogger): (() => Promise<void>) => {
  const state: { running: boolean; timer?: NodeJS.Timeout; last?: Promise<void> } = { running: true };
  const sweep = async (): Promise<void> => {
    const cleared = await pass(app, logger);
    if (state.running) state.timer = setTimeout(next, cleared === 0 ? PAUSE_MS : 0);
  };
  const next = (): void => {
    state.last = sweep();
  };
  next();
  return async () => {
    state.running = false;
    clearTimeout(state.timer);
    await state.last;
  };
};
