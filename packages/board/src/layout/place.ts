import type { BoardArrange, BoardBox, BoardPoint, BoardSpot } from "@agentpages/protocol";
import { ancestors, type BoardScene, includingMembers, outermost } from "../document/scene.js";
import { boxOfBoxes } from "../geometry/box.js";
import type { PropertySet } from "../plan/draft.js";
import { arrange } from "./arrange.js";
import { linesAt } from "./lines.js";
import { destination } from "./spot.js";
import { away, joined, type Unit, unitOf, writesOf } from "./unit.js";
import { wrapped } from "./wrap.js";

interface BoardPlacement {
  ids: string[];
  at?: BoardSpot | undefined;
  arrange?: BoardArrange | undefined;
}

const isInPlace = ({ at, arrange: how }: BoardPlacement): boolean => how?.as === "tidy" && (at === undefined || "free" in at);

/** Where a block of some elements goes. */
const pointFor = (scene: BoardScene, [block, { ids, at }]: [BoardBox, BoardPlacement]): BoardPoint => {
  const moving = new Set(ids.flatMap((id) => ancestors(scene, id).concat(includingMembers(scene, id))));
  const omitted = new Set([...moving, ...linesAt(scene, moving).map(({ id }) => id)]);
  return destination(scene, [at === undefined || "free" in at ? undefined : at, block, omitted]);
};

const isLine = ({ elements }: BoardScene, { id }: Unit): boolean => elements.get(id)?.kind === "line";

/** What an arrangement takes, and the lines that go along with it. Lines alone are arranged themselves. */
const split = (scene: BoardScene, units: Unit[]): [taken: Unit[], along: Unit[]] => {
  const taken = units.filter((unit) => !isLine(scene, unit));
  return taken.length === 0 ? [units, []] : [taken, units.filter((unit) => isLine(scene, unit))];
};

/** Places what is on the board. */
export const placed = (scene: BoardScene, request: BoardPlacement): PropertySet[] => {
  const { ids, arrange: how } = request;
  const all = outermost(scene, ids).flatMap((id) => unitOf(scene, id));
  const [units, along] = how === undefined ? [all, []] : split(scene, all);
  const [first, ...rest] = units;
  if (first === undefined) return [];
  const group: [Unit, ...Unit[]] = [first, ...rest];
  const start = boxOfBoxes(group);
  if (how !== undefined) arrange(group, [scene, how]);
  const block = boxOfBoxes(group);
  const point = isInPlace(request) ? block : pointFor(scene, [block, request]);
  return [...group.flatMap((unit) => writesOf(unit, away(block, point))), ...along.flatMap((unit) => writesOf(unit, away(start, point)))];
};

/** Whether whoever made an element gave it an `at`. */
const hasAt = ({ tree }: BoardScene, id: string): boolean => tree.things.get(id)?.properties.has("at") === true;

const isUnplacedLeaf = (scene: BoardScene, id: string): boolean => {
  const kind = scene.elements.get(id)?.kind;
  return kind !== undefined && kind !== "group" && kind !== "line" && !hasAt(scene, id);
};

/** What of a new element has no place yet: all of it, or some of what it holds. */
const unplacedIn = (scene: BoardScene, id: string): string[] => {
  if (scene.elements.get(id)?.kind !== "group") return isUnplacedLeaf(scene, id) ? [id] : [];
  const members = includingMembers(scene, id);
  if (members.some((one) => hasAt(scene, one))) return scene.childrenOf(id).flatMap((child) => unplacedIn(scene, child));
  return members.some((one) => isUnplacedLeaf(scene, one)) ? [id] : [];
};

interface Arranged {
  units: [Unit, ...Unit[]];
  along: Unit[];
  start: BoardBox;
  block: BoardBox;
}

const arranged = (scene: BoardScene, [all, how]: [Unit[], BoardArrange | undefined]): Arranged | undefined => {
  const [units, along] = split(scene, all);
  const [first, ...rest] = units;
  if (first === undefined) return undefined;
  const group: [Unit, ...Unit[]] = [first, ...rest];
  const start = boxOfBoxes(group);
  if (how === undefined) wrapped(group);
  else arrange(group, [scene, how]);
  return { units: group, along, start, block: boxOfBoxes(group) };
};

/** One new element, with those of a group laid out in it as the groups are among each other. */
const unitFor = (scene: BoardScene, [id, how]: [string, BoardArrange | undefined]): Unit[] => {
  if (scene.elements.get(id)?.kind !== "group") return unitOf(scene, id);
  const done = arranged(scene, [scene.childrenOf(id).flatMap((child) => unitFor(scene, [child, how])), how]);
  return done === undefined ? [] : [joined(id, done)];
};

/** Places those of some new elements that have no place yet. */
export const unpacked = (scene: BoardScene, request: BoardPlacement): PropertySet[] => {
  const ids = request.at === undefined && request.arrange === undefined ? request.ids.flatMap((id) => unplacedIn(scene, id)) : request.ids;
  const done = arranged(scene, [ids.flatMap((id) => unitFor(scene, [id, request.arrange])), request.arrange]);
  if (done === undefined) return [];
  const point = pointFor(scene, [done.block, { ...request, ids }]);
  return [...done.units.flatMap((unit) => writesOf(unit, away(done.block, point))), ...done.along.flatMap((unit) => writesOf(unit, away(done.start, point)))];
};
