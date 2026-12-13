import { createDocSession, type DocSession, type DocStatus } from "@agentpages/doc";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { type Letters, linesIn, textAt, writeIn } from "./support/body.ts";
import { type ManualTimers, manualTimers } from "./support/bridge.ts";
import { accepted, fakeLive, type FakeLive } from "./support/fake-live.ts";
import { type LiveDoc, liveDoc, type Person } from "./support/live-doc.ts";
import { call, inTurn, op, PAGE } from "./support/store.ts";

interface Desk {
  session: DocSession;
  body: Y.Text | null;
  status?: DocStatus;
}

const desks = (...viewers: number[]): Promise<LiveDoc<Desk>> =>
  liveDoc<Desk>({
    viewers,
    random: () => 0.5,
    open: (tools) => {
      const session = createDocSession({ ...tools, access: "write" });
      const desk: Desk = { session, body: null };
      session.watch((body, status) => {
        Object.assign(desk, { body, status });
      });
      return desk;
    },
  });

const read = ({ opened }: Person<Desk>): string[] => linesIn(opened.body);

const textOf = ({ opened }: Person<Desk>, at: number): Letters => textAt(opened.body, at);

const add = ({ opened }: Person<Desk>, block: [string, string]): void => {
  writeIn(opened.body, block);
};

const two = async (): Promise<{ doc: LiveDoc<Desk>; ann: Person<Desk>; ben: Person<Desk> }> => {
  const doc = await desks(0, 1);
  const [ann, ben] = doc.people;
  if (ann === undefined || ben === undefined) throw new Error("Nobody came.");
  add(ann, ["a", "one"]);
  add(ann, ["b", "two"]);
  await doc.rest();
  return { doc, ann, ben };
};

const DELETE: [string, unknown] = ["state_commit", { pageId: PAGE, scope: "page", opId: op(77), ops: [{ op: "delete", collection: "body", id: "main" }] }];

test("a document that nobody wrote in is not made by opening it", async () => {
  const doc = await desks(0);

  await expect(doc.stored()).resolves.toBeUndefined();
  expect(doc.people[0]?.opened).toMatchObject({ status: { saved: true, current: true, readOnly: false } });
  expect(doc.people[0]?.opened.body?.length).toBe(0);
});

test("[LIVE-3] [LIVE-14] two people who type in one word have all of it", async () => {
  const { doc, ann, ben } = await two();
  textOf(ann, 0).insert(1, "A");
  textOf(ben, 0).insert(2, "B");
  await doc.rest();

  expect([read(ann), read(ben), linesIn(await doc.stored())]).toStrictEqual([["oAnBe", "two"], ["oAnBe", "two"], ["oAnBe", "two"]]);
  expect(doc.reported).toStrictEqual([]);
});

test("[REL-18] what is typed while a save is on its way is saved as one", async () => {
  const { doc, ann } = await two();
  textOf(ann, 0).insert(0, "1");
  textOf(ann, 0).insert(0, "2");
  await doc.pass(249);
  const early = linesIn(await doc.stored());
  ann.opened.session.flush();
  textOf(ann, 0).insert(0, "3");
  textOf(ann, 0).insert(0, "4");
  const saved = ann.opened.status?.saved;
  await doc.rest();
  const revision = await call(doc.target, ["state_get", { pageId: PAGE, scope: "page", collection: "body", id: "main" }]);

  expect([early, saved, ann.opened.status?.saved]).toStrictEqual([["one", "two"], false, true]);
  expect(revision).toMatchObject({ result: { document: { revision: 3 } } });
  expect(linesIn(await doc.stored())).toStrictEqual(["4321one", "two"]);
});

test.each(["down", "deaf"] as const)("what is typed while the way is %s is saved once when it is up", async (way) => {
  const { doc, ann, ben } = await two();
  ann.way = way;
  textOf(ann, 0).insert(0, "A");
  await doc.pass(2000);
  textOf(ann, 0).insert(0, "B");
  textOf(ben, 0).insert(textOf(ben, 0).length, "C");
  await inTurn(Array.from({ length: 40 }, () => 2000), doc.pass);
  const status = { ...ann.opened.status };
  await doc.rest();

  expect(status).toStrictEqual({ saved: false, current: false, readOnly: false });
  expect([read(ann), read(ben), ann.opened.status]).toStrictEqual([["BAoneC", "two"], ["BAoneC", "two"], { saved: true, current: true, readOnly: false }]);
});

