import type { SlideArea, SlideSpot } from "../draw/path.js";

/** A slide as it is laid out, in px of the slide, however small it is shown. */
export interface Sheet {
  section: HTMLElement;
  canvas: SlideArea;
  areaOf: (box: DOMRect) => SlideArea;
  /** What is painted at a spot, the upper first. Nothing at one that is off the slide. */
  at: (spot: SlideSpot) => Element[];
}

export const sheetOf = (section: HTMLElement): Sheet => {
  const { left, top, width } = section.getBoundingClientRect();
  const scale = width / section.offsetWidth;
  const root = section.getRootNode();
  return {
    section,
    canvas: { left: 0, top: 0, width: section.offsetWidth, height: section.offsetHeight },
    areaOf: (box) => ({ left: (box.left - left) / scale, top: (box.top - top) / scale, width: box.width / scale, height: box.height / scale }),
    at: ({ x, y }) => (root instanceof ShadowRoot ? root.elementsFromPoint(left + x * scale, top + y * scale).filter((element) => section.contains(element)) : []),
  };
};
