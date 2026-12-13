import type { DeckReading } from "../deck/deck.js";
import type { DeckChange } from "./changes.js";

/** What slides share by naming it. */
const namedIn = ({ theme: { colors, fonts, styles } }: DeckReading): Map<string, string> =>
  new Map([...Object.entries({ ...colors, ...fonts }), ...styles.map(({ id, style }): [string, string] => [`style ${id}`, JSON.stringify(style)])]);

/** What every slide has without naming it. */
const commonIn = ({ theme: { kinds }, attributes: { size } }: DeckReading): string => JSON.stringify([kinds, size]);

/** Whether slides that were there may look different although nobody wrote to them. A name that is new is on none of them. */
const isRestyled = ({ was, now }: DeckChange): boolean => {
  const after = namedIn(now.deck);
  return commonIn(was.deck) !== commonIn(now.deck) || [...namedIn(was.deck)].some(([name, look]) => after.get(name) !== look);
};

/** The slides that an edit made or changed. A change of what they share changes them all. */
export const touchedIn = (change: DeckChange): string[] => {
  const { was, now } = change;
  const all = [...now.slides];
  const touched = isRestyled(change) ? all : all.filter(([id, { hash }]) => was.slides.get(id)?.hash !== hash);
  return touched.map(([id]) => id);
};
