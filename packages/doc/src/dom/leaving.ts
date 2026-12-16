import type { DocSession } from "../session/types.js";

/**
 * Saves at once when the person leaves the page. It starts at `beforeunload`, since what a frame posts later finds its
 * host gone. A sandboxed frame cannot have the browser ask them to stay.
 */
export const watchLeaving = (session: Pick<DocSession, "flush">): void => {
  const flush = (): void => {
    session.flush();
  };
  const flushHidden = (): void => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", flushHidden);
  window.addEventListener("beforeunload", flush);
};
