import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { OpChange } from "./change.js";
import { picturesIn, picturesSet } from "./pictures.js";
import { plainChange } from "./plain.js";
import { cellsChange } from "./tables/route.js";

const pictureChange = (doc: Node, op: DocOp): OpChange | undefined => {
  if (op.op !== "set") return undefined;
  const pictures = picturesIn(doc, op);
  return pictures.length > 0 ? picturesSet(pictures, op) : undefined;
};

/** What one op does to a document. */
export const changeFor = (doc: Node, op: DocOp): OpChange => cellsChange(doc, op) ?? pictureChange(doc, op) ?? plainChange(doc, op);
