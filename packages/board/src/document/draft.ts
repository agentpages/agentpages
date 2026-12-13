import type { NewThing } from "@agentpages/things";
import { elementOf } from "../elements/elements.js";
import type { BoardElement, StoredProperties } from "../elements/types.js";
import { bundlesIn } from "../geometry/bundle.js";
import { isLineThere } from "../geometry/ends.js";
import type { Board } from "./board.js";

/** Properties of some elements that are not written yet, by the ids of those. */
export type BoardSets = ReadonlyMap<string, StoredProperties>;

/** What is not written to a board yet: what it changes of elements, and the elements it adds to a group or to none, each with an id. */
export interface BoardUnsaved {
  sets: BoardSets;
  adds: { things: readonly NewThing[]; into: string | null };
}

/** An element that is added, and what it stands in. */
interface Added {
  element: BoardElement;
  parent: string | null;
}

const withProperties = (element: BoardElement, set: StoredProperties | undefined): BoardElement =>
  (set && elementOf({ id: element.id, kind: element.kind, properties: new Map(Object.entries({ ...element, ...set })) })) ?? element;

const addedFrom = (things: readonly NewThing[], parent: string | null): Added[] =>
  things.flatMap(({ id = "", kind, set = {}, holds }) => {
    const element = elementOf({ id, kind, properties: new Map(Object.entries(set)) });
    if (element === undefined) return [];
    return holds === undefined ? [{ element, parent }] : [{ element, parent }, ...addedFrom(holds, id)];
  });

const isThere = (element: BoardElement, all: ReadonlyMap<string, BoardElement>): boolean => element.kind !== "line" || isLineThere(element, (id) => all.get(id));

/** What a board is once a draft is written to it. An element that the draft does not name is the same object. */
export const drafted = (board: Board, { sets, adds }: BoardUnsaved): Board => {
  const added = new Map(addedFrom(adds.things, adds.into).map((one) => [one.element.id, one]));
  const all = new Map([...board.elements].map(([id, element]) => [id, withProperties(element, sets.get(id))]));
  for (const [id, { element }] of added) all.set(id, element);
  const elements = new Map([...all].filter(([, element]) => isThere(element, all)));
  const isRebound = added.size > 0 || [...sets.values()].some((set) => "from" in set || "to" in set);
  return {
    elements,
    elementOf: (id) => elements.get(id),
    bundleOf: isRebound ? bundlesIn([...elements.values()].filter((element) => element.kind === "line")) : board.bundleOf,
    childrenOf: (group) => [...board.childrenOf(group), ...[...added].filter(([, { parent }]) => parent === group).map(([id]) => id)].filter((id) => elements.has(id)),
    parentOf: (id) => added.get(id)?.parent ?? board.parentOf(id),
  };
};
