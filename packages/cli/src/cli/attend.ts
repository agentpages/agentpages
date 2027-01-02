import type { App } from "../app/options.js";
import { listen } from "./listen.js";
import type { CliLogger } from "./log.js";
import { type CliProcess, stopped } from "./process.js";
import { sweeping } from "./sweep.js";
import { type Started, welcome } from "./welcome.js";

export interface Attending extends Started {
  process: CliProcess;
  logger: CliLogger;
  port: number;
}

/** Listens, says so and sweeps, until the process is told to stop. */
export const attend = (app: App, { process, logger, port, ...started }: Attending): Promise<void> =>
  listen({ app, origin: started.origin }, {
    port,
    meanwhile: async () => {
      const stopSweeping = sweeping(app, logger);
      const stop = stopped(process);
      process.stderr.write(welcome(started));
      await stop;
      await app.close();
      await stopSweeping();
    },
  });
