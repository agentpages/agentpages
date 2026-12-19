import { type Point, turnedPoint } from "@agentpages/parts";
import { px } from "../scene/length.js";
import type { Lifted } from "./act.js";
import type { Grabbed } from "./grab.js";

/** The look of an element that is held over the place that it stands in. */
export const liftedBy = ({ element: { angleAround } }: Grabbed, by: Point): Lifted => {
  const { x, y } = turnedPoint(by, -angleAround);
  return { translate: `${px(x)} ${px(y)}` };
};
