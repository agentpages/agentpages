import { idsWithin, type NewThing, renamedThings, type Style } from "@agentpages/deck";
import type { Point } from "@agentpages/parts";
import type { Contents } from "../../words/words.js";

/** Elements as they are copied, and what they hold, by their ids. */
export interface Copied {
  things: readonly NewThing[];
  contents: Contents;
}

/** What some elements hold, each under another id. */
const heldBy = (contents: Contents, ids: Iterable<[string, string]>): Contents =>
  new Map([...ids].flatMap(([id, named]) => {
    const content = contents.get(id);
    return content === undefined ? [] : [[named, content]];
  }));

/** The same elements with other ids. A line between two of them is bound to the new ones. */
export const copied = ({ things, contents }: Copied, newId: () => string): Copied => {
  const ids = new Map(idsWithin(things).map((id) => [id, newId()]));
  return { things: renamedThings(things, (id) => ids.get(id) ?? id), contents: heldBy(contents, ids) };
};

/** What some things hold, out of all that a slide holds. */
export const contentsOf = (things: readonly NewThing[], contents: Contents): Contents => heldBy(contents, idsWithin(things).map((id) => [id, id]));

/** How far a copy stands from what it was made of, so that both are seen, in px of the slide. */
export const APART: Point = { x: 24, y: 24 };

export const withLook = (thing: NewThing, look: Style): NewThing => ({ ...thing, set: { ...thing.set, ...look } });

/** The ids of some things, without those of what they hold. */
export const idsOf = (things: readonly NewThing[]): string[] => things.flatMap(({ id }) => (id === undefined ? [] : [id]));
