import type { StyleName } from "../../properties/styles.js";
import { cut } from "../faults/faults.js";
import { INITIAL } from "../look/base.js";
import { ofWords, reportAttributes } from "./attributes.js";
import type { HtmlBox } from "./boxes.js";
import { isNothing } from "./line.js";
import { type HtmlMaking, refuseLook, reportLook } from "./making.js";

/** What makes a box of words, which no line of words has. */
const BOX_LOOK: ReadonlySet<StyleName> = new Set([
  "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top", "border-right", "border-bottom", "border-left",
  "box-shadow", "opacity", "filter", "mix-blend-mode", "vertical-align", "left", "top", "right", "bottom",
] as const);

/** The space beside words. */
const BESIDE: ReadonlySet<StyleName> = new Set(["margin-left", "margin-right"] as const);

const AUTO = INITIAL["z-index"];

const reportLevel = ({ notices }: HtmlMaking, { node, look: { isPositioned, entries } }: HtmlBox): void => {
  const level = entries.get("z-index")?.value ?? AUTO;
  if (isPositioned && level !== AUTO) notices.add(`z-index on <${node.tag}> is left out: words in a line have no level. Put them in an element of their own.`);
};

/** Refuses the space beside an element of a line that has no words to be beside. */
const reportGap = (making: HtmlMaking, box: HtmlBox): void => {
  if (!isNothing(box)) return;
  refuseLook(making, {
    box,
    code: "words_box",
    isKept: (name) => !BESIDE.has(name),
    reasonOf: ({ name, text }) => `${name}: ${cut(text)} is beside no words, as this <${box.node.tag}> has none. Put it on the words that the space is beside, in a <span>`,
  });
};

/** Refuses what words in a line cannot have. */
export const reportWords = (making: HtmlMaking, box: HtmlBox): void => {
  reportGap(making, box);
  reportLook(making, box.look);
  reportLevel(making, box);
  reportAttributes(making, { node: box.node, known: ofWords(box.node) });
  refuseLook(making, {
    box,
    code: "words_box",
    isKept: (name) => !BOX_LOOK.has(name),
    reasonOf: ({ name, text }) => `${name}: ${cut(text)} makes a box of words in a line. Words take a colour, a font, a size, a weight, a spacing and a background. For a box, use a <div>, and put it and the words beside it in a group with display: flex and a gap`,
  });
};
