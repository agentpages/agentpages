import type { Node } from "prosemirror-model";
import { isKind } from "../model/places.js";
import { schema } from "../model/schema.js";
import { plainWords } from "./plain.js";
import { printed } from "./print.js";

const LEADS: Record<string, string> = { paragraph: "", bullet: "- ", quote: "> " };

const leadOf = (block: Node): string | undefined => {
  if (isKind(block, "heading")) return `${"#".repeat(Number(block.attrs.level))} `;
  if (isKind(block, "check")) return block.attrs.checked === true ? "- [x] " : "- [ ] ";
  if (isKind(block, "ordered")) return `${String(block.attrs.start ?? 1)}. `;
  return LEADS[String(block.attrs.kind)];
};

/** One block of plain words, without the tree that the printer takes. */
const quickly = (block: Node): string | undefined => {
  const lead = block.type === schema.nodes.textblock ? leadOf(block) : undefined;
  const words = lead === undefined ? undefined : plainWords(block);
  return lead === undefined || words === undefined ? undefined : lead + words;
};

/** Blocks as Markdown: one of plain words at once, and any others through the printer. */
export const printMarkdown = (blocks: readonly Node[]): string => {
  const [only, ...more] = blocks;
  const quick = only === undefined || more.length > 0 ? undefined : quickly(only);
  return quick ?? printed(blocks);
};
