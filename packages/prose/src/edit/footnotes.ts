import { Fragment, type Node } from "prosemirror-model";
import { NEW_NOTE } from "../markdown/notes.js";
import { freshId, type Random } from "../model/ids.js";
import { blocksOf, idOf, withAttrs } from "../model/places.js";
import { schema } from "../model/schema.js";
import type { OpChange } from "./change.js";

const idIn = ({ attrs }: Node): unknown => attrs.id;

const isNew = (name: unknown): name is string => typeof name === "string" && name.startsWith(NEW_NOTE);

/** A node in which every new footnote is named by the id of its block. */
const renamed = (node: Node, ids: ReadonlyMap<unknown, string>): Node => {
  const number = schema.marks.footnote.isInSet(node.marks);
  const note = ids.get(number?.attrs.note);
  if (note !== undefined) return node.mark(schema.mark("footnote", { note }).addToSet(node.marks));
  if (node.isText) return node;
  return withAttrs(node.copy(Fragment.from(node.children.map((child) => renamed(child, ids)))), { id: ids.get(node.attrs.id) ?? idIn(node) });
};

/** Gives an id to every footnote that a change writes. */
export const identified = (doc: Node, { change, random }: { change: OpChange; random: Random }): OpChange => {
  const taken = new Set(blocksOf(doc).map(({ node }) => idOf(node)));
  const ids = new Map<unknown, string>();
  const names = change.splices.flatMap(({ content }) => content.content.map(idIn)).filter(isNew);
  for (const name of names) {
    const id = freshId(taken, random);
    taken.add(id);
    ids.set(name, id);
  }
  if (ids.size === 0) return change;
  const splices = change.splices.map(({ content, ...range }) => ({ ...range, content: Fragment.from(content.content.map((node) => renamed(node, ids))) }));
  return { ...change, splices };
};
