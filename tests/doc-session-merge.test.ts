import { type Block, schema } from "@agentpages/doc";
import { AllSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { paragraph } from "./support/doc.ts";
import {
  A, accept, B, type Bench, blockIn, cursor, editBlock, land, list, pasteAfter, reading, removeBlock, SAVE_MS, saved, saving, setDepth, shown, typeIn, typeInAll, typingOn, undone, write, writeUnseen, type Written,
} from "./support/doc-session.ts";

const C = paragraph("c", ["b", "a1"]);
const D = paragraph("d", ["b", "a2"]);

/** A block that says something else. */
const saying = ({ id, data }: Block, text: string): Block => ({ id, data: { ...data, content: [{ text }] } });

const movedTo = ({ id, data }: Block, [parent, index]: [string | null, string]): Block => ({ id, data: { ...data, parent, index } });

interface Case {
  edit: (bench: Bench) => void;
  write: Written[];
  shown: string[];
  sent: string[];
  notice?: string;
}

const typed = (id: string) => (bench: Bench): void => {
  typeIn(bench, [id, "!"]);
};

const removed = (...ids: string[]) => (bench: Bench): void => {
  ids.forEach((id) => {
    removeBlock(bench, id);
  });
};

const CASES: Record<string, Case> = {
  "an edit of one block and a commit on another are both there": {
    edit: typed("a"), write: [saying(B, "theirs")],
    shown: ["a: a!", "b: theirs", "  c: c", "  d: d"], sent: ["put a@1 a!"],
  },
  "the person's unsaved text wins over another text of the same block, and they are told": {
    edit: typed("a"), write: [saying(A, "theirs")],
    shown: ["a: a!", "b: b", "  c: c", "  d: d"], sent: ["put a@2 a!"], notice: "kept-yours",
  },
  "two who wrote the same are told nothing": {
    edit: typed("a"), write: [saying(A, "a!")],
    shown: ["a: a!", "b: b", "  c: c", "  d: d"], sent: [],
  },
  "a block that one moved and the other wrote in has both": {
    edit: typed("a"), write: [movedTo(A, [null, "z"])],
    shown: ["b: b", "  c: c", "  d: d", "a: a!"], sent: ["put a@2 a!"],
  },
  "a block that the person nested elsewhere keeps what the other wrote in it": {
    edit: (bench) => { setDepth(bench, ["b", 1]); }, write: [saying(B, "theirs")],
    shown: ["a: a", "  b: theirs", "  c: c", "  d: d"], sent: ["put b@2 theirs", "put c@1 c", "put d@1 d"],
  },
  "of two moves of a block the person's stays": {
    edit: (bench) => { setDepth(bench, ["d", 0]); }, write: [movedTo(D, ["a", "a1"])],
    shown: ["a: a", "b: b", "  c: c", "d: d"], sent: ["put d@2 d"],
  },
  "a block that the person put before its sibling stays there": {
    edit: (bench) => { editBlock([bench, "d"], ({ tr, pos, node }) => tr.delete(pos, pos + node.nodeSize).insert(6, node)); }, write: [saying(C, "theirs")],
    shown: ["a: a", "b: b", "  d: d", "  c: theirs"], sent: ["put d@1 d"],
  },
  "a block with unsaved text outlives its deletion, and the person is told": {
    edit: typed("a"), write: ["a"],
    shown: ["a: a!", "b: b", "  c: c", "  d: d"], sent: ["put a@0 a!"], notice: "kept-yours",
  },
  "blocks with unsaved text outlive the deletion of the block they are under, in the same order": {
    edit: (bench) => { typed("d")(bench); typed("c")(bench); }, write: ["b", "c", "d"],
    shown: ["a: a", "c: c!", "d: d!"], sent: ["put c@0 c!", "put d@0 d!"], notice: "kept-yours",
  },
  "a block the person only moved does not outlive its deletion": {
    edit: (bench) => { setDepth(bench, ["d", 0]); }, write: ["d"],
    shown: ["a: a", "b: b", "  c: c"], sent: [], notice: "removed-by-other",
  },
  "a block the person made under one that is deleted stays": {
    edit: (bench) => { pasteAfter(bench, ["d", "mine"]); setDepth(bench, ["new-1", 1]); }, write: ["b", "c", "d"],
    shown: ["a: a", "new-1: mine"], sent: ["put new-1@0 mine"], notice: "removed-by-other",
  },
  "a block the person deleted comes back with what the other wrote in it": {
    edit: removed("d"), write: [saying(D, "theirs")],
    shown: ["a: a", "b: b", "  c: c", "  d: theirs"], sent: [],
  },
  "a block the person deleted stays deleted when the other moved it": {
    edit: removed("d"), write: [movedTo(D, [null, "z"])],
    shown: ["a: a", "b: b", "  c: c"], sent: ["delete d@2"],
  },
  "a new block under one the person deleted goes where that one was": {
    edit: removed("d", "c", "b"), write: [paragraph("e", ["b", "a3"]), paragraph("f", ["e", "a1"]), paragraph("z", [null, "a3"])],
    shown: ["a: a", "e: e", "  f: f", "z: z"], sent: ["put e@1 e", "delete d@1", "delete c@1", "delete b@1"],
  },
  "two blocks moved under each other end up under where they were": {
    edit: (bench) => { editBlock([bench, "a"], ({ tr, pos, node }) => tr.delete(pos, pos + node.nodeSize).insert(tr.doc.content.size, node.type.create({ ...node.attrs, depth: 1 }, node.content))); },
    write: [movedTo(B, ["a", "a1"])],
    shown: ["a: a", "  b: b", "    c: c", "    d: d"], sent: ["put a@1 a"],
  },
  "a block the person nested under one that then moved deeper goes as deep as the Store takes": {
    edit: (bench) => { pasteAfter(bench, ["c", "mine"]); setDepth(bench, ["new-1", 2]); }, write: [movedTo(B, ["a", "a1"])],
    shown: ["a: a", "  b: b", "    c: c", "    new-1: mine", "    d: d"], sent: ["put new-1@0 mine"],
  },
};

test.each(Object.entries(CASES))("%s", async (_what, { edit, write: written, notice, ...expected }) => {
  const bench = reading([A, B, C, D]);
  edit(bench);
  write(bench, ...written);
  const status = bench.status();

  expect({ shown: shown(bench), sent: await saved(bench) }).toStrictEqual(expected);
  expect(status.notice).toBe(notice);
  expect(saving(bench)).toStrictEqual([]);
});

test("a block that the Store deleted along with one the person deleted is put back where that one was, with all under it", async () => {
  const bench = reading([A, B]);
  removeBlock(bench, "b");
  saving(bench);
  write(bench, paragraph("new", ["b", "a1"]), paragraph("under", ["new", "a1"]));
  const before = shown(bench);
  land(bench, "new", "under");
  await accept(bench);

  expect([before, shown(bench)]).toStrictEqual([["a: a", "new: new", "  under: under"], ["a: a", "new: new", "  under: under"]]);
  expect(await saved(bench)).toStrictEqual(["put new@0 new", "put under@0 under"]);
});

test.each<[string, { edit: (bench: Bench) => void; sent: string[] }]>([
  ["text", { edit: typed("b"), sent: ["put b@2 b"] }],
  ["a deletion", { edit: removed("b"), sent: ["put b@0 b"] }],
])("%s that the person undoes while it is being saved stays undone", async (_what, { edit, sent }) => {
  const bench = reading([A, B]);
  edit(bench);
  saving(bench);
  undone(bench);
  land(bench);
  await accept(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "b: b"]);
  expect(await saved(bench)).toStrictEqual(sent);
});

