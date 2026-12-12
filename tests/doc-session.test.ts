import { createDocSession, type DocSession, type DocStatus } from "@agentpages/doc";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { linesIn, textAt, writeIn } from "./support/body.ts";
import { type LiveDoc, liveDoc, type Person } from "./support/live-doc.ts";
import { writing } from "./support/documents.ts";
import { call, inTurn, op, PAGE } from "./support/store.ts";

interface Desk {
  session: DocSession;
  body: Y.XmlFragment | null;
  status?: DocStatus;
}

const desks = (people: number): Promise<LiveDoc<Desk>> =>
  liveDoc<Desk>({
    people,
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

const textOf = ({ opened }: Person<Desk>, at: number): Y.XmlText => textAt(opened.body, at);

const add = ({ opened }: Person<Desk>, block: [string, string]): void => {
  writeIn(opened.body, block);
};

type Two = { doc: LiveDoc<Desk>; ann: Person<Desk>; ben: Person<Desk> };

/** Two people at a document that one of them begins. */
const twoWith = async (begin: (two: Two) => Promise<void>): Promise<Two> => {
  const doc = await desks(2);
  const [ann, ben] = doc.people;
  if (ann === undefined || ben === undefined) throw new Error("Nobody came.");
  await begin({ doc, ann, ben });
  await doc.rest();
  return { doc, ann, ben };
};

const two = (): Promise<Two> =>
  twoWith(async ({ ann }) => {
    add(ann, ["a", "one"]);
    add(ann, ["b", "two"]);
    await Promise.resolve();
  });

const DELETE: [string, unknown] = ["state_commit", { pageId: PAGE, scope: "page", opId: op(77), ops: [{ op: "delete", collection: "body", id: "main" }] }];

test("a document that nobody wrote in is not made by opening it", async () => {
  const doc = await desks(1);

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

  expect([same, read(ann), read(ben)]).toStrictEqual([false, ["AoneB", "late two"], ["AoneB", "late two"]]);
});

test("a page whose document was deleted keeps the block the person was typing in, and that alone", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textOf(ann, 1).insert(0, "my ");
  await call(doc.target, DELETE);
  await doc.rest();

  expect([read(ann), read(ben), linesIn(await doc.stored())]).toStrictEqual([["my two"], ["my two"], ["my two"]]);
});

test("a page whose document was deleted and made again has what was typed beside what is new", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textOf(ann, 0).insert(0, "my ");
  add(ann, ["c", "three"]);
  await call(doc.target, DELETE);
  await doc.pass(2000);
  add(ben, ["b", "new"]);
  await doc.rest();

  expect(read(ann)).toStrictEqual(["my one", "new", "three"]);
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

  expect(["my", "one", "your", "two"].every((word) => words.includes(word))).toBe(true);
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

/** The revision of the document of the page now. */
const revisionNow = async ({ target }: LiveDoc<Desk>): Promise<number> =>
  Number(/"revision":(\d+)/u.exec(JSON.stringify(await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: "body", id: "main" }])))?.[1]);

/** Deletes the document of the page, and brings it back as it was, while someone who cannot reach the Store types. */
const deletedAndRestored = async ({ doc, ann }: Pick<Two, "doc" | "ann">, typing: () => void): Promise<void> => {
  ann.way = "down";
  typing();
  const revision = await revisionNow(doc);
  await call(doc.target, DELETE);
  await call(doc.target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(78), ops: [{ op: "restore", collection: "body", id: "main", revision, ifRevision: revision + 1 }] }]);
};

test("a block that was typed in while its document was deleted and brought back is there once, as the person left it", async () => {
  const { doc, ann, ben } = await two();
  await deletedAndRestored({ doc, ann }, () => {
    textOf(ann, 1).insert(0, "my ");
  });
  await doc.rest();

  expect([read(ann), read(ben)]).toStrictEqual([["one", "my two"], ["one", "my two"]]);
});

/** The text of the first block of a cell of the table that is the first block. */
const childOf = (parent: unknown, at: number): unknown => (parent instanceof Y.XmlElement ? parent.get(at) : undefined);

const cellText = ({ opened }: Person<Desk>, [row, col]: [number, number]): Y.XmlText => {
  const text = childOf(childOf(childOf(childOf(opened.body?.get(0), row), col), 0), 0);
  if (!(text instanceof Y.XmlText)) throw new TypeError("There is no such cell.");
  return text;
};

/** A table that two people have, which one of them types in while the owner deletes the document and brings it back. */
const tableRestored = async (): Promise<Two> => {
  const people = await twoWith(async ({ doc }) => {
    await call(doc.target, writing(70, "| a | b |\n|---|---|\n| c | d |"));
  });
  await deletedAndRestored(people, () => {
    cellText(people.ann, [1, 1]).insert(1, "x");
  });
  return people;
};

test("a table that was typed in while its document was deleted and brought back is there once, with what was typed in its cell", async () => {
  const { doc, ann, ben } = await tableRestored();
  await doc.rest();

  expect([read(ann), read(ben)]).toStrictEqual([["abcdx"], ["abcdx"]]);
});

test("a cell that someone else changed while the person's typing could not be merged keeps both: theirs in the table, the person's after it", async () => {
  const { doc, ann, ben } = await tableRestored();
  await doc.pass(2000);
  cellText(ben, [1, 1]).insert(0, "y");
  await doc.rest();

  expect([read(ann), read(ben)]).toStrictEqual([["abcyd", "dx"], ["abcyd", "dx"]]);
});
