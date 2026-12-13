import type { BoardArrange, BoardBox, BoardPoint, BoardSpot } from "@agentpages/protocol";
import { ancestors, type BoardScene, includingMembers, outermost } from "../document/scene.js";
import { boxAround } from "../geometry/box.js";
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
  const start = boxAround(units);
  if (start === undefined) return [];
  if (how !== undefined) arrange(units, [scene, how]);
  const block = boxAround(units) ?? start;
  const point = isInPlace(request) ? block : pointFor(scene, [block, request]);
  return [...units.flatMap((unit) => writesOf(unit, away(block, point))), ...along.flatMap((unit) => writesOf(unit, away(start, point)))];
};

/** Whether whoever made an element said where it is. */
const isGiven = ({ tree, elements }: BoardScene, id: string): boolean => {
  const element = elements.get(id);
  if (element?.kind === "line") return "x" in element.from || "x" in element.to;
  return tree.things.get(id)?.properties.has("at") === true;
};

/** What of a new element has no place yet: all of it, or some of what it holds. */
const unplacedIn = (scene: BoardScene, id: string): string[] => {
  if (!includingMembers(scene, id).some((one) => isGiven(scene, one))) return [id];
  return scene.childrenOf(id).flatMap((child) => unplacedIn(scene, child));
};

const laidOut = (scene: BoardScene, [units, how]: [Unit[], BoardArrange | undefined]): Unit[] => {
  if (how === undefined) wrapped(units);
  else arrange(units, [scene, how]);
  return units;
};

/** New elements, those of a group laid out in it as the groups are among each other. */
const unitsIn = (scene: BoardScene, [ids, how]: [string[], BoardArrange | undefined]): Unit[] =>
  laidOut(scene, [ids.flatMap((id) => (scene.elements.get(id)?.kind === "group" ? joined(id, unitsIn(scene, [scene.childrenOf(id), how])) : unitOf(scene, id))), how]);

/** Places those of some new elements that have no place yet. */
export const unpacked = (scene: BoardScene, request: BoardPlacement): PropertySet[] => {
  const ids = request.ids.flatMap((id) => unplacedIn(scene, id));
  const units = unitsIn(scene, [ids, request.arrange]);
  const block = boxAround(units);
  if (block === undefined) return [];
  const by = away(block, pointFor(scene, [block, { ...request, ids }]));
  return units.flatMap((unit) => writesOf(unit, by));
};
