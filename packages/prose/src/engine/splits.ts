import * as Y from "yjs";
import { type Carried, carriedBy, carriedOf, type LetterId, splitOf } from "../model/split.js";
import { quoted } from "../model/text.js";
import { broughtBy } from "./admit.js";
import { elementsIn } from "./blocks.js";
import { fragmentOf, textElementsIn } from "./fold.js";
import { idOfType, itemsShown, letterIds, lettersShown, originsOf, wordsOf } from "./items.js";
import { coveredIn, type Run } from "./sweep.js";

/** A block that carried letters away from another, with its place among the blocks. */
interface Split {
  element: Y.XmlElement;
  rank: number;
  /** The client of whoever made the block, who wrote the copies in it. */
  creator: number;
  carried: Carried[];
}

/** Some letters of whoever made a block: those from clock `from` to clock `to`. */
interface Range {
  from: number;
  to: number;
}

/** Some letters of a text, by their place in it. */
interface Letters {
  text: Y.XmlText;
  at: number;
  length: number;
  words: string;
}

const isBroughtSplit = (struct: Y.Item | Y.GC | Y.Skip): boolean => struct instanceof Y.Item && !struct.deleted && struct.parentSub === "split";

/** Whether the first copy of some carried letters is in the block. What a block says it carried and does not hold, it did not carry. */
const isHeld =
  (yjs: Y.Doc, { element, creator }: Pick<Split, "element" | "creator">) =>
  ({ copy, length }: Carried): boolean => {
    if (copy + length > Y.getState(yjs.store, creator)) return false;
    const first = Y.getItem(yjs.store, Y.createID(creator, copy));
    return first instanceof Y.Item && first.parent instanceof Y.XmlText && first.parent.parent === element;
  };

const splitsIn = (yjs: Y.Doc): Split[] =>
  textElementsIn(fragmentOf(yjs)).flatMap((element, rank) => {
    const split: unknown = element.getAttribute("split");
    const creator = idOfType(element)?.client;
    if (typeof split !== "string" || creator === undefined) return [];
    return [{ element, rank, creator, carried: carriedBy(split).filter(isHeld(yjs, { element, creator })) }];
  });

type Owner = [Split, Carried];

/** The letters each block holds copies of, by the client that wrote them. A later block ranks higher. */
const runsIn = (splits: readonly Split[]): Run<Owner>[][] => {
  const runs = new Map<number, Run<Owner>[]>();
  for (const split of splits) {
    for (const carried of split.carried) {
      const all = runs.get(carried.client) ?? [];
      all.push({ from: carried.clock, to: carried.clock + carried.length, rank: split.rank, owner: [split, carried] });
      runs.set(carried.client, all);
    }
  }
  return [...runs.values()];
};

/** The copies that each block holds of letters that a later block holds too, as clocks of whoever made it. */
const twiceIn = (splits: readonly Split[]): Map<Split, Range[]> => {
  const twice = new Map<Split, Range[]>();
  for (const { run, from, to } of runsIn(splits).flatMap(coveredIn)) {
    const [split, { clock, copy }] = run.owner;
    const ranges = twice.get(split) ?? [];
    ranges.push({ from: copy + from - clock, to: copy + to - clock });
    twice.set(split, ranges);
  }
  return twice;
};

/** The first of some ranges, sorted and apart, that ends after a clock. */
const firstAfter = (ranges: readonly Range[], clock: number): number => {
  let [low, high] = [0, ranges.length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((ranges[middle]?.to ?? Infinity) > clock) high = middle;
    else low = middle + 1;
  }
  return low;
};

/** The letters of an item that are in some ranges, sorted and apart. */
const copiesIn = (item: Y.Item, { at, text, ranges }: { at: number; text: Y.XmlText; ranges: readonly Range[] }): Letters[] => {
  const { clock } = item.id;
  const found: Letters[] = [];
  for (let index = firstAfter(ranges, clock); (ranges[index]?.from ?? Infinity) < clock + item.length; index += 1) {
    const { from = 0, to = 0 } = ranges[index] ?? {};
    const [start, end] = [Math.max(from, clock) - clock, Math.min(to, clock + item.length) - clock];
    if (item.content instanceof Y.ContentString) found.push({ text, at: at + start, length: end - start, words: item.content.str.slice(start, end) });
  }
  return found;
};

