import type { Theme } from "../../theme/theme.js";
import { functionIn, type CssPart, partsOf, splitAt, textOfAll } from "../css/nodes.js";
import type { Declaration } from "../css/sheet.js";
import type { Budget } from "../faults/budget.js";
import type { Place } from "../faults/faults.js";
import { TooMuch } from "../faults/too-much.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import { colourIn, valueText } from "../values/read.js";
import type { Surroundings } from "../values/amount.js";
import type { TokenKind, Tokens } from "./tokens.js";

/** What a custom property stands for, and its name in the theme when it is one of it. */
interface Variable {
  parts: CssPart[];
  /** How many parts it has, those in functions too. */
  size: number;
  token?: { kind: TokenKind; name: string };
  /** The name it has on the whole page. One word may be a font, which shows when a font is set to it. */
  word?: string;
}

export type Variables = ReadonlyMap<string, Variable>;

const MOST_PARTS = 1000;

/** How many parts there are, as far as anybody may write them. */
const sizeOf = (parts: readonly CssPart[], place?: Place): number => {
  let size = parts.length;
  for (const part of parts) {
    if (part.type === "Function" || part.type === "Parentheses") size += sizeOf(part.children, place);
    if (size > MOST_PARTS) throw new TooMuch(`A variable stands for more than ${String(MOST_PARTS)} values. Write what it is for, and not variables of variables`, place);
  }
  return size;
};

const reference = (name: string): CssPart => ({ type: "Function", name: "var", children: [{ type: "Identifier", name: `--${name}` }] });

/** The variables that a theme gives every slide. */
export const themeVariables = ({ colors, fonts }: Pick<Theme, TokenKind>): Variables =>
  new Map(
    Object.entries({ colors, fonts } satisfies Record<TokenKind, Record<string, string>>).flatMap(([kind, held]) =>
      Object.entries(held).map(([name, value]) => [`--${name}`, { parts: partsOf(value), size: 1, token: { kind: kind === "fonts" ? "fonts" : "colors", name } }] satisfies [string, Variable]),
    ),
  );

const VARIABLE = /^var$/iu;

const NOWHERE: Surroundings = { size: 16, weight: "400", colour: "#000000", canvas: { width: 0, height: 0 } };

const familyOf = (parts: readonly CssPart[]): string | undefined => {
  const family = orUnfit(() => valueText("font-family", { parts, around: NOWHERE }));
  return family instanceof Unfit ? undefined : family;
};

const named = (variables: Variables): string => {
  const names = [...variables.keys()];
  return names.length === 0 ? "none is set" : `there are ${names.slice(0, 30).join(", ")}`;
};

/** To read one part of a value takes about as long as to try this many rules. */
const STEPS_OF_PART = 10;

/** Puts what each `var()` stands for in its place. One of the theme stays, so that a change of the theme reaches it. */
export class Expander {
  readonly #budget: Budget;
  readonly #tokens: Tokens;
  readonly #parts = new Map<string, CssPart[]>();

  constructor({ budget, tokens }: { budget: Budget; tokens: Tokens }) {
    this.#budget = budget;
    this.#tokens = tokens;
  }

  /** The parts of a value, which are read once however many elements have it. */
  partsOf(text: string): CssPart[] {
    const parts = this.#parts.get(text) ?? partsOf(text);
    this.#parts.set(text, parts);
    return parts;
  }

  /** Counts the variables that an element has, its own and those around it. */
  countVariables(count: number): void {
    this.#budget.spend("variables", count);
  }

  /** Throws `Unfit` when a variable is not set and has nothing to stand for it. */
  expand(parts: readonly CssPart[], { variables, isFont }: { variables: Variables; isFont: boolean }): CssPart[] {
    this.#budget.spend("values", (parts.length + 1) * STEPS_OF_PART);
    return parts.flatMap((part): CssPart[] => {
      const variable = functionIn(part, VARIABLE);
      if (variable !== undefined) return this.#standIn(variable.children, { variables, isFont });
      if (part.type !== "Function" && part.type !== "Parentheses") return [part];
      return [{ ...part, children: this.expand(part.children, { variables, isFont }) }];
    });
  }

