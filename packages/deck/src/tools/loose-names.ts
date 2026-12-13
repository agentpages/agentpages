import type { DeckChange } from "./changes.js";
import { refusedFor } from "./refused.js";
import { lookedIn, someOf } from "./shared.js";
import type { Snapshot } from "./snapshot.js";

/** What people read, which may say `var(--name)` and mean nothing by it. */
const READ = new Set(["text", "csv"]);

const namesIn = (value: unknown): string[] => {
  const written = JSON.stringify([value], (key, held: unknown) => (READ.has(key) ? undefined : held));
  return [...new Set([...written.matchAll(/var\(--([\w-]+)\)/gu)].map(([, name = ""]) => name))];
};

const namesOf = ({ deck: { theme } }: Snapshot): string[] => [...Object.keys(theme.colors), ...Object.keys(theme.fonts)];

/** Who names a colour or a font that the theme does not have: the users of each such name. */
const looseIn = (snapshot: Snapshot): Map<string, Set<string>> => {
  const { deck: { theme } } = snapshot;
  const there = new Set(namesOf(snapshot));
  const loose = new Map<string, Set<string>>();
  const users = [...Object.entries(snapshot.deck.layouts).map(([name, named]) => ({ name: `the layout ${name}`, named })), ...Object.entries(theme.kinds).map(([kind, named]) => ({ name: `the kind ${kind}`, named })), ...theme.styles.map(({ name, style }) => ({ name: `the style ${name}`, named: style })), ...lookedIn(snapshot)];
  for (const { name: user, named } of users) {
    for (const name of namesIn(named).filter((one) => !there.has(one))) loose.set(name, (loose.get(name) ?? new Set()).add(user));
  }
  return loose;
};

/** Refuses an edit that leaves somebody with the name of a colour or a font that is none, unless it was so before. */
export const mustHaveNames = ({ was, now }: DeckChange): void => {
  const before = looseIn(was);
  for (const [name, users] of looseIn(now)) {
    const fresh = [...users].filter((user) => before.get(name)?.has(user) !== true);
    if (fresh.length > 0) throw refusedFor("token_none", `The theme has no colour or font --${name} after this edit, and these name it: ${someOf(fresh)}. There are: ${namesOf(now).join(", ")}. Name one of those, or set ${name} in colors or fonts of the theme in the same edit.`);
  }
};
