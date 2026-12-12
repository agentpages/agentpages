import { type Entries, inRoot } from "../entries/entries.js";
import { NAME } from "../properties/attributes.js";
import { attributeFault } from "../properties/check.js";
import { fitting } from "../properties/fitting.js";
import { FLAG } from "../properties/rule.js";
import { type KindRule, type DocumentLayout, thingsIn } from "../things/things.js";
import { type Standing, type Tree, treeOf } from "../things/tree.js";

/** A slide in the order of a deck. */
export interface OutlineSlide {
  kind: "slide";
  id: string;
  /** Whether a show passes over it. */
  skipped?: boolean;
}

/** Slides under one title. */
export interface OutlineSection {
  kind: "section";
  id: string;
  title?: string;
  slides: OutlineSlide[];
}

/** The root of the slides and sections. */
export const OUTLINE = "outline";

const OF_SLIDE = { names: ["skipped"], rules: { skipped: FLAG } } as const;

const OF_SECTION = { names: ["title"], rules: { title: NAME } } as const;

const KINDS = new Map<string, KindRule>([
  ["slide", { holds: new Set(), fault: (write) => attributeFault(OF_SLIDE, write) }],
  ["section", { holds: new Set(["slide"]), fault: (write) => attributeFault(OF_SECTION, write) }],
]);

const slideOf = ({ thing: { id, properties } }: Standing): OutlineSlide => Object.assign(fitting<Pick<OutlineSlide, "skipped">>({ ...OF_SLIDE, held: properties }), { kind: "slide", id } as const);

/** The slides and sections of a deck, in order. */
export const readOutline = (tree: Tree): (OutlineSlide | OutlineSection)[] =>
  tree.childrenOf(null).map((standing) => {
    const { id, kind, properties } = standing.thing;
    if (kind === "slide") return slideOf(standing);
    return Object.assign(fitting<Pick<OutlineSection, "title">>({ ...OF_SECTION, held: properties }), { kind: "section", id, slides: tree.childrenOf(id).map(slideOf) } as const);
  });

/** What is where among the slides and sections of a deck. */
export const outlineTree = (entries: Entries): Tree => treeOf({ things: thingsIn(inRoot(entries, OUTLINE)), kinds: KINDS });

/** How a document holds at most so many slides and sections. */
export const outlineLayout = (maxSlides: number): DocumentLayout["things"] => new Map([[OUTLINE, { kinds: KINDS, most: maxSlides }]]);
