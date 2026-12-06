import { type Block, blocksOf, docOf, type Edits, editsBetween, schema, settle } from "@agentpages/doc";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { canJoin, Transform } from "prosemirror-transform";

type Data = Record<string, unknown>;

/** Characters that text handling gets wrong: whitespace, emoji, half of a surrogate pair, markup. */
const character = fc.oneof(
  fc.constantFrom("a", "b", " ", "\n", "\r\n", "\t", "\u0000", " ", "\u{1F600}", "\uD83D", "\uDE00", "<b>", "&"),
  fc.string({ unit: "binary", minLength: 1, maxLength: 1 }),
);

const text = fc.array(character, { minLength: 1, maxLength: 4 }).map((characters) => characters.join(""));

const link = fc.constantFrom("https://a.test/?q=1#b", "http://a.test", "mailto:a@a.test");

const YES = fc.constant(true);

/** Few marks, so that spans next to each other often have the same ones. */
const span = fc.oneof(
  fc.record({ text }),
  fc.record({ text, bold: YES }),
  fc.record({ text, bold: YES, italic: YES, code: YES, link }, { requiredKeys: ["text"] }),
);

const content = fc.array(span, { maxLength: 4 });

const kindOf = (kind: string, fields: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<Data> =>
  fc.record({ kind: fc.constant(kind), ...fields }, { noNullPrototype: true });

/** What is in a block of any kind, without its place. */
const inside: fc.Arbitrary<Data> = fc.oneof(
  kindOf("paragraph", { content }),
  kindOf("quote", { content }),
  kindOf("heading", { content, level: fc.constantFrom(1, 2, 3) }),
  kindOf("list-item", { content, list: fc.constantFrom("bullet", "ordered") }),
  kindOf("code", { text: fc.oneof(fc.constant(""), text) }),
  kindOf("divider", {}),
);

const id = fc.string({ unit: fc.constantFrom("a", "B", "z", "0", "9", "_", "-"), minLength: 1, maxLength: 3 });

/** Few indexes that are close to each other, so that siblings often share one. */
const closeIndex = fc.constantFrom("1", "a", "a1", "a1V", "aa", "z", "zz");

interface Draft {
  data: Data;
  index: string;
  /** Which of the blocks before it is its parent. None for a root. */
  under: number | undefined;
}

/** Roots, children of any block, and long chains of only children. */
const under = fc.option(fc.oneof(fc.nat({ max: 20 }), fc.constant(0)), { nil: undefined, freq: 3 });

const draft = (index: fc.Arbitrary<string>): fc.Arbitrary<Draft> => fc.record({ data: inside, index, under });

const named = (drafts: Draft[], ids: string[]): Block[] =>
  drafts.map(({ data, index, under: back }, at) => ({
    id: String(ids[at]),
    data: { parent: back === undefined || back >= at ? null : String(ids[at - 1 - back]), index, ...data },
  }));

interface Trees {
  minBlocks: number;
}

const treesOf = (drafts: fc.Arbitrary<Draft[]>): fc.Arbitrary<Block[]> =>
  drafts.chain((made) =>
    fc
      .uniqueArray(id, { minLength: made.length, maxLength: made.length })
      .chain((ids) => fc.shuffledSubarray(named(made, ids), { minLength: made.length })),
  );

/** The blocks of any page of the type `doc`, in any order. */
export const anyTree = ({ minBlocks }: Trees): fc.Arbitrary<Block[]> => treesOf(fc.array(draft(closeIndex), { minLength: minBlocks, maxLength: 12 }));

/** The same, where no two blocks share an index. */
export const distinctTree: fc.Arbitrary<Block[]> = treesOf(
  fc.uniqueArray(draft(fc.string({ unit: fc.constantFrom("1", "5", "V", "a", "z"), minLength: 1, maxLength: 4 })), {
    minLength: 2,
    maxLength: 12,
    selector: ({ index }) => index,
  }),
);

const isSpan = (value: unknown): value is { text: string } =>
  typeof value === "object" && value !== null && "text" in value && typeof value.text === "string";

const MARKS = ["bold", "italic", "code", "link"];

const looks = (shown: object): string => JSON.stringify(shown, MARKS);

const joined = (spans: { text: string }[]): { text: string }[] => {
  const result: { text: string }[] = [];
  for (const next of spans) {
    const last = result.at(-1);
    if (last !== undefined && looks(last) === looks(next)) last.text += next.text;
    else result.push({ ...next });
  }
  return result;
};

const merged = (data: Data): Data => (Array.isArray(data.content) ? { ...data, content: joined(data.content.filter(isSpan)) } : data);

/** The blocks of a page by their id, with the neighbouring spans of the same marks as one. */
export const byId = (blocks: readonly Block[]): Record<string, unknown> =>
  Object.fromEntries(blocks.map(({ id: name, data }) => [name, merged(data)]));

/** Ids that no block of a test has. */
export const freshIds = (): (() => string) => {
  let count = 0;
  return () => {
    count += 1;
    return `fresh-${count}`;
  };
};

/** The place before the block `at` of a document. */
export const before = (doc: Node, at: number): number => {
  const sizes = doc.children.slice(0, at).map(({ nodeSize }) => nodeSize);
  return sizes.reduce((sum, size) => sum + size, 0);
};

interface Picked {
  /** The position of a block. */
  at: number;
  /** The position of another, or of the same one. */
  to: number;
  /** A place inside a block. */
  offset: number;
}

type Edit = (transform: Transform, picked: Picked) => void;

const move: Edit = (transform, { at, to }) => {
  const node = transform.doc.child(at);
  const start = before(transform.doc, at);
  const target = before(transform.doc, to + 1);
  transform.delete(start, start + node.nodeSize);
  transform.insert(transform.mapping.map(target), node);
};

const deepened =
  (by: number): Edit =>
  (transform, { at }) => {
    transform.setNodeAttribute(before(transform.doc, at), "depth", Math.max(0, Number(transform.doc.child(at).attrs.depth) + by));
  };

const inBlock = (doc: Node, { at, offset }: Picked): number => before(doc, at) + 1 + (offset % (doc.child(at).content.size + 1));

/** Every kind of edit a person makes of a document. One that cannot be made where it is asked for changes nothing. */
const EDITS: Record<string, Edit> = {
  insert: (transform, { at }) => {
    transform.insert(before(transform.doc, at), schema.node("paragraph", null, schema.text("new")));
  },
  split: (transform, picked) => {
    if (transform.doc.child(picked.at).isTextblock) transform.split(inBlock(transform.doc, picked));
  },
  join: (transform, { at }) => {
    const start = before(transform.doc, at);
    const { nodeBefore, nodeAfter } = transform.doc.resolve(start);
    if ([nodeBefore, nodeAfter].every((node) => node?.isTextblock === true) && canJoin(transform.doc, start)) transform.join(start);
  },
  delete: (transform, { at }) => {
    const start = before(transform.doc, at);
    transform.delete(start, start + transform.doc.child(at).nodeSize);
  },
  cut: (transform, picked) => {
    const places = [inBlock(transform.doc, picked), inBlock(transform.doc, { ...picked, at: picked.to })];
    transform.deleteRange(Math.min(...places), Math.max(...places));
  },
  copy: (transform, { at, to }) => {
    transform.insert(before(transform.doc, to), transform.doc.child(at));
  },
  move,
  indent: deepened(1),
  outdent: deepened(-1),
  type: (transform, picked) => {
    if (transform.doc.child(picked.at).isTextblock) transform.insert(inBlock(transform.doc, picked), schema.text("x"));
  },
};

export interface Asked {
  edit: string;
  at: number;
  to: number;
  offset: number;
}

const position = fc.nat({ max: 30 });

/** One edit of any document. */
export const asked: fc.Arbitrary<Asked> = fc.record({ edit: fc.constantFrom(...Object.keys(EDITS)), at: position, to: position, offset: position });

/** A document with one edit made to it, and not settled yet. */
export const edited = (doc: Node, { edit, at, to, offset }: Asked): Transform => {
  const transform = new Transform(doc);
  EDITS[edit]?.(transform, { at: at % doc.childCount, to: to % doc.childCount, offset });
  return transform;
};

/** Settles an edit of `was` with ids that no block of a test has, and an index that can be foretold. */
export const settled = (transform: Transform): Node => {
  settle(transform, { before: transform.docs[0] ?? transform.doc, ids: freshIds(), random: () => 0 });
  return transform.doc;
};

/** A paragraph under a parent. */
export const paragraph = (name: string, [parent, index]: [string | null, string]): Block => ({
  id: name,
  data: { parent, index, kind: "paragraph", content: [{ text: name }] },
});

/** Whether `one` comes before `other` in the order of TREE-3. */
export const sortsBefore = (one: Block, other: Block): boolean => `${one.data.index} ${one.id}` < `${other.data.index} ${other.id}`;

export interface Shown {
  block: Block;
  /** Its parent when the block right before it is its parent, its sibling or nested under a sibling. */
  parentByPlace: string | null | undefined;
  /** Its ancestors, the nearest first. */
  ancestors: string[];
  /** The siblings that are shown before it. */
  siblings: Block[];
}

const ancestorsOf = (blocks: Map<string, Block>, { data }: Block): string[] => {
  const ancestors: string[] = [];
  for (let up = data.parent; up !== null; up = blocks.get(up)?.data.parent ?? null) ancestors.push(up);
  return ancestors;
};

/** The parents that a block can have right after another one: that one, or an ancestor of it. */
const placesAfter = (all: Map<string, Block>, previous: Block | undefined): (string | null)[] =>
  previous === undefined ? [null] : [previous.id, ...ancestorsOf(all, previous), null];

/** Every block of a document where it is shown. */
export const shownIn = (doc: Node): Shown[] => {
  const blocks = blocksOf(doc);
  const all = new Map(blocks.map((block) => [block.id, block]));
  return blocks.map((block, at) => ({
    block,
    parentByPlace: placesAfter(all, blocks[at - 1]).find((parent) => parent === block.data.parent),
    ancestors: ancestorsOf(all, block),
    siblings: blocks.slice(0, at).filter(({ data }) => data.parent === block.data.parent),
  }));
};

/** A page after a commit, as a Store has it: every put, then every delete with all that is still nested under it. */
export const committed = (blocks: Block[], { put, removed }: Edits): Block[] => {
  const all = new Map([...blocks, ...put].map((block) => [block.id, block]));
  return [...all.values()].filter((block) => ![block.id, ...ancestorsOf(all, block)].some((name) => removed.includes(name)));
};

const inPlace = ({ data }: Block): string => JSON.stringify({ ...data, index: "" });

/** The blocks two documents both have, with the same contents and parent. Those of the first are returned, in the order of the second. */
export const unmoved = (was: Node, now: Node): Block[] => {
  const old = new Map(blocksOf(was).map((block) => [block.id, block]));
  return blocksOf(now).flatMap((block) => {
    const same = old.get(block.id);
    return same !== undefined && inPlace(same) === inPlace(block) ? [same] : [];
  });
};

const longestRun = (blocks: Block[]): number => {
  const lengths: number[] = [];
  for (const block of blocks) {
    const earlier = lengths.filter((_, at) => blocks.slice(at, at + 1).every((other) => sortsBefore(other, block)));
    lengths.push(1 + Math.max(0, ...earlier));
  }
  return Math.max(0, ...lengths);
};

/** How few of these blocks must get a new index to sort in the order they are in. */
export const fewestReordered = (blocks: Block[]): number => {
  const parents = [...new Set(blocks.map(({ data }) => data.parent))];
  const runs = parents.map((parent) => longestRun(blocks.filter(({ data }) => data.parent === parent)));
  return blocks.length - runs.reduce((sum, run) => sum + run, 0);
};

export const idsIn = (doc: Node): string[] => blocksOf(doc).map((block) => block.id);

/** The ids of the blocks an edit puts and of those it removes. */
export const touched = (blocks: Block[], change: (transform: Transform) => unknown): { put: string[]; removed: string[]; after: Node } => {
  const transform = new Transform(docOf(blocks));
  change(transform);
  const after = settled(transform);
  const { put, removed } = editsBetween(docOf(blocks), after);
  return { put: put.map((block) => block.id), removed, after };
};
