import type { BoardBox, BoardPoint, BoardSpot } from "@agentpages/protocol";
import { EditRefused } from "@agentpages/things";
import { type BoardScene, includingMembers } from "../document/scene.js";
import { lineRoom } from "../geometry/words.js";
import { GAP } from "./arrange.js";
import { linesAt } from "./lines.js";
import { roomFor } from "./room.js";

type Beside = Extract<BoardSpot, { beside: string }>;

const axes = (side: Beside["side"]) => side === "right" || side === "left" ? ["x", "w", "y", "h"] as const : ["y", "h", "x", "w"] as const;

/** The gap, or as much as the words of the lines between the anchor and what is placed need. */
const gapTo = (scene: BoardScene, [{ beside: anchor, side, gap = GAP }, placed]: [Beside, ReadonlySet<string>]): number => {
  const there = new Set(linesAt(scene, new Set(includingMembers(scene, anchor))));
  const between = linesAt(scene, placed).filter((line) => there.has(line));
  return Math.max(gap, ...between.map(({ text }) => lineRoom(text)[axes(side)[0] === "x" ? 0 : 1]));
};

const beside = ({ side, gap }: { side: Beside["side"]; gap: number }, [anchor, block, others]: [BoardBox, BoardBox, BoardBox[]]): BoardPoint => {
  const forward = ["right", "below"].includes(side);
  const [axis, span, cross, size] = axes(side);
  const centre = Math.round(anchor[cross] + (anchor[size] - block[size]) / 2);
  const start = (box: BoardBox): number => forward ? box[axis] : -box[axis] - box[span];
  let distance = start(anchor) + anchor[span] + gap;
  for (const other of others.toSorted((a, b) => start(a) - start(b))) {
    if (other[cross] >= centre + block[size] || other[cross] + other[size] <= centre) continue;
    const end = start(other) + other[span];
    if (end > distance && start(other) < distance + block[span]) distance = end + gap;
  }
  const edge = Math.ceil(distance);
  return { x: centre, y: centre, [axis]: forward ? edge : -edge - block[span] };
};

/** Where what is placed goes: at the spot, or where there is room. */
export const destination = (scene: BoardScene, [spot, block, omitted]: [Exclude<BoardSpot, { free: true }> | undefined, BoardBox, Set<string>]): BoardPoint => {
  const others = [...scene.boxes].flatMap(([id, box]) => omitted.has(id) ? [] : [box]);
  if (spot === undefined) return roomFor(block, others);
  if ("x" in spot) return spot;
  const anchor = scene.boxes.get(spot.beside);
  if (anchor === undefined) throw new EditRefused("op_form", `at.beside received ${spot.beside}. Name an element with a box.`);
  return beside({ side: spot.side, gap: gapTo(scene, [spot, omitted]) }, [anchor, block, others]);
};
