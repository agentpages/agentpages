import type { Cancel, Timers } from "@agentpages/protocol";

/** How long a pointer rests in a show before it hides, and the buttons with it. */
const REST_MS = 2000;

/** Sets `data-idle` on an element while the pointer over it rests. */
export const watchPointer = (element: HTMLElement, timers: Timers): Cancel => {
  let stop: Cancel = () => {};
  const moved = (): void => {
    stop();
    delete element.dataset.idle;
    stop = timers.after(REST_MS, () => {
      element.dataset.idle = "true";
    });
  };
  element.addEventListener("pointermove", moved);
  moved();
  return () => {
    stop();
    element.removeEventListener("pointermove", moved);
  };
};
