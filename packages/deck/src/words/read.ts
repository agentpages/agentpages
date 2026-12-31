import type { Mark, Node } from "prosemirror-model";
import type { SlideElement } from "../elements/elements.js";
import type { ElementText, ListItem, SlideWords, TableCell } from "../html/content.js";
import type { WordsForm } from "./forms.js";
import { lookIn } from "./look.js";

const wordsMarked = ({ type: { name }, attrs }: Mark): Partial<SlideWords> => {
  if (name === "link") return { href: String(attrs.href) };
  if (name === "script") return { script: attrs.position === "sub" ? "sub" : "super" };
  return name === "look" ? { look: lookIn(attrs.css) } : { [name]: true };
};

const runIn = ({ textContent: text, marks }: Node): SlideWords => {
  const words: SlideWords = { text };
  for (const mark of marks) Object.assign(words, wordsMarked(mark));
  return words;
};

const wordsIn = (block: Node): SlideWords[] => block.children.map(runIn);

/** The blocks of text in a document, also those of its tables. */
const textsIn = (node: Node): Node[] => node.children.flatMap((child) => (child.isTextblock ? [child] : textsIn(child)));

const withBreak = (words: readonly SlideWords[]): SlideWords[] => {
  const last = words.at(-1) ?? { text: "" };
  return [...words.slice(0, -1), { ...last, text: `${last.text}\n` }];
};

/** The words of every block, with a break between two of them. */
const wordsOf = (node: Node): SlideWords[] => {
  const texts = textsIn(node).map(wordsIn);
  return texts.flatMap((words, at) => (at < texts.length - 1 ? withBreak(words) : words));
};

const itemIn = (block: Node): ListItem => {
  const look = lookIn(block.attrs.look);
  return { depth: Number(block.attrs.depth), ordered: block.attrs.kind === "ordered", words: wordsIn(block), ...(Object.keys(look).length > 0 && { look }) };
};

const spanOf = (name: "colspan" | "rowspan", { attrs }: Node): Partial<TableCell> => (attrs[name] === 1 ? {} : { [name]: Number(attrs[name]) });

const cellIn = (cell: Node): TableCell => ({
  header: cell.attrs.header === true,
  ...spanOf("colspan", cell),
  ...spanOf("rowspan", cell),
  classes: typeof cell.attrs.classes === "string" ? cell.attrs.classes.split(" ") : [],
  style: lookIn(cell.attrs.look),
  words: wordsOf(cell),
});

/** The rows of a table. Words that are in none, because it was removed while someone wrote in it, are a row each. */
const rowsIn = (doc: Node): TableCell[][] =>
  doc.children.flatMap((block) => (block.isTextblock ? [[{ header: false, classes: [], style: {}, words: wordsIn(block) }]] : block.children.map(({ children }) => children.map(cellIn))));

/** Reads a document once: the same object for as long as the document is the same. */
const once = <T>(read: (doc: Node) => T): ((doc: Node) => T) => {
  const known = new WeakMap<Node, T>();
  return (doc) => {
    const said = known.get(doc) ?? read(doc);
    known.set(doc, said);
    return said;
  };
};

const READS = {
  table: once((doc) => ({ rows: rowsIn(doc) })),
  list: once((doc) => ({ items: textsIn(doc).map(itemIn) })),
  words: once((doc) => ({ words: wordsOf(doc) })),
};

/** What a text holds, which its tag says how to read. */
export const textIn = (doc: Node, { attributes: { tag } }: Pick<SlideElement, "attributes">): ElementText => {
  if (tag === "table") return READS.table(doc);
  return tag === "ul" || tag === "ol" ? READS.list(doc) : READS.words(doc);
};

/** The notes of a slide. */
export const notesIn: (doc: Node) => SlideWords[][] = once((doc) => textsIn(doc).map(wordsIn));

/** What a document says in the form of something else. */
export const readAs = (doc: Node, form: WordsForm): WordsForm => {
  if ("notes" in form) return { notes: notesIn(doc) };
  if ("items" in form) return READS.list(doc);
  return "rows" in form ? READS.table(doc) : READS.words(doc);
};
