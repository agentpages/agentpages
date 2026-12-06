import { expect, test } from "vitest";
import { paragraph } from "./support/doc.ts";
import { type Bench, editBlock, pasteAfter, reading, redone, removeBlock, saved, shown, typeIn, undone, write } from "./support/doc-session.ts";

const A = paragraph("a", [null, "a1"]);
const B = paragraph("b", [null, "a3"]);

/** An index between two blocks that are next to each other. */
const between = ({ session }: Bench, id: string): string => `${String(session.editor().doc.children.find(({ attrs }) => attrs.id === id)?.attrs.index)}V`;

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
