import type { Block } from "@agentpages/doc";
import { closeHistory } from "prosemirror-history";
import { expect, test } from "vitest";
import { paragraph } from "./support/doc.ts";
import { type Bench, blockIn, editBlock, pasteAfter, reading, redone, removeBlock, saved, saying, shown, typeIn, undone, write } from "./support/doc-session.ts";

const A = paragraph("a", [null, "a1"]);
const B = paragraph("b", [null, "a3"]);

const indexNow = (bench: Bench, id: string): string => String(blockIn(bench, id)?.data.index);

/** An index between two blocks that are next to each other. */
const between = (bench: Bench, id: string): string => `${indexNow(bench, id)}V`;

/** A page on which a person pasted two blocks, and another put one between them. */
const shared = async (): Promise<Bench> => {
  const bench = reading([A, B]);
  pasteAfter(bench, ["a", "x", "y"]);
  await saved(bench);
  write(bench, paragraph("theirs", [null, between(bench, "new-1")]));
  return bench;
};

test("undo takes back the person's edit and leaves what another wrote before and after it", async () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "!"]);
  await saved(bench);
  write(bench, paragraph("0", [null, "a"]), { id: "b", data: { ...B.data, content: [{ text: "theirs" }] } });
  undone(bench);

  expect(shown(bench)).toStrictEqual(["0: 0", "a: a", "b: theirs"]);
  expect(await saved(bench)).toStrictEqual(["put a@2 a"]);
});

test("undo does not touch a block that another wrote in since", async () => {
  const bench = reading([A, B]);
  editBlock([bench, "a"], ({ tr, pos }) => tr.delete(pos + 1, pos + 2));
  await saved(bench);
  write(bench, { id: "a", data: { ...A.data, content: [{ text: "theirs" }] } });
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: theirs", "b: b"]);
});

test("undo of several new blocks leaves the one that another put between them, and redo brings them back around it", async () => {
  const bench = await shared();
  const all = shown(bench);
  undone(bench);
  const left = shown(bench);
  const sent = await saved(bench);
  redone(bench);

  expect(all).toStrictEqual(["a: a", "new-1: x", "theirs: theirs", "new-2: y", "b: b"]);
  expect(left).toStrictEqual(["a: a", "theirs: theirs", "b: b"]);
  expect(sent).toStrictEqual(["delete new-2@1", "delete new-1@1"]);
  expect(shown(bench).filter((line) => !line.startsWith("theirs"))).toStrictEqual(["a: a", "new-1: x", "new-2: y", "b: b"]);
  expect(shown(bench)).toContain("theirs: theirs");
});

const indexOf = (bench: Bench, id: string): string => String(bench.store.get(id)?.data.index);

test.each<[string, { at: (bench: Bench) => string; text: string }]>([
  ["wrote in", { at: (bench) => indexOf(bench, "new-1"), text: "theirs" }],
  ["moved", { at: (bench) => between(bench, "new-3"), text: "w" }],
])("undo of several new blocks leaves the one of them that another %s", async (_what, { at: placed, text }) => {
  const bench = reading([A, B]);
  pasteAfter(bench, ["a", "w", "x", "y", "z"]);
  await saved(bench);
  write(bench, { id: "new-1", data: { parent: null, index: placed(bench), kind: "paragraph", content: [{ text }] } });
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: a", `new-1: ${text}`, "b: b"]);
});

test("a block of another's does not become the person's by an edit elsewhere", async () => {
  const bench = await shared();
  typeIn(bench, ["b", "!"]);
  undone(bench);
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "theirs: theirs", "b: b"]);
});

test("a deletion can be undone and redone, though another wrote the block", async () => {
  const bench = reading([A, B]);
  removeBlock(bench, "b");
  undone(bench);
  const back = shown(bench);
  redone(bench);

  expect([back, shown(bench)]).toStrictEqual([["a: a", "b: b"], ["a: a"]]);
  expect(await saved(bench)).toStrictEqual(["delete b@1"]);
});

test("what another writes cannot be undone", () => {
  const bench = reading([A]);
  write(bench, B);
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "b: b"]);
});

test("undo of the first text of a page leaves an empty page, and saves no empty block", async () => {
  const bench = reading([]);
  bench.session.dispatch(bench.session.editor().tr.insertText("mine", 1));
  const sent = await saved(bench);
  undone(bench);

  expect(shown(bench)).toStrictEqual([": "]);
  expect([sent, await saved(bench)]).toStrictEqual([["put new-1@0 mine"], ["delete new-1@1"]]);
});

const inText = (id: string, text: string): Block => ({ id, data: { parent: null, index: "a2", kind: "paragraph", content: [{ text }] } });

const wipe = ({ session }: Bench): void => {
  const { tr } = session.editor();
  session.dispatch(closeHistory(tr).delete(0, tr.doc.content.size));
};

