import { schema } from "@agentpages/doc";
import type { Op } from "@agentpages/protocol";
import { Plugin, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { paragraph } from "./support/doc.ts";
import { settle } from "./support/host.ts";
import {
  accept, blockIn, commits, editBlock, fail, land, list, opened, pasteAfter, reading, removeBlock, SAVE_MS, saved, saving, setDepth, shown, typeIn, write, writeUnseen,
} from "./support/doc-session.ts";

const [A, B] = [paragraph("a", [null, "a1"]), paragraph("b", [null, "a2"])];

const NEW = { saved: true, current: false, readOnly: false, refused: [] };

const SAVED = { ...NEW, current: true };

test("a session shows an empty paragraph until the Store's blocks are one tree, and then them", () => {
  const bench = opened();
  const loading = [shown(bench), bench.status()];
  bench.follower().reset([]);
  write(bench, paragraph("child", ["a", "a1"]));
  const untidy = shown(bench);
  bench.follower().current(false);
  write(bench, A);
  const tidy = shown(bench);
  bench.follower().current(true);

  expect(loading).toStrictEqual([[": "], NEW]);
  expect([untidy, tidy]).toStrictEqual([[": "], [": "]]);
  expect(shown(bench)).toStrictEqual(["a: a", "  child: child"]);
  expect(bench.status()).toStrictEqual(SAVED);
});

test("opening an empty page writes nothing, and neither does moving the cursor in it", () => {
  const bench = reading([]);
  const { tr } = bench.session.editor();
  bench.session.dispatch(tr.setSelection(TextSelection.create(tr.doc, 1)));

  expect(saving(bench)).toStrictEqual([]);
  expect(bench.status()).toStrictEqual(SAVED);
  expect(shown(bench)).toStrictEqual([": "]);
});

test("the paragraph of an empty page goes when blocks arrive, unless it has text", async () => {
  const [untouched, typed] = [reading([]), reading([])];
  typed.session.dispatch(typed.session.editor().tr.insertText("mine", 1));
  write(untouched, A);
  write(typed, A);

  expect(shown(untouched)).toStrictEqual(["a: a"]);
  expect(new Set(shown(typed))).toStrictEqual(new Set(["a: a", "new-1: mine"]));
  expect([saving(untouched), await saved(typed)]).toStrictEqual([[], ["put new-1@0 mine"]]);
});

test("a page whose last block goes is an empty one again", () => {
  const bench = reading([A]);
  write(bench, "a");

  expect(shown(bench)).toStrictEqual([": "]);
  expect(saving(bench)).toStrictEqual([]);
});

test("an edit is saved 300 ms after it, on the block it was made to, however much is typed meanwhile", async () => {
  const bench = reading([A, B]);
  typeIn(bench, ["b", "1"]);
  const unsaved = bench.status();
  bench.timers.advance(SAVE_MS - 1);
  typeIn(bench, ["b", "2"]);
  const early = bench.sent.length;
  bench.timers.advance(1);
  const sent = bench.sent.map(({ ops }) => ops);
  land(bench);
  await accept(bench);
  const answered = bench.status();
  bench.timers.advance(SAVE_MS);

  expect(unsaved).toStrictEqual({ ...SAVED, saved: false });
  expect(early).toBe(0);
  expect(sent).toStrictEqual([
    [{ op: "put", collection: "blocks", id: "b", ifRevision: 1, data: { parent: null, index: "a2", kind: "paragraph", content: [{ text: "b12" }] } }],
  ]);
  expect(answered).toStrictEqual(unsaved);
  expect(bench.status()).toStrictEqual(SAVED);
});

test("a commit waits until the one before is answered and has come back", async () => {
  const [answered, back] = [reading([A]), reading([A])];
  [answered, back].forEach((bench) => {
    typeIn(bench, ["a", "1"]);
    saving(bench);
    typeIn(bench, ["a", "2"]);
  });
  await accept(answered);
  land(back);
  const waiting = [saving(answered), saving(back)];
  land(answered);
  await accept(back);

  expect(waiting).toStrictEqual([[], []]);
  expect([saving(answered), saving(back)]).toStrictEqual([["put a@2 a12"], ["put a@2 a12"]]);
});

test("a commit that came back among other blocks of a new list is no longer waited for", async () => {
  const bench = reading([A]);
  typeIn(bench, ["a", "1"]);
  saving(bench);
  writeUnseen(bench, paragraph("other", [null, "a1"]));
  await accept(bench);
  list(bench);

  expect(saving(bench)).toStrictEqual(["put a@1 a1"]);
});

test("while the blocks are listed again the editor stays as it is and nothing is saved, and then it has both", () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "1"]);
  bench.follower().reset([]);
  const listing = shown(bench);
  const early = saving(bench);
  write(bench, A, paragraph("c", [null, "a3"]));
  const silent = shown(bench);
  bench.follower().current(true);

  expect(listing).toStrictEqual(["a: a1", "b: b"]);
  expect(early).toStrictEqual([]);
  expect(silent).toStrictEqual(listing);
  expect(shown(bench)).toStrictEqual(["a: a1", "c: c"]);
  expect(saving(bench)).toStrictEqual(["put a@2 a1"]);
});

test("a session says whether it is current, and goes on being edited and saved when it is not", () => {
  const bench = reading([A]);
  bench.follower().current(false);
  const status = bench.status();
  typeIn(bench, ["a", "1"]);

  expect(status).toStrictEqual(NEW);
  expect(saving(bench)).toStrictEqual(["put a@1 a1"]);
});

