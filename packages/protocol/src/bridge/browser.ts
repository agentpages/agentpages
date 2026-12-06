import type { Port, Timers } from "./ports.js";

/** What differs between the two ends of a bridge between windows. */
export interface WindowPort {
  post: Port["post"];
  /** Whether a message this window heard came from the other end. */
  accepts: (event: MessageEvent<unknown>) => boolean;
}

/** A port that listens on this window. */
export const windowPort = ({ post, accepts }: WindowPort): Port => ({
  post,
  listen: (receive) => {
    const hear = (event: MessageEvent<unknown>): void => {
      if (accepts(event)) receive(event.data);
    };
    window.addEventListener("message", hear);
    return () => {
      window.removeEventListener("message", hear);
    };
  },
});

/** The timers of the browser. */
export const browserTimers: Timers = {
  after: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => {
      clearTimeout(timer);
    };
  },
};
