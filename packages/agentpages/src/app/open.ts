import { browserTimers } from "@agentpages/protocol";
import { ajvSchemaCompiler, createStore } from "@agentpages/server";
import { derived, strong } from "../auth/secrets.js";
import { exactOrigin } from "../frame/origin.js";
import { picturesIn } from "../render/pictures.js";
import { seed } from "../types/seed.js";
import { IDS } from "./ids.js";
import type { App, Options } from "./options.js";
import { serving } from "./serve.js";
import { sitesOf } from "./sites.js";

const SWEEP_LIMIT = 1000;

/**
 * A Store, its MCP server and its host, as one HTTP handler. It rejects when an option is not valid or a type cannot
 * be published.
 */
export const open = async (options: Options): Promise<App> => {
  const { storage, wake, presences, origin, clock, logger, limiter, capability, holds, types } = options;
  const key = strong("key", options.key);
  const baseUrl = `${exactOrigin(origin)}/p/`;
  const pictures = picturesIn(options);
  const store = createStore(
    { storage, wake, presences, clock, timers: browserTimers, logger, ids: IDS, limiter, compiler: ajvSchemaCompiler, ...pictures },
    { capability, holds, baseUrl, actorKey: derived(key, "actor").toString("base64url") },
  );
  const siteOf = sitesOf(options, store);
  await Promise.all(types.map((type) => seed(store, type)));
  return {
    fetch: serving({ clock, logger, siteOf }),
    sweep: () => store.sweep(SWEEP_LIMIT),
    close: async () => {
      store.release();
      await pictures?.renderer.close();
    },
  };
};
