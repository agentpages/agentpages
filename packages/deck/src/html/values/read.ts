import { STYLES, type StyleName } from "../../properties/styles.js";
import { type CssPart, splitAt, textOf, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import { amountText, numberText, type Surroundings } from "./amount.js";
import { colourText } from "./colour.js";
import { positionText } from "./position.js";
import { printed } from "./print.js";

type Reader = (parts: readonly CssPart[], around: Surroundings) => string;

const only = (parts: readonly CssPart[]): CssPart | undefined => (parts.length === 1 ? parts[0] : undefined);

/** Reads a value that is one word of a table as what stands there, and any other as `reader` does. */
const withWords =
  (words: Readonly<Record<string, string>>, reader: Reader): Reader =>
  (parts, around) =>
    words[wordOf(only(parts)) ?? ""] ?? reader(parts, around);

/** Reads numbers as they are, where `0` is no length. */
const numbers: Reader = (parts, around) => parts.map((part) => (part.type === "Operator" ? part.value : (amountText(part, around) ?? textOf(part).toLowerCase()))).join(" ");

/** Reads a share as one of the font's size. */
const ofSize =
  (reader: Reader): Reader =>
  (parts, around) => {
    const part = only(parts);
    return part?.type === "Percentage" ? `${numberText((Number(part.value) / 100) * around.size)}px` : reader(parts, around);
  };

const asFactor: Reader = (parts, around) => {
  const part = only(parts);
  return part?.type === "Percentage" ? numberText(Number(part.value) / 100) : numbers(parts, around);
};

const spacing: Reader = (parts, around) => {
  const part = only(parts);
  return part?.type === "Dimension" && part.unit.toLowerCase() === "em" ? `${numberText(Number(part.value))}em` : printed(parts, around);
};

const family = (parts: readonly CssPart[]): string => {
  const [part, ...more] = parts;
  if (part?.type === "String" && more.length === 0) return `"${part.value}"`;
  return parts.map((one) => (one.type === "Identifier" ? one.name : textOf(one))).join(" ");
};

const families: Reader = (parts) => splitAt(parts, ",").map(family).join(", ");

const shadow: Reader = (parts, around) => {
  const isColour = (part: CssPart): boolean => part.type !== "Operator" && amountText(part, around) === undefined && colourText(part, around.colour) !== undefined;
  const lengths = parts.filter((part) => !isColour(part));
  if (wordOf(only(parts)) === "none" || splitAt(parts, ",").length > 1) return printed(parts, around);
  return [printed(lengths, around), colourText(parts.find(isColour) ?? { type: "Identifier", name: "currentcolor" }, around.colour)].join(" ");
};

/** Reads a shadow of words, which has a blur even when none is written. */
const wordShadow: Reader = (parts, around) => {
  const text = shadow(parts, around);
  return text.split(" ").length === 3 ? text.replace(/ (?=\S+$)/u, " 0px ") : text;
};

const SIZES = { "xx-small": "9px", "x-small": "10px", small: "13px", medium: "16px", large: "18px", "x-large": "24px", "xx-large": "32px" };

const REGULAR = { normal: "400", bold: "700", bolder: "700", lighter: "300" };

const READERS: Partial<Record<StyleName, Reader>> = {
  "z-index": numbers,
  "flex-grow": numbers,
  "flex-shrink": numbers,
  "grid-column": numbers,
  opacity: asFactor,
  "font-weight": withWords(REGULAR, numbers),
  "font-style": (parts, around) => (wordOf(parts[0]) === "oblique" ? "italic" : printed(parts, around)),
  "font-size": withWords(SIZES, ofSize(printed)),
  "line-height": (parts, around) => (only(parts)?.type === "Number" ? numbers(parts, around) : ofSize(printed)(parts, around)),
  "letter-spacing": withWords({ normal: "0px" }, spacing),
  "font-family": families,
  "object-position": positionText,
  "min-height": withWords({ auto: "0px" }, printed),
  "box-shadow": shadow,
  "text-shadow": wordShadow,
  "text-decoration-thickness": withWords({ "from-font": "auto" }, printed),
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
