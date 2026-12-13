import type { DeckOp } from "@agentpages/protocol";
import type { ThingTarget } from "@agentpages/things";
import { OUTLINE } from "../deck/outline.js";
import type { SlideElement } from "../elements/elements.js";
import type { Draft } from "./draft.js";
import { addSlides, heldOn, type NewSlide, withWords } from "./slides.js";
import { type Names, renamed, renamedSlide, rekeyed, thingFor } from "./making.js";
import { inField, refusedFor } from "./refused.js";
import { elementsIn, listedIn, within } from "./snapshot.js";
import { type Bench, foundIn, type Targeted, namedIn, type Landing, spotIn } from "./targets.js";

type Going = Extract<DeckOp, { op: "move" | "copy" }>;

type OnSlide = Extract<Landing, { kind: "elements" }>;

const unfit = ({ kind }: Targeted): Error =>
  refusedFor(
    "op_form",
    kind === "elements"
      ? "Elements go beside an element, or to the start or end of an element or a slide."
      : "Slides go beside a slide or a section, or to the start or end of a section or of { deck: true }. A section goes in no other.",
  );

/** Whether things that are put there one after the other would stand in the other order. */
const isBackwards = ({ side }: ThingTarget): boolean => side === "after" || side === "start";

/** Puts an element with all in it on a slide, under other names. */
const putOn = (draft: Draft, { element, from, spot, names }: { element: SlideElement; from: string; spot: OnSlide; names: Names }): void => {
  const contents = rekeyed(names, heldOn({ elements: [element] }, draft.slide(from).words.contents));
  draft.change(spot.slide, { ops: [{ op: "insert", root: "elements", things: renamed(names, [element]).map(thingFor), at: spot.at }], words: withWords(draft.slide(spot.slide).words, { contents }) });
};

/** Takes an element off a slide, with what it holds. */
export const takeOff = (draft: Draft, { slide, elements }: { slide: string; elements: readonly SlideElement[] }): void => {
  const { words: { contents, notes } } = draft.slide(slide);
  const gone = new Set(within(elements).map(({ id }) => id));
  draft.change(slide, { ops: [{ op: "delete", root: "elements", ids: elements.map(({ id }) => id), force: true }], words: { notes, contents: new Map([...contents].filter(([id]) => !gone.has(id))) } });
};

/** New ids for the elements that the slide they go to cannot have under their own: it keeps every id it had. */
const namesOn = (draft: Draft, { element, slide }: { element: SlideElement; slide: string }): Names =>
  new Map(within([element]).filter(({ id }) => draft.hasHad(slide, id)).map(({ id }) => [id, draft.newId()]));

const moveElement = ({ draft }: Bench, { id, spot }: { id: string; spot: OnSlide }): void => {
  const { slide: from, element } = foundIn(elementsIn(draft.now), id);
  if (from === spot.slide) {
    draft.change(from, { ops: [{ op: "move", root: "elements", ids: [id], at: spot.at }] });
    return;
  }
  const names = namesOn(draft, { element, slide: spot.slide });
  putOn(draft, { element, from, spot, names });
  takeOff(draft, { slide: from, elements: [element] });
  for (const [was, now] of names) draft.notices.add(`${was} is ${now} now: the slide ${spot.slide} had another ${was} before.`);
};

/** What an op does with slides, and what with elements, where they go. */
interface Doing {
  slides: (ids: string[], at: ThingTarget) => void;
  elements: (ids: readonly string[], spot: OnSlide) => void;
}

/** Finds what an op names and where it goes, and does it. */
const goingTo = (bench: Bench, { op: { target, to: place, side }, slides, elements }: Doing & { op: Going }): void => {
  const named = namedIn(bench, target);
  inField("to", () => {
    const spot = spotIn(bench, { place, side });
    if ((spot.kind === "elements") !== (named.kind === "elements")) throw unfit(named);
    if (spot.kind === "slides") slides(named.ids, spot.at);
    else elements(named.ids, spot);
  });
};

export const move = (bench: Bench, op: Going): void => {
  goingTo(bench, {
    op,
    slides: (ids, at) => { bench.draft.share([{ op: "move", root: OUTLINE, ids, at }]); },
    elements: (ids, spot) => { for (const id of isBackwards(spot.at) ? ids.toReversed() : ids) moveElement(bench, { id, spot }); },
  });
};

const freshNames = (draft: Draft, elements: readonly SlideElement[]): Names => new Map(within(elements).map(({ id }) => [id, draft.newId()]));

const copyOf = (draft: Draft, id: string): NewSlide => {
  const { slide, words: { contents, notes } } = draft.slide(id);
  const [names, listed] = [freshNames(draft, slide.elements), listedIn(draft.now.deck).find((one) => one.id === id)];
  return { id: draft.newId(), slide: renamedSlide(names, slide), words: { notes, contents: rekeyed(names, heldOn(slide, contents)) }, ...(listed?.skipped === true && { skipped: true }) };
};

const copyElements = ({ draft }: Bench, { ids, spot }: { ids: readonly string[]; spot: OnSlide }): void => {
  const there = elementsIn(draft.now);
  const named = ids.map((id) => foundIn(there, id));
  const inner = new Set(named.flatMap(({ element }) => within(element.children).map(({ id }) => id)));
  const all = named.filter(({ element }) => !inner.has(element.id));
  const names = freshNames(draft, all.map(({ element }) => element));
  for (const { slide: from, element } of isBackwards(spot.at) ? all.toReversed() : all) putOn(draft, { element, from, spot, names });
};

export const copy = (bench: Bench, op: Going): void => {
  const { draft } = bench;
  if ("section" in op.target) throw refusedFor("op_form", "A section is not copied. Copy its slides, and insert a section with them.");
  goingTo(bench, {
    op,
    slides: (ids, at) => { addSlides(draft, { slides: ids.map((id) => copyOf(draft, id)), at }); },
    elements: (ids, spot) => { copyElements(bench, { ids, spot }); },
  });
};
