import { schema, type Stored } from "@agentpages/doc";
import { redoDepth, undoDepth } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { AllSelection, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { canJoin } from "prosemirror-transform";
import { before } from "./doc.ts";
import { arrive, type LiveDoc, type Person, type Way } from "./live-doc.ts";

/** One thing that happens on a page: what, and four numbers that say where and how. */
export type Step = readonly [act: string, a: number, b: number, c: number, who: number];

/** A page while things happen on it. Whoever writes puts a new mark in the text: `p1;` is a person's, `a2;` the agent's. */
export interface Stage {
  live: LiveDoc;
  newMark: (who: "p" | "a") => string;
  /** Makes an edit of a person's. */
  edit: (person: Person, change: (editor: EditorState) => Transaction | undefined) => void;
  /** Undoes or redoes. */
  travel: (person: Person, way: "undo" | "redo") => void;
}

interface At extends Stage {
  person: Person;
  doc: Node;
  /** The block that the step is about, its place among the blocks and its position. */
  node: Node;
  nth: number;
  pos: number;
  a: number;
  b: number;
  c: number;
}

type Act = (at: At) => unknown;

const pick = <T>(from: readonly T[], at: number): T | undefined => from[at % from.length];

/** A place in a text that splits no mark. */
const offsetIn = ({ textContent }: Node, at: number): number => {
  const places = [0, ...[...textContent.matchAll(/;/gu)].map(({ index }) => index + 1), textContent.length];
  return pick(places, at) ?? 0;
};

const ofText = (act: Act): Act => (at) => {
  if (at.node.isTextblock) act(at);
};

const type = ofText(({ edit, person, newMark, node, pos, b }) => {
  edit(person, ({ tr }) => {
    const [mark, place] = [newMark("p"), pos + 1 + offsetIn(node, b)];
    tr.insertText(mark, place);
    return tr.setSelection(TextSelection.create(tr.doc, place + mark.length));
  });
});

const split = ofText(({ edit, person, node, pos, b }) => {
  edit(person, ({ tr }) => tr.split(pos + 1 + offsetIn(node, b)));
});

const join: Act = ({ edit, person, doc, node, nth, pos }) => {
  if (nth > 0 && node.isTextblock && canJoin(doc, pos)) edit(person, ({ tr }) => tr.join(pos));
};

const deleteRange: Act = ({ edit, person, doc, nth, pos, b }) => {
  const last = Math.min(doc.childCount - 1, nth + (b % 3));
  const end = before(doc, last) + doc.child(last).nodeSize - 1;
  if (pos + 1 < end) edit(person, ({ tr }) => tr.deleteRange(pos + 1, end));
};

const deleteAll: Act = ({ edit, person, doc }) => {
  edit(person, ({ tr }) => tr.setSelection(new AllSelection(doc)).deleteSelection());
};

const deleteBlock: Act = (at) => {
  const { edit, person, doc, node, pos } = at;
  if (doc.childCount === 1) deleteAll(at);
  else edit(person, ({ tr }) => tr.delete(pos, pos + node.nodeSize));
};

const move: Act = ({ edit, person, doc, node, nth, pos, b, c }) => {
  const to = b % doc.childCount;
  if (to === nth) return;
  edit(person, ({ tr }) => {
    tr.delete(pos, pos + node.nodeSize);
    return tr.insert(tr.mapping.map(before(doc, to)), node.type.create({ ...node.attrs, depth: c % 3 }, node.content));
  });
};

const nest = (by: number): Act => ({ edit, person, node, pos }) => {
  const depth = Number(node.attrs.depth) + by;
  if (depth >= 0) edit(person, ({ tr }) => tr.setNodeAttribute(pos, "depth", depth));
};

const copy: Act = ({ edit, person, doc, nth, pos, b, c }) => {
  const end = before(doc, Math.min(doc.childCount, nth + 1 + (b % 2)));
  edit(person, ({ tr }) => tr.insert(before(doc, c % (doc.childCount + 1)), doc.slice(pos, end).content));
};

const paste: Act = ({ edit, person, newMark, pos, b }) => {
  if (b % 3 !== 0) return;
  const blocks = Array.from({ length: 5 }, (_, at) => schema.node("paragraph", { depth: at % 3 }, schema.text(newMark("p"))));
  edit(person, ({ tr }) => tr.insert(pos, blocks));
};

const changeKind = ofText(({ edit, person, node: { attrs }, pos, b }) => {
  const name = pick(["quote", "heading", "paragraph"] as const, b) ?? "quote";
  const { id, depth, index } = attrs;
  edit(person, ({ tr }) => tr.setNodeMarkup(pos, schema.nodes[name], { id: String(id), depth: Number(depth), index: String(index) }));
});

const travelTo = (way: "undo" | "redo"): Act => ({ travel, person }) => {
  const depth = way === "undo" ? undoDepth : redoDepth;
  for (let left = Number(depth(person.session.editor())); left > 0; left -= 1) travel(person, way);
};

interface Op {
  op: "put" | "delete";
  collection: string;
  id: string;
  data?: object;
}

const put = (id: string, data: object): Op => ({ op: "put", collection: "blocks", id, data });

const deletion = (id: string): Op => ({ op: "delete", collection: "blocks", id });

/** A put of a paragraph that says its id, or something else. */
export const putParagraph = (id: string, [parent, index, text = id]: [string | null, string, string?]): Op =>
  put(id, { parent, index, kind: "paragraph", content: [{ text }] });

interface Aim {
  target: Stored;
  other: Stored | undefined;
  parent: string | null;
  index: string;
  mark: string;
}

const rewriting = ({ target: { id, data }, mark }: Aim): Op[] => [put(id, "content" in data ? { ...data, content: [{ text: mark }] } : data)];

const adding = ({ parent, index, mark }: Aim): Op[] => [putParagraph(`agent-${mark.slice(0, -1)}`, [parent, index, mark])];

const moving = ({ target: { id, data }, parent, index }: Aim): Op[] => [put(id, { ...data, parent, index })];

const deleting = ({ target }: Aim): Op[] => [deletion(target.id)];

const replacing = (aim: Aim): Op[] => [deletion(aim.target.id), ...adding({ ...aim, parent: null }), deletion(aim.other?.id ?? "none")];

const AGENT = [rewriting, rewriting, adding, adding, moving, deleting, deleting, replacing];

const actAsAgent: Act = async ({ live, newMark, a, b, c }) => {
  const documents = await live.read();
  const target = pick(documents, a) ?? { id: "agent-first", data: { parent: null, index: "a", kind: "divider" } };
  const parent = pick([null, ...documents.map(({ id }) => id)], b) ?? null;
  const index = pick(["a1", "a1", "a2", "h", "n", "1"], c) ?? "";
  await live.write(pick(AGENT, a + b + c)?.({ target, other: pick(documents, b), parent, index, mark: newMark("a") }) ?? []);
};

const wayOut: Act = ({ person, b }) => {
  person.way = pick<Way>(["down", "deaf", "slow", "slow"], b) ?? "up";
  if (person.way !== "slow") person.release(Infinity);
};

const pass = (ms: number): Act => async ({ live }) => {
  live.advance(ms);
  await arrive();
};

const ACTS: Record<string, Act> = {
  type,
  split,
  join,
  delrange: deleteRange,
  delblock: deleteBlock,
  selall: (at) => { if (at.b % 4 === 0) deleteAll(at); },
  move,
  indent: nest(1),
  outdent: nest(-1),
  dup: copy,
  pastemany: paste,
  kind: changeKind,
  undo: ({ travel, person }) => { travel(person, "undo"); },
  redo: ({ travel, person }) => { travel(person, "redo"); },
  undoall: travelTo("undo"),
  redoall: travelTo("redo"),
  agent: actAsAgent,
  wait: ({ live, b }) => { live.advance(pick([50, 300, 300, 1000, 5000, 31_000], b) ?? 0); },
  arrive: ({ b }) => arrive(1 + (b % 10)),
  way: wayOut,
  up: ({ person }) => {
    person.way = "up";
    person.release(Infinity);
  },
  release: ({ person, b }) => { person.release(1 + (b % 2)); },
  long: pass(4_000_000),
  resync: pass(8_000_000),
};

const OFTEN = ["type", "type", "agent", "agent", "agent", "wait", "wait", "arrive", "arrive", "undo"];

/** What can happen, the likelier the more often it is named. */
export const HAPPENINGS: string[] = [...OFTEN, ...Object.keys(ACTS)];

/** Lets one thing happen. */
export const happen = async (stage: Stage, [act, a, b, c, who]: Step): Promise<void> => {
  const person = pick(stage.live.people, who);
  if (person === undefined) return;
  const { doc } = person.session.editor();
  const nth = a % doc.childCount;
  await ACTS[act]?.({ ...stage, person, doc, nth, node: doc.child(nth), pos: before(doc, nth), a, b, c });
};
