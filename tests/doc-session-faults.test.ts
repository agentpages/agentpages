import type { Fault } from "@agentpages/client";
import type { ErrorName } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { paragraph } from "./support/doc.ts";
import {
  A, accept, B, type Bench, commits, editBlock, fail, failWith, land, list, pasteAfter, reading, removeBlock, saved, saving, setDepth, shown, typeIn, typeInAll, write, writeUnseen,
} from "./support/doc-session.ts";
import { inTurn } from "./support/store.ts";


const typed = (): Bench => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "!"]);
  saving(bench);
  return bench;
};

const failure = (error: Exclude<ErrorName, "RateLimited">): ((bench: Bench) => Promise<void>) => (bench) => failWith(bench, error);

const fault = (kind: "expired" | "malformed" | "not-sent" | "closed") => (bench: Bench): Promise<void> => {
  const faults: Record<string, Fault> = { expired: { kind: "expired" }, malformed: { kind: "malformed" }, "not-sent": { kind: "not-sent" }, closed: { kind: "closed" } };
  return fail(bench, faults[kind] ?? { kind: "timeout" });
};

test.each<[string, (bench: Bench) => Promise<void>]>([
  ["was based on stale blocks", failure("Conflict")],
  ["may have been made", fault("expired")],
  ["got an answer that is not of the protocol", fault("malformed")],
])("a commit that %s is made again once the blocks are read again", async (_what, refuse) => {
  const bench = typed();
  writeUnseen(bench, paragraph("b", [null, "a3"]), A);
  await refuse(bench);
  const waiting = saving(bench);
  list(bench);

  expect(bench.follows).toStrictEqual({ begun: 2, ended: 1 });
  expect(waiting).toStrictEqual([]);
  expect(saving(bench)).toStrictEqual(["put a@2 a!"]);
  expect(bench.status().saved).toBe(false);
});

test("a commit that was made after all is not made again", async () => {
  const bench = typed();
  editBlock([bench, "a"], ({ tr, pos }) => tr.delete(pos + 2, pos + 3));
  writeUnseen(bench, { id: "a", data: { ...A.data, content: [{ text: "a!" }] } });
  await fault("expired")(bench);
  list(bench);

  expect(shown(bench)).toStrictEqual(["a: a", "b: b"]);
  expect(saving(bench)).toStrictEqual(["put a@2 a"]);
});

const conflict = async (bench: Bench): Promise<string[]> => {
  await failWith(bench, "Conflict");
  list(bench);
  return saving(bench);
};

test("a commit that conflicts again and again is given up after the fifth time, and the rest is saved", async () => {
  const bench = reading([A, B]);
  typeInAll(bench, ["a", "b"]);
  const first = saving(bench);
  const again = await inTurn([1, 2, 3, 4, 5], () => conflict(bench));
  await failWith(bench, "Conflict");
  const half = saving(bench);

  expect([first, ...again]).toStrictEqual(Array.from({ length: 6 }, () => ["put a@1 a!", "put b@1 b!"]));
  expect(half).toStrictEqual(["put a@1 a!"]);
  expect(bench.follows.begun).toBe(6);
});

test("conflicts count from the last commit that succeeded or was given up", async () => {
  const bench = typed();
  await inTurn([1, 2, 3, 4, 5], () => conflict(bench));
  land(bench);
  await accept(bench);
  typeIn(bench, ["a", "!"]);
  saving(bench);
  await failWith(bench, "Conflict");
  const { begun } = bench.follows;
  list(bench);
  saving(bench);
  await inTurn([1, 2, 3, 4], () => conflict(bench));
  await failWith(bench, "Conflict");
  typeIn(bench, ["a", "!"]);
  saving(bench);
  await failWith(bench, "Conflict");

  expect([begun, bench.follows.begun]).toStrictEqual([7, 12]);
});

