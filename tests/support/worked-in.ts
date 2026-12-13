import { onTestFinished, vi } from "vitest";

/** What the browser draws next. */
const frames: FrameRequestCallback[] = [];

/** Draws the next picture. */
export const drawFrame = (): void => {
  for (const draw of frames.splice(0)) draw(0);
};

/** Scrolls up and down. What is no number is 0, as in a browser. */
function scrollBy(this: HTMLElement, ...[, top]: unknown[]): void {
  this.scrollTop += Number.isFinite(top) ? Number(top) : 0;
}

/** What jsdom lacks of a window that a person works in. */
export const asWorkedIn = (): void => {
  frames.length = 0;
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => frames.push(draw));
  vi.stubGlobal("cancelAnimationFrame", (frame: number) => {
    frames.splice(frame - 1, 1, () => {});
  });
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.scrollBy = scrollBy;
  ShadowRoot.prototype.elementFromPoint = () => null;
  onTestFinished(() => { vi.unstubAllGlobals(); });
};
