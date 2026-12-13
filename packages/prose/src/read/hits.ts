import type { Block } from "../model/places.js";
import { oneLine } from "../model/text.js";
import type { Hit } from "./find.js";
import { headOf } from "./lines.js";

const AROUND = 24;

const around = ({ block, from, to }: Hit): string => {
  const text = block.node.textContent;
  const start = Math.max(0, from - block.pos - 1 - AROUND);
  const end = to - block.pos - 1 + AROUND;
  return `${start === 0 ? "" : "…"}${oneLine(text.slice(start, end))}${end < text.length ? "…" : ""}`;
};

/** Where some words are, a line each, with the number to ask for that one by. */
export const hitLines = (blocks: readonly Block[], { hits, most }: { hits: readonly Hit[]; most: number }): string => {
  const lines = hits.slice(0, most).map((hit, at) => `nth ${String(at + 1)} ${headOf(blocks, hit.block)} ${around(hit)}`);
  return [...lines, ...(hits.length > most ? [`… and ${String(hits.length - most)} more`] : [])].join("\n");
};
