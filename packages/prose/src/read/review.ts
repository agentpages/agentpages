import type { Node } from "prosemirror-model";
import type { Cover } from "../model/schema.js";
import { coversOf, isSameCover } from "../model/spans.js";
import { gridOf } from "../model/tables/grid.js";
import type { TableLook } from "./look.js";

const saidOf = ({ kind, fields }: Cover): string => {
  if (kind === "comment") return `comment=${String(fields.thread)}`;
  const suggestion = `${kind}=${String(fields.s)}`;
  if (kind === "set") return suggestion + JSON.stringify(fields.to);
  return kind === "move" ? `${suggestion} after=${String(fields.after)}` : suggestion;
};

/** What is said of a node, and not of what holds it already. */
const ownSaid = (node: Node, around: readonly Node[] = []): string[] =>
  coversOf(node)
    .filter((cover) => !around.some((holder) => coversOf(holder).some((other) => isSameCover(cover, other))))
    .map(saidOf);

/** The threads on a block as a whole, and what is suggested of it, as `ins=<suggestion>`. */
export const coverWords = (node: Node): string[] => ownSaid(node);

/** The same of the rows and the cells of a table. */
export const coverLooks = (table: Node): TableLook[] => [
  ...table.children.flatMap((row, at) => ownSaid(row, [table]).map((value) => ({ of: `row ${String(at + 1)}`, value }))),
  ...gridOf(table).slots.flatMap(({ node, row, col }) =>
    ownSaid(node, [table, ...table.children.slice(row, row + 1)]).map((value) => ({ of: `row ${String(row + 1)} col ${String(col + 1)}`, value })),
  ),
];
