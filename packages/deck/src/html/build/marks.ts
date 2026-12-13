import type { Style, StyleName } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import { DECORATION } from "../decoration.js";
import { INITIAL, isInherited } from "../look/base.js";
import { baseIn } from "../look/environment.js";
import type { Box } from "./boxes.js";

/** What words in a line may look like. */
export const WORD_LOOK: readonly StyleName[] = [
  "color", "font-family", "font-size", "font-weight", "font-style", "font-variant-numeric", "line-height", "letter-spacing", "text-transform", "text-shadow", "white-space",
  "background", ...DECORATION,
];

/** What words have beside their text. */
export type Marks = Omit<SlideWords, "text">;

const MARKS: Readonly<Record<string, Marks>> = {
  b: { bold: true },
  strong: { bold: true },
  i: { italic: true },
  em: { italic: true },
  cite: { italic: true },
  dfn: { italic: true },
  var: { italic: true },
  u: { underline: true },
  ins: { underline: true },
  s: { strike: true },
  del: { strike: true },
  code: { code: true },
  kbd: { code: true },
  samp: { code: true },
  sup: { script: "super" },
  sub: { script: "sub" },
};

const isBold = ({ entries, tagLook, around }: Box["look"]): boolean => {
  const weight = entries.get("font-weight")?.value;
  return Number(weight) >= 600 || weight === baseIn(tagLook, around)["font-weight"];
};

/** What a tag makes of its words. A `<b>` that is not bold and an `<i>` that does not lean are only a look. */
export const marksOf = ({ node: { tag }, look }: Box): Marks => {
  const marks = MARKS[tag] ?? {};
  const isOnlyALook = (marks.bold === true && !isBold(look)) || (marks.italic === true && look.entries.get("font-style")?.value !== "italic");
  return isOnlyALook ? {} : marks;
};

const isLink = ({ tag, attributes }: Box["node"]): boolean => tag === "a" && attributes.has("href");

/** What the marks of a tag say of its look, which is then not said again. */
const impliedBy = (box: Box, marks: Marks): Style => {
  const isMarked = Object.keys(marks).length > 0 || isLink(box.node);
  return isMarked ? baseIn(box.look.tagLook, box.look.around) : {};
};

/** In what an element differs from the words around it. */
export const lookBeside = ({ look: { entries, around } }: { look: Pick<Box["look"], "entries" | "around"> }, { names, implied }: { names: readonly StyleName[]; implied: Style }): Style => {
  const style: Style = {};
  for (const name of names) {
    const entry = entries.get(name);
    const given = implied[name] ?? (isInherited(name) ? around.inherited[name] : INITIAL[name]);
    if (entry !== undefined && (entry.isOwn || entry.value !== given)) style[name] = entry.value;
  }
  return style;
};

/** In what words of an element differ from those around the line: what its tag says takes the place of what was said around it. */
export const lookIn = (box: Box, outer: Style = {}): Style => {
  const implied = impliedBy(box, marksOf(box));
  const kept = Object.entries(outer).filter(([name]) => !Object.hasOwn(implied, name));
  return { ...Object.fromEntries(kept), ...lookBeside(box, { names: WORD_LOOK, implied }) };
};

/** What a link that is a box of its own says of the line under its words, where that is not the line of any link. */
export const decorationOf = (box: Box): Pick<Marks, "look"> => {
  const look = lookBeside(box, { names: DECORATION, implied: baseIn(box.look.tagLook, box.look.around) });
  return Object.keys(look).length === 0 ? {} : { look };
};

/** The marks of some words and those of an element in them, without a look that says nothing. */
export const marksIn = (outer: Marks, inner: Marks): Marks => {
  const marks = { ...outer, ...inner };
  if (marks.look !== undefined && Object.keys(marks.look).length === 0) delete marks.look;
  return marks;
};
