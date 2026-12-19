import type { SlideView } from "../../draw/slide-view.js";

const idOf = (target: EventTarget): string[] => (target instanceof HTMLElement || target instanceof SVGElement) && target.dataset.element !== undefined ? [target.dataset.element] : [];

/** How far beside a line a pointer may be and still mean it, in px of the window. */
const BESIDE = 5;

const AROUND = [[0, -BESIDE], [BESIDE, 0], [0, BESIDE], [-BESIDE, 0]] as const;

/** The line that is next to a point. */
const lineNear = ({ element: { shadowRoot } }: SlideView, { clientX, clientY }: MouseEvent): string[] =>
  AROUND.flatMap(([x, y]) => {
    const line = shadowRoot?.elementFromPoint(clientX + x, clientY + y)?.closest("line[data-element]");
    return line === null || line === undefined ? [] : idOf(line);
  }).slice(0, 1);

/** The elements that a pointer is over, from the outside in, or the line that it is next to. */
export const pathUnder = (view: SlideView, event: MouseEvent): string[] => {
  const near = lineNear(view, event);
  return near.length > 0 ? near : event.composedPath().flatMap(idOf).toReversed();
};
