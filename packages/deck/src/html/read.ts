import type { Theme } from "../theme/theme.js";
import type { Making } from "./build/making.js";
import { Slides, wrapped } from "./build/slides.js";
import type { ElementContent } from "./content.js";
import { Budget } from "./faults/budget.js";
import { TooMuch } from "./faults/too-much.js";
import { Faults, type HtmlFault } from "./faults/faults.js";
import { Styler } from "./look/styler.js";
import { Shared } from "./share/share.js";
import { dressedIn, type HtmlSlide, Stored } from "./share/store.js";
import { isTag, type TagNode } from "./source/nodes.js";
import { treeOf } from "./source/parse.js";

/** Some slides, or elements of one, as an agent writes them, and the deck they are for. */
export interface HtmlInput {
  html: string;
  /** Whether each slide is in a `<section>`, or all of it goes on one slide. */
  as: "slides" | "elements";
  /** The size of a slide in px. */
  canvas: { width: number; height: number };
  theme: Theme;
  /** Whether the deck has slides. The first ones say what the kinds of its theme look like. */
  hasSlides: boolean;
  /** The ids that elements of the deck have. */
  taken: ReadonlySet<string>;
  /** The ids of the files of the page. */
  files: ReadonlySet<string>;
  /** A new id on every call. */
  newId: () => string;
}

/** What some HTML says, as the store keeps it. */
export interface HtmlResult {
  /** One for each `<section>`. Elements that were read alone are on a single one. */
  slides: HtmlSlide[];
  /** What each element holds that is none of its properties, by its id. */
  contents: Map<string, ElementContent>;
  /** What it adds to the theme. Nothing of this changes what the deck has. */
  added: Theme;
  /** What was read in another way than it was written. */
  notices: string[];
}

const sheetsIn = (node: TagNode): TagNode[] => node.children.filter(isTag).flatMap((child) => (child.tag === "style" ? [child] : sheetsIn(child)));

const readAll = ({ html, as, canvas, theme, hasSlides, taken, files, newId }: HtmlInput, faults: Faults): HtmlResult => {
  const body = treeOf(html);
  const sheets = sheetsIn(body);
  if (as === "elements") wrapped(body);
  const styler = new Styler({ theme, sheets, canvas, faults, budget: new Budget() });
  const making: Making = { styler, faults, notices: new Set(), files };
  const drafts = new Slides(making, canvas).in(body);
  const shared = new Shared({ theme, hasSlides, styler, notices: making.notices, newId }, dressedIn(drafts));
  const stored = new Stored({ making, shared, taken, newId });
  const slides = stored.slides(drafts);
  const { colors, fonts } = styler.tokens.added;
  return { slides, contents: stored.contents, added: { colors, fonts, kinds: shared.kinds, styles: shared.styles }, notices: [...styler.tokens.notices, ...making.notices] };
};

/** Reads HTML as the properties of slides. What cannot be kept comes back as faults, all of them at once, and then nothing is read. */
export const readHtml = (input: HtmlInput): { ok: HtmlResult } | { faults: HtmlFault[] } => {
  const faults = new Faults();
  try {
    const ok = readAll(input, faults);
    return faults.all.length === 0 ? { ok } : { faults: faults.all };
  } catch (error) {
    if (!(error instanceof TooMuch)) throw error;
    faults.add({ code: "limit", place: error.place, element: "the HTML", reason: error.message });
    return { faults: faults.all };
  }
};
