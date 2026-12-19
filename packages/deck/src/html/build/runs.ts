import { INITIAL } from "../look/base.js";
import { pxOf } from "../look/environment.js";
import type { Environment } from "../look/look.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox, isDrawn, isShown, isWords } from "./boxes.js";
import { isPinned } from "./draft.js";
import { WORD_LOOK } from "./marks.js";

/** Words that stand together, or one box. */
export type LineRun = { words: HtmlInside[] } | { box: HtmlBox };

const isLineOf = (child: HtmlInside, isLaidOut: boolean): boolean => isWords(child) && (!isLaidOut || !isBox(child) || child.node.tag === "br");

/** What is in an element, the words between two boxes together. In a flex group every element is a box. */
export const runsIn = ({ children, look: { environment } }: HtmlBox, isLaidOut: boolean): LineRun[] => {
  const runs: LineRun[] = [];
  for (const child of children) {
    const last = runs.at(-1);
    if (isBox(child) && !isLineOf(child, isLaidOut)) runs.push({ box: child });
    else if (last !== undefined && "words" in last) last.words.push(child);
    else runs.push({ words: [child] });
  }
  return runs.filter((run) => "box" in run || run.words.some((word) => isShown(word, environment)));
};

const INLINE_BOX = /^inline-/u;

const isInline = (inside: HtmlInside): boolean => isWords(inside) || (isBox(inside) && INLINE_BOX.test(inside.display));

const isInLine = (box: HtmlBox, beside: readonly HtmlInside[]): boolean => {
  if (INLINE_BOX.test(box.display)) return beside.some(isInline);
  return isDrawn(box) && box.display === "inline" && beside.some(isWords);
};

/** The boxes that stand in a line with words or with other boxes. Only an element in no flex group has any. */
export const boxesInLine = ({ children }: HtmlBox): HtmlBox[] => {
  const solid = children.filter((child) => !isBlank(child) && !(isBox(child) && isPinned(child.look)));
  return solid.filter(isBox).length === 0 ? [] : solid.flatMap((child, at) => (isBox(child) && isInLine(child, solid.slice(Math.max(0, at - 1), at + 2).filter((one) => one !== child)) ? [child] : []));
};

const FIT = { value: "fit-content", isOwn: false };
const AUTO = { value: "auto", isOwn: false };

/** A box on a line of its own, as a block that is no wider than what it holds, and where the line is aligned to. */
export const asBlock = (box: HtmlBox, parent: HtmlBox): HtmlBox => {
  if (!INLINE_BOX.test(box.display)) return box;
  const entries = new Map(box.look.entries);
  const align = parent.look.environment.inherited["text-align"];
  if (!entries.has("width")) entries.set("width", FIT);
  if (/^(?:center|right|end)$/u.test(align)) entries.set("margin-left", AUTO);
  if (align === "center") entries.set("margin-right", AUTO);
  return { ...box, look: { ...box.look, entries } };
};

/** About how many px tall a line is. `normal` is a little more than the size of the font. */
const heightOf = ({ inherited }: Environment): number => {
  const [leading, size] = [inherited["line-height"], pxOf(inherited["font-size"])];
  if (leading.endsWith("px")) return pxOf(leading);
  return size * (leading === "normal" ? 1.37 : Number(leading));
};

/** Whether an element of words fills the line it is in, or says more of its look than words in a line can. */
const isTall = ({ node, look }: HtmlBox, parent: HtmlBox): boolean => {
  if (node.tag === "br") return false;
  const isOnlyWords = [...look.entries].every(([name, { value }]) => WORD_LOOK.includes(name) || value === INITIAL[name]);
  return !isOnlyWords || heightOf(look.environment) >= heightOf(parent.look.environment);
};

/** The one element of words in a line, when it is as tall as the line and so is a text itself. */
export const loneIn = (words: readonly HtmlInside[], parent: HtmlBox): HtmlBox | undefined => {
  const [only, ...more] = words.filter((word) => !isBlank(word));
  return only !== undefined && more.length === 0 && isBox(only) && isTall(only, parent) ? { ...only, display: "block" } : undefined;
};
