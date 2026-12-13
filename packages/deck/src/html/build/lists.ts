import type { Style } from "../../properties/styles.js";
import type { ListItem, SlideWords } from "../content.js";
import type { LookEntries, Environment } from "../look/look.js";
import { type Box, type Inside, isBlank, isBox } from "./boxes.js";
import { rebased } from "./draft.js";
import { isLine, linesOf } from "./line.js";
import { reportItem, reportMark, spacedLook } from "./list-report.js";
import { lookBeside, WORD_LOOK } from "./marks.js";
import { WordReader } from "./word-reader.js";

export const isListTag = ({ node: { tag } }: Box): boolean => tag === "ul" || tag === "ol";

const markOf = (box: Box): string => box.look.environment.mark;

/** Whether a browser puts a dot or a number before an element. */
export const isMarked = (box: Box): boolean => box.node.tag === "li" && box.display === "list-item" && markOf(box) !== "none";

const isItem = (inside: Inside): boolean => isBox(inside) && isMarked(inside) && inside.children.every((child) => isLine(child) || (isBox(child) && isList(child)));

/** Whether an element is an item in no list, which still has its dot. */
export const isLoneItem = (box: Box): boolean => isItem(box) && markOf(box) !== "decimal";

/** Whether an element is a list of words with marks, and not boxes one under the other. */
export const isList = (box: Box): boolean => {
  const items = box.children.filter((child) => !isBlank(child));
  return isListTag(box) && !box.display.endsWith("grid") && items.length > 0 && items.every(isItem);
};

interface Reading {
  list: Box;
  depth: number;
  /** What the words of the whole list are read against. */
  around: Environment;
}

/** Reads the items of a list, and how much space is between them. */
export class Lists extends WordReader {
  itemsOf(list: Box): ListItem[] {
    return this.#items({ list, depth: 0, around: list.look.environment });
  }

  /** The look of a list, where the space between its items is its own. */
  spacedLook(list: Box): LookEntries {
    return spacedLook(this.making, { list, items: boxesIn(list) });
  }

  /** An item that is in no list, and those in it. */
  ofLone(item: Box): ListItem[] {
    const around = item.look.environment;
    return [{ depth: 0, ordered: false, words: this.#words(item) }, ...this.#inner(item, { depth: 1, around })];
  }

  #items({ list, depth, around }: Reading): ListItem[] {
    reportMark(this.making, list);
    const items: ListItem[] = [];
    for (const item of boxesIn(list)) {
      reportItem(this.making, item);
      const look = this.#lookOf(item, around);
      const read: ListItem = { depth, ordered: list.node.tag === "ol", words: this.#words(item), ...(Object.keys(look).length > 0 && { look }) };
      items.push(read, ...this.#inner(item, { depth: depth + 1, around }));
    }
    return items;
  }

  /** The items of the lists in an item. */
  #inner(item: Box, { depth, around }: Omit<Reading, "list">): ListItem[] {
    return boxesIn(item).filter(isListTag).flatMap((list) => {
      reportItem(this.making, list);
      return this.#items({ list, depth, around });
    });
  }

  #words({ children, look }: Box): SlideWords[] {
    return this.wording.ofLines(linesOf(children.filter((child) => !isBox(child) || !isListTag(child))), look.environment);
  }

  #lookOf(item: Box, around: Environment): Style {
    const { entries } = rebased({ node: undefined, themed: undefined, tagLook: {}, entries: item.look.entries, around: item.look.around }, around);
    return lookBeside({ look: { entries, around } }, { names: WORD_LOOK, implied: {} });
  }
}

const boxesIn = ({ children }: Box): Box[] => children.filter(isBox);
