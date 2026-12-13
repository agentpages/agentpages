import { elementOf } from "../elements/elements.js";
import type { BoardElement, StoredProperties } from "../elements/types.js";
import { bundlesIn } from "../geometry/bundle.js";
import type { Board } from "./board.js";

/** Properties of some elements that are not written yet, by the ids of those. */
export type BoardSets = ReadonlyMap<string, StoredProperties>;

const withProperties = (element: BoardElement, set: StoredProperties | undefined): BoardElement =>
  (set && elementOf({ id: element.id, kind: element.kind, properties: new Map(Object.entries({ ...element, ...set })) })) ?? element;

/** What a board is once a draft is written to it. An element that the draft does not name is the same object. */
export const drafted = (board: Board, draft: BoardSets): Board => {
  const elements = new Map([...board.elements].map(([id, element]) => [id, withProperties(element, draft.get(id))]));
  const isRebound = [...draft.values()].some((set) => "from" in set || "to" in set);
  return {
    ...board,
    elements,
    elementOf: (id) => elements.get(id),
    bundleOf: isRebound ? bundlesIn([...elements.values()].filter((element) => element.kind === "line")) : board.bundleOf,
  };
};