test("[REL-16] a page that is read again has what others wrote, and keeps what was typed", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textOf(ann, 0).insert(0, "A");
  textOf(ben, 0).insert(3, "B");
  await doc.pass(2000);
  ann.way = "behind";
  const before = ann.opened.body;
  await doc.pass(2000);
  const same = ann.opened.body === before;
  textOf(ann, 1).insert(0, "late ");
  await doc.rest();

  expect([same, read(ann), read(ben)]).toStrictEqual([true, ["AoneB", "late two"], ["AoneB", "late two"]]);
});

test("[LIVE-9] a page whose document was deleted keeps the letters the person typed, and those alone", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textOf(ann, 1).insert(0, "my ");
  await call(doc.target, DELETE);
  await doc.rest();

  expect([read(ann), read(ben), linesIn(await doc.stored())]).toStrictEqual([["my "], ["my "], ["my "]]);
});

test("[LIVE-9] a page whose document was deleted and made again has what was typed beside what is new", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textOf(ann, 0).insert(0, "my ");
  add(ann, ["c", "three"]);
  await call(doc.target, DELETE);
  await doc.pass(2000);
  add(ben, ["b", "new"]);
  await doc.rest();

  expect(Array.from(read(ann).join("")).toSorted().join("")).toBe(Array.from("my newthree").toSorted().join(""));
  expect(read(ben)).toStrictEqual(read(ann));
  expect(ann.opened.status?.saved).toBe(true);
});

const deleting = (opId: number): [string, unknown] => ["state_commit", { pageId: PAGE, scope: "page", opId: op(opId), ops: [{ op: "delete", collection: "body", id: "main" }] }];

test("[REL-20] a person whose save could not be sent, and then did not fit a document deleted meanwhile, keeps every letter and keeps saving", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textOf(ann, 0).insert(0, "my ");
  await doc.pass(1000);
  await call(doc.target, deleting(80));
  ann.way = "deaf";
  await doc.pass(1000);
  textOf(ann, 1).insert(0, "your ");
  ann.way = "up";
  await doc.rest();
  const words = read(ann).join(" ");

  expect(["my", "your"].every((word) => words.includes(word))).toBe(true);
  expect([ann.opened.status?.readOnly, ann.opened.status?.saved, read(ben)]).toStrictEqual([false, true, read(ann)]);
});

test("a delete of words in a document that is gone brings nothing back", async () => {
  const { doc, ann } = await two();
  ann.way = "down";
  textOf(ann, 0).delete(0, 2);
  await call(doc.target, DELETE);
  await doc.rest();

  expect([read(ann), ann.opened.status?.saved]).toStrictEqual([[], true]);
});

test("someone who may only read keeps what they typed on the screen, read only", async () => {
  const { doc, ann, ben } = await two();
  await call(doc.target, ["pages_set_access", { opId: op(78), pageId: PAGE, access: "link-read" }]);
  textOf(ben, 0).insert(0, "mine ");
  await doc.rest();
  textOf(ann, 1).insert(0, "x");
  await doc.rest();

  expect([ben.opened.status?.readOnly, read(ben)[0]]).toStrictEqual([true, "mine one"]);
  expect(linesIn(await doc.stored())).toStrictEqual(["one", "two"]);
});

test("a session that was closed hears and saves nothing", async () => {
  const { doc, ann, ben } = await two();
  ann.opened.session.close();
  textOf(ann, 0).insert(0, "A");
  textOf(ben, 0).insert(0, "B");
  await doc.rest();

  expect([read(ann), linesIn(await doc.stored())]).toStrictEqual([["Aone", "two"], ["Bone", "two"]]);
});

test("what others write waits while the session is held, also a page that is read again", async () => {
  const { doc, ann, ben } = await two();
  const release = ann.opened.session.hold();
  textOf(ben, 0).insert(0, "B");
  await doc.rest();
  ann.way = "behind";
  await doc.pass(2000);
  await doc.rest();
  const held = read(ann);
  release();
  release();

  expect([held, read(ann)]).toStrictEqual([["one", "two"], ["Bone", "two"]]);
});

