import type { Theme } from "../../theme/theme.js";
import { Matcher } from "../css/match.js";
import { plainOf, subjectOf } from "../css/selector.js";
import { type SheetRule, rulesIn } from "../css/sheet.js";
import type { Budget } from "../faults/budget.js";
import type { Faults } from "../faults/faults.js";
import { attributeOf, type TagNode } from "../source/nodes.js";
import type { Surroundings } from "../values/amount.js";
import { themeCss } from "../write/css.js";
import type { Reaching } from "./winners.js";

/** What elements are given their look by. */
export interface Styling {
  theme: Theme;
  sheets: readonly TagNode[];
  canvas: Surroundings["canvas"];
  faults: Faults;
}

/** To read an element takes about as long as to try this many rules. */
const STEPS_OF_ELEMENT = 60;

/** And each letter of CSS, on its own. */
const STEPS_OF_LETTER = 4;

/** What a rule must find on an element, to look up those that may fit it. */
const keyOf = (rule: SheetRule): string => {
  const named = subjectOf(rule.selector).find(({ is }) => is === "id" || is === "class" || is === "tag");
  return named !== undefined && "name" in named ? `${named.is} ${named.name}` : "any";
};

const keysOf = (node: TagNode): string[] => [`id ${node.attributes.get("id")?.value ?? ""}`, ...node.classes.map((name) => `class ${name}`), `tag ${node.tag.toLowerCase()}`, "any"];

const defines = (one: SheetRule, other: SheetRule): boolean => {
  const [plain, wanted] = [plainOf(one.selector), plainOf(other.selector)];
  return plain !== undefined && plain.is === wanted?.is && plain.name === wanted.name;
};

/** What a rule says, as it reaches an element. */
export const reachingOf = (rule: SheetRule): Reaching[] => rule.declarations.map((declaration) => ({ declaration, weight: rule.selector.weight, isOwn: false, rule }));

/** The rules of the theme and those of the stylesheets over them, by what they are for. */
export class RuleBook {
  /** Those of the stylesheets, in their order. */
  readonly own: readonly SheetRule[];
  readonly #byKey = new Map<string, { rule: SheetRule; order: number }[]>();
  readonly #matcher: Matcher;
  readonly #budget: Budget;

  constructor({ theme, sheets, faults }: Styling, budget: Budget) {
    this.#budget = budget;
    this.#matcher = new Matcher(budget);
    const texts = sheets.flatMap(({ children }) => children).filter((child) => "text" in child);
    for (const { text } of texts) budget.spend("css", text.length * STEPS_OF_LETTER);
    this.own = texts.flatMap(({ text, place }) => rulesIn({ css: text, place, faults }));
    const ofTheme = rulesIn({ css: themeCss({ ...theme, colors: {}, fonts: {} }, ":root"), place: { line: 1, column: 1 }, faults });
    const held = ofTheme.filter((rule) => !this.own.some((own) => defines(own, rule)));
    for (const [order, rule] of [...held, ...this.own].entries()) this.#held(keyOf(rule)).push({ rule, order });
  }

  /** What the rules say of an element, or of what they put before or after it. */
  reaching(node: TagNode, pseudo: "before" | "after" | undefined): Reaching[] {
    this.#budget.spend("elements", STEPS_OF_ELEMENT);
    this.#budget.spend("css", (pseudo === undefined ? (attributeOf(node, "style")?.length ?? 0) : 0) * STEPS_OF_LETTER);
    return keysOf(node)
      .flatMap((key) => this.#byKey.get(key) ?? [])
      .filter(({ rule: { selector } }) => selector.pseudo === pseudo && this.#matcher.matches(selector, node))
      .toSorted((one, other) => one.order - other.order)
      .flatMap(({ rule }) => reachingOf(rule));
  }

  #held(key: string): { rule: SheetRule; order: number }[] {
    const held = this.#byKey.get(key) ?? [];
    this.#byKey.set(key, held);
    return held;
  }
}
