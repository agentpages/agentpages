import type { DocNames, DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Naming } from "../model/ids.js";
import { Refused } from "../model/refusal.js";
import { clashIn } from "./apply.js";
import type { OpChange } from "./change.js";
import { identified } from "./footnotes.js";
import { lossesOf } from "./losses.js";
import { changeFor } from "./ops.js";
import { everyPlace } from "./places.js";

const changeOfOne = (doc: Node, { op, naming }: { op: DocOp; naming: Naming }): OpChange => {
  const change = identified(changeFor(doc, op), naming);
  return { ...change, notices: [...change.notices, ...lossesOf(doc, { op, change })] };
};

/** What some changes of one op do together. */
const asOne = (changes: readonly OpChange[]): OpChange => {
  if (clashIn(changes) !== undefined) throw new Refused("overlap", { message: "These places are too close together to change at once. Change one with nth, then send the rest." });
  return {
    reach: changes.flatMap(({ reach }) => reach),
    splices: changes.flatMap(({ splices }) => splices),
    restyle: (edit) => { for (const { restyle } of changes) restyle?.(edit); },
    notices: changes.flatMap(({ notices }) => notices),
  };
};

/** What an op does to a document, at every place that it is aimed at. */
export const opChangeOf = (doc: Node, { op, names, naming }: { op: DocOp; names: DocNames; naming: Naming }): OpChange =>
  asOne(everyPlace(doc, { op, names }).map((one) => changeOfOne(doc, { op: one, naming })));
