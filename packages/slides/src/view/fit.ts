import type { SlideView } from "../draw/slide-view.js";

/** Keeps slides as large as the boxes that they are in let them be. */
export interface Fitting {
  add: (box: HTMLElement, view: SlideView) => void;
  /** Fits the slide of a box now, as when the size of the slides of the deck changed. */
  fit: (box: HTMLElement) => void;
  drop: (box: HTMLElement) => void;
  close: () => void;
}

export const createFitting = (): Fitting => {
  const views = new Map<Element, SlideView>();
  const fit = (box: Element): void => {
    views.get(box)?.fit({ width: box.clientWidth, height: box.clientHeight });
  };
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) fit(target);
  });
  return {
    add: (box, view) => {
      views.set(box, view);
      observer.observe(box);
    },
    fit,
    drop: (box) => {
      views.delete(box);
      observer.unobserve(box);
    },
    close: () => {
      observer.disconnect();
    },
  };
};
