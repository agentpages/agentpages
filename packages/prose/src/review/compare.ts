import { diffArrays } from "diff";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { nameOf } from "../model/flat.js";
import { rewordingsOf } from "../model/letters.js";
import { NAMES } from "../model/schema.js";
import { coversOf } from "../model/spans.js";
import { becomingOf, isBy } from "./marks.js";
import { isAllOwn, placeIn, type Proposing, proposedOf, replaced, type Replacing } from "./strike.js";

/** Something that stays in an edited document, and what it is there then. */
export interface Pair {
  was: Node;
  now: Node;
  pos: number;
}

/** What stays, and after which other it stands then, when that changed. */
interface Staying {
  pair: Pair;
  after?: string;
}

/** What blocks are and what they stand after, once they moved from one cell into another, or into or out of one. */
export type Elsewhere = ReadonlyMap<unknown, { now: Node; after: string }>;

/** What a pair is part of: an edit, the blocks that went elsewhere, and the ids that are taken. */
export interface Comparing {
  proposing: Proposing;
  elsewhere: Elsewhere;
  /** The ids of the blocks and the rows that stood in the document before. */
  taken: ReadonlySet<unknown>;
}

export const keyOf = (node: Node): string => `${node.type.name} ${String(nameOf(node))}`;

/** The name of the last of some siblings that has one, or none. */
const lastNamed = (siblings: readonly Node[]): string => siblings.map(nameOf).findLast((name) => typeof name === "string") ?? "";

/** Every block of text in a document, by its id, with what holds it and what it stands after. */
const blocksHeld = (doc: Node): Map<string, { now: Node; holder: string; after: string }> => {
  const held = new Map<string, { now: Node; holder: string; after: string }>();
  const gather = (parent: Node, holder: string): void => {
    for (const [at, node] of parent.children.entries()) {
      const id: unknown = node.attrs.id;
      if (node.isTextblock && typeof id === "string") held.set(id, { now: node, holder, after: lastNamed(parent.children.slice(0, at)) });
      if (!node.isTextblock) gather(node, `${holder}/${keyOf(node)}`);
    }
  };
  gather(doc, "");
  return held;
};

/**
 * The blocks of text that another cell holds than before, or none. One that begins its cell stands after the block that
 * began it before and goes. Where nothing did, where the cell is new, and after another block that does so, it is no
 * move: it goes here and comes there.
 */
export const elsewhereIn = (was: Node, now: Node): Elsewhere => {
  const [before, after] = [blocksHeld(was), blocksHeld(now)];
  const holders = new Set(["", ...[...before.values()].map(({ holder }) => holder)]);
  const goneFrom = (place: string): string => [...before].findLast(([id, { holder }]) => holder === place && !after.has(id))?.[0] ?? "";
  const isMoved = (id: string): boolean => before.has(id) && before.get(id)?.holder !== after.get(id)?.holder;
  const moves = new Map<string, { now: Node; after: string }>();
  for (const [id, held] of [...after].filter(([each, { holder }]) => isMoved(each) && holders.has(holder))) {
    const place = held.after === "" ? goneFrom(held.holder) : held.after;
    if (place !== "" && (moves.has(place) || !isMoved(place))) moves.set(id, { now: held.now, after: place });
  }
  return moves;
};

/** Blocks and rows that come in a document, without the ids of those that stand in it, which keep them. */
const unnamed = (nodes: readonly Node[], taken: ReadonlySet<unknown>): Node[] =>
  nodes.map((node) => {
    if (node.isInline) return node;
    const attrs = taken.has(node.attrs.id) ? { ...node.attrs, id: null } : node.attrs;
    return node.type.create(attrs, node.isTextblock ? node.content : unnamed(node.children, taken));
  });

const changesOf = ({ was, now }: Pair): [string, unknown][] => Object.entries<unknown>(now.attrs).filter(([name, value]) => !NAMES.has(name) && value !== was.attrs[name]);

/** Proposes other attributes for a block, beside those that its author proposed before. */
export const attrsProposed = (proposing: Proposing, pair: Pair): void => {
  const { edit, by } = proposing;
  const [changes, pos] = [changesOf(pair), placeIn(proposing, [pair.pos, 1])];
  const node = edit.doc.nodeAt(pos);
  if (node === null || changes.length === 0) return;
  if (isAllOwn(node, by)) {
    for (const [name, value] of changes) edit.setNodeAttribute(pos, name, value);
    return;
  }
  const before = coversOf(node).filter((cover) => cover.kind === "set" && isBy(by)(cover)).flatMap(becomingOf);
  const to = Object.fromEntries([...before, ...changes].filter(([name, value]) => node.attrs[name] !== value));
  proposedOf(proposing, { pos, kind: "set", ...(Object.keys(to).length === 0 ? {} : { more: { to } }) });
};

const wordsProposed = (proposing: Proposing, { was, now, pos }: Pair): void => {
  let shift = 0;
  const places = rewordingsOf(was.textContent, now.textContent).map(({ at, gone, come }): Replacing => {
    const start = at + shift;
    shift += come.length - gone.length;
    return { from: pos + 1 + at, to: pos + 1 + at + gone.length, slice: new Slice(now.content.cut(start, start + come.length), 0, 0) };
  });
  for (const place of places.toReversed()) replaced(proposing, place);
};

