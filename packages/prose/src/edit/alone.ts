import type { Node } from "prosemirror-model";
import { type Block, blocksOf, endOf, partOf } from "../model/places.js";
import { quoted } from "../model/text.js";
import type { OpChange } from "./change.js";

/** What is told of each heading that goes while all of its section stays. */
export const leftBehind = (doc: Node, { splices }: OpChange): string[] => {
  const blocks = blocksOf(doc);
  const ends = new Map(splices.map(({ from, to }) => [from, to]));
  const isGone = (block: Block): boolean => ends.get(block.pos) === endOf(block);
  return blocks.filter(isGone).flatMap((block) => {
    const [, ...section] = partOf(blocks, block);
    const isAlone = section.length > 0 && !section.some(isGone);
    return isAlone ? [`Only the heading ${quoted(block.node.textContent)} went, and what is under it stayed. For the whole section, name each of its blocks.`] : [];
  });
};
