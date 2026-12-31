import type { Style } from "../properties/styles.js";
import type { Theme, ThemeStyle } from "../theme/theme.js";
import type { DeckChange } from "./changes.js";
import { classesIn } from "./layouts.js";
import { type StyledThing, lookedIn, someOf } from "./shared.js";

type Looks = ReadonlyMap<string, Style>;

/** The looks that a theme has for kinds, and for styles by their ids. */
const looksIn = ({ kinds, styles }: Theme): Looks => new Map([...Object.entries(kinds), ...styles.map(({ id, style }): [string, Style] => [`class/${id}`, style])]);

/** The properties that looks have, and had no value or another one before, by the look. */
const changedLooks = ([was, now]: [Looks, Looks]): Map<string, string[]> =>
  new Map([...now].map(([key, style]) => {
    const before = new Map<string, unknown>(Object.entries(was.get(key) ?? {}));
    return [key, Object.entries(style).filter(([name, value]) => before.get(name) !== value).map(([name]) => name)];
  }));

const sharedBy = ({ kind, classes }: StyledThing): (string | undefined)[] => [kind, ...classes.map((id) => `class/${id}`)];

/** What somebody has of their own, and had before the edit, where a look that they share is another now. */
const keptBy = (looked: StyledThing, { changed, before }: { changed: ReadonlyMap<string | undefined, string[]>; before: StyledThing | undefined }): string[] => {
  const shared = sharedBy(looked);
  return Object.keys(looked.style).filter((name) => before !== undefined && name in before.style && shared.some((key) => changed.get(key)?.includes(name) === true));
};

const keptIn = ({ was, now }: DeckChange): string[] => {
  const changed = changedLooks([looksIn(was.deck.theme), looksIn(now.deck.theme)]);
  const before = new Map(lookedIn(was).map((one) => [one.name, one]));
  const kept = lookedIn(now).map((one) => ({ one, names: keptBy(one, { changed, before: before.get(one.name) }) })).filter(({ names }) => names.length > 0);
  return kept.length === 0 ? [] : [`These keep what they have of their own over the theme: ${someOf(kept.map(({ one, names }) => `${one.name} ${names.join(" ")}`))}. Set it to null on them to let the theme through.`];
};

/** Who names a style: the slides and the elements that have it, and the layouts whose HTML does. */
const namersOf = (now: DeckChange["now"], { id, name }: ThemeStyle): string[] => [
  ...lookedIn(now).filter(({ classes }) => classes.includes(id)).map((one) => one.name),
  ...Object.entries(now.deck.layouts).filter(([, html]) => classesIn(html).has(name)).map(([layout]) => `the layout ${layout}`),
];

const goneIn = ({ was, now }: DeckChange): string[] => {
  const there = new Set(now.deck.theme.styles.map(({ id }) => id));
  const gone = was.deck.theme.styles.filter(({ id }) => !there.has(id));
  return gone.flatMap((style) => {
    const users = namersOf(now, style);
    return users.length === 0 ? [] : [`The style ${style.name} is gone, and these had it: ${someOf(users)}.`];
  });
};

/** What a change of the theme does that is not seen in the theme. */
export const themeNotices = (change: DeckChange): string[] => [...keptIn(change), ...goneIn(change)];
