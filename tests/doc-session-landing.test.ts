import { expect, test } from "vitest";
import { paragraph } from "./support/doc.ts";
import {
  A, C, D, accept, B, type Bench, fail, failWith, land, list, pasteAfter, reading, removeBlock, saved, saving, saying, shown, typeIn, typingOn, undone, write, writeUnseen, type Written,
} from "./support/doc-session.ts";

/** A session whose edit of a page is being saved. */
const sending = (edit: (bench: Bench) => void): Bench => {
  const bench = reading([A, B]);
  edit(bench);
  saving(bench);
  return bench;
};

test("a block that the Store deleted along with one the person deleted is put back where that one was, with all under it", async () => {
  const bench = sending((made) => { removeBlock(made, "b"); });
  write(bench, paragraph("new", ["b", "a1"]), paragraph("under", ["new", "a1"]));
  const before = shown(bench);
  land(bench, "new", "under");
  await accept(bench);

  expect([before, shown(bench)]).toStrictEqual([["a: a", "new: new", "  under: under"], ["a: a", "new: new", "  under: under"]]);
  expect(await saved(bench)).toStrictEqual(["put new@0 new", "put under@0 under"]);
});

test.each<[string, { edit: (bench: Bench) => void; sent: string[] }]>([
  ["text", { edit: (bench) => { typeIn(bench, ["b", "!"]); }, sent: ["put b@2 b"] }],
  ["a deletion", { edit: (bench) => { removeBlock(bench, "b"); }, sent: ["put b@0 b"] }],
])("%s that the person undoes while it is being saved stays undone", async (_what, { edit, sent }) => {
  const bench = sending(edit);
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
  const bench = sending((made) => { typeIn(made, ["a", "!"]); });
  writeUnseen(bench, saying(A, "a!"), saying(B, "theirs"), C);
  list(bench);

  expect(shown(bench)).toStrictEqual(["a: a!", "b: theirs", "  c: c"]);
});

const SECTION = [B, C, D, A];

test("a section that another deleted stays deleted, though the person was deleting a block of it", async () => {
  const bench = reading(SECTION);
  removeBlock(bench, "c");
  saving(bench);
  write(bench, "b", "c", "d");
  await failWith(bench, "Conflict");
  list(bench);

  expect(shown(bench)).toStrictEqual(["a: a"]);
  expect(await saved(bench)).toStrictEqual([]);
});

test.each<[string, { written: Written[]; expected: string[] }]>([
  ["keeps what another deleted deleted, if it was made", { written: [saying(A, "a!"), "b", "c", "d"], expected: ["a: a!"] }],
  ["keeps what another deleted deleted, if it was not made", { written: ["b", "c", "d"], expected: ["a: a!"] }],
  ["keeps its text, though another deleted the block", { written: ["a"], expected: ["a: a!", "b: b", "  c: c", "  d: d"] }],
])("a commit whose fate is unknown %s", async (_what, { written, expected }) => {
  const bench = reading(SECTION);
  typeIn(bench, ["a", "!"]);
  saving(bench);
  writeUnseen(bench, ...written);
  await fail(bench, { kind: "expired" });
  list(bench);

  expect(shown(bench)).toStrictEqual(expected);
});

test("a commit of another's that does the same as the person's is not theirs", () => {
  const bench = sending((made) => { removeBlock(made, "b"); });
  write(bench, paragraph("new", ["b", "a1"]));
  write(bench, "b", "new");

  expect(shown(bench)).toStrictEqual(["a: a"]);
});

/** Takes the last commit, which gave `a` a revision, and lists the Store's blocks once this was written. */
const listedAfter = async (bench: Bench, { written, a }: { written: Written[]; a: number }): Promise<void> => {
  writeUnseen(bench, ...written);
  await accept(bench, { a });
  list(bench);
};

interface Listed {
  /** What another did to the block, once the Store took it from the person. */
  since: Written[];
  revision: number;
  shown: string[];
}

test.each<[string, Listed]>([
  ["wrote in", { since: [saying(A, "a!"), saying(A, "theirs")], revision: 2, shown: ["a: theirs", "b: b"] }],
  ["deleted", { since: [saying(A, "a!"), "a"], revision: 2, shown: ["b: b"] }],
])("a list in which another since %s what the Store took from the person is the newer one", async (_what, { since, revision, shown: expected }) => {
  const bench = sending((made) => { typeIn(made, ["a", "!"]); });
  await listedAfter(bench, { written: since, a: revision });

  expect(shown(bench)).toStrictEqual(expected);
});

test("a list from before the Store took the person's text does not undo it", async () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "!"]);
  pasteAfter(bench, ["b", "mine"]);
  saving(bench);
  await accept(bench, { a: 2, "new-1": 1 });
  list(bench);

  expect(shown(bench)).toStrictEqual(["a: a!", "b: b", "new-1: mine"]);
});

test("what the person undid stays undone when the list has it", () => {
  const bench = sending((made) => { typeIn(made, ["a", "!"]); });
  undone(bench);
  writeUnseen(bench, saying(A, "a!"));
  list(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "b: b"]);
});

test.each<[string, { edit: (bench: Bench) => void; written: Written }]>([
  ["text", { edit: (bench) => { typeIn(bench, ["a", "!"]); }, written: saying(A, "a!") }],
  ["a deletion", { edit: (bench) => { removeBlock(bench, "a"); }, written: "a" }],
])("%s that the person undid stays undone when the Store took it and the list has it", async (_what, { edit, written }) => {
  const bench = sending(edit);
  undone(bench);
  await listedAfter(bench, { written: [written], a: 2 });

  expect(shown(bench)).toStrictEqual(["a: a", "b: b"]);
});

test("a commit of another's does not stand for one that has not come back", async () => {
  const bench = sending((made) => { typeIn(made, ["a", "!"]); });
  await accept(bench, { a: 2 });
  write(bench, saying(B, "theirs"));

  expect(saving(bench)).toStrictEqual([]);
});
