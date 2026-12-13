import type { BoardBox, BoardPoint, BoardSpot } from "@agentpages/protocol";
import { EditRefused } from "@agentpages/things";
import type { BoardScene } from "../document/scene.js";
import { boxAround } from "../geometry/box.js";
import { GAP, SPACE } from "./arrange.js";

type Beside = Extract<BoardSpot, { beside: string }>;

const axes = (side: Beside["side"]) => side === "right" || side === "left" ? ["x", "w", "y", "h"] as const : ["y", "h", "x", "w"] as const;

const beside = ({ side, gap = GAP }: Beside, [anchor, block, others]: [BoardBox, BoardBox, BoardBox[]]): BoardPoint => {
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

export const destination = (scene: BoardScene, [spot, block, omitted]: [BoardSpot, BoardBox, Set<string>]): BoardPoint => {
  if ("x" in spot) return spot;
  const others = [...scene.boxes].flatMap(([id, box]) => omitted.has(id) ? [] : [box]);
  if ("free" in spot) {
    const content = boxAround(others);
    return content === undefined ? { x: 0, y: 0 } : { x: Math.ceil(content.x + content.w) + SPACE, y: Math.round(content.y) };
  }
  const anchor = scene.boxes.get(spot.beside);
  if (anchor === undefined) throw new EditRefused("op_form", `at.beside received ${spot.beside}. Name an element with a box.`);
  return beside(spot, [anchor, block, others]);
};
