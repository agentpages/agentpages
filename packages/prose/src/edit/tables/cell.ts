import type { DocContent, DocSide } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { type Block, endOf } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import { isBlankCell, type Slot, textsIn } from "../../model/tables/grid.js";
import { changeOf, type OpChange } from "../change.js";
import { typed } from "../letters.js";
import { innerOf, rewording } from "../words.js";
import { retexted, textsFrom } from "./content.js";
import { type Cells, tableChange } from "./place.js";

export type OneCell = Cells & { cell: Slot };

const changedTo = ({ grid, table, cell }: OneCell, texts: readonly Node[]): OpChange =>
  tableChange({ table }, { grid: { ...grid, slots: grid.slots.map((slot) => (slot === cell ? { ...slot, node: retexted(slot.node, texts) } : slot)) } });

const noted = (change: OpChange, notices: readonly string[]): OpChange => ({ ...change, notices: [...change.notices, ...notices] });

const only = ([text, ...more]: readonly Block[]): Block | undefined => (more.length === 0 ? text : undefined);

export const cellCleared = (cells: OneCell): OpChange => changedTo(cells, []);

/** Writes a cell anew. Text that is all of it is reworded. */
export const cellReplaced = (doc: Node, { cells, content }: { cells: OneCell; content: DocContent }): OpChange => {
  const text = only(textsIn(cells.table, cells.cell));
  if ("text" in content && text !== undefined) return rewording(doc, { block: text, ...innerOf(text), text: content.text });
  const { texts, notices } = textsFrom(content);
  return noted(changedTo(cells, texts), notices);
};

/** Words typed at the start of the first text of a cell, or the end of its last. */
const typedAt = (doc: Node, { text, side, words }: { text: Block; side: "start" | "end"; words: string }): OpChange => {
  const pos = side === "start" ? text.pos + 1 : endOf(text) - 1;
  return changeOf(typed(doc, { from: pos, to: pos, text: words }), []);
};

/** Writes at the start or the end of what is in a cell. */
export const cellAdded = (doc: Node, { cells, side, content }: { cells: OneCell; side: DocSide; content: DocContent }): OpChange => {
  if (side !== "start" && side !== "end") throw new Refused("wrong_target", { message: "Beside a cell there is no place. Name a row or a column, or the `start` or `end` of the cell." });
  const all = textsIn(cells.table, cells.cell);
  const text = side === "start" ? all.at(0) : all.at(-1);
  if ("text" in content && text !== undefined) return typedAt(doc, { text, side, words: content.text });
  const { texts, notices } = textsFrom(content);
  const was = isBlankCell(cells.cell.node) ? [] : cells.cell.node.children;
  return noted(side === "start" ? changedTo(cells, [...texts, ...was]) : changedTo(cells, [...was, ...texts]), notices);
};
