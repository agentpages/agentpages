import type { BoardArrange, BoardBox, BoardSpot } from "@agentpages/protocol";
import { EditRefused, type ThingOp } from "@agentpages/things";
import { ELEMENTS } from "../document/board.js";
import { ancestors, type BoardScene, includingMembers, outermost } from "../document/scene.js";
import { propertyFault } from "../elements/rules.js";
import { boxAround } from "../geometry/box.js";
import { arrange, type LayoutBox, SPACE } from "./arrange.js";
import { destination } from "./spot.js";

interface BoardPlacement {
  ids: string[];
  newLines?: string[];
  at?: BoardSpot | undefined;
  arrange?: BoardArrange | undefined;
}

const blockOf = (scene: BoardScene, id: string): BoardBox[] => {
  const element = scene.elements.get(id);
  if (element?.kind === "group") return scene.childrenOf(id).flatMap((child) => blockOf(scene, child));
  if (element?.kind === "line") return [];
  const box = scene.boxes.get(id);
  return box === undefined ? [] : [box];
};

const movable = (scene: BoardScene, ids: string[]): LayoutBox[] => outermost(scene, ids).flatMap((id) => {
  const box = boxAround(blockOf(scene, id));
  return box === undefined ? [] : [{ id, origin: box, ...box }];
});

const shifted = (scene: BoardScene, [box, dx, dy]: [LayoutBox, number, number]): ThingOp[] => {
  const old = box.origin;
  const x = Math.round(box.x + dx - old.x);
  const y = Math.round(box.y + dy - old.y);
  return includingMembers(scene, box.id).flatMap((id) => {
    const element = scene.elements.get(id);
    if (element === undefined || !("at" in element)) return [];
    const at = [element.at[0] + x, element.at[1] + y];
    const fault = propertyFault(element.kind, ["at", at]);
    if (fault !== undefined) throw new EditRefused(fault.code, `${id}.at would be ${fault.received}. Allowed: ${fault.allowed}.`);
    return [{ op: "set", root: ELEMENTS, id, set: { at } }];
  });
};

const adjacent = (boxes: LayoutBox[]): void => {
  let x = 0;
  for (const box of boxes) {
    box.x = x;
    box.y = 0;
    x += box.w + SPACE;
  }
};

const arranged = (scene: BoardScene, { ids, newLines, arrange: how }: BoardPlacement): LayoutBox[] => {
  const boxes = movable(scene, ids);
  if (how !== undefined) arrange(boxes, [scene, how]);
  else if (newLines !== undefined) adjacent(boxes);
  return boxes;
};

export const placed = (scene: BoardScene, request: BoardPlacement): ThingOp[] => {
  const { ids, newLines, at = { free: true } } = request;
  const boxes = arranged(scene, request);
  const block = boxAround(boxes);
  const omitted = new Set(ids.flatMap((id) => ancestors(scene, id).concat(includingMembers(scene, id))).concat(newLines ?? []));
  if (block === undefined) return [];
  const point = newLines === undefined && request.arrange?.as === "tidy" && "free" in at ? block : destination(scene, [at, block, omitted]);
  return boxes.flatMap((box) => shifted(scene, [box, point.x - block.x, point.y - block.y]));
};

export const unpacked = (scene: BoardScene, request: BoardPlacement): ThingOp[] => {
  const ids = request.ids.flatMap((id) => includingMembers(scene, id));
  const auto = ids.filter((id) => {
    const element = scene.elements.get(id);
    return element !== undefined && "at" in element && scene.tree.things.get(id)?.properties.has("at") === false;
  });
  const newLines = ids.filter((id) => scene.elements.get(id)?.kind === "line");
  return placed(scene, { ...request, ids: auto, newLines });
};
