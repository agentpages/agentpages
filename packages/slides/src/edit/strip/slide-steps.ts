import { type NewThing, propertiesOf, type Slide, type StoredWords, thingOf, type ThingOp, type ThingTarget } from "@agentpages/deck";
import type { DeckStep } from "../../live/edits.js";
import type { PlacedSlide } from "../../place/order.js";
import type { SlideNow } from "../../view/shown.js";
import { ELEMENTS } from "../act/act.js";
import { copied } from "../step/copies.js";

const OUTLINE = "outline";

/** What a person does to the slides of a deck. */
export type SlideStepOf = Omit<DeckStep, "place">;

const lookOps = (slide: Slide): ThingOp[] => {
  const set = propertiesOf(slide);
  return Object.keys(set).length === 0 ? [] : [{ op: "set", root: "slide", set }];
};

const elementsOps = (things: readonly NewThing[]): ThingOp[] => (things.length === 0 ? [] : [{ op: "insert", root: ELEMENTS, things: [...things], at: { side: "end" } }]);

const insertOp = (thing: NewThing, after: PlacedSlide | undefined): ThingOp => ({
  op: "insert",
  root: OUTLINE,
  things: [thing],
  at: after === undefined ? { side: "end" } : { side: "after", of: after.id },
});

/** Adds a slide without elements, which looks as the one that it comes after. */
export const addStep = (id: string, { after, like }: { after: PlacedSlide | undefined; like: SlideNow | undefined }): SlideStepOf => ({
  deck: [insertOp({ id, kind: "slide" }, after)],
  slides: new Map([[id, like === undefined ? [] : lookOps(like.slide)]]),
});

/** Adds a slide that is the same as another, after it. */
export const copyStep = (id: string, { of, now: { slide, contents, notes }, newId }: { of: PlacedSlide; now: SlideNow; newId: () => string }): SlideStepOf => {
  const copy = copied({ things: slide.elements.map(thingOf), contents }, newId);
  return {
    deck: [insertOp({ id, kind: "slide", set: of.isSkipped ? { skipped: true } : {} }, of)],
    slides: new Map([[id, [...lookOps(slide), ...elementsOps(copy.things)]]]),
    words: new Map<string, StoredWords>([...copy.contents, ...(notes.length === 0 ? [] : [[id, { notes }] satisfies [string, StoredWords]])]),
  };
};

export const removeStep = ({ id }: PlacedSlide): SlideStepOf => ({ deck: [{ op: "delete", root: OUTLINE, ids: [id], force: true }] });

export const skipStep = ({ id, isSkipped }: PlacedSlide): SlideStepOf => ({ deck: [{ op: "set", root: OUTLINE, id, set: { skipped: isSkipped ? null : true } }] });

export const reorderStep = (id: string, at: ThingTarget): SlideStepOf => ({ deck: [{ op: "move", root: OUTLINE, ids: [id], at }] });
