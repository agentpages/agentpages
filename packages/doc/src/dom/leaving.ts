import type { Cancel } from "@agentpages/protocol";
import type { DocSession } from "../session/types.js";

/**
 * Saves at once when the person leaves the page. It starts at `beforeunload`, since what a frame posts later finds its
 * host gone. A sandboxed frame cannot have the browser ask them to stay.
 */
export const watchLeaving = (session: DocSession): Cancel => {
  const listening = new AbortController();
  const { signal } = listening;
  const flush = (): void => {
    session.flush();
  };
  const flushHidden = (): void => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", flushHidden, { signal });
  window.addEventListener("beforeunload", flush, { signal });
  return () => {
    listening.abort();
  };
};
