import type { Attrs } from "prosemirror-model";
import { insertContents, insertDivider, insertFootnote } from "../keys/insert.js";
import type { Edit } from "../keys/edits.js";
import { become } from "../keys/kinds.js";
import { insertTable } from "../tables/commands.js";
import { visualChoices } from "../visuals/choices.js";
import type { Choice } from "./make.js";

/** Something a menu does to the document. */
export interface EditChoice extends Omit<Choice, "act"> {
  edit: Edit;
  /** Other words it is found by. */
  words?: string;
}

/** Something a menu inserts or turns a block into, found by words. */
export interface InsertChoice extends EditChoice {
  /** Other words it is found by. */
  words: string;
}

/** A kind that a block can become. */
export interface KindChoice extends InsertChoice {
  attrs: Attrs;
}

const heading = (level: number): KindChoice => ({
  label: `Heading ${level}`,
  sign: `H${level}`,
  keys: `Mod-Alt-${level}`,
  words: "title",
  attrs: { kind: "heading", level },
  edit: become("heading", { level }),
});

/** Every kind that a block can become. */
export const KIND_CHOICES: readonly KindChoice[] = [
  { label: "Text", sign: "T", keys: "Mod-Alt-0", words: "paragraph", attrs: { kind: "paragraph" }, edit: become("paragraph") },
  ...[1, 2, 3, 4, 5, 6].map(heading),
  { label: "Bulleted list", icon: "bullet", keys: "Shift-Mod-8", words: "bullets unordered", attrs: { kind: "bullet" }, edit: become("bullet") },
  { label: "Numbered list", icon: "ordered", keys: "Shift-Mod-7", words: "ordered numbers", attrs: { kind: "ordered" }, edit: become("ordered") },
  { label: "Task list", icon: "check", keys: "Shift-Mod-9", words: "todo check box", attrs: { kind: "check" }, edit: become("check") },
  { label: "Toggle", icon: "toggle", words: "details collapse hidden", attrs: { kind: "toggle" }, edit: become("toggle") },
  { label: "Quote", icon: "quote", words: "blockquote", attrs: { kind: "quote" }, edit: become("quote") },
  { label: "Code", icon: "code", words: "pre block", attrs: { kind: "code" }, edit: become("code") },
];

/** Whether the page can store pictures, and show other pages. */
export interface Insertable {
  canStore: boolean;
  canFrame: boolean;
}

const isSmall = ({ label }: EditChoice): boolean => /Heading [4-6]/u.test(label);

/** What can be inserted at the caret. */
export const insertChoices = ({ random, ...can }: Insertable & { random: () => number }): InsertChoice[] => [
  ...KIND_CHOICES.filter((choice) => !isSmall(choice)),
  { label: "Table", icon: "table", words: "grid rows columns cells", edit: insertTable },
  { label: "Divider", icon: "divider", words: "line rule", edit: insertDivider },
  { label: "Table of contents", icon: "contents", words: "toc outline", edit: insertContents },
  { label: "Footnote", sign: "1", words: "note reference", edit: insertFootnote(random) },
  ...visualChoices(can),
  ...KIND_CHOICES.filter(isSmall),
];

/** The choices that some typed words are of: those whose name starts so first. */
export const matching = (choices: readonly InsertChoice[], typed: string): InsertChoice[] => {
  const query = typed.trim().toLowerCase();
  const starting = choices.filter(({ label }) => label.toLowerCase().startsWith(query));
  const others = choices.filter((choice) => !starting.includes(choice) && `${choice.label} ${choice.words}`.toLowerCase().includes(query));
  return [...starting, ...others];
};
