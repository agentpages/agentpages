import type { Style } from "../properties/styles.js";

/** Words of one look. A `\n` is a line break. */
export interface SlideWords {
  text: string;
  bold?: true;
  italic?: true;
  underline?: true;
  strike?: true;
  code?: true;
  script?: "super" | "sub";
  href?: string;
  /** In what else they differ from the element they are in. */
  look?: Style;
}

/** One item of a list, and how many lists it is in beside the outer one. */
export interface ListItem {
  depth: number;
  ordered: boolean;
  words: SlideWords[];
  look?: Style;
}

/** One cell of a table. */
export interface TableCell {
  header: boolean;
  colspan?: number;
  rowspan?: number;
  /** The ids of its styles of the theme. */
  classes: string[];
  style: Style;
  words: SlideWords[];
}

/** What an element holds that is not part of its properties: the words of a text, the rows of a chart, the source of a drawing. */
export type ElementContent = { words: SlideWords[] } | { items: ListItem[] } | { rows: TableCell[][] } | { csv: string } | { svg: string };
