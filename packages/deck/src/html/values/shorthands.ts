import { isOperator, type CssPart, splitAt, textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import { backgroundParts } from "./background.js";

/** A property and the parts of its value. */
export type Longhand = [name: string, parts: CssPart[]];

export const SIDES = ["top", "right", "bottom", "left"] as const;

export const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"] as const;

const word = (name: string): CssPart => ({ type: "Identifier", name });

const number = (value: string): CssPart => ({ type: "Number", value });

/** One to four values as four, in the order of the sides. */
const four = (names: readonly string[]) => (parts: readonly CssPart[]): Longhand[] => {
  const [top, right = top, bottom = top, left = right, ...more] = parts;
  if (top === undefined || more.length > 0 || parts.some((part) => part.type === "Operator")) throw new Unfit(`"${textOfAll(parts)}" is not 1 to 4 values`);
  return [top, right, bottom, left].flatMap((part, at) => (part === undefined ? [] : [[names[at] ?? "", [part]] satisfies Longhand]));
};

const two = (first: string, second: string) => (parts: readonly CssPart[]): Longhand[] => {
  const [one, other = one, ...more] = parts;
  if (one === undefined || other === undefined || more.length > 0) throw new Unfit(`"${textOfAll(parts)}" is not 1 or 2 values`);
  return [[first, [one]], [second, [other]]];
};

const STROKES = /^(?:none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/u;
const WIDTHS = /^(?:thin|medium|thick)$/u;

const isLength = (part: CssPart): boolean => ["Number", "Dimension", "Percentage"].includes(part.type) || (part.type === "Function" && /^(?:calc|min|max|clamp)$/iu.test(part.name));

/** The width, the style and the colour of a line, in whatever order they come. */
const strokeOf = (parts: readonly CssPart[]): { width?: CssPart; style?: CssPart; color?: CssPart } => {
  const width = parts.find((part) => isLength(part) || WIDTHS.test(wordOf(part) ?? ""));
  const style = parts.find((part) => STROKES.test(wordOf(part) ?? ""));
  const color = parts.find((part) => part !== width && part !== style);
  return { ...(width && { width }), ...(style && { style }), ...(color && { color }) };
};

const border = (sides: readonly string[]) => (parts: readonly CssPart[]): Longhand[] => {
  if (parts.length > 3) throw new Unfit(`"${textOfAll(parts)}" is no width, style and colour`);
  const { width = word("medium"), style = word("none"), color = word("currentcolor") } = strokeOf(parts);
  return sides.flatMap((side): Longhand[] => [[`border-${side}-width`, [width]], [`border-${side}-style`, [style]], [`border-${side}-color`, [color]]]);
};

const FLEX_WORDS: Readonly<Record<string, [string, string, string]>> = { none: ["0", "0", "auto"], auto: ["1", "1", "auto"], initial: ["0", "1", "auto"] };

const basisOf = (numbers: readonly CssPart[], basis: CssPart | undefined): CssPart => basis ?? numbers[2] ?? { type: "Percentage", value: "0" };

const flex = (parts: readonly CssPart[]): Longhand[] => {
  const known = parts.length === 1 ? FLEX_WORDS[wordOf(parts[0]) ?? ""] : undefined;
  if (known !== undefined) return [["flex-grow", [number(known[0])]], ["flex-shrink", [number(known[1])]], ["flex-basis", [word(known[2])]]];
  const numbers = parts.filter((part) => part.type === "Number");
  const [grow = number("1"), shrink = number("1")] = numbers;
  return [["flex-grow", [grow]], ["flex-shrink", [shrink]], ["flex-basis", [basisOf(numbers, parts.find((part) => part.type !== "Number"))]]];
};

const WEIGHTS = /^(?:bold|bolder|lighter)$/u;
const SIZES = /^(?:xx-small|x-small|small|medium|large|x-large|xx-large)$/u;

const isSize = (part: CssPart): boolean => (isLength(part) && part.type !== "Number") || SIZES.test(wordOf(part) ?? "");

/** What comes before the size in a `font`: a style and a weight, in any order. */
const fontStyle = (parts: readonly CssPart[]): Longhand[] => {
  const weight = parts.find((part) => part.type === "Number" || WEIGHTS.test(wordOf(part) ?? ""));
  const style = parts.find((part) => /^(?:italic|oblique)$/u.test(wordOf(part) ?? ""));
  return [["font-style", [style ?? word("normal")]], ["font-weight", [weight ?? word("normal")]]];
};

const font = (parts: readonly CssPart[]): Longhand[] => {
  const at = parts.findIndex(isSize);
  const size = parts[at];
  const slash = parts[at + 1];
  const hasLeading = slash !== undefined && isOperator(slash, "/");
  const families = parts.slice(at + (hasLeading ? 3 : 1));
  if (size === undefined || families.length === 0) throw new Unfit(`"${textOfAll(parts)}" is not a style, a weight, a size/line-height and fonts, such as 700 64px/1.1 "Avenir Next", sans-serif`);
  const leading = hasLeading ? parts[at + 2] : undefined;
  return [...fontStyle(parts.slice(0, at)), ["font-size", [size]], ["line-height", [leading ?? word("normal")]], ["font-family", families]];
};

const DRAWN = /^(?:none|underline|line-through|overline)$/u;
const LINE_STYLES = /^(?:solid|double|dotted|dashed|wavy)$/u;

const decoration = (parts: readonly CssPart[]): Longhand[] => {
  const line = parts.find((part) => DRAWN.test(wordOf(part) ?? ""));
  const width = parts.find((part) => isLength(part) || /^(?:auto|from-font)$/u.test(wordOf(part) ?? ""));
  const style = parts.find((part) => LINE_STYLES.test(wordOf(part) ?? ""));
  const color = parts.find((part) => part !== line && part !== width && part !== style);
  return [["text-decoration", [line ?? word("none")]], ...(style ? [["text-decoration-style", [style]] satisfies Longhand] : []), ...(color ? [["text-decoration-color", [color]] satisfies Longhand] : []), ...(width ? [["text-decoration-thickness", [width]] satisfies Longhand] : [])];
};

const listStyle = (parts: readonly CssPart[]): Longhand[] => [["list-style-type", [parts.find((part) => !/^(?:inside|outside)$/u.test(wordOf(part) ?? "")) ?? word("disc")]]];

const flow = (parts: readonly CssPart[]): Longhand[] => parts.map((part) => [/wrap/u.test(wordOf(part) ?? "") ? "flex-wrap" : "flex-direction", [part]]);

const turn = (parts: readonly CssPart[]): Longhand[] => [["transform", wordOf(parts[0]) === "none" ? [word("none")] : [{ type: "Function", name: "rotate", children: [...parts] }]]];

const renamed = (name: string) => (parts: readonly CssPart[]): Longhand[] => [[name, [...parts]]];

/** A corner whose two radii are not the same is none that is kept. */
const corners = (parts: readonly CssPart[]): Longhand[] => {
  if (splitAt(parts, "/").length > 1) throw new Unfit(`"${textOfAll(parts)}" has corners that are not round: write 1 to 4 values in px or %`);
  return four(CORNERS.map((corner) => `border-${corner}-radius`))(parts);
};

const eachSide = (name: string): string[] => SIDES.map((side) => `${name}-${side}`);

const ofBorder = (part: string): string[] => SIDES.map((side) => `border-${side}-${part}`);

interface Shorthand {
  longhands: readonly string[];
  read: (parts: readonly CssPart[]) => Longhand[];
}

const fourth = (names: readonly string[]): Shorthand => ({ longhands: names, read: four(names) });

const pair = (first: string, second: string): Shorthand => ({ longhands: [first, second], read: two(first, second) });

const borderOf = (sides: readonly string[]): Shorthand => ({ longhands: sides.flatMap((side) => ["width", "style", "color"].map((part) => `border-${side}-${part}`)), read: border(sides) });

const alias = (name: string): Shorthand => ({ longhands: [name], read: renamed(name) });

const SHORTHANDS: Readonly<Record<string, Shorthand>> = {
  margin: fourth(eachSide("margin")),
  padding: fourth(eachSide("padding")),
  inset: fourth(SIDES),
  "border-radius": { longhands: CORNERS.map((corner) => `border-${corner}-radius`), read: corners },
  "border-width": fourth(ofBorder("width")),
  "border-style": fourth(ofBorder("style")),
  "border-color": fourth(ofBorder("color")),
  border: borderOf(SIDES),
  ...Object.fromEntries(SIDES.map((side) => [`border-${side}`, borderOf([side])])),
  gap: pair("row-gap", "column-gap"),
  "grid-gap": pair("row-gap", "column-gap"),
  "place-items": pair("align-items", "justify-items"),
  "place-content": pair("align-content", "justify-content"),
  "place-self": pair("align-self", "justify-self"),
  flex: { longhands: ["flex-grow", "flex-shrink", "flex-basis"], read: flex },
  "flex-flow": { longhands: ["flex-direction", "flex-wrap"], read: flow },
  font: { longhands: ["font-style", "font-weight", "font-size", "line-height", "font-family"], read: font },
  "text-decoration": { longhands: ["text-decoration", "text-decoration-color", "text-decoration-thickness"], read: decoration },
  "text-decoration-line": alias("text-decoration"),
  "list-style": { longhands: ["list-style-type"], read: listStyle },
  background: { longhands: ["background-color", "background-image", "background-position", "background-size", "background-repeat"], read: backgroundParts },
  rotate: { longhands: ["transform"], read: turn },
};

const WIDE = /^(?:inherit|initial|unset|revert)$/u;

/** The word that stands for the value of something else, such as `inherit`, when a value is one. */
export const wideWord = (parts: readonly CssPart[]): string | undefined => {
  const name = parts.length === 1 ? wordOf(parts[0]) : undefined;
  return name !== undefined && WIDE.test(name) ? name : undefined;
};

/** The properties that a declaration sets, a shorthand as all that it stands for. Throws `Unfit`. */
export const longhandsOf = (name: string, parts: CssPart[]): Longhand[] => {
  const shorthand = Object.hasOwn(SHORTHANDS, name) ? SHORTHANDS[name] : undefined;
  if (shorthand === undefined) return [[name, parts]];
  return wideWord(parts) === undefined ? shorthand.read(parts) : shorthand.longhands.map((longhand) => [longhand, parts]);
};
