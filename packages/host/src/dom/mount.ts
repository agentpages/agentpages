import { browserTimers, type Port, windowPort } from "@agentpages/protocol";
import { browserPlaces } from "./places.js";
import { serve } from "../serve/serve.js";
import type { Mounted, Serving, Sight } from "../types.js";

/** As much of an `HTMLIFrameElement` as `mount` uses. */
export interface Frame {
  /** The address of the page. Its origin is the only one heard and the only one posted to. */
  readonly src: string;
  readonly contentWindow: { postMessage(message: unknown, targetOrigin: string): void } | null;
}

/** Posts to what is in a frame, as long as it is of the origin of `frame.src`. */
export const postTo =
  (frame: Frame) =>
  (message: unknown): void => {
    frame.contentWindow?.postMessage(message, new URL(frame.src).origin);
  };

const framePort = (frame: Frame): Port => {
  const { origin } = new URL(frame.src);
  return windowPort({
    post: postTo(frame),
    accepts: (event) => event.source === frame.contentWindow && event.origin === origin,
  });
};

/** A window that is another tab's, minimized or covered by a locked screen is not visible. */
const windowSight: Sight = {
  isVisible: () => document.visibilityState === "visible",
  watch: (changed) => {
    document.addEventListener("visibilitychange", changed);
    return () => {
      document.removeEventListener("visibilitychange", changed);
    };
  },
};

/**
 * `serve` over an iframe in this window: accepts only messages whose source is `frame.contentWindow` and whose origin
 * is that of `frame.src`, and posts to that origin only (SEC-2).
 */
export const mount = ({ frame, ...serving }: Serving & { frame: Frame }): Mounted =>
  serve(serving, { port: framePort(frame), timers: browserTimers, now: () => performance.now(), sight: windowSight, places: browserPlaces, id: () => crypto.randomUUID(), random: () => Math.random() });