  #standIn(children: readonly CssPart[], { variables, isFont }: { variables: Variables; isFont: boolean }): CssPart[] {
    const [[key] = [], instead] = splitAt(children, ",");
    const name = key?.type === "Identifier" ? key.name : "";
    const variable = variables.get(name);
    if (variable !== undefined) return this.#valueOf(variable, isFont);
    if (instead === undefined) throw new Unfit(`var(${name}) is not set: ${named(variables)}`, "token_none");
    return this.expand(instead.flatMap((part) => (part.type === "Raw" ? partsOf(part.value) : [part])), { variables, isFont });
  }

  #valueOf(variable: Variable, isFont: boolean): CssPart[] {
    this.#budget.spend("variables", variable.size);
    const token = isFont ? (variable.token ?? this.#fontOf(variable)) : variable.token;
    return token !== undefined && (token.kind === "colors" || isFont) ? [reference(token.name)] : variable.parts;
  }

  #fontOf({ word, parts }: Variable): Variable["token"] {
    const name = word === undefined ? undefined : this.#tokens.nameFor("fonts", { name: word, value: familyOf(parts) ?? "" });
    return name === undefined ? undefined : { kind: "fonts", name };
  }
}

export interface Setting {
  variables: Variables;
  declarations: readonly Declaration[];
  /** Where the names of the theme are kept, when these are set on the whole page. */
  tokens: Tokens | undefined;
  expander: Expander;
}

const LIKELY_FONT = /[",]/u;

const tokenOf = (tokens: Tokens, { name, parts }: { name: string; parts: readonly CssPart[] }): Variable["token"] => {
  const colour = colourIn(parts, NOWHERE.colour);
  const color = colour === undefined ? undefined : tokens.nameFor("colors", { name, value: colour });
  if (color !== undefined) return { kind: "colors", name: color };
  const family = familyOf(parts) ?? "";
  const font = LIKELY_FONT.test(family) ? tokens.nameFor("fonts", { name, value: family }) : undefined;
  return font === undefined ? undefined : { kind: "fonts", name: font };
};

/** Sets what one variable needs before it, so that they may come in any order. One that leads to itself is not set. */
const setOne = (name: string, { setting, waiting, all }: { setting: Setting; waiting: Map<string, string>; all: Map<string, Variable> }): void => {
  const text = waiting.get(name);
  if (text === undefined) return;
  waiting.delete(name);
  all.delete(name);
  for (const [other] of text.matchAll(/--[\w-]+/gu)) setOne(other, { setting, waiting, all });
  const parts = orUnfit(() => setting.expander.expand(setting.expander.partsOf(text), { variables: all, isFont: false }));
  if (parts instanceof Unfit) return;
  const size = sizeOf(parts, setting.declarations[0]?.place);
  const token = setting.tokens && tokenOf(setting.tokens, { name: name.slice(2), parts });
  all.set(name, { parts, size, ...(token && { token }), ...(setting.tokens && { word: name.slice(2) }) });
};

const MOST_OWN = 500;

/** The variables of an element: those around it, and over them its own. */
export const variablesWith = (setting: Setting): Variables => {
  const own = setting.declarations.filter(({ name }) => name.startsWith("--"));
  if (own.length === 0) return setting.variables;
  if (own.length > MOST_OWN) throw new TooMuch(`One element has more than ${String(MOST_OWN)} variables. Set those that are used`, own[0]?.place);
  setting.expander.countVariables(setting.variables.size + own.length * STEPS_OF_PART);
  const all = new Map(setting.variables);
  const waiting = new Map(own.map(({ name, text }) => [name, text]));
  for (const name of own.map((one) => one.name)) setOne(name, { setting, waiting, all });
  return all;
};

/** A text with what its variables stand for, for an attribute of a drawing. Throws `Unfit`. */
export const expandedText = (text: string, { expander, variables }: { expander: Expander; variables: Variables }): string =>
  /\bvar\(/iu.test(text) ? textOfAll(expander.expand(expander.partsOf(text), { variables, isFont: /^\s*var\([^()]*\)\s*$/iu.test(text) })) : text;
