import type { DeckPlace, DeckSettable, DeckSide, DeckThings, DeckWhere } from "@agentpages/protocol";
import type { ThingTarget } from "@agentpages/things";
import { ELEMENT_KINDS } from "../elements/elements.js";
import type { Draft } from "./draft.js";
import { inField, refusedFor } from "./refused.js";
import { elementsIn, type ElementOn, listedIn, type OpenSlide, type Snapshot } from "./snapshot.js";

/** An op at work: the deck as the ops before it leave it, and as it was before the first. */
export interface Bench {
  draft: Draft;
  was: Snapshot;
}

/** The slides, the elements or the section that an op names. */
export interface Targeted {
  kind: "slides" | "elements" | "section";
  ids: string[];
}

/** Where slides or elements go. */
export type ThingSpot = { kind: "slides"; at: ThingTarget } | { kind: "elements"; slide: string; at: ThingTarget };

const MOST_LISTED = 30;

const listed = (ids: readonly string[]): string => (ids.length === 0 ? "There are none" : `There are: ${ids.slice(0, MOST_LISTED).join(", ")}${ids.length > MOST_LISTED ? " and more" : ""}`);


/** A slide that is there. */
export const slideIn = ({ slides }: Snapshot, id: string): OpenSlide => {
  const found = slides.get(id);
  if (found !== undefined) return found;
  throw refusedFor("target_none", `There is no slide ${JSON.stringify(id)} in the deck. ${listed([...slides.keys()])}.`);
};

export const mustBeSlide = (snapshot: Snapshot, id: string): void => {
  slideIn(snapshot, id);
};

const mustBeSection = ({ deck: { outline } }: Snapshot, id: string): void => {
  const ids = outline.filter((one) => one.kind === "section").map((one) => one.id);
  if (!ids.includes(id)) throw refusedFor("target_none", `There is no section ${JSON.stringify(id)} in the deck. ${listed(ids)}.`);
};

/** An element that is there. */
export const foundIn = (elements: ReadonlyMap<string, ElementOn>, id: string): ElementOn => {
  const found = elements.get(id);
  if (found !== undefined) return found;
  throw refusedFor("target_none", `There is no element ${JSON.stringify(id)} in the deck. ${listed([...elements.keys()])}. The outline and a slide read with deck_read have the ids.`);
};

const several = (kind: Targeted["kind"], ids: readonly string[]): Targeted => {
  if (ids.length === 0) throw refusedFor("op_form", `${kind} is empty, and takes at least one id.`);
  return { kind, ids: [...new Set(ids)] };
};

const namedBy = (target: DeckThings): Targeted => {
  if ("section" in target) return several("section", [target.section]);
  if ("slide" in target) return several("slides", [target.slide]);
  if ("slides" in target) return several("slides", target.slides);
  return several("elements", "element" in target ? [target.element] : target.elements);
};

/** What an op names, all of which is there. */
export const namedIn = ({ draft }: Bench, target: DeckThings): Targeted =>
  inField("target", () => {
    const [named, { now }] = [namedBy(target), draft];
    const elements = elementsIn(now);
    for (const id of named.ids) {
      if (named.kind === "section") mustBeSection(now, id);
      else if (named.kind === "slides") mustBeSlide(now, id);
      else foundIn(elements, id);
    }
    return named;
  });

const mustBeKind = (kind: string): void => {
  if (!ELEMENT_KINDS.some((one) => one === kind)) throw refusedFor("kind_unknown", `kind is ${JSON.stringify(kind)}, and takes one of ${ELEMENT_KINDS.join(", ")}.`);
};

/** The id of the style that a name is of. */
export const styleNamed = ({ deck: { theme } }: Snapshot, name: string): string => {
  const found = theme.styles.find((style) => style.name === name);
  if (found !== undefined) return found.id;
  const names = theme.styles.map((style) => style.name);
  throw refusedFor("style_unknown", `The theme has no style ${JSON.stringify(name)}. ${listed(names)}. A set of { theme: true } adds one.`);
};

const isIn = ({ was, section }: { was: Snapshot; section: string | undefined }): ((slide: string) => boolean) => {
  if (section === undefined) return () => true;
  const all = listedIn(was.deck);
  mustBeSection(was, section);
  const ids = new Set(all.filter((one) => one.section?.id === section).map(({ id }) => id));
  return (slide) => ids.has(slide);
};

/** The elements that have all that was asked for, as the deck was before the first op. Those that an op removed since are left out. */
const matching = ({ draft, was }: Bench, { where: { kind, class: name, slide, section } }: DeckWhere): string[] => {
  if (kind !== undefined) mustBeKind(kind);
  if (slide !== undefined) mustBeSlide(was, slide);
  const [style, inSection, there] = [name === undefined ? undefined : styleNamed(was, name), isIn({ was, section }), elementsIn(draft.now)];
  return [...elementsIn(was)]
    .filter(([id, { slide: on }]) => there.has(id) && (slide ?? on) === on && inSection(on))
    .filter(([, { element }]) => (kind ?? element.kind) === element.kind && (style === undefined || element.classes.includes(style)))
    .map(([id]) => id);
};

/** The elements that a `where` is of. */
export const namedWhere = (bench: Bench, target: DeckWhere): Targeted =>
  inField("target.where", () => {
    const ids = matching(bench, target);
    if (ids.length === 0) throw refusedFor("target_none", `No element fits ${JSON.stringify(target.where)}.`);
    return { kind: "elements", ids };
  });

/** Whether a target is of slides or elements, by their ids. */
export const isOnSlides = (target: DeckSettable): target is Exclude<DeckThings, { section: string }> => ["slide", "slides", "element", "elements"].some((name) => name in target);

const besideOrIn = (id: string, side: DeckSide): ThingTarget => (side === "before" || side === "after" ? { side, of: id } : { side, in: id });

/** Where a place and a side are. */
export const spotIn = ({ draft: { now } }: Bench, { place, side }: { place: DeckPlace; side: DeckSide }): ThingSpot => {
  if ("deck" in place) {
    if (side === "before" || side === "after") throw refusedFor("op_form", `side is "${side}", and for { deck: true } takes "start" or "end".`);
    return { kind: "slides", at: { side } };
  }
  if ("section" in place) {
    mustBeSection(now, place.section);
    return { kind: "slides", at: besideOrIn(place.section, side) };
  }
  if ("element" in place) return { kind: "elements", slide: foundIn(elementsIn(now), place.element).slide, at: besideOrIn(place.element, side) };
  mustBeSlide(now, place.slide);
  if (side === "before" || side === "after") return { kind: "slides", at: { side, of: place.slide } };
  return { kind: "elements", slide: place.slide, at: { side } };
};
