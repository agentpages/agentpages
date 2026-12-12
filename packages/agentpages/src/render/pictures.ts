import { type ClosableRenderer, createRenderer } from "@agentpages/renderer";
import type { RenderJob } from "@agentpages/server";
import { RENDER_LIMITS } from "../app/capability.js";
import type { Options } from "../app/options.js";
import { RENDER_PATH } from "./page.js";
import { passesUnder } from "./pass.js";

/** The renderer of a server that has a browser. */
export const picturesIn = ({ origin, secrets, clock, startBrowser }: Options): { renderer: ClosableRenderer } | undefined => {
  const passes = passesUnder({ secret: secrets.key, now: () => clock.now() });
  const address = (job: RenderJob): string => `${origin}${RENDER_PATH}${passes.passFor(job)}`;
  return startBrowser && { renderer: createRenderer({ limits: RENDER_LIMITS, start: startBrowser, address }) };
};