test("a commit of the person's that comes back is no change of another's", async () => {
  const bench = typingOn();
  land(bench);
  await accept(bench);

  expect(bench.status().notice).toBeUndefined();
  expect(await saved(bench)).toStrictEqual(["put a@2 a12"]);
});

test("a commit that came back in a new list does not hide what else is new in it", () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "!"]);
  saving(bench);
  writeUnseen(bench, saying(A, "a!"), saying(B, "theirs"), C);
  list(bench);

  expect(shown(bench)).toStrictEqual(["a: a!", "b: theirs", "  c: c"]);
});

test("part of a commit that another wrote is not the commit", () => {
  const bench = reading([A, B]);
  typeInAll(bench, ["a", "b"]);
  saving(bench);
  undone(bench);
  undone(bench);
  write(bench, saying(A, "a!"));

  expect(shown(bench)[0]).toBe("a: a!");
});

const putCursor = ({ session }: Bench, [anchor, head]: [number, number]): void => {
  const { tr } = session.editor();
  session.dispatch(tr.setSelection(TextSelection.create(tr.doc, anchor, head)));
};

const WORDS = [saying(A, "first"), saying(B, "second"), C];

test.each<[string, { written: Written[]; expected: string }]>([
  ["another block is written in", { written: [saying(A, "much longer than it was")], expected: "b@3" }],
  ["a block comes before it", { written: [paragraph("0", [null, "a"])], expected: "b@3" }],
  ["a block before it goes", { written: ["a"], expected: "b@3" }],
  ["its block moves", { written: [movedTo(saying(B, "second"), [null, "A"])], expected: "b@3" }],
  ["every block before and after it changes", { written: [saying(A, "x"), saying(C, "x")], expected: "b@3" }],
  ["its block is written in", { written: [saying(B, "another")], expected: "b@3" }],
  ["its block becomes too short", { written: [saying(B, "x")], expected: "b@1" }],
])("the cursor stays in its place when %s", (_what, { written, expected }) => {
  const bench = reading(WORDS);
  putCursor(bench, [11, 11]);
  const was = cursor(bench);
  write(bench, ...written);

  expect([was, cursor(bench), bench.status().notice]).toStrictEqual(["b@3", expected, undefined]);
});

