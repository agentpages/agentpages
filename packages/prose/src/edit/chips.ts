import type { DocNames } from "@agentpages/protocol";
import type { Attrs, Mark, Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { withoutAtoms } from "../model/places.js";
import { CHIPS, schema } from "../model/schema.js";

/** A chip in a document. */
interface Chip {
  mark: Mark;
  /** The marks of its letter. */
  marks: readonly Mark[];
  from: number;
}

/** What a chip that was written points to: the same, other ids for the names it has, or nothing that exists. */
type Settled = Attrs | string;

const chipsIn = (doc: Node): Chip[] => {
  const all: Chip[] = [];
  doc.descendants((node, from) => {
    const mark = node.marks.find(({ type }) => CHIPS.some((name) => name === type.name));
    if (mark !== undefined) all.push(...Array.from(node.textContent, (_, at) => ({ mark, marks: node.marks, from: from + at })));
  });
  return all;
};

const keyOf = ({ type, attrs }: Mark): string => JSON.stringify([type.name, attrs]);

const isNamed = (name: string, wanted: string): boolean => name.trim().toLowerCase() === wanted.trim().toLowerCase();

/** Of things with an id and a name, the one with an id or else a name. */
const byIdOrName = <T extends { id: string; name: string }>(all: readonly T[], wanted: string): T | undefined =>
  all.find(({ id }) => id === wanted) ?? all.find(({ name }) => isNamed(name, wanted));

const mentionSettled = (attrs: Attrs, { me, people }: DocNames): Settled => {
  const id = String(attrs.id);
  if (id === "me" || id === me) return { id: me };
  return people.some((person) => person.id === id) ? { id } : `No one who opened the page has the id ${id}. Mention :mention[me], or someone by an id a read showed`;
};

const pickSettled = (attrs: Attrs, { enums }: DocNames): Settled => {
  const [wanted, option] = [String(attrs.enum), String(attrs.option)];
  const list = byIdOrName(enums, wanted);
  if (list === undefined) return `There is no list ${wanted}. Lists: ${enums.map(({ id, name }) => `${id} (${name})`).join(", ") || "none"}. Make one with state_commit in enums`;
  const choice = option === "" ? { id: "" } : byIdOrName(list.options, option);
  return choice === undefined ? `${option} is no choice of ${list.name}: ${list.options.map(({ name }) => name).join(", ")}` : { enum: list.id, option: choice.id };
};

const tabSettled = ({ tab }: Attrs, { tabs }: DocNames): Settled => {
  const found = byIdOrName(tabs, String(tab));
  return found === undefined ? `There is no tab ${String(tab)}. Tabs: ${tabs.map(({ id, name }) => `${id} (${name})`).join(", ")}` : { tab: found.id };
};

const SETTLERS: Record<string, (attrs: Attrs, names: DocNames) => Settled> = { mention: mentionSettled, pick: pickSettled, tab: tabSettled };

const settledOf = ({ type, attrs }: Mark, names: DocNames): Settled => SETTLERS[type.name]?.(attrs, names) ?? attrs;

/** The Markdown of a chip that points to nothing, which stays as text. */
const textOf = ({ type, attrs }: Mark): string => {
  if (type === schema.marks.pick) return `:pick[${String(attrs.option)}]{enum=${String(attrs.enum)}}`;
  return type === schema.marks.mention ? `:mention[]{id=${String(attrs.id)}}` : `:tab[${String(attrs.tab)}]`;
};

/**
 * Gives the chips that an edit wrote the ids of what they name, and makes those that name nothing text. A chip that
 * was there before stays as it is, even when what it names is gone.
 */
export const chipsSettled = (edit: Transform, { was, names }: { was: Node; names: DocNames }): string[] => {
  const known = new Set(chipsIn(was).map(({ mark }) => keyOf(mark)));
  return chipsIn(edit.doc)
    .filter(({ mark }) => !known.has(keyOf(mark)))
    .toReversed()
    .flatMap(({ mark, marks, from }) => {
      const settled = settledOf(mark, names);
      if (typeof settled === "string") {
        edit.replaceWith(from, from + 1, schema.text(textOf(mark), withoutAtoms(marks)));
        return [`${settled}, so ${textOf(mark)} is plain text.`];
      }
      edit.addMark(from, from + 1, mark.type.create(settled));
      return [];
    });
};
