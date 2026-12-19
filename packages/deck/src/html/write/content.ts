import type { Style } from "../../properties/styles.js";
import type { ListItem, TableCell, SlideWords } from "../content.js";
import { type ItemBranch, itemTree } from "../item-tree.js";
import { element, styleText } from "./tags.js";
import { isPreLook, wordsHtml } from "./words.js";

const isPreIn = (look: Style | undefined, isPre: boolean): boolean => (look?.["white-space"] === undefined ? isPre : isPreLook(look));

const itemHtml = ({ item, lists }: ItemBranch, isPre: boolean): string => {
  const words = wordsHtml(item.words, { isPre: isPreIn(item.look, isPre) });
  const inner = lists.map(({ ordered, items }) => element(ordered ? "ol" : "ul", { inner: branchesHtml(items, isPre) }));
  return element("li", { attributes: { style: item.look && styleText(item.look) }, inner: `${words}${inner.join("")}` });
};

const branchesHtml = (items: readonly ItemBranch[], isPre: boolean): string => items.map((branch) => itemHtml(branch, isPre)).join("");

/** The items of a list, and the lists in them. */
export const itemsHtml = (items: readonly ListItem[], isPre: boolean): string => branchesHtml(itemTree(items), isPre);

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

export const notesHtml = (notes: readonly (readonly SlideWords[])[]): string => element("aside", { inner: notes.map((words) => element("p", { inner: wordsHtml(words) })).join("") });
