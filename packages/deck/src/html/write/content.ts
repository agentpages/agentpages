import type { Style } from "../../properties/styles.js";
import type { ListItem, TableCell, SlideWords } from "../content.js";
import { element, styleText } from "./tags.js";
import { wordsHtml } from "./words.js";

interface Level {
  depth: number;
  isPre: boolean;
}

const isPreIn = (look: Style | undefined, isPre: boolean): boolean => look?.["white-space"]?.startsWith("pre") ?? isPre;

/** Items with those that are in each of them, which follow it and are deeper. */
const nestedIn = (items: readonly ListItem[], depth: number): ListItem[][] => {
  const groups: ListItem[][] = [];
  for (const item of items) {
    if (item.depth > depth) groups.at(-1)?.push(item);
    else groups.push([item]);
  }
  return groups;
};

/** Lists that stand together: one for each change between dots and numbers. */
const listsIn = (items: readonly ListItem[], depth: number): ListItem[][] => {
  const lists: ListItem[][] = [];
  for (const group of nestedIn(items, depth)) {
    const last = lists.at(-1);
    if (last !== undefined && last[0]?.ordered === group[0]?.ordered) last.push(...group);
    else lists.push([...group]);
  }
  return lists;
};

const itemHtml = ([item, ...inner]: readonly ListItem[], { depth, isPre }: Level): string => {
  const words = wordsHtml(item?.words ?? [], { isPre: isPreIn(item?.look, isPre) });
  const lists = listsIn(inner, depth + 1).map((list) => element(list[0]?.ordered === true ? "ol" : "ul", { inner: itemsHtml(list, { depth: depth + 1, isPre }) }));
  return element("li", { attributes: { style: item?.look && styleText(item.look) }, inner: `${words}${lists.join("")}` });
};

/** The items of a list, and the lists in them. */
export const itemsHtml = (items: readonly ListItem[], level: Level): string =>
  nestedIn(items, level.depth)
    .map((group) => itemHtml(group, level))
    .join("");

/** The names of the styles that something has, by their ids. */
export type ClassText = (classes: readonly string[]) => string | undefined;

const cellHtml = (cell: TableCell, { classText, isPre }: { classText: ClassText; isPre: boolean }): string =>
  element(cell.header ? "th" : "td", {
    attributes: { class: classText(cell.classes), colspan: spanText(cell.colspan), rowspan: spanText(cell.rowspan), style: styleText(cell.style) },
    inner: wordsHtml(cell.words, { isPre: isPreIn(cell.style, isPre) }),
  });

const spanText = (span: number | undefined): string | undefined => (span === undefined ? undefined : String(span));

/** The rows of a table, each on a line. */
export const rowsHtml = (rows: readonly (readonly TableCell[])[], { classText, isPre, pad }: { classText: ClassText; isPre: boolean; pad: string }): string =>
  rows.map((row) => `\n${pad}  ${element("tr", { inner: row.map((cell) => cellHtml(cell, { classText, isPre })).join("") })}`).join("") + (rows.length === 0 ? "" : `\n${pad}`);

export const notesHtml = (notes: readonly (readonly SlideWords[])[]): string => element("aside", { inner: notes.map((words) => element("p", { inner: wordsHtml(words, { isPre: false }) })).join("") });
