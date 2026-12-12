import type { SlideElement } from "../../elements/elements.js";
import type { Style } from "../../properties/styles.js";
import type { Theme } from "../../theme/theme.js";
import type { ElementContent, SlideWords } from "../content.js";
import { chartJson } from "./attributes.js";
import { itemsHtml, rowsHtml } from "./content.js";
import { escaped } from "./escape.js";
import { element } from "./tags.js";
import { wordsHtml } from "./words.js";

/** The names of some styles, as a `class` has them. */
export const classNames = ({ styles }: Theme, classes: readonly string[]): string | undefined => {
  const names = styles.filter(({ id }) => classes.includes(id)).map(({ name }) => name);
  return names.length === 0 ? undefined : names.join(" ");
};

const isBareLine = ([first, ...more]: readonly SlideWords[]): boolean => {
  if (first === undefined || more.length > 0) return false;
  return Object.keys(first).length === 1 && !first.text.includes("\n");
};

/** An element that holds something, and where it is written. */
interface Holder {
  theme: Theme;
  one: SlideElement;
  look: Style;
  depth: number;
  isPre: boolean;
}

/** Words that stand in a flex group as one, and an element that holds none and is still a text. */
const oneLine = (words: string): string => (words === "" ? "<br>" : element("span", { inner: words }));

const textHtml = (words: readonly SlideWords[], { one: { attributes }, look, isPre }: Holder): string => {
  const html = wordsHtml(words, { isPre });
  if (attributes.tag === "pre" && html.startsWith("\n")) return `\n${html}`;
  const isSplit = (look.display === "flex" || look.display === "grid") && !isBareLine(words);
  return isSplit || (html === "" && attributes.tag === undefined) ? oneLine(html) : html;
};

/** What an element holds, as HTML. */
export const innerHtml = (content: Exclude<ElementContent, { svg: string }>, holder: Holder): string => {
  const { theme, one, depth, isPre } = holder;
  if ("csv" in content) return `\n${escaped(`${chartJson(one.attributes)}\n\n${content.csv}`)}\n`;
  if ("items" in content) return itemsHtml(content.items, { depth: 0, isPre });
  if ("rows" in content) return rowsHtml(content.rows, { classText: (classes) => classNames(theme, classes), isPre, pad: "  ".repeat(depth) });
  return textHtml(content.words, holder);
};
