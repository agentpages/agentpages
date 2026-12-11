import type { Cancel, Timers } from "@agentpages/protocol";
import type { DocSession } from "../session/types.js";

/** How long after a composed character the editor has read it. */
const READ_MS = 100;

const NOTHING: Cancel = () => {};

/** Keeps what others write waiting while the person composes a character, which a change of the page would break off. */
export const holdWhileComposing = (element: Element, { session, timers }: { session: DocSession; timers: Timers }): void => {
  let release: Cancel = NOTHING;
  element.addEventListener("compositionstart", () => {
    release();
    release = session.hold();
  });
  element.addEventListener("compositionend", () => {
    timers.after(READ_MS, release);
  });
};
