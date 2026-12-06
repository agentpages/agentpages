import { browserTimers, windowPort } from "@agentpages/protocol";
import type { ClientPorts } from "../connect/types.js";

/** Ports of a page in an iframe: posts to `window.parent`, accepts only messages whose source is it. */
export const browserPorts = (): ClientPorts => ({
  port: windowPort({
    post: (message) => {
      window.parent.postMessage(message, "*");
    },
    accepts: (event) => event.source === window.parent,
  }),
  timers: browserTimers,
  clock: { now: () => Date.now() },
  random: () => Math.random(),
  opId: () => crypto.randomUUID(),
  report: (error) => {
    reportError(error);
  },
});
