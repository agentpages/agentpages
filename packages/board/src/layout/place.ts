import type { BoardArrange, BoardBox, BoardPoint, BoardSpot } from "@agentpages/protocol";
import { standingAt } from "@agentpages/things";
import { ancestors, type BoardScene, elementsOf, includingMembers, outermost } from "../document/scene.js";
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

interface SettledPlacement extends BoardPlacement {
  at: BoardSpot;
}

const isInPlace = ({ at, arrange: how }: SettledPlacement): boolean => how?.as === "tidy" && "free" in at;

/** Where a block of some elements goes. */
const pointFor = (scene: BoardScene, [block, { ids, at }]: [BoardBox, BoardPlacement]): BoardPoint => {
  const moving = new Set(ids.flatMap((id) => ancestors(scene, id).concat(includingMembers(scene, id))));
  const omitted = new Set([...moving, ...linesAt(scene, moving).map(({ id }) => id)]);
  return destination(scene, [at === undefined || "free" in at ? undefined : at, block, omitted]);
};

/** What an arrangement takes, and the lines that go along with it. Lines alone are arranged themselves. */
const split = (units: Unit[]): [taken: Unit[], along: Unit[]] => {
  const taken = units.filter((unit) => !unit.isLine);
  return taken.length === 0 ? [units, []] : [taken, units.filter((unit) => unit.isLine)];
};

/** Places what is on the board. */
export const placed = (scene: BoardScene, request: SettledPlacement): PropertySet[] => {
  const { ids, arrange: how } = request;
  const all = elementsOf(scene, outermost(scene, ids)).flatMap((element) => unitOf(scene, element));
  const [units, along] = how === undefined ? [all, []] : split(all);
  const [first, ...rest] = units;
  if (first === undefined) return [];
  const group: [Unit, ...Unit[]] = [first, ...rest];
  const start = boxOfBoxes(group);
  if (how !== undefined) arrange(group, [scene, how]);
  const block = boxOfBoxes(group);
  const point = isInPlace(request) ? block : pointFor(scene, [block, request]);
  return [...group.flatMap((unit) => writesOf(unit, away(block, point))), ...along.flatMap((unit) => writesOf(unit, away(start, point)))];
};

/** Shifts copied elements to a spot or free space without arranging them. */
export const shifted = (scene: BoardScene, request: Pick<BoardPlacement, "ids" | "at">): PropertySet[] => {
  const [first, ...rest] = elementsOf(scene, outermost(scene, request.ids)).flatMap((element) => unitOf(scene, element));
  if (first === undefined) return [];
  const group: [Unit, ...Unit[]] = [first, ...rest];
  const block = boxOfBoxes(group);
  const by = away(block, pointFor(scene, [block, request]));
  return group.flatMap((unit) => writesOf(unit, by));
};

/** Whether whoever made an element gave it an `at`. */
const hasAt = ({ tree }: BoardScene, id: string): boolean => standingAt(tree, id).thing.properties.has("at");

const isUnplacedLeaf = (scene: BoardScene, { id, kind }: ReturnType<typeof elementsOf>[number]): boolean => kind !== "group" && kind !== "line" && !hasAt(scene, id);

/** What of a new element has no place yet: all of it, or some of what it holds. */
const unplacedIn = (scene: BoardScene, element: ReturnType<typeof elementsOf>[number]): ReturnType<typeof elementsOf> => {
  const members = elementsOf(scene, includingMembers(scene, element.id));
  if (members.some(({ id }) => hasAt(scene, id))) return elementsOf(scene, scene.childrenOf(element.id)).flatMap((child) => unplacedIn(scene, child));
  return members.filter((one) => isUnplacedLeaf(scene, one)).slice(0, 1).map(() => element);
};

interface Arranged {
  units: [Unit, ...Unit[]];
  along: Unit[];
  start: BoardBox;
  block: BoardBox;
}

const arranged = (scene: BoardScene, [all, how]: [Unit[], BoardArrange | undefined]): Arranged | undefined => {
  const [units, along] = split(all);
  const [first, ...rest] = units;
  if (first === undefined) return undefined;
  const group: [Unit, ...Unit[]] = [first, ...rest];
  const start = boxOfBoxes(group);
  if (how === undefined) wrapped(group);
  else arrange(group, [scene, how]);
  return { units: group, along, start, block: boxOfBoxes(group) };
};

/** One new element, with those of a group laid out in it as the groups are among each other. */
const unitFor = (scene: BoardScene, [element, how]: [ReturnType<typeof elementsOf>[number], BoardArrange | undefined]): Unit[] => {
  if (element.kind !== "group") return unitOf(scene, element);
  const done = arranged(scene, [elementsOf(scene, scene.childrenOf(element.id)).flatMap((child) => unitFor(scene, [child, how])), how]);
  return done === undefined ? [] : [joined(element.id, done)];
};

/** Places those of some new elements that have no place yet. */
export const unpacked = (scene: BoardScene, request: BoardPlacement): PropertySet[] => {
  const roots = elementsOf(scene, request.ids);
  const targets = request.at === undefined && request.arrange === undefined ? roots.flatMap((element) => unplacedIn(scene, element)) : roots;
  const done = arranged(scene, [targets.flatMap((element) => unitFor(scene, [element, request.arrange])), request.arrange]);
  if (done === undefined) return [];
  const point = pointFor(scene, [done.block, { ...request, ids: targets.map(({ id }) => id) }]);
  return [...done.units.flatMap((unit) => writesOf(unit, away(done.block, point))), ...done.along.flatMap((unit) => writesOf(unit, away(done.start, point)))];
};
