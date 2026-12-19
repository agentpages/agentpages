import { blocksIn, proseModel, repairIds, sayRedone, schema, spansOf, stepsWritten, TEXT } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { docFrom, editedIn, type Kept, mergedInto, writtenAs } from "./prose-live.ts";
import { seeded } from "./random.ts";

/** A person who writes as an editor does, with its undo, and sends nothing until a sync. */
interface Writer {
  yjs: Y.Doc;
  text: Y.Text;
  history: Y.UndoManager;
  unsent: Uint8Array[];
}

const REMOTE = "remote";

const writerOf = (document: Kept, client: number): Writer => {
  const yjs = Object.assign(docFrom(proseModel.state(document)), { clientID: client });
  const text = yjs.getText(TEXT);
  const history = new Y.UndoManager([text, spansOf(yjs)], { trackedOrigins: new Set([client]), captureTimeout: 0 });
  history.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, { undone: stackItem, rest: [], most: Infinity }); });
  const unsent: Uint8Array[] = [];
  yjs.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin !== REMOTE) unsent.push(update);
  });
  return { yjs, text, history, unsent };
};

const shownTo = ({ text }: Writer): Node => schema.node("doc", null, blocksIn(text));

/** The letters of a document. The number of a footnote reads as the capital of what its note says. */
const lettersIn = (doc: Node): string => {
  const said = new Map(doc.children.map(({ attrs, textContent }) => [attrs.id, textContent.toUpperCase()]));
  return doc.textBetween(0, doc.content.size, "", ({ attrs, isInline }) => (isInline ? (said.get(attrs.note) ?? "") : ""));
};

const lettersOf = (writer: Writer): string => lettersIn(shownTo(writer));

/** Does an edit as an editor does: with an id of its own for every block, and into the text step by step. */
const edits = (writer: Writer, change: (edit: Transform) => void): void => {
  const edit = new Transform(shownTo(writer));
  change(edit);
  repairIds(edit, seeded(writer.text.length));
  writer.yjs.transact(() => { stepsWritten(writer.text, [[edit], { most: Infinity }]); }, writer.yjs.clientID);
};

/** What people do, all at the start of the document. */
const ACTS = {
  type: (writer: Writer, typed: string[]) => {
    const letter = String.fromCodePoint(0x34_00 + typed.length);
    typed.push(letter);
    edits(writer, (edit) => { edit.insert(1, schema.text(letter)); });
  },
  delete: (writer: Writer) => { edits(writer, (edit) => { if (edit.doc.child(0).childCount > 0) edit.delete(1, 2); }); },
  move: (writer: Writer) => {
    edits(writer, (edit) => {
      const block = edit.doc.child(0);
      edit.insert(edit.doc.content.size, block).delete(0, block.nodeSize);
    });
  },
  undo: ({ history }: Writer) => { history.undo(); },
  redo: ({ history }: Writer) => { history.redo(); },
  split: (writer: Writer) => { edits(writer, (edit) => { if (edit.doc.child(0).content.size > 1) edit.split(2); }); },
  join: (writer: Writer) => { edits(writer, (edit) => { if (edit.doc.childCount > 1) edit.join(edit.doc.child(0).nodeSize); }); },
};

type ActName = keyof typeof ACTS;

/**
 * What each of two people does, and when: `a` and `b` are their next acts, `A` and `B` their syncs with the Store, and
 * `1` and `2` that they hear of the Store and have not sent what is theirs, so that they may see two copies of a letter.
 * `g` is an agent that takes the first place of the document away.
 */
interface Case {
  a: readonly ActName[];
  b: readonly ActName[];
  order: string;
}

const hear = (document: Kept, { yjs }: Writer): void => { Y.applyUpdate(yjs, proseModel.state(document), REMOTE); };

const sync = (document: Kept, writer: Writer): void => {
  for (const update of writer.unsent.splice(0)) mergedInto(document, update);
  hear(document, writer);
};

/** Notes the letters that a person took away, and those they brought back. */
const noted = (removed: Set<string>, [before, after]: [string, string]): void => {
  for (const letter of before) if (!after.includes(letter)) removed.add(letter);
  for (const letter of after) if (!before.includes(letter)) removed.delete(letter);
};

interface Player {
  writer: Writer;
  left: ActName[];
  removed: Set<string>;
}

const playerOf = (document: Kept, [client, acts]: [number, readonly ActName[]]): Player => ({ writer: writerOf(document, client), left: [...acts], removed: new Set() });

const act = ({ writer, left, removed }: Player, typed: string[]): void => {
  const name = left.shift();
  if (name === undefined) throw new Error("There is nothing left to do.");
  const before = lettersOf(writer);
  ACTS[name](writer, typed);
  noted(removed, [before, lettersOf(writer)]);
};

const storedIn = (document: Kept): Node => schema.node("doc", null, blocksIn(docFrom(proseModel.state(document)).getText(TEXT)));

/** An agent writes the first block without its first place. */
const firstTaken = (document: Kept, removed: Set<string>): void => {
  const before = storedIn(document);
  const block = before.child(0);
  const markdown = block.content.cut(1).content.map((words) => (words.isText ? words.textContent : `[^${String(words.attrs.note)}]`)).join("");
  if (markdown !== "") editedIn(document, { op: "replace", target: { blocks: [block.attrs.id] }, content: { markdown }, force: true });
  noted(removed, [lettersIn(before), lettersIn(storedIn(document))]);
};

