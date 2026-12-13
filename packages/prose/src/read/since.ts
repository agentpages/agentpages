import type { Node } from "prosemirror-model";
import { type Block, blocksOf, idOf } from "../model/places.js";
import { hashesIn, rootLine, viewIn } from "./lines.js";

/** Runs of blocks that did not change, as one line for each run. */
const withGaps = (blocks: readonly Block[], isChanged: (block: Block) => boolean): string[] => {
  const runs: (Block | number)[] = [];
  for (const block of blocks) {
    const last = runs.at(-1);
    if (isChanged(block) || typeof last !== "number") runs.push(isChanged(block) ? block : 1);
    else runs.splice(-1, 1, last + 1);
  }
  const view = viewIn(blocks);
  return runs.map((run) => (typeof run === "number" ? `@gap ${String(run)}` : view([run])));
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
