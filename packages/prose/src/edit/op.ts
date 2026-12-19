import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Naming } from "../model/ids.js";
import { asOne } from "./apply.js";
import type { OpChange } from "./change.js";
import { identified } from "./footnotes.js";
import { lossesOf } from "./losses.js";
import { changeFor } from "./ops.js";
import { everyPlace } from "./places.js";
import type { PlainOp } from "./plain.js";

const changeOfOne = (doc: Node, { op, naming }: { op: PlainOp; naming: Naming }): OpChange => {
  const change = identified(changeFor(doc, op), naming);
  return { ...change, notices: [...change.notices, ...lossesOf(doc, { op, change })] };
};

/** What an op does to a document, at every place that it is aimed at. */
export const opChangeOf = (doc: Node, { op, names, naming }: { op: PlainOp; names: DocNames; naming: Naming }): OpChange =>
  asOne(everyPlace(doc, { op, names }).map((one) => changeOfOne(doc, { op: one, naming })));
