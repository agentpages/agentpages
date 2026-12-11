import type { DocContent } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { type Block, depthOf, endOf, idOf, isKind } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { Hit } from "../read/find.js";
import { type OpChange, changeOf, type LetterRange } from "./change.js";
import { areWords, blocksFrom, codeFrom, isWritten, textNotices, wordsFrom } from "./content.js";
import { deeper, succeeding } from "./identity.js";
import { reworded } from "./letters.js";

export const innerOf = (block: Block): LetterRange => ({ from: block.pos + 1, to: endOf(block) - 1 });

/** Makes the words in a range others. */
export const rewording = (doc: Node, { block, from, to, text }: LetterRange & { block: Block; text: string }): OpChange => ({
  reach: [{ from, to }],
  splices: reworded(doc, { from, to, text }),
  notices: isKind(block.node, "code") ? [] : textNotices(text),
});

const notInline = ({ node }: Block): Refused => {
  const id = idOf(node);
  return new Refused("not_inline", {
    message: `These are some of the words of block ${id}, and the Markdown is more than words. To add it after the block, insert it with side "after". To replace the block, send blocks: ["${id}"].`,
  });
};

/** Writes quoted words anew. When they are all of their block, so can the block be. */
const rewritten = ({ block, from, to }: Hit, markdown: string): OpChange => {
  const { blocks, notices } = blocksFrom({ markdown });
  if (areWords(blocks)) return changeOf({ from, to, content: Fragment.from(wordsFrom(blocks, markdown)) }, notices);
  const inner = innerOf(block);
  if (from !== inner.from || to !== inner.to) throw notInline(block);
  return changeOf(succeeding([block], deeper(blocks, depthOf(block.node))), notices);
};

/** Puts other words in the place of quoted ones. */
export const wordsReplaced = (doc: Node, { hit, content }: { hit: Hit; content: DocContent }): OpChange => {
  const { block, from, to, isMarkdown } = hit;
  if (isKind(block.node, "code")) return rewording(doc, { block, from, to, text: codeFrom(content) });
  if ("markdown" in content) return rewritten(hit, content.markdown);
  if (isMarkdown && isWritten(content.text)) return rewritten(hit, content.text);
  return rewording(doc, { block, from, to, text: content.text });
};
