import { makeSvg } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";

/** A point as a path names it. */
export const said = ({ x, y }: BoardPoint): string => `${String(x)} ${String(y)}`;

/** A drawing in the units of the board, from the top left corner of its element. What goes over its edge is seen. */
export const drawing = (parts: readonly Element[]): SVGElement => makeSvg("svg", { attributes: { width: 1, height: 1 }, children: [...parts] });
