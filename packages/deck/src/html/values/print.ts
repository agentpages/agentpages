import { isFunction, isOperator, type CssPart, splitAt, textOf } from "../css/nodes.js";
import { amountText, type Surroundings } from "./amount.js";
import { colourText } from "./colour.js";
import { positionText } from "./position.js";

const GRADIENT = /^(?:linear|radial)-gradient$/iu;

/** A `0` is a length wherever one may stand, but not where things are counted. */
const COUNTED = /^repeat$/iu;

const isWord = (part: CssPart, word: string): boolean => part.type === "Identifier" && part.name.toLowerCase() === word;

/** The first part of a radial gradient, whose words after `at` are a place. */
const withCentre = (parts: readonly CssPart[], around: Surroundings): string => {
  const at = parts.findIndex((part) => isWord(part, "at"));
  return at === -1 ? printed(parts, around) : [printed(parts.slice(0, at), around), "at", positionText(parts.slice(at + 1), around)].filter((text) => text !== "").join(" ");
};

const turnText = (parts: readonly CssPart[], around: Surroundings): string => printed(parts, around).replace(/^0px$/u, "0deg");

const isStop = (parts: readonly CssPart[], around: Surroundings): boolean => parts.some((part) => colourText(part, around.colour) !== undefined);

/** The parts of a gradient. Its one colour, when it has no more, goes from end to end. */
const gradientText = (name: string, { groups, around }: { groups: readonly CssPart[][]; around: Surroundings }): string => {
  const texts = groups.map((group, at) => (at === 0 && name === "linear-gradient" ? turnText(group, around) : withCentre(group, around)));
  const stops = texts.filter((_, at) => isStop(groups[at] ?? [], around));
  return [...texts, ...(stops.length === 1 ? stops : [])].join(", ");
};

const functionText = (part: Extract<CssPart, { type: "Function" }>, around: Surroundings): string => {
  const name = part.name.toLowerCase();
  const groups = splitAt(part.children, ",");
  if (isFunction(part, GRADIENT)) return `${name}(${gradientText(name, { groups, around })})`;
  if (isFunction(part, COUNTED)) return `${name}(${groups.map((group, at) => (at === 0 ? group.map(textOf).join(" ") : printed(group, around))).join(", ")})`;
  return `${name}(${name === "rotate" ? turnText(part.children, around) : printed(part.children, around)})`;
};

const isZero = (part: CssPart): boolean => part.type === "Number" && Number(part.value) === 0;

const pieceText = (part: CssPart, around: Surroundings): string => {
  if (part.type === "Operator") return part.value;
  if (isZero(part)) return "0px";
  const text = amountText(part, around) ?? colourText(part, around.colour);
  if (text !== undefined) return text;
  if (part.type === "Function") return functionText(part, around);
  return part.type === "Identifier" ? part.name.toLowerCase() : textOf(part);
};

/** The parts of a value in the one form that the store has for each: lengths in px, colours in hex, words in lowercase. */
export function printed(parts: readonly CssPart[], around: Surroundings): string {
  return parts.reduce((text, part) => {
    const separator = text === "" || isOperator(part, ",") ? "" : " ";
    return text + separator + pieceText(part, around);
  }, "");
}
