import type { Cancel } from "@agentpages/protocol";
import type { DocSession } from "../session/types.js";

/** Saves at once when the person leaves the page, and has the browser warn them of what is unsaved. */
export const watchLeaving = (session: DocSession): Cancel => {
  const listening = new AbortController();
  const { signal } = listening;
  let saved: boolean;
  session.watch((_editor, status) => {
    saved = status.saved;
  });
  const flush = (): void => {
    session.flush();
  };
  const flushHidden = (): void => {
    if (document.visibilityState === "hidden") flush();
  };
  const warn = (event: Event): void => {
    if (!saved) event.preventDefault();
  };
  document.addEventListener("visibilitychange", flushHidden, { signal });
  window.addEventListener("pagehide", flush, { signal });
  window.addEventListener("beforeunload", warn, { signal });
  return () => {
    listening.abort();
  };
};
