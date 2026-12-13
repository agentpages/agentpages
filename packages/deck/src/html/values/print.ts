import { isOperator, type CssPart, splitAt, textOf, wordOf } from "../css/nodes.js";
import { amountText, type Surroundings } from "./amount.js";
import { colourText } from "./colour.js";
import { positionText } from "./position.js";

type Printer = (parts: readonly CssPart[], around: Surroundings) => string;

/** The shape of a radial gradient, whose words after `at` are a place. */
const withCentre: Printer = (parts, around) => {
  const at = parts.findIndex((part) => wordOf(part) === "at");
  return at === -1 ? printed(parts, around) : [printed(parts.slice(0, at), around), "at", positionText(parts.slice(at + 1), around)].filter((text) => text !== "").join(" ");
};

/** A `0` that stands alone is a turn. */
const turnText: Printer = (parts, around) => {
  const text = printed(parts, around);
  return text === "0px" ? "0deg" : text;
};

const isStop = (parts: readonly CssPart[], around: Surroundings): boolean => parts.some((part) => colourText(part, around.colour) !== undefined);

/** Reads each part of a gradient. Its one colour, when it has no more, goes from end to end. */
const gradient =
  (printer: Printer): Printer =>
  (parts, around) => {
    const groups = splitAt(parts, ",");
    const stops = groups.filter((group) => isStop(group, around));
    return [...groups, ...(stops.length === 1 ? stops : [])].map((group) => printer(group, around)).join(", ");
  };

/** The functions in which something is not read as it is elsewhere. */
const FUNCTIONS: ReadonlyMap<string, Printer> = new Map([
  ["linear-gradient", gradient(turnText)],
  ["radial-gradient", gradient(withCentre)],
  ["rotate", turnText],
]);

const isZero = (part: CssPart): boolean => part.type === "Number" && Number(part.value) === 0;

const pieceText = (part: CssPart, around: Surroundings): string => {
  if (isZero(part)) return "0px";
  const text = amountText(part, around) ?? colourText(part, around.colour);
  if (text !== undefined) return text;
  if (part.type !== "Function") return textOf(part).toLowerCase();
  const name = part.name.toLowerCase();
  return `${name}(${(FUNCTIONS.get(name) ?? printed)(part.children, around)})`;
};

/** The parts of a value in the one form that the store has for each: lengths in px, colours in hex, words in lowercase. */
export function printed(parts: readonly CssPart[], around: Surroundings): string {
  return parts.reduce((text, part) => {
    const separator = text === "" || isOperator(part, ",") ? "" : " ";
    return text + separator + pieceText(part, around);
  }, "");
}
