import type { Style, StyleName } from "../../properties/styles.js";
import { INITIAL } from "../look/base.js";
import { pxOf } from "../look/environment.js";
import type { Environment } from "../look/look.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox, isDrawn, isShown, isWords } from "./boxes.js";
import { SIDES } from "../values/shorthands.js";
import { entriesOf, isPinned } from "./draft.js";
import { WORD_LOOK } from "./marks.js";

/** Words that stand together, or one box. */
export type LineRun = { words: HtmlInside[] } | { box: HtmlBox };

/** What is in an element, the words between two boxes together. */
export const runsIn = ({ children, look: { environment } }: HtmlBox, isLaidOut: boolean): LineRun[] => {
  const runs: LineRun[] = [];
  for (const child of children) {
    const last = runs.at(-1);
    if (isBox(child) && !isWords(child)) runs.push({ box: child });
    else if (last !== undefined && "words" in last) last.words.push(child);
    else runs.push({ words: [child] });
  }
  const isSeen = (word: HtmlInside): boolean => (isLaidOut ? !isBlank(word) : isShown(word, environment));
  return runs.filter((run) => "box" in run || run.words.some(isSeen));
};

const isInlineBox = ({ display }: HtmlBox): boolean => display.startsWith("inline-");

const isInline = (inside: HtmlInside): boolean => isWords(inside) || (isBox(inside) && isInlineBox(inside));

const isInLine = (box: HtmlBox, beside: readonly HtmlInside[]): boolean => {
  if (isInlineBox(box)) return beside.some(isInline);
  return isDrawn(box) && box.display === "inline" && beside.some(isWords);
};

/** The boxes that stand in a line with words or with other boxes. Only an element in no flex group has any. */
export const boxesInLine = ({ children }: HtmlBox): HtmlBox[] => {
  const solid = children.filter((child) => !isBlank(child) && !(isBox(child) && isPinned(child.look)));
  return solid.flatMap((child, at) => (isBox(child) && isInLine(child, [solid[at - 1], solid[at + 1]].filter((one) => one !== undefined)) ? [child] : []));
};

const ASIDE: Readonly<Record<string, Style>> = {
  center: { "margin-right": "auto", "margin-left": "auto" },
  right: { "margin-left": "auto" },
  end: { "margin-left": "auto" },
};

/** A box on a line of its own, as a block that is no wider than what it holds, and where the line is aligned to. */
export const asBlock = (box: HtmlBox, parent: HtmlBox): HtmlBox => {
  if (!isInlineBox(box)) return box;
  const aside = entriesOf(ASIDE[parent.look.environment.inherited["text-align"]] ?? {});
  return { ...box, look: { ...box.look, entries: new Map([...entriesOf({ width: "fit-content" }), ...box.look.entries, ...aside]) } };
};

/** About how many px tall a line is. `normal` is a little more than the size of the font. */
const heightOf = ({ inherited }: Environment): number => {
  const [leading, size] = [inherited["line-height"], pxOf(inherited["font-size"])];
  if (leading.endsWith("px")) return pxOf(leading);
  return size * (leading === "normal" ? 1.37 : Number(leading));
};

/** Whether a line of some words is no taller for the line they are in: what they add in height is more than their letters move up or down. */
const isFilling = (own: Environment, around: Environment): boolean =>
  heightOf(own) - heightOf(around) >= Math.abs(pxOf(own.inherited["font-size"]) - pxOf(around.inherited["font-size"]));

/** What is drawn around words, and would be as wide as the line if they were a block. */
const DRAWN_AROUND: readonly StyleName[] = ["background", "box-shadow", "vertical-align", ...SIDES.flatMap((side) => [`border-${side}`, `padding-${side}`] as const)];

/** What changes words in a line. The rest of a look does nothing to them. */
const IN_LINE: ReadonlySet<StyleName> = new Set([...WORD_LOOK, ...DRAWN_AROUND, "margin-left", "margin-right", "opacity", "filter", "mix-blend-mode", "position", "left", "top", "right", "bottom", "z-index"] as const);

/** The one element of words in a line, when it is as tall as the line and so is a text itself. */
export const loneIn = (words: readonly HtmlInside[], parent: HtmlBox): HtmlBox | undefined => {
  const [only, ...more] = words.filter((word) => !isBlank(word));
  if (only === undefined || more.length > 0 || !isBox(only) || only.node.tag === "br") return undefined;
  const { look } = only;
  const isBare = DRAWN_AROUND.every((name) => (look.entries.get(name)?.value ?? INITIAL[name]) === INITIAL[name]);
  if (!isBare || !isFilling(look.environment, parent.look.environment)) return undefined;
  return { ...only, look: { ...look, entries: new Map([...look.entries].filter(([name]) => IN_LINE.has(name))) } };
};
