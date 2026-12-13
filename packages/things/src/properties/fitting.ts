import type { Rule } from "./rule.js";

/** The rules of some attributes. */
export type Rules<A> = { readonly [N in keyof A]-?: Rule<NonNullable<A[N]>> };

/** What is held under names, and what each may be. */
interface Held<A> {
  names: readonly (keyof A & string)[];
  rules: Rules<A>;
  held: ReadonlyMap<string, unknown>;
}

const keep = <A, N extends keyof A>(kept: Partial<A>, { name, value, rule }: { name: N; value: unknown; rule: Rule<NonNullable<A[N]>> }): void => {
  if (rule.allows(value)) kept[name] = value;
};

/** What is held that may be, and nothing else: an entry can be left from another kind, before this one. */
export const fitting = <A>({ names, rules, held }: Held<A>): Partial<A> => {
  const kept: Partial<A> = {};
  for (const name of names) keep(kept, { name, value: held.get(name), rule: rules[name] });
  return kept;
};
