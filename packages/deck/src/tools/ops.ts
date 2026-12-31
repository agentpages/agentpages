import type { DeckOp } from "@agentpages/protocol";
import type { Bench } from "./targets.js";
import { copy, move } from "./transfer.js";
import { format } from "./wording/format.js";
import { insertAny } from "./wording/insert.js";
import { removeAny, replaceAny, setAny } from "./wording/ops.js";

/** Does an op. Throws why when it cannot be done. */
export const work = (bench: Bench, op: DeckOp): void => {
  if (op.op === "insert") insertAny(bench, op);
  else if (op.op === "replace") replaceAny(bench, op);
  else if (op.op === "delete") removeAny(bench, op);
  else if (op.op === "move") move(bench, op);
  else if (op.op === "copy") copy(bench, op);
  else if (op.op === "set") setAny(bench, op);
  else format(bench, op);
};
