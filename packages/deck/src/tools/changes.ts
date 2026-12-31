import { deckLine, elementLine, sectionLines, slideLines } from "./lines.js";
import { elementsIn, type OpenSlide, type Snapshot, within } from "./snapshot.js";
import { slideIn } from "./targets.js";

/** A deck as it was, and as it is now. */
export interface DeckChange {
  was: Snapshot;
  now: Snapshot;
}

/** Both sides as text, when they differ. */
const unlessSame = ([was, now]: [string, string], line: string): string[] => (was === now ? [] : [line]);

const orderIn = ({ slides }: Snapshot): string => `@order ${[...slides.keys()].join(" ")}`;

const themeIn = ({ deck: { theme, layouts } }: Snapshot): string => JSON.stringify([theme, layouts]);

/** The lines of the sections that are new or changed, and the ids of those that are gone. */
const changedSections = ({ was, now }: DeckChange): string[] => {
  const [before, after] = [sectionLines(was), sectionLines(now)];
  return [...[...after].flatMap(([id, line]) => (before.get(id) === line ? [] : [line])), ...[...before.keys()].filter((id) => !after.has(id)).map((id) => `@gone ${id}`)];
};

/** The line of each element of a slide. */
const linesOn = (open: OpenSlide): string[] => within(open.slide.elements).map((one) => elementLine(open, one));

/** The lines of the elements of a slide that was there that are new, changed, or were on another slide. */
const changedOn = ({ was, now }: DeckChange, id: string): string[] => {
  const before = was.slides.get(id);
  const after = slideIn(now, id);
  if (before === undefined || before === after) return [];
  const known = new Set(linesOn(before));
  return linesOn(after).filter((line) => !known.has(line));
};

const isOn = (slides: ReadonlyMap<string, OpenSlide>, id: string): boolean => slides.has(id);

/** What was on a slide that is still there, and is on none now. */
const goneElements = ({ was, now }: DeckChange): string[] => {
  const there = elementsIn(now);
  return [...elementsIn(was)].filter(([id, { slide }]) => isOn(now.slides, slide) && !there.has(id)).map(([id]) => `@gone ${id}`);
};

/** A line for what is new, changed or gone. Empty when nothing is. */
export const changesText = (change: DeckChange): string => {
  const { was, now } = change;
  const [before, after] = [slideLines(was), slideLines(now)];
  return [
    ...unlessSame([deckLine(was), deckLine(now)], deckLine(now)),
    ...unlessSame([themeIn(was), themeIn(now)], "@theme changed"),
    ...unlessSame([orderIn(was), orderIn(now)], orderIn(now)),
    ...changedSections(change),
    ...[...after].flatMap(([id, line]) => (before.get(id) === line ? [] : [line]).concat(changedOn(change, id))),
    ...[...was.slides.keys()].filter((id) => !isOn(now.slides, id)).map((id) => `@gone ${id}`),
    ...goneElements(change),
  ].join("\n");
};
