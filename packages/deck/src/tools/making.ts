import type { NewThing } from "@agentpages/things";
import type { Slide, SlideElement } from "../elements/elements.js";
import type { LineEnd } from "../properties/attributes.js";

type Looking = Pick<SlideElement, "classes" | "style"> & { attributes: object };

/** All that an element or a slide has, as the model keeps it. */
export const propertiesOf = ({ classes, style, attributes }: Looking): Record<string, unknown> => {
  const named = classes.map((id): [string, true] => [`class/${id}`, true]);
  return Object.assign(Object.fromEntries(named), style, attributes);
};

/** An element to be made, with all that is in it. */
export const thingFor = (element: SlideElement): NewThing => ({ id: element.id, kind: element.kind, set: propertiesOf(element), holds: element.children.map(thingFor) });

/** What to set so that something has some properties and no others. */
export const differenceIn = (was: Looking, now: Looking): Record<string, unknown> => {
  const [before, after] = [new Map(Object.entries(propertiesOf(was))), Object.entries(propertiesOf(now))];
  const changed = after.filter(([name, value]) => JSON.stringify(before.get(name)) !== JSON.stringify(value));
  const kept = new Set(after.map(([name]) => name));
  return Object.fromEntries([...changed, ...[...before.keys()].filter((name) => !kept.has(name)).map((name): [string, null] => [name, null])]);
};

/** New ids by the old ones. */
export type Names = ReadonlyMap<string, string>;

const renamedEnd = (names: Names, end: LineEnd): LineEnd => ("element" in end ? { ...end, element: names.get(end.element) ?? end.element } : end);

/** The same elements under other ids. Lines between them still lead to them. */
export const renamed = (names: Names, elements: readonly SlideElement[]): SlideElement[] =>
  elements.map((one) => {
    const { from, to } = one.attributes;
    const ends = { ...(from && { from: renamedEnd(names, from) }), ...(to && { to: renamedEnd(names, to) }) };
    return { ...one, id: names.get(one.id) ?? one.id, attributes: { ...one.attributes, ...ends }, children: renamed(names, one.children) };
  });

/** What is held under some ids, under others. */
export const rekeyed = <T>(names: Names, held: ReadonlyMap<string, T>): Map<string, T> => new Map([...held].map(([id, value]) => [names.get(id) ?? id, value]));

/** The same slide under its own id, with elements that have others. */
export const renamedSlide = (names: Names, slide: Slide): Slide => ({ ...slide, elements: renamed(names, slide.elements) });
