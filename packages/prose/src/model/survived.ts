import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { blocksBetween } from "./between.js";
import { startOf } from "./flat.js";
import { type Piece, piecesOf } from "./pieces.js";
import { byKey } from "./ranges.js";

/** A piece of a document after some edits, and whether none of them replaced it. */
interface Survivor {
  at: number;
  stays: boolean;
}

const typeOf = ({ node }: Piece): string => node.type.name;

/** The position of each piece of a document. That of the end of a table is in the table, after all else. */
const positionsOf = (doc: Node): number[] => {
  const positions: number[] = [];
  doc.forEach((node, pos) => {
    positions.push(pos);
    node.descendants((held, offset) => {
      if (held.isBlock) positions.push(pos + 1 + offset);
      return !held.isTextblock;
    });
    if (node.type.name === "table") positions.push(pos + node.nodeSize - 1);
  });
  return positions;
};

/** Where an edit left each piece of a document, if it did not replace it. */
const leftBy = ({ before, doc, mapping }: Transform): (number | undefined)[] => {
  const [was, now, places] = [piecesOf(before.children), piecesOf(doc.children), new Map(positionsOf(doc).map((pos, at) => [pos, at]))];
  const positions = positionsOf(before);
  return was.map((piece, index) => {
    const { pos, deletedAfter } = mapping.mapResult(positions[index] ?? 0, 1);
    const at = deletedAfter ? undefined : places.get(pos);
    const other = at === undefined ? undefined : now[at];
    return other !== undefined && typeOf(other) === typeOf(piece) ? at : undefined;
  });
};

/** What became of each piece of a document in an edit. One that was replaced is the next of the same name that is not another one. */
const survivorsOf = (edit: Transform): (Survivor | undefined)[] => {
  const left = leftBy(edit);
  const taken = new Set(left);
  const others = byKey([...piecesOf(edit.doc.children).entries()].filter(([at]) => !taken.has(at)), ([, { key }]) => key);
  return piecesOf(edit.before.children).map(({ key }, index) => {
    const at = left[index];
    if (at !== undefined) return { at, stays: true };
    const [next] = others.get(key)?.shift() ?? [];
    return next === undefined ? undefined : { at: next, stays: false };
  });
};

/** What became of each piece of a document in some edits, one after the other. */
const survivorsAfter = (first: readonly Piece[], edits: readonly Transform[]): (Survivor | undefined)[] =>
  edits.reduce<(Survivor | undefined)[]>((all, edit) => {
    const next = survivorsOf(edit);
    return all.map((one) => {
      const other = one === undefined ? undefined : next[one.at];
      return one === undefined || other === undefined ? undefined : { at: other.at, stays: one.stays && other.stays };
    });
  }, first.map((_piece, at) => ({ at, stays: true })));

/** What some edits came to: where the first block begins that they changed, its pieces and those after it up to the last, and which stay where they were. */
export interface EditsOutcome {
  at: number;
  was: Piece[];
  now: Piece[];
  stay: ReadonlySet<string>;
}

/** What some edits came to. A piece is the same one after them, also when they gave it another name, and no other piece is. */
export const outcomeOf = ([before, after]: [Node, Node], edits: readonly Transform[]): EditsOutcome | null => {
  const between = blocksBetween(before, after);
  if (between === null) return null;
  const { first, blocks } = between;
  const [all, skipped] = [piecesOf(after.children), piecesOf(before.children.slice(0, first)).length];
  const survivors = survivorsAfter(piecesOf(before.children), edits).slice(skipped);
  const names = survivors.map((survivor) => (survivor === undefined ? undefined : all[survivor.at]?.key));
  const known = new Set(names);
  const was = piecesOf(blocks[0]).map((piece, at) => Object.assign(piece, { key: names[at] ?? (known.has(piece.key) ? `gone ${String(at)}` : piece.key) }));
  const stay = new Set(was.filter((_piece, at) => survivors[at]?.stays === true).map(({ key }) => key));
  return { at: startOf(before.children.slice(0, first)), was, now: piecesOf(blocks[1]), stay };
};
