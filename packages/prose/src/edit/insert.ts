import type { DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import type { Written } from "../markdown/parse.js";
import { blocksOf, isBlank, isKind } from "../model/places.js";
import { FOOTNOTE_LETTER } from "../model/schema.js";
import { changeOf, type OpChange, partsOf, withNotes } from "./change.js";
import { blocksFrom, textNotices } from "./content.js";
import { deeper } from "./identity.js";
import { fitting } from "./tables/content.js";
import { typed } from "./letters.js";
import { type Anchor, anchorOf, lineSpot, spotOf } from "./spots.js";

type Insert = Extract<DocOp, { op: "insert" }>;

const textInserted = (doc: Node, { anchor, pos, text }: { anchor: Anchor; pos: number; text: string }): OpChange =>
  changeOf(typed(doc, { from: pos, to: pos, text }), isKind(anchor.block.node, "code") ? [] : textNotices(text));

/** The numbers of footnotes, when that is all there is. */
const numbersIn = ([only, ...more]: readonly Node[]): Fragment | undefined =>
  more.length === 0 && only?.textContent.replaceAll(FOOTNOTE_LETTER, "") === "" ? only.content : undefined;

const blocksInserted = (doc: Node, { op, written }: { op: Insert; written: Written }): OpChange => {
  const { text, notes } = partsOf(written);
  const anchor = anchorOf(blocksOf(doc), op);
  const numbers = numbersIn(text);
  const pos = anchor === undefined || numbers === undefined ? undefined : lineSpot(anchor, op.side);
  const spot = spotOf(doc, op);
  const at = pos ?? spot.pos;
  const content = pos === undefined ? Fragment.from(deeper(spot.isInCell ? fitting(text) : text, spot.depth)) : numbers;
  return withNotes(changeOf({ from: at, to: at, content: Fragment.from(content) }, written.notices), { doc, notes });
};

/** What an insert does. In a document that is an empty paragraph, it takes the place of that. */
export const inserted = (doc: Node, op: Insert): OpChange => {
  const { at, side, content } = op;
  const anchor = anchorOf(blocksOf(doc), { at, side });
  const pos = anchor === undefined ? undefined : lineSpot(anchor, side);
  if ("text" in content && anchor !== undefined && pos !== undefined) return textInserted(doc, { anchor, pos, text: content.text });
  const written = blocksFrom(content);
  if (anchor !== undefined || !doc.children.every(isBlank)) return blocksInserted(doc, { op, written });
  return changeOf({ from: 0, to: doc.content.size, content: Fragment.from(written.blocks) }, written.notices);
};