test("a selection stays on its text when the blocks trade places", () => {
  const bench = reading(WORDS);
  putCursor(bench, [2, 11]);
  write(bench, movedTo(saying(A, "first"), [null, "z"]));
  const { selection, doc } = bench.session.editor();

  expect(shown(bench)).toStrictEqual(["b: second", "  c: c", "a: first"]);
  expect([doc.resolve(selection.anchor).parent.textContent, selection.$anchor.parentOffset, cursor(bench)]).toStrictEqual(["first", 1, "b@3"]);
});

test.each<[string, [number, number]]>([["end", [2, 11]], ["start", [11, 2]]])("a selection whose %s is in a block that goes becomes a cursor at its other end", (_what, ends) => {
  const bench = reading(WORDS);
  putCursor(bench, ends);
  write(bench, "b", "c");
  const { from, to } = bench.session.editor().selection;

  expect([from, to]).toStrictEqual([2, 2]);
});

test.each<[string, Written[]]>([
  ["goes", ["b", "c"]],
  ["has no text any more", [{ id: "b", data: { parent: null, index: "a2", kind: "divider" } }]],
])("the cursor goes to a block nearby when its own %s", (_what, written) => {
  const bench = reading(WORDS);
  putCursor(bench, [11, 11]);
  write(bench, ...written);

  expect(["a@5", "c@0"]).toContain(cursor(bench));
});

test("the person is told that another removed the block of their cursor, until 10 seconds later or the next notice", () => {
  const bench = reading(WORDS);
  putCursor(bench, [11, 11]);
  write(bench, "b", "c");
  const { notice } = bench.status();
  bench.timers.advance(6000);
  typeIn(bench, ["a", "!"]);
  write(bench, saying(A, "theirs"));
  const next = bench.status().notice;
  bench.timers.advance(9999);
  const still = bench.status().notice;
  bench.timers.advance(1);

  expect([notice, next, still]).toStrictEqual(["removed-by-other", "kept-yours", "kept-yours"]);
  expect("notice" in bench.status()).toBe(false);
  expect(bench.timers.staleCancels()).toBe(0);
});

test("a notice that went away is not ended again", () => {
  const bench = reading(WORDS);
  putCursor(bench, [2, 2]);
  write(bench, "a");
  bench.timers.advance(10_000);
  bench.session.close();

  expect(bench.timers.staleCancels()).toBe(0);
});

test("the selection of a whole document stays, and its blocks go without a notice", () => {
  const bench = reading(WORDS);
  const { tr } = bench.session.editor();
  bench.session.dispatch(tr.setSelection(new AllSelection(tr.doc)));
  write(bench, "a");

  expect(bench.session.editor().selection).toBeInstanceOf(AllSelection);
  expect(bench.status().notice).toBeUndefined();
});

test("a mark the person chose for what they type next stays chosen", () => {
  const bench = reading([A, B]);
  bench.session.dispatch(bench.session.editor().tr.setStoredMarks([schema.marks.bold.create()]));
  write(bench, saying(B, "theirs"));

  expect(bench.session.editor().storedMarks?.map(({ type }) => type.name)).toStrictEqual(["bold"]);
});

test("a commit leaves every block that it does not change as it is", () => {
  const bench = reading([A, B, C, D]);
  const nodes = [...bench.session.editor().doc.children];
  write(bench, saying(B, "theirs"));
  const { doc } = bench.session.editor();
  write(bench, A);

  expect(nodes.map((node) => doc.children.includes(node))).toStrictEqual([true, false, true, true]);
  expect(bench.session.editor().doc).toBe(doc);
});

test("a block that moves keeps the others where they are", () => {
  const bench = reading([A, B, C, D]);
  const maps: string[] = [];
  const { doc } = bench.session.editor();
  bench.session.watch((editor) => {
    maps.push(editor.doc.child(0).textContent);
  });
  write(bench, movedTo(D, [null, "A"]));

  expect(shown(bench)).toStrictEqual(["d: d", "a: a", "b: b", "  c: c"]);
  expect(bench.session.editor().doc.children.slice(1)).toStrictEqual(doc.children.slice(0, 3));
  expect(blockIn(bench, "d")?.data).toStrictEqual(movedTo(D, [null, "A"]).data);
  bench.timers.advance(SAVE_MS);
});
