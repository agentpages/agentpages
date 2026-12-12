import { type Box, type Inside, isBlank, isBox, isDrawn, isPre, isWords } from "./boxes.js";
import { isPinned } from "./draft.js";

/** Words that stand together, or one box. */
export type LineRun = { words: Inside[] } | { box: Box };

const isLineOf = (child: Inside, isLaidOut: boolean): boolean => isWords(child) && (!isLaidOut || !isBox(child) || child.node.tag === "br");

/** What is in an element, the words between two boxes together. In a flex group every element is a box. */
export const runsIn = ({ children, look: { environment } }: Box, isLaidOut: boolean): LineRun[] => {
  const runs: LineRun[] = [];
  for (const child of children) {
    const last = runs.at(-1);
    if (isBox(child) && !isLineOf(child, isLaidOut)) runs.push({ box: child });
    else if (last !== undefined && "words" in last) last.words.push(child);
    else runs.push({ words: [child] });
  }
  return runs.filter((run) => "box" in run || isPre(environment) || !run.words.every(isBlank));
};

const INLINE_BOX = /^inline-/u;

const isInline = (inside: Inside): boolean => isWords(inside) || (isBox(inside) && INLINE_BOX.test(inside.display));

/** Whether a box stands in a line with words or with other boxes. Only an element in no flex group does. */
export const isInLine = (box: Box, { children }: Box): boolean => {
  const solid = children.filter((child) => !isBlank(child) && !(isBox(child) && isPinned(child.look)));
  const at = solid.indexOf(box);
  const beside = [solid[at - 1], solid[at + 1]].filter((one) => one !== undefined);
  if (INLINE_BOX.test(box.display)) return beside.some(isInline);
  return isDrawn(box) && box.display === "inline" && beside.some(isWords);
};

const FIT = { value: "fit-content", isOwn: false };
const AUTO = { value: "auto", isOwn: false };

/** A box on a line of its own, as a block that is no wider than what it holds, and where the line is aligned to. */
export const asBlock = (box: Box, parent: Box): Box => {
  if (!INLINE_BOX.test(box.display)) return box;
  const entries = new Map(box.look.entries);
  const align = parent.look.environment.inherited["text-align"];
  if (!entries.has("width")) entries.set("width", FIT);
  if (/^(?:center|right|end)$/u.test(align)) entries.set("margin-left", AUTO);
  if (align === "center") entries.set("margin-right", AUTO);
  return { ...box, look: { ...box.look, entries } };
};
