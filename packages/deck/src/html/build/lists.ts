import type { Style } from "../../properties/styles.js";
import type { ListItem } from "../content.js";
import type { LookEntry, Environment } from "../look/look.js";
import { wordOf } from "../css/nodes.js";
import { type Box, type Inside, isBlank, isBox, isWords } from "./boxes.js";
import { rebased } from "./draft.js";
import { gapOf, reportItem } from "./list-report.js";
import type { Making } from "./making.js";
import { lookBeside, WORD_LOOK } from "./marks.js";
import type { Wording } from "./words.js";

const isListTag = ({ node: { tag } }: Box): boolean => tag === "ul" || tag === "ol";

const marksOf = (box: Box): string | undefined => wordOf(box.look.strays.get("list-style-type")?.parts[0]);

const isItem = (inside: Inside): boolean =>
  isBox(inside) &&
  inside.node.tag === "li" &&
  /^(?:list-item|block)$/u.test(inside.display) &&
  marksOf(inside) !== "none" &&
  inside.children.every((child) => isWords(child) || (isBox(child) && isList(child)));

/** Whether an element is a list of words with marks, and not boxes one under the other. */
export const isList = (box: Box): boolean => {
  const items = box.children.filter((child) => !isBlank(child));
  return isListTag(box) && marksOf(box) !== "none" && !box.display.endsWith("grid") && items.length > 0 && items.every(isItem);
};

interface Reading {
  list: Box;
  depth: number;
  /** What the words of the whole list are read against. */
  around: Environment;
}

/** Reads the items of a list, and how much space is between them. */
export class Lists {
  readonly #making: Making;
  readonly #wording: Wording;

  constructor(making: Making, wording: Wording) {
    this.#making = making;
    this.#wording = wording;
  }

  itemsOf(list: Box): ListItem[] {
    return this.#items({ list, depth: 0, around: list.look.environment });
  }

  /** The space between the items, if a rule sets it for them. */
  gapOf(list: Box): LookEntry | undefined {
    return gapOf(this.#making, boxesIn(list));
  }

  #items({ list, depth, around }: Reading): ListItem[] {
    const items: ListItem[] = [];
    for (const item of boxesIn(list)) {
      reportItem(this.#making, item);
      items.push({ depth, ordered: list.node.tag === "ol", ...this.#words(item, around) });
      for (const inner of item.children.filter(isBox).filter(isListTag)) {
        reportItem(this.#making, inner);
        items.push(...this.#items({ list: inner, depth: depth + 1, around }));
      }
    }
    return items;
  }

  #words(item: Box, around: Environment): Pick<ListItem, "words" | "look"> {
    const look = this.#lookOf(item, around);
    const words = this.#wording.of(item.children.filter((child) => !isBox(child) || !isListTag(child)), { around: item.look.environment });
    return { words, ...(Object.keys(look).length > 0 && { look }) };
  }

  #lookOf(item: Box, around: Environment): Style {
    const { entries } = rebased({ node: undefined, themed: undefined, tagLook: {}, entries: item.look.entries, around: item.look.around }, around);
    return lookBeside({ look: { entries, around } }, { names: WORD_LOOK, implied: {} });
  }
}

const boxesIn = ({ children }: Box): Box[] => children.filter(isBox);
