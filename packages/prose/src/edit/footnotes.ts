import { Fragment, type Node } from "prosemirror-model";
import { NEW_NOTE } from "../markdown/notes.js";
import { named, type Naming } from "../model/ids.js";
import { withAttrs } from "../model/places.js";
import { schema } from "../model/schema.js";
import type { OpChange } from "./change.js";

const idIn = ({ attrs }: Node): unknown => attrs.id;

const isNewNote = (name: unknown): name is string => typeof name === "string" && name.startsWith(NEW_NOTE);

/** Where the ids of new blocks come from, and those that new footnotes got, by their names. */
interface Names extends Naming {
  notes: ReadonlyMap<unknown, string>;
}

/** Words in which the number of a new footnote names the block of the note. */
const numbered = (words: Node, { notes }: Names): Node => {
  const note = notes.get(schema.marks.footnote.isInSet(words.marks)?.attrs.note);
  return note === undefined ? words : words.mark(schema.mark("footnote", { note }).addToSet(words.marks));
};

const identifiedIn =
  (names: Names) =>
  (node: Node): Node => {
    if (node.isText) return numbered(node, names);
    const block = node.copy(Fragment.from(node.children.map((words) => numbered(words, names))));
    return withAttrs(block, { id: names.notes.get(idIn(node)) ?? idIn(node) ?? named(names) });
  };

/** Gives an id to every new block that a change writes. A footnote has a name until then. */
export const identified = (change: OpChange, naming: Naming): OpChange => {
  const ids = change.splices.flatMap(({ content }) => content.content.map(idIn));
  const notes = new Map(ids.filter(isNewNote).map((name) => [name, named(naming)]));
  const identify = identifiedIn({ ...naming, notes });
  return { ...change, splices: change.splices.map(({ content, ...range }) => ({ ...range, content: Fragment.from(content.content.map(identify)) })) };
};
