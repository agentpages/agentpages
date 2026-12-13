import { freeId } from "./insert.js";
import type { NewThing } from "./ops.js";

/** Makes new ids, each other than all that are taken. */
export const createIds = (taken: Iterable<string>, random: () => number): (() => string) => {
  const known = new Set(taken);
  return () => {
    const id = freeId(known, random);
    known.add(id);
    return id;
  };
};

/** The ids of some things and of all that they hold. */
export const idsWithin = (things: readonly NewThing[]): string[] => things.flatMap(({ id, holds = [] }) => [...(id === undefined ? [] : [id]), ...idsWithin(holds)]);

const isBound = (value: unknown): value is { element: string } => typeof value === "object" && value !== null && "element" in value && typeof value.element === "string";

/** The same things under the ids that `nameOf` gives for theirs. A line between two of them is bound to the new ones. */
export const renamedThings = (things: readonly NewThing[], nameOf: (id: string) => string): NewThing[] => {
  const inside = new Set(idsWithin(things));
  const renamed = (value: unknown): unknown => (isBound(value) && inside.has(value.element) ? { ...value, element: nameOf(value.element) } : value);
  const copy = ({ id = "", kind, set = {}, holds = [] }: NewThing): NewThing => ({
    id: nameOf(id),
    kind,
    set: Object.fromEntries(Object.entries(set).map(([name, value]) => [name, renamed(value)])),
    holds: holds.map(copy),
  });
  return things.map(copy);
};
