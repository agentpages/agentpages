import type { BoardBox, BoardPoint } from "@agentpages/protocol";
import { EditRefused } from "@agentpages/things";
import { type BoardScene, ELEMENTS, elementsOf, includingMembers } from "../document/scene.js";
import { propertyFault } from "../elements/rules.js";
import type { BoardElement } from "../elements/types.js";
import { boxAround } from "../geometry/box.js";
import type { PropertySet } from "../plan/draft.js";
import type { LayoutBox } from "./arrange.js";

/** A point that an element holds: its corner, or an end of a line that is at no element. */
interface Held {
  element: BoardElement;
  property: "at" | "from" | "to";
  point: BoardPoint;
}

/** What is placed as one: an element, or a group with all in it. What it holds is at points from its corner. */
export interface Unit extends LayoutBox {
  isLine: boolean;
  held: readonly Held[];
}

interface Part extends Held {
  box: BoardBox;
}

const moved = ({ x, y }: BoardPoint, by: BoardPoint): BoardPoint => ({ x: x + by.x, y: y + by.y });

export const away = (from: BoardPoint, to: BoardPoint): BoardPoint => ({ x: to.x - from.x, y: to.y - from.y });

const partsOf = ({ boxes }: BoardScene, element: BoardElement): Part[] => {
  const box = boxes.get(element.id);
  if (box === undefined) return [];
  if ("at" in element) return [{ element, property: "at", point: { x: element.at[0], y: element.at[1] }, box }];
  if (element.kind !== "line") return [];
  return (["from", "to"] as const).flatMap((property) => {
    const end = element[property];
    return "x" in end ? [{ element, property, point: end, box: { ...end, w: 0, h: 0 } }] : [];
  });
};

/** The element, with all in it as it stands there. None of what only follows others, or is empty. */
export const unitOf = (scene: BoardScene, element: BoardElement): Unit[] => {
  const parts = elementsOf(scene, includingMembers(scene, element.id)).flatMap((one) => partsOf(scene, one));
  const box = boxAround(parts.map((part) => part.box));
  return box === undefined ? [] : [{ id: element.id, isLine: element.kind === "line", ...box, held: parts.map(({ element: held, property, point }) => ({ element: held, property, point: away(box, point) })) }];
};

interface JoinedUnits {
  units: readonly [Unit, ...Unit[]];
  along: readonly Unit[];
  start: BoardPoint;
  block: BoardBox;
}

const heldFrom = (units: readonly Unit[], origin: BoardPoint): Held[] =>
  units.flatMap((unit) => unit.held.map((held) => ({ ...held, point: moved(held.point, away(origin, unit)) })));

/** A group that holds some units where their boxes are, and lines that go along with them. */
export const joined = (id: string, { units, along, start, block }: JoinedUnits): Unit => ({
  id,
  isLine: false,
  ...block,
  held: [...heldFrom(units, block), ...heldFrom(along, start)],
});

/** What puts a unit where its box is, and as much further as everything goes. */
export const writesOf = (unit: Unit, by: BoardPoint): PropertySet[] =>
  unit.held.map(({ element: { id, kind }, property, point }) => {
    const { x, y } = moved(point, moved(unit, by));
    const [left, top] = [Math.round(x), Math.round(y)];
    const value = property === "at" ? [left, top] : { x: left, y: top };
    const fault = propertyFault(kind, [property, value]);
    if (fault !== undefined) throw new EditRefused(fault.code, `${id}.${property} would be ${fault.received}. Allowed: ${fault.allowed}.`);
    return { op: "set", root: ELEMENTS, id, set: { [property]: value } };
  });
