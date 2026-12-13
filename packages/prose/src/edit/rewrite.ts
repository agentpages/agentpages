import { Fragment, type Node, Slice } from "prosemirror-model";
import { ReplaceStep, Transform } from "prosemirror-transform";
import type { Random } from "../model/ids.js";
import { complete } from "./complete.js";
import { asSuccessors } from "./identity.js";
import { tableNamedAs } from "./tables/successor.js";

/** A text whose blocks are others, which have the ids of those they take the place of. */
export const rewritten = (doc: Node, { blocks, random }: { blocks: readonly Node[]; random: Random }): Node => {
  const edit = new Transform(doc).step(new ReplaceStep(0, doc.content.size, new Slice(Fragment.from(asSuccessors([doc.children, blocks], tableNamedAs)), 0, 0)));
  complete(edit, random);
  return edit.doc;
};
