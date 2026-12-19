import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { coversOf } from "../model/spans.js";
import { decided } from "../review/decide.js";
import { anchorsIn, markOf, suggestionsIn } from "../review/marks.js";
import { setCovers } from "../review/settle.js";

const saidOf = (doc: Node): string[] => [
  ...(suggestionsIn(doc).size > 0 ? ["Suggestions were left out: the file has the text as it stands without them."] : []),
  ...(anchorsIn(doc).size > 0 ? ["Comments were left out."] : []),
];

/** A document as it stands, with nothing suggested and no comments, and what of it that leaves out. */
export const standing = (doc: Node): { doc: Node; losses: string[] } => {
  const edit = new Transform(doc);
  decided(edit, { suggestion: "all", accept: false });
  edit.removeMark(0, edit.doc.content.size, markOf(doc, "comment"));
  edit.doc.descendants((node, pos) => {
    if (coversOf(node).length > 0) setCovers(edit, [pos, []]);
  });
  return { doc: edit.doc, losses: saidOf(doc) };
};
