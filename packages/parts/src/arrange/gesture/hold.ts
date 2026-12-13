import type { Cancel, Timers } from "@agentpages/protocol";

/** How long a finger rests on something before it holds that, in ms. */
const REST_MS = 300;

/** How far a finger may go meanwhile, in px. */
const STILL = 8;

interface Hold {
  on: HTMLElement;
  pressed: PointerEvent;
  timers: Timers;
  /** Called once the finger has hold of what it is on. */
  held: () => void;
  /** Called when the finger is taken away before that. */
  tapped: () => void;
}

/** Waits whether a finger takes hold of something, taps it, or scrolls what it is in. */
export const awaitHold = ({ on, pressed, timers, held, tapped }: Hold): void => {
  const ends = new AbortController();
  const { signal } = ends;
  const stopWaiting: Cancel = timers.after(REST_MS, () => {
    ends.abort();
    held();
  });
  const stop = (): void => {
    ends.abort();
    stopWaiting();
  };
  on.addEventListener("pointercancel", stop, { signal });
  on.addEventListener("pointermove", ({ clientX, clientY }) => {
    if (Math.hypot(clientX - pressed.clientX, clientY - pressed.clientY) > STILL) stop();
  }, { signal });
  on.addEventListener("pointerup", () => {
    stop();
    tapped();
  }, { signal });
};
