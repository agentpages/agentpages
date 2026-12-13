import type { BoardArrange, BoardPoint, BoardSpot } from "@agentpages/protocol";
import { EditRefused, type ThingOp } from "@agentpages/things";
import { ancestors, type BoardScene, ELEMENTS, includingMembers, outermost } from "../document/scene.js";
import { propertyFault } from "../elements/rules.js";
import { boxAround } from "../geometry/box.js";
import { arrange, type LayoutBox } from "./arrange.js";
import { linesAt } from "./lines.js";
import { type SettledElement, settledIn } from "./settled.js";
import { destination } from "./spot.js";
import { wrapped } from "./wrap.js";

interface BoardPlacement {
  ids: string[];
  /** Whether they have had no place yet. */
  isNew?: true;
  at?: BoardSpot | undefined;
  arrange?: BoardArrange | undefined;
}

const movable = (scene: BoardScene, ids: string[]): LayoutBox[] => {
  const { boxes } = settledIn(scene);
  return outermost(scene, ids).flatMap((id) => {
    const box = boxAround(includingMembers(scene, id).flatMap((one) => boxes.get(one) ?? []));
    return box === undefined ? [] : [{ id, origin: box, ...box }];
  });
};

const shifted = ({ id, at: [x, y], kind }: SettledElement, by: BoardPoint): ThingOp => {
  const at = [x + by.x, y + by.y];
  const fault = propertyFault(kind, ["at", at]);
  if (fault !== undefined) throw new EditRefused(fault.code, `${id}.at would be ${fault.received}. Allowed: ${fault.allowed}.`);
  return { op: "set", root: ELEMENTS, id, set: { at } };
};

const arranged = (scene: BoardScene, { ids, isNew, arrange: how }: BoardPlacement): LayoutBox[] => {
  const boxes = movable(scene, ids);
  if (how !== undefined) arrange(boxes, [scene, how]);
  else if (isNew) wrapped(boxes);
  return boxes;
};

export const placed = (scene: BoardScene, request: BoardPlacement): ThingOp[] => {
  const { ids, isNew, at } = request;
  const spot = at === undefined || "free" in at ? undefined : at;
  const boxes = arranged(scene, request);
  const block = boxAround(boxes);
  if (block === undefined) return [];
  const moved = new Set(ids.flatMap((id) => ancestors(scene, id).concat(includingMembers(scene, id))));
  const omitted = new Set([...moved, ...linesAt(scene, moved).map(({ id }) => id)]);
  const isInPlace = isNew === undefined && request.arrange?.as === "tidy" && spot === undefined;
  const point = isInPlace ? block : destination(scene, [spot, block, omitted]);
  const { elements } = settledIn(scene);
  return boxes.flatMap((box) => {
    const by = { x: Math.round(box.x + point.x - block.x - box.origin.x), y: Math.round(box.y + point.y - block.y - box.origin.y) };
    return includingMembers(scene, box.id).flatMap((id) => elements.get(id) ?? []).map((element) => shifted(element, by));
  });
};

export const unpacked = (scene: BoardScene, request: BoardPlacement): ThingOp[] => {
  const ids = request.ids.flatMap((id) => includingMembers(scene, id));
  const { elements } = settledIn(scene);
  const given = new Set([...scene.tree.things].filter(([, { properties }]) => properties.has("at")).map(([id]) => id));
  const auto = ids.filter((id) => elements.has(id) && !given.has(id));
  return placed(scene, { ...request, ids: auto, isNew: true });
};
