import type { Node } from "prosemirror-model";
import { uncutOf } from "../model/marker-bytes.js";
import { piecesOf } from "../model/pieces.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { unitsIn } from "../model/tables/units.js";
import { type Token, tokensIn } from "../model/tokens.js";
import { weightOfAll } from "../model/writes.js";

const rowIdIn = (tokens: readonly Token[]): unknown =>
  tokens.flatMap((token): unknown[] => ("node" in token && token.node.type.name === "row" ? [token.node.attrs.id] : [])).at(0);

/** What each row of the tables of a document takes, with those that its merged cells hold it together with, by the name of the first. */
const rowsOf = (doc: Node): Map<unknown, number> =>
  new Map(
    unitsIn(tokensIn(piecesOf(doc.children)))
      .filter(({ isWhole }) => isWhole)
      .map(({ tokens }): [unknown, number] => [rowIdIn(tokens), weightOfAll(tokens)]),
  );

/** What each block takes beside its letters, such as the caption of a picture, by its name. */
const markersOf = (doc: Node): Map<unknown, number> => new Map(piecesOf(doc.children).map(({ node }): [unknown, number] => [node.attrs.id, uncutOf(node)]));

const REFUSED = {
  row_too_large: { sizesOf: rowsOf, said: "A row of a table, with the rows that its merged cells reach,", mend: "Put less into its cells, split it into several rows, or write the words as blocks beside the table." },
  block_too_large: { sizesOf: markersOf, said: "What a block says beside its text, such as the caption and the alt text of a picture,", mend: "Shorten it, or write the words as a paragraph beside the block." },
} as const;

/** The refusal of an edit that makes a row, or what a block says beside its text, too large for an editor to write it again in one update. */
export const tooLargeFor = (maxUpdateBytes: number, [was, now]: [Node, Node]): ProseRefusal | undefined => {
  for (const code of ["row_too_large", "block_too_large"] as const) {
    const { sizesOf, said, mend } = REFUSED[code];
    const before = sizesOf(was);
    const isLarge = [...sizesOf(now)].some(([id, bytes]) => bytes > maxUpdateBytes && bytes > (before.get(id) ?? 0));
    if (isLarge) return new Refused(code, { message: `${said} can take ${String(maxUpdateBytes)} bytes. ${mend}` }).refusal;
  }
  return undefined;
};

/** The refusal of a decision on suggestions that an editor could not make in one update. */
export const decisionTooLarge = (maxUpdateBytes: number): ProseRefusal => {
  const message = `A decision is made in one update of at most ${String(maxUpdateBytes)} bytes, and this one takes more. Accept or reject smaller parts: one suggestion at a time, in place of \`all\`.`;
  return new Refused("decision_too_large", { message }).refusal;
};
