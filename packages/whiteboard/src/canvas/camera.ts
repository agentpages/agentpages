import type { BoardBox, BoardPoint } from "@agentpages/protocol";

/** Which part of a board is seen: the point at the top left corner of the view, and how many px one unit is. */
export interface Camera {
  x: number;
  y: number;
  scale: number;
}

/** How large the view is, in px. */
export interface ViewSize {
  width: number;
  height: number;
}

/** What a hand does to a board: what is at one point of the view goes to another, and gets so many times as large. */
export interface Motion {
  from: BoardPoint;
  to: BoardPoint;
  by: number;
}

const SMALLEST = 0.1;

const LARGEST = 4;

/** What is left free around a board that is wholly in sight, in px. */
const MARGIN = 48;

/** A board that is so large that all of it is in sight only below the smallest scale may stay there. */
const within = (scale: number, now: number): number => Math.min(Math.max(scale, Math.min(SMALLEST, now)), LARGEST);

/** The point of the board at a point of the view. */
export const onBoard = ({ x, y, scale }: Camera, at: BoardPoint): BoardPoint => ({ x: x + at.x / scale, y: y + at.y / scale });

export const moved = (camera: Camera, { from, to, by }: Motion): Camera => {
  const held = onBoard(camera, from);
  const scale = within(camera.scale * by, camera.scale);
  return { x: held.x - to.x / scale, y: held.y - to.y / scale, scale };
};

/** The part of the board that is in sight. */
export const seenBy = ({ x, y, scale }: Camera, { width, height }: ViewSize): BoardBox => ({ x, y, w: width / scale, h: height / scale });

const centred = ({ x, y, w, h }: BoardBox, { room, scale }: { room: ViewSize; scale: number }): Camera => ({
  x: x + w / 2 - room.width / scale / 2,
  y: y + h / 2 - room.height / scale / 2,
  scale,
});

/** Never nothing, as a view that is hidden has no size. */
const roomIn = (side: number): number => Math.max(side - 2 * MARGIN, side / 2, 1);

/** Shows a whole box in the middle of the view, at its own size at most. */
export const fitted = (box: BoardBox, room: ViewSize): Camera => centred(box, { room, scale: Math.min(1, roomIn(room.width) / box.w, roomIn(room.height) / box.h) });

/** Keeps the middle of the view where it is while the view gets another size. */
export const resized = (camera: Camera, { was, now }: { was: ViewSize; now: ViewSize }): Camera => centred(seenBy(camera, was), { room: now, scale: camera.scale });

/** A box with as much again of it on each side. */
export const around = ({ x, y, w, h }: BoardBox): BoardBox => ({ x: x - w, y: y - h, w: 3 * w, h: 3 * h });

export const touches = (one: BoardBox, other: BoardBox): boolean =>
  one.x <= other.x + other.w && other.x <= one.x + one.w && one.y <= other.y + other.h && other.y <= one.y + one.h;

export const isInside = (inner: BoardBox, outer: BoardBox): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
