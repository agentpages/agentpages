import type { NewThing } from "@agentpages/things";
import type { Slide, SlideElement } from "../elements/elements.js";
import { type Looked, propertiesOf, thingOf } from "../elements/thing.js";
import type { LineEnd } from "../properties/attributes.js";

/** What to set so that something has some properties and no others. */
export const differenceIn = (was: Looked, now: Looked): Record<string, unknown> => {
  const [before, after] = [new Map(Object.entries(propertiesOf(was))), Object.entries(propertiesOf(now))];
  const changed = after.filter(([name, value]) => JSON.stringify(before.get(name)) !== JSON.stringify(value));
  const kept = new Set(after.map(([name]) => name));
  return Object.fromEntries([...changed, ...[...before.keys()].filter((name) => !kept.has(name)).map((name): [string, null] => [name, null])]);
};

/** New ids by the old ones. */
export type Renames = ReadonlyMap<string, string>;

const renamedEnd = (names: Renames, end: LineEnd): LineEnd => ("element" in end ? { ...end, element: names.get(end.element) ?? end.element } : end);

/** The same elements under other ids. Lines between them still lead to them. */
export const renamed = (names: Renames, elements: readonly SlideElement[]): SlideElement[] =>
  elements.map((one) => {
    const { from, to } = one.attributes;
    const ends = { ...(from && { from: renamedEnd(names, from) }), ...(to && { to: renamedEnd(names, to) }) };
    return { ...one, id: names.get(one.id) ?? one.id, attributes: { ...one.attributes, ...ends }, children: renamed(names, one.children) };
  });

/** Elements to be made, as others are under other ids. */
export const renamedThings = (names: Renames, elements: readonly SlideElement[]): NewThing[] => renamed(names, elements).map(thingOf);

/** What is held under some ids, under others. */
export const rekeyed = <T>(names: Renames, held: ReadonlyMap<string, T>): Map<string, T> => new Map([...held].map(([id, value]) => [names.get(id) ?? id, value]));

/** The same slide under its own id, with elements that have others. */
export const renamedSlide = (names: Renames, slide: Slide): Slide => ({ ...slide, elements: renamed(names, slide.elements) });