test.each<[string, (bench: Bench) => void]>([
  ["deleted a block", (bench) => { removeBlock(bench, "a"); }],
  ["pasted blocks", (bench) => { pasteAfter(bench, ["a", "x", "y"]); }],
  ["deleted everything", wipe],
])("undo takes back the edit before too, when another wrote after the person %s", async (_what, edit) => {
  const bench = reading([A, B]);
  typeIn(bench, ["b", "!"]);
  edit(bench);
  await saved(bench);
  write(bench, inText("theirs", "theirs"));
  undone(bench);
  undone(bench);

  expect(new Set(shown(bench))).toStrictEqual(new Set(["a: a", "theirs: theirs", "b: b"]));
});

test("everything can be undone and redone again and again around what another wrote", async () => {
  const bench = await shared();
  wipe(bench);
  const wiped = shown(bench);
  [undone, undone, undone, redone, redone, redone, undone, undone].forEach((travel) => { travel(bench); });

  expect(wiped).toStrictEqual([": "]);
  expect(shown(bench)).toStrictEqual(["a: a", "theirs: theirs", "b: b"]);
});

const LAST = paragraph("last", [null, "a5"]);

const drag = (bench: Bench, id: string): void => {
  editBlock([bench, id], ({ tr, pos, node }) => tr.delete(pos, pos + node.nodeSize).insert(tr.doc.content.size, node));
};

test("undo of a drag leaves the block that another wrote in since, or deleted", async () => {
  const [rewritten, deleted] = [reading([A, B, LAST]), reading([A, B, LAST])];
  drag(rewritten, "a");
  drag(deleted, "a");
  await Promise.all([saved(rewritten), saved(deleted)]);
  write(rewritten, { id: "a", data: { ...A.data, index: indexNow(rewritten, "a"), content: [{ text: "theirs" }] } });
  write(deleted, "a");
  undone(rewritten);
  undone(deleted);

  expect([shown(rewritten), shown(deleted)]).toStrictEqual([["b: b", "last: last", "a: theirs"], ["b: b", "last: last"]]);
  expect([await saved(rewritten), await saved(deleted)]).toStrictEqual([[], []]);
});

test("undo and redo leave a block whose text the person kept over another's", () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "!"]);
  undone(bench);
  redone(bench);
  write(bench, saying(A, "theirs"));
  undone(bench);
  const kept = shown(bench);
  redone(bench);

  expect([kept, shown(bench)]).toStrictEqual([["a: a!", "b: b"], ["a: a!", "b: b"]]);
});

test("what the person wrote in a block after another can be undone and redone, and no more than that", () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "1"]);
  typeIn(bench, ["b", "1"]);
  undone(bench);
  write(bench, { id: "b", data: { ...B.data, content: [{ text: "theirs" }] } });
  typeIn(bench, ["b", "!"]);
  undone(bench);
  const one = shown(bench);
  redone(bench);
  const again = shown(bench);
  undone(bench);
  undone(bench);

  expect([one, again, shown(bench)]).toStrictEqual([["a: a1", "b: theirs"], ["a: a1", "b: theirs!"], ["a: a", "b: theirs"]]);
});

test("an edit that was undone is not redone on a block that another wrote in meanwhile", () => {
  const bench = reading([A, B, LAST]);
  drag(bench, "a");
  undone(bench);
  write(bench, { id: "a", data: { ...A.data, content: [{ text: "theirs" }] } });
  redone(bench);

  expect(shown(bench)).toStrictEqual(["a: theirs", "b: b", "last: last"]);
});

test("undo of a copy that took the place of what was copied deletes no block that the person did not make", async () => {
  const bench = reading([A, B]);
  const { tr } = bench.session.editor();
  bench.session.dispatch(tr.insert(0, tr.doc.child(0)));
  await saved(bench);
  write(bench, "new-1");
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "b: b"]);
});

test("undo of the first text of a page leaves no empty block among those of others", async () => {
  const bench = reading([]);
  bench.session.dispatch(bench.session.editor().tr.insertText("mine", 1));
  await saved(bench);
  write(bench, A);
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: a"]);
});

test("undo leaves the blocks nested under one that another wrote in", async () => {
  const bench = reading([A, B, paragraph("c", ["b", "a1"])]);
  typeIn(bench, ["a", "!"]);
  write(bench, saying(B, "theirs"));
  undone(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "b: theirs", "  c: c"]);
  expect(await saved(bench)).toStrictEqual([]);
});

test("hundreds of edits can be undone", () => {
  const bench = reading([A]);
  Array.from({ length: 300 }).forEach(() => {
    bench.session.dispatch(closeHistory(bench.session.editor().tr).insertText("!", 1));
  });
  Array.from({ length: 300 }).forEach(() => { undone(bench); });

  expect(shown(bench)).toStrictEqual(["a: a"]);
});
