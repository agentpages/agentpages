import type { DeckOp } from "@agentpages/protocol";
import { insert } from "./insert.js";
import { remove } from "./remove.js";
import { replace } from "./replace.js";
import { set } from "./set.js";
import type { Bench } from "./targets.js";
import { copy, move } from "./transfer.js";

/** Does an op. Throws why when it cannot be done. */
export const work = (bench: Bench, op: DeckOp): void => {
  if (op.op === "insert") insert(bench, op);
  else if (op.op === "replace") replace(bench, op);
  else if (op.op === "delete") remove(bench, op);
  else if (op.op === "move") move(bench, op);
  else if (op.op === "copy") copy(bench, op);
  else set(bench, op);
};
