import { isStyleName } from "../../properties/check.js";
import { type Style, type StyleName, STYLES } from "../../properties/styles.js";
import { type CssPart, textOfAll, wordOf } from "../css/nodes.js";
import type { Declaration } from "../css/sheet.js";
import { orUnfit, Unfit } from "../faults/faults.js";
import { numberText, type Surroundings } from "../values/amount.js";
import { backingOf, type BackgroundParts } from "../values/background.js";
import { valueText } from "../values/read.js";
import { SIDES, wideWord } from "../values/shorthands.js";
import { INHERITED, type InheritedName, INITIAL, isInherited } from "./base.js";
import type { LookEntry, Environment, Look, Misfit } from "./look.js";
import type { Variables } from "./variables.js";
import type { Winner } from "./winners.js";

interface Resolving {
  winners: Map<string, Winner>;
  look: Look;
  surroundings: Surroundings;
}

const taken = (winners: Map<string, Winner>, name: string): Winner | undefined => {
  const winner = winners.get(name);
  winners.delete(name);
  return winner;
};

const misfitOf = (name: string, { declaration, unfit }: { declaration: Declaration; unfit: Unfit }): Misfit => {
  const code = unfit.code === "token_none" || unfit.code === "css_form" || unfit.code === "limit" ? unfit.code : "style_value";
  return { name, code, declaration, message: unfit.message };
};

const entryOf = ({ declaration, rule, isOwn }: Winner, value: string): LookEntry => ({ value, isOwn, declaration, ...(rule && { rule }) });

/** The value that `inherit` and its like stand for. */
const wideValue = (name: StyleName, { word, around }: { word: string; around: Environment }): string => {
  const held = around.own[name] ?? (isInherited(name) ? around.inherited[name] : INITIAL[name]);
  return word === "inherit" || (word !== "initial" && isInherited(name)) ? held : INITIAL[name];
};

const setValue = (name: StyleName, { winner, resolving: { look, surroundings } }: { winner: Winner; resolving: Resolving }): void => {
  const { parts, declaration } = winner;
  const value = parts instanceof Unfit ? parts : orUnfit(() => readValue(name, { parts, surroundings, around: look.around }));
  if (value instanceof Unfit) look.misfits.push(misfitOf(name, { declaration, unfit: value }));
  else look.entries.set(name, entryOf(winner, value));
};

const readValue = (name: StyleName, { parts, surroundings, around }: { parts: CssPart[]; surroundings: Surroundings; around: Environment }): string => {
  const word = wideWord(parts);
  return word === undefined ? valueText(name, { parts, around: surroundings }) : wideValue(name, { word, around });
};

const DISPLAYS = /^(?:inline-)?(?:flex|grid)$|^block$/u;

/** The display of CSS, which a slide keeps only when it lays out what is in an element. */
const setDisplay = ({ winners, look }: Resolving): void => {
  const winner = taken(winners, "display");
  if (winner === undefined) return;
  if (winner.parts instanceof Unfit) {
    look.misfits.push(misfitOf("display", { declaration: winner.declaration, unfit: winner.parts }));
    return;
  }
  look.display = wordOf(winner.parts[0]) ?? textOfAll(winner.parts);
  if (DISPLAYS.test(look.display)) look.entries.set("display", entryOf(winner, look.display.replace("inline-", "")));
  else look.strays.set("display", { name: "display", parts: winner.parts, declaration: winner.declaration });
};

const setPosition = (resolving: Resolving): void => {
  const winner = taken(resolving.winners, "position");
  if (winner === undefined || (!(winner.parts instanceof Unfit) && wordOf(winner.parts[0]) === "static")) return;
  setValue("position", { winner, resolving });
  resolving.look.isPositioned = resolving.look.entries.has("position");
};

const EDGE_WIDTHS: Readonly<Record<string, string>> = { thin: "1px", medium: "3px", thick: "5px" };

