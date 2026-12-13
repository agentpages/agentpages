import type { Cancel } from "@agentpages/protocol";
import { type SlideSource, SlideView } from "../draw/slide-view.js";

/** A slide in a box, as large as the box lets it be. */
export interface BoxedSlide {
  view: SlideView;
  draw: (source: SlideSource) => void;
  /** Stops following the size of the box. */
  stop: Cancel;
}

/** Puts a slide into a box. */
export const slideIn = (box: HTMLElement): BoxedSlide => {
  const view = new SlideView();
  box.append(view.element);
  const fit = (): void => {
    view.fit({ width: box.clientWidth, height: box.clientHeight });
  };
  const observer = new ResizeObserver(fit);
  observer.observe(box);
  return {
    view,
    draw: (source) => {
      view.draw(source);
      fit();
    },
    stop: () => {
      observer.disconnect();
    },
  };
};
