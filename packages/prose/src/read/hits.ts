import { textWithChips } from "../markdown/chips.js";
import { hashIn } from "../model/hash.js";
import { type Block, idOf } from "../model/places.js";
import { oneLine } from "../model/text.js";
import type { Hit } from "./find.js";
import { headOf } from "./lines.js";

const AROUND = 24;

const around = ({ block, from, to }: Hit): string => {
  const text = block.node.textContent;
  const start = Math.max(0, from - block.pos - 1 - AROUND);
  const end = Math.min(to - block.pos - 1 + AROUND, text.length);
  return `${start === 0 ? "" : "…"}${oneLine(textWithChips(block.node.cut(start, end)))}${end < text.length ? "…" : ""}`;
};

const placeOf = (blocks: readonly Block[], block: Block): string =>
  block.cell === undefined ? headOf(blocks, block) : `@${idOf(block.cell.table.node)} ${hashIn(blocks, block.cell.table)} row ${String(block.cell.row + 1)} col ${String(block.cell.col + 1)}`;

/** Where some words are, a line each, with the number to ask for that one by. */
export const hitLines = (blocks: readonly Block[], { hits, most }: { hits: readonly Hit[]; most: number }): string => {
  const lines = hits.slice(0, most).map((hit, at) => `nth ${String(at + 1)} ${placeOf(blocks, hit.block)} ${around(hit)}`);
  return [...lines, ...(hits.length > most ? [`… and ${String(hits.length - most)} more`] : [])].join("\n");
};
