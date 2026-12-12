import { draftOf, type EntryDraft, type Entries } from "../entries/entries.js";
import type { DocumentLayout } from "../things/things.js";
import { assign } from "./assign.js";
import { kindRule, type Plot, standingAt, treeIn } from "./ground.js";
import { insert } from "./insert.js";
import { refuseDepth, refuseExcess } from "./limits.js";
import type { OpOf, ThingOp } from "./ops.js";
import { move } from "./place.js";
import { EditRefused } from "./refusal.js";
import { remove } from "./remove.js";

const setIn = (plot: Plot, { id, set }: OpOf<"set">): void => {
  if (id === undefined) throw new EditRefused("op_form", `A set in ${plot.root} names the id of what it sets.`);
  const { thing } = standingAt(treeIn(plot), id);
  assign(plot.entries, { id, set, fault: kindRule(plot, thing.kind).fault });
};

/** What ops are done to. */
export interface EditBasis {
  layout: DocumentLayout;
  entries: Entries;
  random: () => number;
}

const inThings = (plot: Plot, op: ThingOp): void => {
  if (op.op === "insert") insert(plot, op);
  else if (op.op === "move") move(plot, op);
  else if (op.op === "delete") remove(plot, op);
  else setIn(plot, op);
};

const noRoot = ({ things, values }: DocumentLayout, { op, root }: ThingOp): EditRefused => {
  const roots = [...things.keys(), ...(op === "set" ? values.keys() : [])];
  return new EditRefused("op_form", `${op} has no root ${root}. There are: ${roots.join(", ")}.`);
};

const apply = (draft: EntryDraft, [{ layout, random }, op]: [EditBasis, ThingOp]): void => {
  const [rule, fault, entries] = [layout.things.get(op.root), layout.values.get(op.root), draft.get(op.root) ?? new Map<string, unknown>()];
  if (rule !== undefined) inThings({ root: op.root, rule, entries, random }, op);
  else if (fault !== undefined && op.op === "set") assign(entries, { id: null, set: op.set, fault });
  else throw noRoot(layout, op);
};

/** The entries after some ops, all of them. Throws why when one cannot be done. */
export const applied = (edited: EditBasis, ops: readonly ThingOp[]): Entries => {
  const draft = draftOf(edited.entries);
  for (const op of ops) apply(draft, [edited, op]);
  refuseExcess(edited.layout, [edited.entries, draft]);
  refuseDepth(edited.layout, draft);
  return draft;
};