/** What tells something from another that has the same name. */
const tellingOf = (node: Node): string => (node.type.name === "cell" ? String(node.firstChild?.attrs.id) : node.textContent);

/**
 * What the children of two nodes are found by. Two cells of a row can be in one column, and two blocks can have one id,
 * until the Store repairs that: those cells are found by what they begin with too, and those blocks by their words.
 */
const keysBetween = (was: Node, now: Node): ((node: Node) => string) => {
  const [before, after] = [was, now].map(({ children }) => children.map(keyOf));
  const isTwice = (key: string): boolean => [before, after].some((keys = []) => keys.indexOf(key) !== keys.lastIndexOf(key));
  return (node) => (isTwice(keyOf(node)) ? `${keyOf(node)} ${tellingOf(node)}` : keyOf(node));
};

/** What some children of something are in another, each by its key. */
const partOf = ({ was, pos }: Omit<Pair, "now">, siblings: { of: Node; isMoved: boolean; keyIn: (node: Node) => string }): Staying | Replacing => {
  const index = siblings.of.children.findIndex((node) => siblings.keyIn(node) === siblings.keyIn(was));
  const now = siblings.of.children[index];
  if (now === undefined) return { from: pos, to: pos + was.nodeSize, slice: Slice.empty };
  const pair = { was, now, pos };
  return siblings.isMoved ? { pair, after: lastNamed(siblings.of.children.slice(0, index)) } : { pair };
};

/** What stays, comes or goes among the children of something, in their order. */
const partsOf = ({ was, now, pos }: Pair, { elsewhere, taken }: Comparing): (Staying | Replacing)[] => {
  const keyIn = keysBetween(was, now);
  const [before, after] = [was.children.map(keyIn), now.children.map((node, at) => (nameOf(node) === null ? `new ${String(at)}` : keyIn(node)))];
  let [wasAt, nowAt, place] = [0, 0, pos + 1];
  const isNew = (node: Node): boolean => !before.includes(keyIn(node)) && !elsewhere.has(nameOf(node));
  return diffArrays(before, after).flatMap(({ count, added, removed }): (Staying | Replacing)[] => {
    if (added) {
      const fresh = now.children.slice(nowAt, nowAt + count).filter(isNew);
      nowAt += count;
      return fresh.length === 0 ? [] : [{ from: place, to: place, slice: new Slice(Fragment.from(unnamed(fresh, taken)), 0, 0) }];
    }
    const parts = was.children.slice(wasAt, wasAt + count).map((node) => {
      const part = partOf({ was: node, pos: place }, { of: now, isMoved: removed, keyIn });
      place += node.nodeSize;
      return part;
    });
    [wasAt, nowAt] = [wasAt + count, nowAt + (removed ? 0 : count)];
    return parts;
  });
};

const stayingProposed = (comparing: Comparing, { pair, after }: Staying): void => {
  const { proposing } = comparing;
  pairProposed(comparing, pair);
  if (after !== undefined) proposedOf(proposing, { pos: placeIn(proposing, [pair.pos, 1]), kind: "move", more: { after } });
};

/** The blocks in a node that went elsewhere, itself among them, from the last to the first. */
const movedIn = ({ was, pos }: Omit<Pair, "now">, elsewhere: Elsewhere): Required<Staying>[] => {
  const moved = elsewhere.get(nameOf(was));
  if (moved !== undefined) return [{ pair: { was, now: moved.now, pos }, after: moved.after }];
  const found: Required<Staying>[] = [];
  was.descendants((node, offset) => {
    const { now, after } = elsewhere.get(nameOf(node)) ?? {};
    if (now !== undefined && after !== undefined) found.unshift({ pair: { was: node, now, pos: pos + 1 + offset }, after });
    return !node.isTextblock;
  });
  return found;
};

/** Proposes what comes or goes among the children of a pair. A block in what goes that went elsewhere stays, and is proposed to move. */
const placeProposed = (comparing: Comparing, [pair, place]: [Pair, Replacing]): void => {
  const gone = place.from === place.to ? null : pair.was.nodeAt(place.from - pair.pos - 1);
  for (const moved of gone === null ? [] : movedIn({ was: gone, pos: place.from }, comparing.elsewhere)) stayingProposed(comparing, moved);
  replaced(comparing.proposing, place);
};

const insideProposed = (comparing: Comparing, pair: Pair): void => {
  for (const part of partsOf(pair, comparing).toReversed()) {
    if ("pair" in part) stayingProposed(comparing, part);
    else placeProposed(comparing, [pair, part]);
  }
};

/** Proposes all that makes one node another, from its end to its start. */
export const pairProposed = (comparing: Comparing, pair: Pair): void => {
  if (pair.was.eq(pair.now)) return;
  if (pair.was.isTextblock) wordsProposed(comparing.proposing, pair);
  else insideProposed(comparing, pair);
  if (pair.pos >= 0) attrsProposed(comparing.proposing, pair);
};
