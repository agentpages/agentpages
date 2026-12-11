import type { Node } from "prosemirror-model";
import { hashIn } from "../model/hash.js";
import { type Block, blocksOf, idOf } from "../model/places.js";
import { rootLine, viewIn } from "./lines.js";

const hashesIn = (blocks: readonly Block[]): Map<string, string> => new Map(blocks.map((block) => [idOf(block.node), hashIn(blocks, block)]));

/** Runs of blocks that did not change, as one line for each run. */
const withGaps = (blocks: readonly Block[], isChanged: (block: Block) => boolean): string[] => {
  const runs: (Block | number)[] = [];
  for (const block of blocks) {
    const last = runs.at(-1);
    if (isChanged(block) || typeof last !== "number") runs.push(isChanged(block) ? block : 1);
    else runs.splice(-1, 1, last + 1);
  }
  return runs.map((run) => (typeof run === "number" ? `@gap ${String(run)}` : viewIn(blocks, [run])));
};

/** What changed from one document to another: each block that is new or changed in full, `@gap` for blocks that are not, and `@gone` for each that went. */
export const sinceLines = (before: Node, after: Node): string => {
  if (after.eq(before)) return "Nothing changed.";
  const was = hashesIn(blocksOf(before));
  const blocks = blocksOf(after);
  const now = hashesIn(blocks);
  const changed = withGaps(blocks, ({ node }) => was.get(idOf(node)) !== now.get(idOf(node)));
  const gone = [...was.keys()].filter((id) => !now.has(id)).map((id) => `@gone ${id}`);
  return [rootLine(after), ...changed, ...gone].join("\n");
};