/** Plays a case, and lets everyone have everything. Returns the letters that were typed, and those that the agent took away. */
const playedBy = (document: Kept, [one, two, order]: [Player, Player, string]): { typed: string[]; taken: Set<string> } => {
  const [typed, taken]: [string[], Set<string>] = [[], new Set()];
  for (const turn of `${order}ABABAB`) {
    const player = "aA1".includes(turn) ? one : two;
    if (turn === "g") firstTaken(document, taken);
    else if ("ab".includes(turn)) act(player, typed);
    else if ("AB".includes(turn)) sync(document, player.writer);
    else hear(document, player.writer);
  }
  return { typed, taken };
};

/** Two blocks, and two with footnotes in the first. */
const STARTS = { plain: "ab\n\ncd", noted: "[^e][^f]ab\n\ncd\n\n[^e]: e\n\n[^f]: f" };

/** What is wrong after a case: letters that are gone and that nobody took away, that are there twice, or people who see different pages. */
const wrongAfter = ({ a, b, order }: Case): string[] => {
  const document = writtenAs(order.includes("g") ? STARTS.noted : STARTS.plain);
  const [one, two] = [playerOf(document, [1, a]), playerOf(document, [2, b])];
  const first = lettersOf(one.writer);
  const { typed, taken } = playedBy(document, [one, two, order]);
  const all = Array.from(first).concat(typed);
  const shown = lettersOf(one.writer);
  const isRemoved = (letter: string): boolean => [one.removed, two.removed, taken].some((gone) => gone.has(letter));
  return [
    ...all.filter((letter) => !shown.includes(letter) && !isRemoved(letter)).map((letter) => `lost ${letter}`),
    ...all.filter((letter) => shown.split(letter).length > 2).map((letter) => `doubled ${letter}`),
    ...(shownTo(one.writer).eq(shownTo(two.writer)) ? [] : ["apart"]),
  ];
};

const NAMES: readonly ActName[] = ["type", "delete", "move", "undo", "redo", "split", "join"];

/** Every row of so many acts. */
const rowsOf = (names: readonly ActName[], length: number): ActName[][] =>
  length === 0 ? [[]] : rowsOf(names, length - 1).flatMap((row) => names.map((name) => [...row, name]));

/** Every row of one act or more, up to so many. */
const rowsUpTo = (most: number, names: readonly ActName[]): ActName[][] => Array.from({ length: most }, (_each, at) => rowsOf(names, at + 1)).flat();

type Orders = (a: number, b: number) => string[];

/** Some orders, each after every one of some starts. */
const after = (starts: readonly string[], rest: readonly string[]): string[] => rest.flatMap((order) => starts.map((start) => start + order));

/** Every order of the acts of two people, with a sync, or only news of the Store, or neither after each. */
const everyOrder: Orders = (a, b) => {
  if (a + b === 0) return [""];
  return [...(a > 0 ? after(["a", "aA", "a1"], everyOrder(a - 1, b)) : []), ...(b > 0 ? after(["b", "bB", "b2"], everyOrder(a, b - 1)) : [])];
};

/** Every order, with an agent that acts once, at every time there is. */
const withAgent: Orders = (a, b) =>
  everyOrder(a, b).flatMap((order) => Array.from({ length: order.length + 1 }, (_each, at) => `${order.slice(0, at)}g${order.slice(at)}`));

/** All of one person's acts first, or all of the other's, or in turn with a sync after each. */
const threeOrders: Orders = (a, b) => [
  "a".repeat(a) + "b".repeat(b),
  "b".repeat(b) + "a".repeat(a),
  Array.from({ length: Math.max(a, b) }, (_each, at) => `${at < a ? "aA" : ""}${at < b ? "bB" : ""}`).join(""),
];

const FEW: readonly ActName[] = ["delete", "move", "undo", "redo"];

/** The sets of cases: the most acts of one person and of both, which, and in which orders. The first two run in seconds and the others in minutes: `CASES` names another to run. */
const SETS = {
  some: { most: 2, both: 3, names: FEW, orders: everyOrder },
  noted: { most: 2, both: 2, names: FEW, orders: withAgent },
  notedThree: { most: 2, both: 3, names: FEW, orders: withAgent },
  orders: { most: 2, both: 4, names: NAMES, orders: everyOrder },
  three: { most: 3, both: 6, names: NAMES, orders: threeOrders },
  four: { most: 4, both: 8, names: FEW, orders: threeOrders },
};

const isSet = (name: string): name is keyof typeof SETS => Object.hasOwn(SETS, name);

/** The cases of a set, one by one. */
function* casesOf(name: string): Generator<Case> {
  if (!isSet(name)) throw new Error(`There are no cases ${name}.`);
  const { most, both, names, orders } = SETS[name];
  const all = rowsUpTo(most, names);
  const pairs = all.flatMap((a) => all.map((b) => ({ a, b }))).filter(({ a, b }) => a.length + b.length <= both);
  for (const { a, b } of pairs) {
    for (const order of orders(a.length, b.length)) yield { a, b, order };
  }
}

/** The sets that are asked for. A large set needs `--testTimeout=0`. */
export const setsAsked = (): string[] => (process.env.CASES === undefined ? ["some", "noted"] : [process.env.CASES]);

/** What is wrong in the cases of a set, each with the case. */
export const wrongInCases = (name: string): string[] => {
  const all: string[] = [];
  for (const each of casesOf(name)) {
    const wrong = wrongAfter(each);
    if (wrong.length > 0) all.push(`${each.a.join()} | ${each.b.join()} | ${each.order}: ${wrong.join()}`);
  }
  return all;
};
