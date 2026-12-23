import { type Entries, entriesIn, fitting, hashesIn, hashOfAll, inRoot, type KindRule, type LiveThings, liveThings, opsFrom, type Standing, thingsIn, type Tree, treeOf, type Undo, undoIn } from "@agentpages/things";
import type * as Y from "yjs";
import { attributesOf, ELEMENT_KINDS, type ElementKind, holdsElements, type Slide, SLIDE_ATTRIBUTES, type SlideAttributes, type SlideElement } from "../elements/elements.js";
import { ELEMENT_ATTRIBUTES, type ElementAttributes } from "../properties/attributes.js";
import { classesIn, lookFault, styleIn } from "../properties/look.js";

const OF_SLIDE = ["transition", "lang", "dir"] as const;

/** The root of the slide itself. */
const SLIDE = "slide";

/** The root of what is on a slide. */
export const ELEMENTS = "elements";

const kindRuleOf = (kind: ElementKind): KindRule => ({
  holds: new Set(holdsElements(kind) ? ELEMENT_KINDS : null),
  fault: (write) => lookFault({ names: attributesOf(kind), rules: ELEMENT_ATTRIBUTES }, write),
});

const KINDS = new Map<string, KindRule>(ELEMENT_KINDS.map((kind) => [kind, kindRuleOf(kind)]));

/** A slide as it reads, with the hashes that an edit names. */
export interface SlideReading {
  slide: Slide;
  /** The hash of the slide with all that is on it. */
  hash: string;
  /** The hash of each element, by its id. */
  hashes: Record<string, string>;
}

const elementOf = (tree: Tree, { thing: { id, kind, properties } }: Standing): SlideElement[] =>
  ELEMENT_KINDS.filter((one) => one === kind).map((one) => ({
    id,
    kind: one,
    classes: classesIn(properties),
    style: styleIn(properties),
    attributes: fitting<ElementAttributes>({ names: attributesOf(one), rules: ELEMENT_ATTRIBUTES, held: properties }),
    children: elementsIn(tree, id),
  }));

const elementsIn = (tree: Tree, parent: string | null): SlideElement[] => tree.childrenOf(parent).flatMap((standing) => elementOf(tree, standing));

const slideIn = (entries: Entries): SlideReading => {
  const own = inRoot(entries, SLIDE);
  const tree = treeOf({ things: thingsIn(inRoot(entries, ELEMENTS)), kinds: KINDS });
  const attributes = fitting<SlideAttributes>({ names: OF_SLIDE, rules: SLIDE_ATTRIBUTES, held: own });
  return { slide: { classes: classesIn(own), style: styleIn(own), attributes, elements: elementsIn(tree, null) }, hash: hashOfAll(tree, own), hashes: hashesIn(tree) };
};

/** What the document of a slide says. */
export const readSlide = (yjs: Y.Doc): SlideReading => slideIn(entriesIn(yjs, [SLIDE, ELEMENTS]));

/** Undoes what the viewer of a copy of a slide writes to it, an edit at a time, and leaves what others wrote since. */
export const undoSlide = (yjs: Y.Doc): Undo => undoIn(yjs, [SLIDE, ELEMENTS]);

/** The documents of slides, each of at most `maxElements` elements. */
export const createSlideDocument = ({ maxElements }: { maxElements: number }): LiveThings =>
  liveThings(
    {
      values: new Map([[SLIDE, (write) => lookFault({ names: OF_SLIDE, rules: SLIDE_ATTRIBUTES }, write)]]),
      things: new Map([[ELEMENTS, { kinds: KINDS, most: maxElements }]]),
    },
    { read: slideIn, plan: (asked) => ({ ops: opsFrom(asked), answer: slideIn }) },
  );
