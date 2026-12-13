import { type BoardBox, type BoardPoint, MOST_COORDINATE } from "@agentpages/protocol";
import { EditRefused } from "@agentpages/things";
import { boxAround } from "../geometry/box.js";
import { SPACE } from "./arrange.js";

type Size = Pick<BoardBox, "w" | "h">;

const within = (start: number, length: number): number => Math.max(-MOST_COORDINATE, Math.min(Math.round(start), MOST_COORDINATE - length));

const isOnBoard = ({ x, y, w, h }: BoardBox): boolean =>
  Math.min(x, y) >= -MOST_COORDINATE && Math.max(x + w, y + h) <= MOST_COORDINATE;

const isApart = (one: BoardBox, other: BoardBox): boolean =>
  one.x + one.w <= other.x || other.x + other.w <= one.x || one.y + one.h <= other.y || other.y + other.h <= one.y;

/** Where a block of a size goes beside a box, the side to prefer first: on its right, below, on its left and above. */
const sidesOf = (box: BoardBox, { w, h }: Size): BoardBox[] => {
  const [x, y] = [within(box.x, w), within(box.y, h)];
  return [
    { x: Math.ceil(box.x + box.w) + SPACE, y, w, h },
    { x, y: Math.ceil(box.y + box.h) + SPACE, w, h },
    { x: Math.floor(box.x) - SPACE - w, y, w, h },
    { x, y: Math.floor(box.y) - SPACE - h, w, h },
  ];
};

/** Where a block goes next to all that is on the board, or, when that reaches the edges, next to an element with room beside it, the topmost first. */
export const roomFor = ({ w, h }: Size, others: readonly BoardBox[]): BoardPoint => {
  const content = boxAround(others);
  const spots = content === undefined ? [{ x: within(0, w), y: within(0, h), w, h }] : [content, ...others].flatMap((box) => sidesOf(box, { w, h }));
  const room = spots.find((spot) => isOnBoard(spot) && others.every((other) => isApart(spot, other)));
  if (room === undefined) throw new EditRefused("op_form", `These elements take ${String(w)}x${String(h)} together, and the board has no such room left. Leave out arrange or arrange them as a grid, insert fewer at once, or give at.`);
  return { x: room.x, y: room.y };
};
