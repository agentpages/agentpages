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
  const listeners: [EventTarget, string, (event: Event) => void][] = [
    [document, "visibilitychange", flushHidden],
    [window, "pagehide", flush],
    [window, "beforeunload", warn],
  ];
  listeners.forEach(([target, name, listen]) => {
    target.addEventListener(name, listen, { signal });
  });
  return () => {
    listening.abort();
  };
};
