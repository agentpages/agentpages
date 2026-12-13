import { classEntries, type NewThing, type Slide, thingOf, type ThingOp, type ThingTarget } from "@agentpages/deck";
import type { DeckStep } from "../../live/edits.js";
import type { PlacedSlide } from "../../place/order.js";
import type { SlideNow } from "../../view/shown.js";
import { ELEMENTS } from "../act/act.js";

const OUTLINE = "outline";

/** What a person does to the slides of a deck. */
export type SlideStepOf = Omit<DeckStep, "place">;

const lookOps = ({ classes, style, attributes }: Slide): ThingOp[] => {
  const set = { ...classEntries(classes), ...style, ...attributes };
  return Object.keys(set).length === 0 ? [] : [{ op: "set", root: "slide", set }];
};

const elementsOps = ({ elements }: Slide): ThingOp[] => (elements.length === 0 ? [] : [{ op: "insert", root: ELEMENTS, things: elements.map(thingOf), at: { side: "end" } }]);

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

/** Adds a slide that is the same as another, after it. Its elements keep their ids, which are those of its own. */
export const copyStep = (id: string, { of, now: { slide, contents, notes } }: { of: PlacedSlide; now: SlideNow }): SlideStepOf => ({
  deck: [insertOp({ id, kind: "slide", set: of.isSkipped ? { skipped: true } : {} }, of)],
  slides: new Map([[id, [...lookOps(slide), ...elementsOps(slide)]]]),
  words: new Map([[id, { contents, notes }]]),
});

export const removeStep = ({ id }: PlacedSlide): SlideStepOf => ({ deck: [{ op: "delete", root: OUTLINE, ids: [id], force: true }] });

export const skipStep = ({ id, isSkipped }: PlacedSlide): SlideStepOf => ({ deck: [{ op: "set", root: OUTLINE, id, set: { skipped: isSkipped ? null : true } }] });

export const reorderStep = (id: string, at: ThingTarget): SlideStepOf => ({ deck: [{ op: "move", root: OUTLINE, ids: [id], at }] });
