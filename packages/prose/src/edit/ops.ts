import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { OpChange } from "./change.js";
import { plainChange } from "./plain.js";
import { cellsChange } from "./tables/route.js";

/** What one op does to a document. */
export const changeFor = (doc: Node, op: DocOp): OpChange => cellsChange(doc, op) ?? plainChange(doc, op);
