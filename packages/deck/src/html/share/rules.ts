import { plainOf, subjectOf, type Test } from "../css/selector.js";
import type { SheetRule } from "../css/sheet.js";

const nameIn = (tests: readonly Test[]): string | undefined => {
  const names = tests.map((test) => (test.is === "class" || test.is === "tag" ? test.name : undefined));
  return names.includes(undefined) ? undefined : names.join("-");
};

/** What a look is called that an element has by where it is: `.stat b` gives it the name `stat-b`. */
export const placedName = ({ selector }: SheetRule): string | undefined => {
  const isByTag = subjectOf(selector).every(({ is }) => is === "tag");
  if (selector.compounds.length < 2 || selector.pseudo !== undefined || !isByTag) return undefined;
  const names = selector.compounds.map(({ tests }) => nameIn(tests));
  return names.includes(undefined) ? undefined : names.join("-");
};

/** What a rule is for, as the keys of the groups that share it. */
const keysOf = (rule: SheetRule): string[] => {
  const named = subjectOf(rule.selector).flatMap((test) => (test.is === "class" || test.is === "tag" ? [`${test.is} ${test.name}`] : []));
  const placed = placedName(rule);
  return placed === undefined ? named : [...named, `class ${placed}`];
};

/** The rules of the stylesheets, by the classes and the tags that they are for. */
export class SharedRules {
  readonly #keys = new Map<SheetRule, string[]>();
  readonly #orders = new Map<string, number>();
  readonly #plain = new Map<string, SheetRule[]>();

  constructor(rules: readonly SheetRule[]) {
    for (const [order, rule] of rules.entries()) this.#hold(rule, order);
  }

  isFor(rule: SheetRule, key: string): boolean {
    return this.#keys.get(rule)?.includes(key) === true;
  }

  /** Where the first rule for a key stands. What no rule is for comes last. */
  orderOf(key: string): number {
    return this.#orders.get(key) ?? this.#keys.size;
  }

  /** The rules that are for a key and nothing more. */
  plainFor(key: string): readonly SheetRule[] {
    return this.#plain.get(key) ?? [];
  }

  #hold(rule: SheetRule, order: number): void {
    const keys = keysOf(rule);
    this.#keys.set(rule, keys);
    for (const key of keys) if (!this.#orders.has(key)) this.#orders.set(key, order);
    const plain = plainOf(rule.selector);
    if (plain === undefined) return;
    const key = `${plain.is} ${plain.name}`;
    const held = this.#plain.get(key) ?? [];
    held.push(rule);
    this.#plain.set(key, held);
  }
}