test.each<[string, (bench: Bench) => Promise<void>]>([
  ["the person may not write", failure("Forbidden")],
  ["the page is gone", failure("NotFound")],
  ["the viewer is signed out", failure("Unauthenticated")],
  ["the host took the view down", fault("closed")],
])("once %s the editor is read-only: it keeps their text and shows what others write, and sends nothing", async (_what, refuse) => {
  const bench = typed();
  await refuse(bench);
  const status = bench.status();
  typeIn(bench, ["a", "more"]);
  const { tr } = bench.session.editor();
  bench.session.dispatch(tr.setMeta("cursor", true));
  write(bench, paragraph("c", [null, "a3"]));
  bench.follower().current(true);

  expect(status).toStrictEqual({ saved: false, current: true, readOnly: true, refused: [] });
  expect(shown(bench)).toStrictEqual(["a: a!", "b: b", "c: c"]);
  expect(saving(bench)).toStrictEqual([]);
  expect(bench.follows.begun).toBe(1);
  expect(bench.timers.waiting()).toBe(0);
});

test("a commit that was not sent because another one failed is sent again", async () => {
  const bench = typed();
  await fault("not-sent")(bench);

  expect(saving(bench)).toStrictEqual(["put a@1 a!"]);
  expect(bench.status().readOnly).toBe(false);
  expect(bench.follows.begun).toBe(1);
});

test("answers that are not of the protocol, again and again, put off saving until the next sync, and no block is refused", async () => {
  const bench = typed();
  await inTurn([1, 2, 3, 4, 5], async () => {
    await fault("malformed")(bench);
    list(bench);
    saving(bench);
  });
  await fault("malformed")(bench);
  typeIn(bench, ["b", "!"]);
  const waiting = saving(bench);
  bench.follower().current(false);
  const sent = saving(bench);
  await fault("malformed")(bench);

  expect(waiting).toStrictEqual([]);
  expect(sent).toStrictEqual(["put a@1 a!", "put b@1 b!"]);
  expect(bench.status().refused).toStrictEqual([]);
  expect(bench.follows.begun).toBe(7);
});

/** Refuses every commit with the block `bad`, and takes every other, until nothing is sent. */
const refusing = async (bench: Bench, bad: string): Promise<string[][]> => {
  const names = saving(bench);
  if (names.length === 0) return [];
  if (names.some((name) => name.includes(` ${bad}@`))) await failWith(bench, "InvalidParams");
  else {
    land(bench);
    await accept(bench);
  }
  return [names, ...(await refusing(bench, bad))];
};

const IDS = ["a", "b", "c", "d"];

const FOUR = IDS.map((id, at) => paragraph(id, [null, `a${String(at + 1)}`]));

test("a block the Store refuses is found, and every other one is saved", async () => {
  const bench = reading(FOUR);
  typeInAll(bench, IDS);

  expect(await refusing(bench, "b")).toStrictEqual([
    ["put a@1 a!", "put b@1 b!", "put c@1 c!", "put d@1 d!"],
    ["put a@1 a!", "put b@1 b!"],
    ["put a@1 a!"],
    ["put b@1 b!", "put c@1 c!", "put d@1 d!"],
    ["put b@1 b!", "put c@1 c!"],
    ["put b@1 b!"],
    ["put c@1 c!"],
    ["put d@1 d!"],
  ]);
  expect(bench.status()).toStrictEqual({ saved: false, current: true, readOnly: false, refused: ["b"] });
  expect(bench.follows.begun).toBe(1);
});

test("a refused block is sent alone, after the others, when it changes, and is as good as any once it is taken", async () => {
  const bench = reading(FOUR);
  typeInAll(bench, IDS);
  await refusing(bench, "b");
  typeIn(bench, ["b", "?"]);
  typeIn(bench, ["d", "!"]);
  const sent = [saving(bench)];
  land(bench);
  await accept(bench);
  sent.push(saving(bench));
  land(bench);
  await accept(bench);
  sent.push(saving(bench));
  const { refused } = bench.status();
  typeInAll(bench, IDS);

  expect(sent).toStrictEqual([["put d@2 d!!"], ["put b@1 b!"], []]);
  expect(refused).toStrictEqual([]);
  expect(saving(bench).length).toBe(4);
});

