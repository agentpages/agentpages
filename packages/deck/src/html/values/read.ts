import { STYLES, type StyleName } from "../../properties/styles.js";
import { type CssPart, textOf, textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import { amountText, numberText, type Surroundings } from "./amount.js";
import { colourText } from "./colour.js";
import { positionText } from "./position.js";
import { printed } from "./print.js";
import { weightBeside } from "./weight.js";

type Reader = (parts: readonly CssPart[], around: Surroundings) => string;

const only = (parts: readonly CssPart[]): CssPart | undefined => (parts.length === 1 ? parts[0] : undefined);

/** Reads a value that is one word of a table as what stands there, and any other as `reader` does. */
const withWords =
  (words: ReadonlyMap<string | undefined, string>, reader: Reader): Reader =>
  (parts, around) =>
    words.get(wordOf(only(parts))) ?? reader(parts, around);

/** Reads numbers as they are, where `0` is no length. */
const numbers: Reader = (parts, around) => parts.map((part) => amountText(part, around) ?? textOf(part).toLowerCase()).join(" ");

/** Parts whose shares are lengths, for they are of the font's size. */
const withoutShares = (parts: readonly CssPart[], size: number): CssPart[] =>
  parts.map((part): CssPart => {
    if (part.type === "Percentage") return { type: "Dimension", value: String((Number(part.value) / 100) * size), unit: "px" };
    return part.type === "Function" || part.type === "Parentheses" ? { ...part, children: withoutShares(part.children, size) } : part;
  });

/** Reads a share as one of the font's size. */
const ofSize: Reader = (parts, around) => printed(withoutShares(parts, around.size), around);

const asFactor: Reader = (parts, around) => {
  const part = only(parts);
  return part?.type === "Percentage" ? numberText(Number(part.value) / 100) : numbers(parts, around);
};

const spacing: Reader = (parts, around) => {
  const part = only(parts);
  return part?.type === "Dimension" && part.unit.toLowerCase() === "em" ? `${numberText(Number(part.value))}em` : printed(parts, around);
};

const families: Reader = (parts) => textOfAll(parts);

const shadow: Reader = (parts, around) => {
  if (parts.some((part) => wordOf(part) === "inset")) throw new Unfit("A shadow inside an element is not kept. Use a border, or a gradient as its background");
  if (wordOf(only(parts)) === "none") return "none";
  const isColour = (part: CssPart): boolean => colourText(part, around.colour) !== undefined;
  const colours = parts.filter(isColour);
  const lengths = parts.filter((part) => !isColour(part));
  return [printed(lengths, around), colours.length === 0 ? around.colour : printed(colours, around)].join(" ");
};

/** Reads a shadow of words, which has a blur even when none is written. */
const wordShadow: Reader = (parts, around) => {
  const text = shadow(parts, around);
  return text.split(" ").length === 3 ? text.replace(/ (?=\S+$)/u, " 0px ") : text;
};

const SIZES = new Map([["xx-small", "9px"], ["x-small", "10px"], ["small", "13px"], ["medium", "16px"], ["large", "18px"], ["x-large", "24px"], ["xx-large", "32px"]]);

const REGULAR = new Map([["normal", "400"], ["bold", "700"]]);

const READERS: Partial<Record<StyleName, Reader>> = {
  "z-index": numbers,
  "flex-grow": numbers,
  "flex-shrink": numbers,
  "grid-column": numbers,
  opacity: asFactor,
  "font-weight": withWords(REGULAR, (parts, around) => weightBeside(wordOf(only(parts)), around.weight) ?? numbers(parts, around)),
  "font-style": (parts, around) => (wordOf(parts[0]) === "oblique" ? "italic" : printed(parts, around)),
  "font-size": withWords(SIZES, ofSize),
  "line-height": (parts, around) => (only(parts)?.type === "Number" ? numbers(parts, around) : ofSize(parts, around)),
  "letter-spacing": withWords(new Map([["normal", "0px"]]), spacing),
  "font-family": families,
  "object-position": positionText,
  "min-height": withWords(new Map([["auto", "0px"]]), printed),
  "box-shadow": shadow,
  "text-shadow": wordShadow,
  "text-decoration-thickness": withWords(new Map([["from-font", "auto"]]), printed),
};

/** The colour that one part is, or nothing. */
export const colourIn = (parts: readonly CssPart[], current: string): string | undefined => {
  const part = only(parts);
  return part && colourText(part, current);
};

/** A value of a property in the one form that the store has for it. Throws `Unfit`, without a message, when it has none. */
export const valueText = (name: StyleName, { parts, around }: { parts: readonly CssPart[]; around: Surroundings }): string => {
  const text = (READERS[name] ?? printed)(parts, around);
  if (!STYLES[name].allows(text)) throw new Unfit("");
  return text;
};
