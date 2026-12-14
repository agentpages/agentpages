import type { BoardPoint } from "@agentpages/protocol";
import type { BoardElement } from "../elements/types.js";
import type { BoxedElement } from "./boxed.js";
import { holds } from "./outline.js";

const grown = (element: BoxedElement, by: number): BoxedElement => {
  const { at: [x, y], size: [w, h] } = element;
  return { ...element, at: [x - by, y - by], size: [w + 2 * by, h + 2 * by] };
};

/** The element that an end of a line binds to at a point: the one on top there, or else the one on top of those that are no farther than `near`. */
export const bindableAt = (elements: Iterable<BoardElement>, { at, near }: { at: BoardPoint; near: number }): BoxedElement | undefined => {
  const boxed = [...elements].filter((element) => "size" in element);
  return boxed.findLast((element) => holds(element, at)) ?? boxed.findLast((element) => holds(grown(element, near), at));
};
