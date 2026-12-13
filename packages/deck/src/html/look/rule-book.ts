import type { Theme } from "../../theme/theme.js";
import { Matcher } from "../css/match.js";
import { isPlain, subjectOf } from "../css/selector.js";
import { type SheetRule, rulesIn } from "../css/sheet.js";
import type { Budget } from "../faults/budget.js";
import type { Faults } from "../faults/faults.js";
import { attributeOf, type TagNode, type TextNode } from "../source/nodes.js";
import type { Surroundings } from "../values/amount.js";
import { themeCss } from "../write/css.js";
import type { Reaching } from "./winners.js";

/** What elements are given their look by. */
export interface Styling {
  theme: Theme;
  /** What is in each `<style>`. */
  sheets: readonly TextNode[];
  canvas: Surroundings["canvas"];
  faults: Faults;
}

/** To read an element takes about as long as to try this many rules. */
const STEPS_OF_ELEMENT = 60;

/** And each letter of CSS, on its own. */
const STEPS_OF_LETTER = 4;

/** What a rule must find on an element, to look up those that may fit it. */
const keyOf = (rule: SheetRule): string => {
  const [key = "any"] = subjectOf(rule.selector).flatMap((test) => (test.is === "id" || test.is === "class" || test.is === "tag" ? [`${test.is} ${test.name}`] : []));
  return key;
};

const keysOf = (node: TagNode): string[] => [`id ${String(attributeOf(node, "id"))}`, ...node.classes.map((name) => `class ${name}`), `tag ${node.tag.toLowerCase()}`, "any"];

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
    for (const { text } of sheets) this.spendCss(text);
    this.own = sheets.flatMap(({ text, place }) => rulesIn({ css: text, place, faults }));
    const ofTheme = rulesIn({ css: themeCss({ ...theme, colors: {}, fonts: {} }, ":root"), place: { line: 1, column: 1 }, faults });
    const redefined = new Set(this.own.filter(({ selector }) => isPlain(selector)).map(keyOf));
    const held = ofTheme.filter((rule) => !redefined.has(keyOf(rule)));
    for (const [order, rule] of [...held, ...this.own].entries()) this.#held(keyOf(rule)).push({ rule, order });
  }

  /** Counts the letters of some CSS. */
  spendCss(css: string): void {
    this.#budget.spend("css", css.length * STEPS_OF_LETTER);
  }

  /** What the rules say of an element, or of what they put before or after it. */
  reaching(node: TagNode, pseudo: "before" | "after" | undefined): Reaching[] {
    this.#budget.spend("elements", STEPS_OF_ELEMENT);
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
