import { freeId, type LineEnd, type NewThing, type Style } from "@agentpages/deck";
import type { Point } from "../../arrange/geometry/area.js";
import type { Contents } from "../../words/words.js";

/** Elements as they are copied, and what they hold, by their ids. */
export interface Clip {
  things: readonly NewThing[];
  contents: Contents;
}

/** Makes new ids, each other than all that are taken. */
export const createIds = (taken: Iterable<string>, random: () => number): (() => string) => {
  const known = new Set(taken);
  return () => {
    const id = freeId(known, random);
    known.add(id);
    return id;
  };
};

const idsIn = (things: readonly NewThing[]): string[] => things.flatMap(({ id, holds = [] }) => [...(id === undefined ? [] : [id]), ...idsIn(holds)]);

const isBound = (value: unknown): value is Extract<LineEnd, { element: string }> => typeof value === "object" && value !== null && "element" in value;

/** What some elements hold, each under another id. */
const heldBy = (contents: Contents, ids: Iterable<[string, string]>): Contents =>
  new Map([...ids].flatMap(([id, named]) => {
    const content = contents.get(id);
    return content === undefined ? [] : [[named, content]];
  }));

/** The same elements with other ids. A line between two of them is bound to the new ones. */
export const copied = ({ things, contents }: Clip, newId: () => string): Clip => {
  const ids = new Map(idsIn(things).map((id) => [id, newId()]));
  const renamed = (value: unknown): unknown => (isBound(value) ? { ...value, element: ids.get(value.element) ?? value.element } : value);
  const copy = ({ id = "", kind, set = {}, holds = [] }: NewThing): NewThing => ({
    id: ids.get(id),
    kind,
    set: Object.fromEntries(Object.entries(set).map(([name, value]) => [name, renamed(value)])),
    holds: holds.map(copy),
  });
  return { things: things.map(copy), contents: heldBy(contents, ids) };
};

/** What some things hold, out of all that a slide holds. */
export const contentsOf = (things: readonly NewThing[], contents: Contents): Contents => heldBy(contents, idsIn(things).map((id) => [id, id]));

/** How far a copy stands from what it was made of, so that both are seen, in px of the slide. */
export const APART: Point = { x: 24, y: 24 };

export const withLook = (thing: NewThing, look: Style): NewThing => ({ ...thing, set: { ...thing.set, ...look } });

/** The ids of some things, without those of what they hold. */
export const idsOf = (things: readonly NewThing[]): string[] => things.flatMap(({ id }) => (id === undefined ? [] : [id]));
