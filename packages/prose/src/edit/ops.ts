import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { OpChange } from "./change.js";
import { picturesIn, picturesSet } from "./pictures.js";
import { plainChange } from "./plain.js";
import { cellsChange } from "./tables/route.js";

const pictureChange = (doc: Node, op: DocOp): OpChange | undefined => {
  const pictures = op.op === "set" ? picturesIn(doc, op) : [];
  return op.op === "set" && pictures.length > 0 ? picturesSet(pictures, op) : undefined;
};

/** What one op does to a document. */
export const changeFor = (doc: Node, op: DocOp): OpChange => cellsChange(doc, op) ?? pictureChange(doc, op) ?? plainChange(doc, op);
