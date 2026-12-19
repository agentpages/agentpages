import { type ItemBranch, type ItemList, type ListItem, itemTree, type TableCell, type Theme } from "@agentpages/deck";
import { make } from "@agentpages/parts";
import { dress } from "./style.js";
import { wordsOf } from "./words.js";

/** The classes of some styles of a theme, by their ids. */
export const classesOf = ({ styles }: Theme, ids: readonly string[]): string | undefined =>
  ids.length === 0
    ? undefined
    : styles
        .filter(({ id }) => ids.includes(id))
        .map(({ name }) => name)
        .join(" ");

const itemOf = ({ item, lists }: ItemBranch): HTMLElement => dress(make("li", { children: [...wordsOf(item.words), ...lists.map(listOf)] }), item.look ?? {});

const listOf = ({ ordered, items }: ItemList): HTMLElement => make(ordered ? "ol" : "ul", { children: items.map(itemOf) });

/** The items of a list, with the lists in them. */
export const itemsOf = (items: readonly ListItem[]): HTMLElement[] => itemTree(items).map(itemOf);

const cellOf = (theme: Theme, { header, colspan, rowspan, classes, style, words }: TableCell): HTMLElement =>
  dress(make(header ? "th" : "td", { attributes: { class: classesOf(theme, classes), colspan, rowspan }, children: wordsOf(words) }), style);

/** The rows of a table. */
export const rowsOf = (theme: Theme, rows: readonly (readonly TableCell[])[]): HTMLElement =>
  make("tbody", { children: rows.map((row) => make("tr", { children: row.map((cell) => cellOf(theme, cell)) })) });
