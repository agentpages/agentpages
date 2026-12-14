import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { LOOSE, nodeOf, type Run, runsIn, typeIn } from "./flat.js";
import { type DocSchema, schema } from "./schema.js";
import { Unreadable } from "./unreadable.js";

const PARTS = new Set<string>(["table", "row", "cell"]);

const IN_TABLES = new Set<string | undefined>(["row", "cell", "textblock"]);

/** Where the table that begins at a run ends, if it is one: its end comes after a cell, and nothing before that cannot be in a table. */
const endFrom = (types: readonly string[], start: number): number | undefined => {
  let [at, hasCell] = [start + 1, false];
  for (let type = types[at]; IN_TABLES.has(type); at += 1, type = types[at]) hasCell ||= type === "cell";
  return hasCell && types[at] === "end" ? at : undefined;
};

/**
 * The runs of each block: a run for most, and for a table all from its marker to that of its end. A marker of a table
 * that is not whole is alone, and so is what stood in that.
 */
export const groupsIn = (text: Y.Text): Run[][] => {
  const runs = runsIn(text);
  const types = runs.map(typeIn);
  const groups: Run[][] = [];
  for (let at = 0; at < runs.length; ) {
    const end = types[at] === "table" ? endFrom(types, at) : undefined;
    const next = (end ?? at) + 1;
    groups.push(runs.slice(at, next));
    at = next;
  }
  return groups;
};

/** What a block is of, by its runs. A marker that belongs to no table is the end of one, which is nothing. */
export const typeOfGroup = (group: readonly Run[]): string => {
  const [head] = group;
  if (head === undefined) return "textblock";
  const type = typeIn(head);
  return group.length === 1 && PARTS.has(type) ? "end" : type;
};

/** Some runs after a marker of a type, or before the first. */
interface Section {
  head: Run | undefined;
  runs: Run[];
}

/** Runs in sections, each of which a marker of a type begins. What is before the first is a section too, if there is any. */
const sectionsOf = (runs: readonly Run[], type: string): Section[] => {
  let current: Section = { head: undefined, runs: [] };
  const sections: Section[] = [current];
  for (const run of runs) {
    if (typeIn(run) === type) {
      current = { head: run, runs: [] };
      sections.push(current);
    } else current.runs.push(run);
  }
  return sections.filter(({ head, runs: held }) => head !== undefined || held.length > 0);
};

const cellOf = ({ head, runs }: Section, into: DocSchema): Node => {
  const texts = runs.map((run) => nodeOf(run, into));
  return head === undefined ? into.node("cell", { column: LOOSE }, texts) : into.node("cell", nodeOf(head, into).attrs, texts);
};

const rowOf = ({ head, runs }: Section, into: DocSchema): Node => {
  const cells = sectionsOf(runs, "cell").map((section) => cellOf(section, into));
  return into.node("row", head === undefined ? { id: LOOSE } : nodeOf(head, into).attrs, cells);
};

const tableOf = (head: Run, [runs, into]: [readonly Run[], DocSchema]): Node =>
  into.node("table", nodeOf(head, into).attrs, sectionsOf(runs, "row").map((section) => rowOf(section, into)));

/** The block that some runs are. It changes nothing. What is not valid cannot be read. */
export const blockOf = (group: readonly Run[], into: DocSchema = schema): Node => {
  const [head, ...more] = group;
  if (head === undefined) throw new Unreadable("A block has no runs.");
  if (more.length > 0) return tableOf(head, [more.slice(0, -1), into]);
  return typeOfGroup(group) === "end" ? into.node("end") : nodeOf(head, into);
};

/** The blocks of a text. It changes nothing: what cannot be read is an error, and never removed. */
export const blocksIn = (text: Y.Text, into: DocSchema = schema): Node[] => groupsIn(text).map((group) => blockOf(group, into));