const partsIn = (winner: Winner | undefined): CssPart[] => {
  if (winner?.parts instanceof Unfit) throw winner.parts;
  const parts = winner?.parts ?? [];
  const word = wideWord(parts);
  if (word === "inherit") throw new Unfit("inherit is not read here: write the value itself");
  return word === undefined ? parts : [];
};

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
const setEdges = ({ winners, look, surroundings }: Resolving): void => {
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

const setBackground = ({ winners, look, surroundings }: Resolving): void => {
  const given = BACKINGS.map((name) => ({ name, winner: taken(winners, `background-${name}`) }));
  const image = given.find(({ name }) => name === "image")?.winner;
  const isPlain = image === undefined || (!(image.parts instanceof Unfit) && /^(?:none|initial)$/u.test(wordOf(image.parts[0]) ?? ""));
  const winner = isPlain ? given[0]?.winner : image;
  if (winner === undefined) return;
  const backing = orUnfit(() => backingOf(Object.fromEntries(given.map((one) => [one.name, partsIn(one.winner)])), surroundings));
  if (backing instanceof Unfit) {
    look.misfits.push(misfitOf("background", { declaration: winner.declaration, unfit: backing }));
    return;
  }
  const gradients = backing.layers.flatMap((layer) => ("gradient" in layer ? [layer.gradient] : []));
  const hasPicture = gradients.length < backing.layers.length;
  look.behind = hasPicture ? backing.layers : [];
  const colour = backing.colour ?? (gradients.length === 0 || hasPicture ? "transparent" : undefined);
  const value = [...(hasPicture ? [] : gradients), ...(colour === undefined ? [] : [colour])].join(", ");
  if (STYLES.background.allows(value)) look.entries.set("background", entryOf(winner, value));
  else look.misfits.push({ name: "background", code: "style_value", message: "", declaration: winner.declaration });
};

const setRest = (resolving: Resolving): void => {
  for (const [name, winner] of resolving.winners) {
    if (isStyleName(name)) setValue(name, { winner, resolving });
    else if (winner.parts instanceof Unfit) resolving.look.misfits.push(misfitOf(name, { declaration: winner.declaration, unfit: winner.parts }));
    else resolving.look.strays.set(name, { name, parts: winner.parts, declaration: winner.declaration });
  }
};

const pxOf = (value: string): number => Number.parseFloat(value);

/** What a value is for the elements in the one that has it: em are of its own font's size. */
const passedOn = (name: InheritedName, { value, size }: { value: string; size: number }): string => (name === "letter-spacing" && value.endsWith("em") ? `${numberText(pxOf(value) * size)}px` : value);

const environmentOf = ({ entries, around }: Look, variables: Variables): Environment => {
  const size = pxOf(entries.get("font-size")?.value ?? around.inherited["font-size"]);
  const held = (name: InheritedName): string => {
    const value = entries.get(name)?.value;
    return value === undefined ? around.inherited[name] : passedOn(name, { value, size });
  };
  return {
    inherited: inheritedFrom(held),
    own: Object.fromEntries([...entries].map(([name, { value }]) => [name, value])),
    variables,
  };
};

/** The inherited properties, each as a function gives it. */
export const inheritedFrom = (valueFor: (name: InheritedName) => string): Record<InheritedName, string> => {
  const inherited = Object.fromEntries(INHERITED.map((name) => [name, valueFor(name)]));
  return { ...INITIAL, ...inherited };
};

/** What HTML says of a tag, with its sizes in px of the words around it. */
export const baseIn = (tagLook: Style, around: Environment): Style => {
  const size = tagLook["font-size"];
  return size === undefined ? tagLook : { ...tagLook, "font-size": `${numberText(pxOf(size) * pxOf(around.inherited["font-size"]))}px` };
};

interface Resolved {
  winners: Map<string, Winner>;
  tagLook: Style;
  display: string;
  around: Environment;
  variables: Variables;
  canvas: Surroundings["canvas"];
}

const withBase = (look: Look): void => {
  for (const [name, value] of Object.entries(baseIn(look.tagLook, look.around))) {
    if (isStyleName(name) && !look.entries.has(name)) look.entries.set(name, { value, isOwn: false });
  }
};

/** The look of an element from the declarations that stand for it. */
export const lookOf = ({ winners, tagLook, display, around, variables, canvas }: Resolved): Look => {
  const look: Look = { entries: new Map(), strays: new Map(), misfits: [], display, isPositioned: false, behind: [], tagLook, environment: around, around };
  const outer: Resolving = { winners, look, surroundings: { size: pxOf(around.inherited["font-size"]), colour: around.inherited.color, canvas } };
  const [size, color] = [taken(winners, "font-size"), taken(winners, "color")];
  if (size !== undefined) setValue("font-size", { winner: size, resolving: outer });
  if (color !== undefined) setValue("color", { winner: color, resolving: outer });
  withBase(look);
  const { inherited } = environmentOf(look, variables);
  const resolving: Resolving = { winners, look, surroundings: { size: pxOf(inherited["font-size"]), colour: inherited.color, canvas } };
  setDisplay(resolving);
  setPosition(resolving);
  setEdges(resolving);
  setBackground(resolving);
  setRest(resolving);
  look.environment = environmentOf(look, variables);
  return look;
};