test("what is typed before the page is read is saved once it is", async () => {
  const bench = opened();
  bench.session.dispatch(bench.session.editor().tr.insertText("mine", 1));
  const early = saving(bench);
  writeUnseen(bench, A);
  list(bench);

  expect(early).toStrictEqual([]);
  expect(await saved(bench)).toStrictEqual(["put new-1@0 mine"]);
});

test("a save larger than a commit may be is made of several: parents before children, then deletions, children before parents", async () => {
  const bench = reading([A, paragraph("b", ["a", "a1"]), paragraph("c", ["b", "a1"]), paragraph("d", [null, "a2"])], { maxOpsPerCommit: 2, maxTreeDepth: 9 });
  const was = shown(bench);
  ["c", "b", "a"].forEach((id) => {
    removeBlock(bench, id);
  });
  pasteAfter(bench, ["d", "x", "y", "z"]);
  ["new-2", "new-3"].forEach((id, at) => {
    setDepth(bench, [id, at + 1]);
  });

  expect(was).toStrictEqual(["a: a", "  b: b", "    c: c", "d: d"]);
  expect(await commits(bench)).toStrictEqual([["put new-1@0 x", "put new-2@0 y"], ["put new-3@0 z", "delete c@1"], ["delete b@1", "delete a@1"]]);
});

/** The ops of the first commit of a paste, where a request may have so many bytes. */
const sentWith = (maxRequestBytes: number): Op[] => {
  const bench = reading([A], { maxRequestBytes });
  pasteAfter(bench, ["a", "x\u00E9", "y", "z"]);
  saving(bench);
  return bench.sent.flatMap(({ ops }) => ops);
};

test("a commit is no larger than a request may be, and always has an op", () => {
  const two = sentWith(1_000_000).slice(0, 2);
  const bytes = 4096 + two.reduce((sum, op) => sum + Buffer.byteLength(JSON.stringify(op)), 0);

  expect([sentWith(bytes), sentWith(bytes - 1), sentWith(1)]).toStrictEqual([two, two.slice(0, 1), two.slice(0, 1)]);
});

test("an edit cannot nest a block deeper than the Store takes, whatever is already that deep", async () => {
  const bench = reading([A, paragraph("b", ["a", "a1"]), paragraph("c", ["b", "a1"]), paragraph("deep", ["c", "a1"]), paragraph("d", [null, "a2"])]);
  setDepth(bench, ["d", 9]);
  const capped = shown(bench);
  typeIn(bench, ["deep", "er"]);

  expect(capped).toStrictEqual(["a: a", "  b: b", "    c: c", "      deep: deep", "    d: d"]);
  expect(shown(bench)[3]).toBe("      deep: deeper");
  expect(blockIn(bench, "d")?.data.parent).toBe("b");
  expect(await saved(bench)).toStrictEqual(["put deep@1 deeper", "put d@1 d"]);
});

test("two blocks that go too deep at once are each raised", () => {
  const bench = reading([A, paragraph("b", ["a", "a1"]), paragraph("c", ["b", "a1"])]);
  pasteAfter(bench, ["c", "x", "y"]);
  const { tr, doc } = bench.session.editor();
  const at = doc.content.size - 6;
  bench.session.dispatch(tr.setNodeAttribute(at, "depth", 7).setNodeAttribute(at + 3, "depth", 8));

  expect(shown(bench)).toStrictEqual(["a: a", "  b: b", "    c: c", "    new-1: x", "    new-2: y"]);
});

test("an editor has the plugins a session is given", () => {
  const plugin = new Plugin({});
  const bench = opened({}, [plugin]);

  expect(bench.session.editor().plugins).toContain(plugin);
});

test("a watcher is told at once, and of every change until it is cancelled", () => {
  const bench = reading([A]);
  const heard: unknown[] = [];
  const stop = bench.session.watch((editor, status) => {
    heard.push([editor.doc.textContent, status.saved]);
  });
  typeIn(bench, ["a", "1"]);
  write(bench, B);
  bench.follower().current(true);
  saving(bench);
  stop();
  typeIn(bench, ["a", "2"]);

  expect(heard).toStrictEqual([["a", true], ["a1", false], ["a1b", false], ["a1b", false], ["a1b", false]]);
});

test("closing sends what is unsaved and then nothing more happens", async () => {
  const bench = reading([A]);
  typeIn(bench, ["a", "1"]);
  write(bench, paragraph("a", [null, "a1V"]));
  const heard: unknown[] = [];
  bench.session.watch((_editor, status) => {
    heard.push(status);
  });
  heard.length = 0;
  bench.session.close();
  const ops = bench.sent.map((sent) => sent.ops.length);
  await fail(bench, { kind: "expired" });
  typeIn(bench, ["a", "2"]);
  bench.timers.advance(60_000);

  expect(ops).toStrictEqual([1]);
  expect(heard).toStrictEqual([]);
  expect(bench.follows).toStrictEqual({ begun: 1, ended: 1 });
  expect([bench.sent.length, bench.timers.waiting(), bench.timers.staleCancels()]).toStrictEqual([1, 0, 0]);
});

test("closing while a commit is under way sends no other", async () => {
  const bench = reading([A]);
  typeIn(bench, ["a", "1"]);
  saving(bench);
  typeIn(bench, ["a", "2"]);
  bench.session.close();
  await settle();

  expect(bench.sent.length).toBe(1);
});

test("a block of any kind is saved as what it is", async () => {
  const bench = reading([A]);
  editBlock([bench, "a"], ({ tr, pos, node }) => tr.setNodeMarkup(pos, schema.nodes["code-block"], node.attrs));

  expect(await saved(bench)).toStrictEqual(["put a@1 a"]);
  expect(blockIn(bench, "a")?.data.kind).toBe("code");
});
