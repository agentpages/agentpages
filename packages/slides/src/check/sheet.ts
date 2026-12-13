import type { Area, Point } from "@agentpages/parts";
import type { SlideView } from "../draw/slide-view.js";

/** A slide as it is laid out, in px of the slide, however small it is shown. */
export interface Sheet {
  section: HTMLElement;
  canvas: Area;
  areaOf: (box: DOMRect) => Area;
  /** What is painted at a spot, the upper first. Nothing at one that is off the slide. */
  at: (spot: Point) => Element[];
}

export const sheetOf = (view: SlideView): Sheet => {
  const { section } = view;
  const { left, top, width } = section.getBoundingClientRect();
  const scale = width / section.offsetWidth;
  return {
    section,
    canvas: { left: 0, top: 0, width: section.offsetWidth, height: section.offsetHeight },
    areaOf: (box) => ({ left: (box.left - left) / scale, top: (box.top - top) / scale, width: box.width / scale, height: box.height / scale }),
    at: ({ x, y }) => view.paintedAt({ x: left + x * scale, y: top + y * scale }),
  };
};