/** A session whose Store is the test, once it read an empty document, with how often it told of it. */
const lone = (maxUpdateBytes: number): { live: FakeLive; timers: ManualTimers; body: Y.Text; told: () => number; stop: () => void; close: () => void } => {
  const [live, timers] = [fakeLive(maxUpdateBytes), manualTimers()];
  const session = createDocSession({ state: live.state, timers, access: "write" });
  live.followers[0]?.reset(null);
  const seen: (Y.Text | null)[] = [];
  const stop = session.watch((body) => { seen.push(body); });
  const [body] = seen;
  if (body === null || body === undefined) throw new Error("Nothing was read.");
  return { live, timers, body, stop, close: () => { session.close(); }, told: () => seen.length };
};

/** How many bytes the updates of some letters have, one after another. Every letter after them costs one more. */
const sizesOf = (body: Y.Text, words: string[]): number[] => {
  const sizes: number[] = [];
  const note = (update: Uint8Array): void => { sizes.push(update.length); };
  body.doc?.on("update", note);
  words.forEach((word) => { body.insert(body.length, word); });
  body.doc?.off("update", note);
  return sizes;
};

const lettersOf = (update: Uint8Array): string =>
  Y.decodeUpdate(update).structs.map((struct) => (struct instanceof Y.Item && struct.content instanceof Y.ContentString ? struct.content.str : "")).join("");

const MOST = 2000;

/** Lets a session save what waits, and then what did not fit. */
const savedTwice = async ({ live, timers }: { live: FakeLive; timers: ManualTimers }): Promise<void> => {
  timers.advance(250);
  await live.sent[0]?.answer(accepted);
  timers.advance(250);
};

test.each([{ over: 0, saves: [3, 1] }, { over: 1, saves: [2, 2] }])("[LIVE-12] a save has as many updates as make at most maxUpdateBytes ($over over)", async ({ over, saves }) => {
  const { live, timers, body } = lone(MOST);
  const [first = 0, second = 0] = sizesOf(body, ["a".repeat(300), "b".repeat(300)]);
  const left = MOST - first - second;
  const sizes = sizesOf(body, ["c".repeat(left - (second - 300) + over), "d".repeat(300)]);
  await savedTwice({ live, timers });

  expect(sizes[0]).toBe(left + over);
  expect(live.sent.map(({ update }) => new Set(Array.from(lettersOf(update))).size)).toStrictEqual(saves);
});

test("[LIVE-12] an update beyond maxUpdateBytes is sent alone, and the next ones after it", async () => {
  const { live, timers, body } = lone(100);
  sizesOf(body, ["a".repeat(300), "b"]);
  await savedTwice({ live, timers });

  expect(live.sent.map(({ update }) => lettersOf(update))).toStrictEqual(["a".repeat(300), "b"]);
});

test("[DOC-56] who watches a document is told once of changes made together, again of the next ones, and not at all after they stop", async () => {
  const { body, told, stop } = lone(MOST);
  const typed = async (...letters: string[]): Promise<number> => {
    const before = told();
    letters.forEach((letter) => { body.insert(0, letter); });
    await Promise.resolve();
    return told() - before;
  };
  const heard = [await typed("a", "b"), await typed("c")];
  stop();

  expect([...heard, await typed("d")]).toStrictEqual([1, 1, 0]);
});

test("[DOC-56] a session that was closed tells nobody of anything", async () => {
  const { body, told, close } = lone(MOST);
  const before = told();
  close();
  body.insert(0, "a");
  await Promise.resolve();

  expect(told()).toBe(before);
});

test("[REL-15] [REL-21] a document that was not read yet is not current, and has nothing unsaved", () => {
  const session = createDocSession({ state: fakeLive(MOST).state, timers: manualTimers(), access: "write" });
  const seen: unknown[] = [];
  session.watch((...told) => { seen.push(told); });

  expect(seen).toStrictEqual([[null, { saved: true, current: false, readOnly: false }]]);
});

test("[REL-21] a session that is closed watches its saves no more", () => {
  const { state, watching } = fakeLive(MOST);
  const session = createDocSession({ state, timers: manualTimers(), access: "write" });
  const open = watching();
  session.close();

  expect([open, watching()]).toStrictEqual([1, 0]);
});