/** The letters of whoever made a block, in some ranges of clocks, that a text shows. */
const lettersIn = (text: Y.XmlText, { creator, ranges }: { creator: number; ranges: readonly Range[] }): Letters[] => {
  const letters: Letters[][] = [];
  let at = 0;
  for (const item of itemsShown(text)) {
    if (!item.deleted && item.id.client === creator) letters.push(copiesIn(item, { at, text, ranges }));
    at += !item.deleted && item.countable ? item.length : 0;
  }
  return letters.flat();
};

const sortedApart = (ranges: readonly Range[]): Range[] =>
  ranges
    .toSorted((one, other) => one.from - other.from)
    .reduce<Range[]>((apart, range) => {
      const last = apart.at(-1);
      if (last !== undefined && range.from <= last.to) last.to = Math.max(last.to, range.to);
      else apart.push({ ...range });
      return apart;
    }, []);

const textsOf = (element: Y.XmlElement): Y.XmlText[] => element.toArray().filter((child) => child instanceof Y.XmlText);

/** Deletes the copies a block holds in some ranges, and says which words they were. */
const deleted = ({ element, creator }: Split, ranges: readonly Range[]): string => {
  const apart = sortedApart(ranges);
  const letters = textsOf(element).flatMap((text) => lettersIn(text, { creator, ranges: apart }));
  for (const { text, at, length } of letters.toReversed()) text.delete(at, length);
  return letters.map(({ words }) => words).join("");
};

const isEmpty = (element: Y.XmlElement): boolean => textsOf(element).every((text) => text.length === 0);

const said = (words: string): string => `Two people moved the same words at once, as when both split a block. They are left once: ${quoted(words)}`;

const removed = (element: Y.XmlElement): void => {
  const { parent } = element;
  if (parent instanceof Y.XmlFragment) parent.delete(elementsIn(parent).indexOf(element), 1);
};

/** Leaves once each letter that blocks hold copies of, in the last of them, and removes a block that is left with nothing. */
const leftOnce = (yjs: Y.Doc): string[] => {
  const twice = [...twiceIn(splitsIn(yjs))];
  const words = twice.map(([split, ranges]) => deleted(split, ranges));
  const emptied = twice.flatMap(([{ element }], at) => (words[at] !== "" && isEmpty(element) ? [element] : []));
  for (const element of emptied) removed(element);
  return words.filter((each) => each.trim() !== "").map(said);
};

/**
 * A block that an editor made of letters it moved says where they came from in its `split`. Two blocks that carried away
 * the same letter both hold a copy of it, as when two people split one block at once. Each such letter stays in the last
 * of those blocks, and every other copy goes. A block left with nothing is removed. It is done when an update brings a
 * `split`, in time linear in the document, and `n log n` in the letters carried.
 */
export const once = (yjs: Y.Doc, transaction: Y.Transaction): string[] => (broughtBy(transaction).some(isBroughtSplit) ? leftOnce(yjs) : []);

/** Says in its `split` where the letters of a block that the Store made of others came from, each of them at a place in the block, so that a copy of them elsewhere goes. */
export const saysWhence = (block: Y.XmlElement, { letters, places }: { letters: readonly LetterId[]; places: readonly number[] }): void => {
  const shown = letterIds(lettersShown(block));
  block.setAttribute("split", splitOf(carriedOf(letters, places.flatMap((at) => shown.slice(at, at + 1)))));
};

/**
 * Says in their `split` that the letters of blocks a restore made anew came from the blocks of the same id in the
 * revision it restored, so that a copy of them that a person put back elsewhere goes.
 */
export const restoredFrom = (made: readonly Y.XmlElement[], earlier: Y.Doc): void => {
  const then = new Map(textElementsIn(fragmentOf(earlier)).map((element): [unknown, Y.XmlElement] => [element.getAttribute("id"), element]));
  for (const block of made) {
    const [copies, source] = [lettersShown(block), then.get(block.getAttribute("id"))];
    const letters = source === undefined ? [] : lettersShown(source);
    if (source !== undefined && copies.length > 0 && wordsOf(copies) === wordsOf(letters)) {
      block.setAttribute("split", splitOf(carriedOf(originsOf(source, [letters, source.getAttribute("split")]), letterIds(copies))));
    }
  }
};
