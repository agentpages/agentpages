import type { DocNames } from "@agentpages/protocol";
import type { Mark, Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { type Block, blocksOf, endOf, idOf, isFootnote, isKind, wholeOf } from "../model/places.js";
import { type MarkName, schema } from "../model/schema.js";
import { cut } from "../model/text.js";
import { chipsSettled } from "./chips.js";

/** Words that refer to a block. */
interface Reference {
  /** The id, or what stands for it. */
  to: string;
  mark: Mark;
  from: number;
  end: number;
}

const referencesIn = (doc: Node, { name, idIn }: { name: MarkName; idIn: (mark: Mark) => string | undefined }): Reference[] => {
  const all: Reference[] = [];
  doc.descendants((node, pos) => {
    const mark = schema.marks[name].isInSet(node.marks);
    const to = mark === undefined ? undefined : idIn(mark);
    if (mark !== undefined && to !== undefined) all.push({ to, mark, from: pos, end: pos + node.nodeSize });
  });
  return all;
};

const numbersIn = (doc: Node): Reference[] => referencesIn(doc, { name: "footnote", idIn: ({ attrs }) => String(attrs.note) });

const jumpsIn = (doc: Node): Reference[] => referencesIn(doc, { name: "link", idIn: ({ attrs }) => /^#(.+)/u.exec(String(attrs.href))?.[1] });

const notesIn = (doc: Node): Block[] => blocksOf(doc).filter(({ node }) => isFootnote(node));

const idsOf = (blocks: readonly Block[]): Set<string> => new Set(blocks.map(({ node }) => idOf(node)));

/** A heading as Markdown names it in a link. */
const slugOf = (heading: string): string => heading.toLowerCase().replaceAll(/[^\p{L}\p{N}\s_-]/gu, "").trim().replaceAll(/\s/gu, "-");

const headingWith = (doc: Node, slug: string): Block | undefined =>
  blocksOf(doc).find(({ node }) => isKind(node, "heading") && slugOf(node.textContent) === slug.toLowerCase());

/** Makes a link to the words of a heading one to its id, so that it lasts when the heading is reworded. */
const jumpsSettled = (edit: Transform, was: Node): string[] => {
  const known = new Set(jumpsIn(was).map(({ to }) => to));
  const ids = idsOf(blocksOf(edit.doc));
  return jumpsIn(edit.doc).flatMap(({ to, mark, from, end }) => {
    const heading = ids.has(to) ? undefined : headingWith(edit.doc, to);
    if (heading !== undefined) edit.addMark(from, end, mark.type.create({ href: `#${idOf(heading.node)}` }));
    return ids.has(to) || heading !== undefined || known.has(to) ? [] : [`No heading is #${to}, so that link leads nowhere. Link to # and the id of a block.`];
  });
};

/** Takes away the numbers of footnotes that are gone. A number that never had one is text. */
const numbersSettled = (edit: Transform, was: Node): string[] => {
  const [before, after] = [idsOf(notesIn(was)), idsOf(notesIn(edit.doc))];
  const known = new Set(numbersIn(was).map(({ to }) => to));
  return numbersIn(edit.doc)
    .filter(({ to }) => !after.has(to) && (before.has(to) || !known.has(to)))
    .toReversed()
    .map(({ to, from, end }) => {
      const isGone = before.has(to);
      if (isGone) edit.delete(from, end);
      else edit.replaceWith(from, end, schema.text(`[^${to}]`));
      return isGone ? `Footnote ${to} is gone, and so is its number.` : `There is no footnote ${to}, so [^${to}] is plain text.`;
    });
};

/** Takes away the footnotes whose numbers are gone. */
const notesSettled = (edit: Transform, was: Node): string[] => {
  const [before, after] = [numbersIn(was), numbersIn(edit.doc)].map((numbers) => new Set(numbers.map(({ to }) => to)));
  return notesIn(edit.doc)
    .filter(({ node }) => before?.has(idOf(node)) === true && after?.has(idOf(node)) === false)
    .toReversed()
    .map((note) => {
      const whole = wholeOf(blocksOf(edit.doc), note);
      edit.delete(note.pos, Math.max(...whole.map(endOf)));
      return `Footnote "${cut(note.node.textContent, 40)}" went with its number.`;
    });
};

/** Makes what refers to blocks, tabs, lists and people right again after an edit, and says where it could not. */
export const settled = (edit: Transform, { was, names }: { was: Node; names: DocNames }): string[] => [
  ...[jumpsSettled, numbersSettled, notesSettled].flatMap((settle) => settle(edit, was)),
  ...chipsSettled(edit, { was, names }),
];
