import { STYLES } from "../../properties/styles.js";
import { type CssPart, wordOf } from "../css/nodes.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import type { Surroundings } from "../values/amount.js";
import { type Backing, backingOf, type BackgroundParts } from "../values/background.js";
import { valueText } from "../values/read.js";
import { SIDES } from "../values/shorthands.js";
import { entryOf, misfitOf, partsIn, type Resolving, taken } from "./settle.js";
import type { Winner } from "./winners.js";

const EDGE_WIDTHS: Readonly<Record<string, string>> = { thin: "1px", medium: "3px", thick: "5px" };

const widthParts = (parts: CssPart[]): CssPart[] => {
  const width = EDGE_WIDTHS[wordOf(parts[0]) ?? (parts.length === 0 ? "medium" : "")];
  return width === undefined ? parts : [{ type: "Dimension", value: width.slice(0, -2), unit: "px" }];
};

const edgeText = (side: (typeof SIDES)[number], { parts, surroundings }: { parts: [Winner | undefined, Winner | undefined, Winner | undefined]; surroundings: Surroundings }): string => {
  const [width, style, color] = [partsIn(parts[0]), partsIn(parts[1]), partsIn(parts[2])];
  const stroke = wordOf(style[0]) ?? "none";
  if (stroke === "none" || stroke === "hidden") return "none";
  const colour: CssPart[] = color.length === 0 ? [{ type: "Identifier", name: "currentcolor" }] : color;
  return valueText(`border-${side}`, { parts: [...widthParts(width), ...style, ...colour], around: surroundings });
};

/** One side of a border is a property, whatever sets its width, its style and its colour. */
export const setEdges = ({ winners, look, surroundings }: Resolving): void => {
  for (const side of SIDES) {
    const [width, style, color] = [taken(winners, `border-${side}-width`), taken(winners, `border-${side}-style`), taken(winners, `border-${side}-color`)];
    const given = [style, width, color].filter((winner) => winner !== undefined);
    const [first] = given;
    if (first === undefined) continue;
    const value = orUnfit(() => edgeText(side, { parts: [width, style, color], surroundings }));
    const { rule, ...plain } = { ...first, isOwn: given.some(({ isOwn }) => isOwn) };
    const isOfOneRule = given.every((winner) => winner.rule === rule);
    if (value instanceof Unfit) look.misfits.push(misfitOf(`border-${side}`, { declaration: first.declaration, unfit: value }));
    else look.entries.set(`border-${side}`, entryOf({ ...plain, ...(isOfOneRule && rule && { rule }) }, value));
  }
};

const BACKINGS = ["color", "image", "position", "size", "repeat"] as const satisfies readonly (keyof BackgroundParts)[];

type Given = { name: (typeof BACKINGS)[number]; winner: Winner | undefined }[];

const isNoImage = ({ parts }: Winner): boolean => !(parts instanceof Unfit) && /^(?:none|initial)$/u.test(wordOf(parts[0]) ?? "");

/** The declaration that says most of what is behind an element: that of its picture or gradient, if there is one. */
const foremost = (given: Given): Winner | undefined => {
  const winnerOf = (wanted: string): Winner | undefined => given.find(({ name }) => name === wanted)?.winner;
  const image = winnerOf("image");
  return image === undefined || isNoImage(image) ? winnerOf("color") : image;
};

/** The gradients and the colour of an element. A picture is no property, and takes the gradients with it. */
const backgroundText = ({ layers, colour }: Backing): string => {
  const gradients = layers.flatMap((layer) => ("gradient" in layer ? [layer.gradient] : []));
  if (gradients.length === 0 || gradients.length < layers.length) return colour ?? "transparent";
  return [...gradients, ...(colour === undefined ? [] : [colour])].join(", ");
};

const checked = (text: string): string => {
  if (!STYLES.background.allows(text)) throw new Unfit("");
  return text;
};

/** What is behind an element is one property, whatever sets its colour and its layers. */
export const setBackground = ({ winners, look, surroundings }: Resolving): void => {
  const given: Given = BACKINGS.map((name) => ({ name, winner: taken(winners, `background-${name}`) }));
  const winner = foremost(given);
  if (winner === undefined) return;
  const read = orUnfit(() => {
    const backing = backingOf(Object.fromEntries(given.map((one) => [one.name, partsIn(one.winner)])), surroundings);
    return { layers: backing.layers, text: checked(backgroundText(backing)) };
  });
  if (read instanceof Unfit) {
    look.misfits.push(misfitOf("background", { declaration: winner.declaration, unfit: read }));
    return;
  }
  look.behind = read.layers.some((layer) => "picture" in layer) ? read.layers : [];
  look.entries.set("background", entryOf(winner, read.text));
};
