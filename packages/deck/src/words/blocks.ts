import { filled, gridOf, schema, tableOf } from "@agentpages/prose";
import type { Mark, Node } from "prosemirror-model";
import type { ListItem, SlideWords, TableCell } from "../html/content.js";
import type { WordsForm } from "./forms.js";
import { lookText } from "./look.js";

const PLAIN = ["bold", "italic", "underline", "strike", "code"] as const;

const marksOf = (words: SlideWords): Mark[] => {
  const css = lookText(words.look ?? {});
  return [
    ...PLAIN.filter((name) => words[name] === true).map((name) => schema.mark(name)),
    ...(words.script === undefined ? [] : [schema.mark("script", { position: words.script })]),
    ...(words.href === undefined ? [] : [schema.mark("link", { href: words.href })]),
    ...(css === null ? [] : [schema.mark("look", { css })]),
  ];
};

const blockOf = (words: readonly SlideWords[], attrs: Record<string, unknown> = {}): Node =>
  schema.node("textblock", attrs, words.filter(({ text }) => text !== "").map((one) => schema.text(one.text, marksOf(one))));

const itemOf = ({ depth, ordered, words, look = {} }: ListItem): Node => blockOf(words, { depth, kind: ordered ? "ordered" : "bullet", look: lookText(look) });

const cellOf = ({ header, colspan = 1, rowspan = 1, classes, style, words }: TableCell): Node =>
  schema.node("cell", { colspan, rowspan, header: header || null, classes: classes.join(" ") || null, look: lookText(style) }, [blockOf(words)]);

/** A table with a cell in every place, in which each cell says whether it is a head. */
const tableWith = (rows: readonly (readonly TableCell[])[]): Node => {
  const table = schema.node("table", { header: false }, rows.map((cells) => schema.node("row", null, cells.map(cellOf))));
  return tableOf(table, filled(gridOf(table)));
};

/** The blocks that say something. They have no ids yet. */
export const blocksFor = (form: WordsForm): Node[] => {
  if ("words" in form) return [blockOf(form.words)];
  if ("items" in form) return form.items.map(itemOf);
  return "rows" in form ? [tableWith(form.rows)] : form.notes.map((words) => blockOf(words));
};