test("a refused block is sent again whenever the session is found to be current", async () => {
  const bench = reading(FOUR);
  typeInAll(bench, IDS);
  await refusing(bench, "b");
  bench.follower().current(false);
  const idle = saving(bench);
  bench.follower().current(true);
  const { refused } = bench.status();

  expect([idle, saving(bench)]).toStrictEqual([[], ["put b@1 b!"]]);
  expect(refused).toStrictEqual(["b"]);
});

test("a refused block that is as the Store has it again is no longer refused", async () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "!"]);
  await refusing(bench, "a");
  const { refused } = bench.status();
  editBlock([bench, "a"], ({ tr, pos }) => tr.delete(pos + 2, pos + 3));
  const sent = saving(bench);

  expect([refused, sent]).toStrictEqual([["a"], []]);
  expect(bench.status()).toStrictEqual({ saved: true, current: true, readOnly: false, refused: [] });
});

test("nothing is deleted while a block is refused: its text may be what it got from the deleted one", async () => {
  const bench = reading([A, B]);
  editBlock([bench, "b"], ({ tr, pos }) => tr.join(pos));
  const sent = await refusing(bench, "a");
  bench.follower().current(true);
  await saved(bench);

  expect(sent).toStrictEqual([["put a@1 ab", "delete b@1"], ["put a@1 ab"]]);
  expect([...bench.store.keys()]).toStrictEqual(["a"]);
});

test("refused blocks are sent again one at a time", async () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "x".repeat(1000)]);
  typeIn(bench, ["b", "x".repeat(1000)]);
  saving(bench);
  const { refused } = bench.status();
  ["a", "b"].forEach((id) => {
    editBlock([bench, id], ({ tr, pos }) => tr.delete(pos + 2, pos + 1002));
    typeIn(bench, [id, "!"]);
  });

  expect(refused).toStrictEqual(["a", "b"]);
  expect(await commits(bench)).toStrictEqual([["put a@1 a!"], ["put b@1 b!"]]);
});

test("a deletion the Store refuses is tried again", async () => {
  const bench = reading([A, B]);
  removeBlock(bench, "b");
  const sent = await refusing(bench, "b");
  bench.follower().current(true);

  expect([sent, saving(bench)]).toStrictEqual([[["delete b@1"]], ["delete b@1"]]);
  expect(bench.status().refused).toStrictEqual(["b"]);
});

test("a new block under a refused new block waits for it", async () => {
  const bench = reading([A]);
  pasteAfter(bench, ["a", "x", "y", "z"]);
  setDepth(bench, ["new-2", 1]);
  const sent = await refusing(bench, "new-1");
  bench.follower().current(true);

  expect(sent.at(-1)).toStrictEqual(["put new-3@0 z"]);
  expect(await saved(bench)).toStrictEqual(["put new-1@0 x", "put new-2@0 y"]);
});

test("a block larger than the Store takes is not sent, and the others are", async () => {
  const bench = reading([A, B]);
  typeIn(bench, ["a", "x".repeat(1000)]);
  typeIn(bench, ["b", "!"]);
  const sent = await saved(bench);
  const { refused } = bench.status();
  bench.follower().current(true);
  const again = saving(bench);
  editBlock([bench, "a"], ({ tr, pos }) => tr.delete(pos + 2, pos + 902));

  expect([sent, again]).toStrictEqual([["put b@1 b!"], []]);
  expect(refused).toStrictEqual(["a"]);
  expect((await saved(bench)).length).toBe(1);
  expect(bench.status().refused).toStrictEqual([]);
});
