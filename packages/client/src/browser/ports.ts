import type { ClientPorts } from "../connect/types.js";

/** Ports of a page in an iframe: posts to `window.parent`, accepts only messages whose source is it. */
export const browserPorts = (): ClientPorts => ({
  port: {
    post: (message) => {
      window.parent.postMessage(message, "*");
    },
    listen: (receive) => {
      const hear = (event: MessageEvent): void => {
        if (event.source === window.parent) receive(event.data);
      };
      window.addEventListener("message", hear);
      return () => {
        window.removeEventListener("message", hear);
      };
    },
  },
  timers: {
    after: (ms, run) => {
      const timer = setTimeout(run, ms);
      return () => {
        clearTimeout(timer);
      };
    },
  },
  clock: { now: () => Date.now() },
  random: () => Math.random(),
  opId: () => crypto.randomUUID(),
  report: (error) => {
    reportError(error);
  },
});
