import type { DeckOp } from "@agentpages/protocol";
import type { SlideWords } from "../../html/content.js";
import type { Style } from "../../properties/styles.js";
import { refusedFor } from "../refused.js";
import type { Bench } from "../targets.js";
import { restyleWords, without } from "./looks.js";

type Formatting = Extract<DeckOp, { op: "format" }>;

type WordStyles = Omit<Formatting, "op" | "target">;

/** What of words says the same as each style. */
const SAID_BY = {
  bold: ["bold", "font-weight"],
  italic: ["italic", "font-style"],
  underline: ["underline"],
  strike: ["strike"],
  code: ["code"],
  highlight: ["background"],
  color: ["color"],
  link: ["href"],
} as const satisfies Record<keyof WordStyles, readonly string[]>;

const marksBy = ({ bold, italic, underline, strike, code, link }: WordStyles): Omit<SlideWords, "text" | "look"> => ({
  ...(bold === true && { bold }),
  ...(italic === true && { italic }),
  ...(underline === true && { underline }),
  ...(strike === true && { strike }),
  ...(code === true && { code }),
  ...(typeof link === "string" && { href: link }),
});

const isBold = ({ "font-weight": weight = "400" }: Style): boolean => Number(weight) >= 600;

/** Words in a heading are bold without a mark, so those that are not to be bold say so. */
const lookBy = ({ bold, italic, highlight, color }: WordStyles, around: Style): Style => ({
  ...(bold === false && isBold(around) && { "font-weight": "400" }),
  ...(italic === false && around["font-style"] === "italic" && { "font-style": "normal" }),
  ...(typeof highlight === "string" && { background: highlight }),
  ...(typeof color === "string" && { color }),
});

const isNamed = (name: string): name is keyof WordStyles => Object.hasOwn(SAID_BY, name);

/** Styles words. A style that is not sent stays as it is. */
export const format = (bench: Bench, { target, ...styles }: Formatting): void => {
  const gone = Object.keys(styles).filter(isNamed).flatMap((name): readonly string[] => SAID_BY[name]);
  if (gone.length === 0) throw refusedFor("op_form", `It has no style. Send one of ${Object.keys(SAID_BY).join(", ")}.`);
  const marks = marksBy(styles);
  restyleWords(bench, {
    target,
    restyle: (run, around) => {
      const { look: kept, ...rest } = without(run, gone);
      return { ...rest, ...marks, look: { ...kept, ...lookBy(styles, around) } };
    },
  });
};
