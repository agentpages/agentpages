import { onTestFinished, vi } from "vitest";

/** What the browser draws next. */
const frames: FrameRequestCallback[] = [];

/** Lets what is drawn later, or asked of a host, come. */
export const settled = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });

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

export interface ClipboardUse {
  type: "copy" | "cut" | "paste";
  clipboard: Map<string, string>;
}

/** Uses the clipboard on an element as a browser does for its keys. Returns whether the view took it. */
export const clipOn = (element: Element, { type, clipboard }: ClipboardUse): boolean => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const clipboardData = { setData: (format: string, text: string) => { clipboard.set(format, text); }, getData: (format: string) => clipboard.get(format) ?? "" };
  return !element.dispatchEvent(Object.assign(event, { clipboardData }));
};
