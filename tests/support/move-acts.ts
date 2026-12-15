import type { Node } from "prosemirror-model";
import { press } from "./doc-editor.ts";
import { type Act, taking } from "./play-people.ts";
import { below, type Play, wordsIn } from "./play.ts";

/** Letters that no alphabet of a play has. */
const lettersFrom = (first: number, count: number): string => Array.from({ length: count }, (_each, at) => String.fromCodePoint(0x70_00 + first + at)).join("");

const paragraphs = (first: number): string => [0, 1, 2, 3].map((at) => lettersFrom(first + at * 200, 200)).join("\n\n");

/** Paragraphs around a table. Any four blocks of it take more than 5,000 bytes to move. */
export const LARGE = `${paragraphs(0)}\n\n| ${lettersFrom(1600, 20)} | x |\n|---|---|\n${[0, 1, 2, 3, 4].map((at) => `| ${lettersFrom(1700 + at * 20, 20)} | y |`).join("\n")}\n\n${paragraphs(800)}`;

/** Counts what a document began with among what was typed, so that a play knows when it is lost. */
export const counting = ({ typed }: Play): void => {
  wordsIn(LARGE).forEach((letter) => { typed.add(letter); });
};

const sizeOf = (blocks: readonly Node[]): number => blocks.reduce((sum, { nodeSize }) => sum + nodeSize, 0);

/** Moves blocks that follow each other, which go before they come or come before they go. */
const moveMany = ({ random }: Play, { opened: { view } }: Parameters<Act>[1]): void => {
  const { tr, doc } = view.state;
  const first = below(random, Math.max(1, doc.childCount - 3));
  const blocks = doc.children.slice(first, first + 4 + below(random, 3));
  const rest = doc.children.toSpliced(first, blocks.length);
  const [from, to] = [sizeOf(doc.children.slice(0, first)), sizeOf(rest.slice(0, below(random, rest.length + 1)))];
  if (random() < 0.5) view.dispatch(tr.delete(from, from + sizeOf(blocks)).insert(to, blocks));
  else view.dispatch(tr.insert(to > from ? to + sizeOf(blocks) : to, blocks).delete(tr.mapping.map(from), tr.mapping.map(from + sizeOf(blocks), -1)));
};

const pressing = (...keys: string[]): Act =>
  taking((_, { opened }) => {
    keys.forEach((key) => { press(opened, key); });
  });

/** What a person does who moves much, and takes it back. */
export const MOVE_ACTS: readonly Act[] = [
  moveMany,
  moveMany,
  moveMany,
  pressing("Ctrl-z"),
  pressing("Ctrl-z"),
  pressing("Ctrl-z", "Ctrl-y"),
  pressing("Ctrl-y"),
  pressing("Ctrl-y"),
];
