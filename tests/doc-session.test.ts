import { createDocSession, type DocSession, type DocStatus } from "@agentpages/doc";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { type LiveDoc, liveDoc, type Person } from "./support/live-doc.ts";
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
      const session = createDocSession(tools);
      const desk: Desk = { session, body: null };
      session.watch((body, status) => {
        Object.assign(desk, { body, status });
      });
      return desk;
    },
  });

const lines = (body: Y.XmlFragment | null | undefined): string[] => body?.toArray().map((block) => block.toString().replaceAll(/<[^>]*>/gu, "")) ?? [];

const read = ({ opened }: Person<Desk>): string[] => lines(opened.body);

/** Adds a block of some text at the end, as the person's own edit. */
const add = ({ opened: { body } }: Person<Desk>, [id, text]: [string, string]): void => {
  body?.doc?.transact(() => {
    const block = new Y.XmlElement("textblock");
    block.setAttribute("id", id);
    block.insert(0, [new Y.XmlText(text)]);
    body.push([block]);
  });
};

const textAt = ({ opened: { body } }: Person<Desk>, at: number): Y.XmlText => {
  const block = body?.get(at);
  const text = block instanceof Y.XmlElement ? block.get(0) : undefined;
  if (!(text instanceof Y.XmlText)) throw new Error("There is no text.");
  return text;
};

const two = async (): Promise<{ doc: LiveDoc<Desk>; ann: Person<Desk>; ben: Person<Desk> }> => {
  const doc = await desks(2);
  const [ann, ben] = doc.people;
  if (ann === undefined || ben === undefined) throw new Error("Nobody came.");
  add(ann, ["a", "one"]);
  add(ann, ["b", "two"]);
  await doc.rest();
  return { doc, ann, ben };
};

const DELETE: [string, unknown] = ["state_commit", { pageId: PAGE, scope: "page", opId: op(77), ops: [{ op: "delete", collection: "body", id: "main" }] }];

test("a document that nobody wrote in is not made by opening it", async () => {
  const doc = await desks(1);

  await expect(doc.stored()).resolves.toBeUndefined();
  expect(doc.people[0]?.opened).toMatchObject({ status: { saved: true, current: true, readOnly: false } });
  expect(doc.people[0]?.opened.body?.length).toBe(0);
});

test("[LIVE-3] [LIVE-14] two people who type in one word have all of it", async () => {
  const { doc, ann, ben } = await two();
  textAt(ann, 0).insert(1, "A");
  textAt(ben, 0).insert(2, "B");
  await doc.rest();

  expect([read(ann), read(ben), lines(await doc.stored())]).toStrictEqual([["oAnBe", "two"], ["oAnBe", "two"], ["oAnBe", "two"]]);
  expect(doc.reported).toStrictEqual([]);
});

test("[REL-18] what is typed while a save is on its way is saved as one", async () => {
  const { doc, ann } = await two();
  textAt(ann, 0).insert(0, "1");
  textAt(ann, 0).insert(0, "2");
  await doc.pass(249);
  const early = lines(await doc.stored());
  ann.opened.session.flush();
  textAt(ann, 0).insert(0, "3");
  textAt(ann, 0).insert(0, "4");
  const saved = ann.opened.status?.saved;
  await doc.rest();
  const revision = await call(doc.target, ["state_get", { pageId: PAGE, scope: "page", collection: "body", id: "main" }]);

  expect([early, saved, ann.opened.status?.saved]).toStrictEqual([["one", "two"], false, true]);
  expect(revision).toMatchObject({ result: { document: { revision: 3 } } });
  expect(lines(await doc.stored())).toStrictEqual(["4321one", "two"]);
});

test.each(["down", "deaf"] as const)("what is typed while the way is %s is saved once when it is up", async (way) => {
  const { doc, ann, ben } = await two();
  ann.way = way;
  textAt(ann, 0).insert(0, "A");
  await doc.pass(2000);
  textAt(ann, 0).insert(0, "B");
  textAt(ben, 0).insert(textAt(ben, 0).length, "C");
  await inTurn(Array.from({ length: 40 }, () => 2000), doc.pass);
  const status = { ...ann.opened.status };
  await doc.rest();

  expect(status).toStrictEqual({ saved: false, current: false, readOnly: false });
  expect([read(ann), read(ben), ann.opened.status]).toStrictEqual([["BAoneC", "two"], ["BAoneC", "two"], { saved: true, current: true, readOnly: false }]);
});

test("[REL-16] a page that is read again has what others wrote, and keeps what was typed", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textAt(ann, 0).insert(0, "A");
  textAt(ben, 0).insert(3, "B");
  await doc.pass(2000);
  ann.way = "behind";
  const before = ann.opened.body;
  await doc.pass(2000);
  const same = ann.opened.body === before;
  textAt(ann, 1).insert(0, "late ");
  await doc.rest();

  expect([same, read(ann), read(ben)]).toStrictEqual([false, ["AoneB", "late two"], ["AoneB", "late two"]]);
});

test("a page whose document was deleted keeps the block the person was typing in, and that alone", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textAt(ann, 1).insert(0, "my ");
  await call(doc.target, DELETE);
  await doc.rest();

  expect([read(ann), read(ben), lines(await doc.stored())]).toStrictEqual([["my two"], ["my two"], ["my two"]]);
});

test("a page whose document was deleted and made again has what was typed beside what is new", async () => {
  const { doc, ann, ben } = await two();
  ann.way = "down";
  textAt(ann, 0).insert(0, "my ");
  add(ann, ["c", "three"]);
  await call(doc.target, DELETE);
  await doc.pass(2000);
  add(ben, ["b", "new"]);
  await doc.rest();

  expect(read(ann)).toStrictEqual(["my one", "new", "three"]);
  expect(read(ben)).toStrictEqual(read(ann));
  expect(ann.opened.status?.saved).toBe(true);
});

test("a delete of words in a document that is gone brings nothing back", async () => {
  const { doc, ann } = await two();
  ann.way = "down";
  textAt(ann, 0).delete(0, 2);
  await call(doc.target, DELETE);
  await doc.rest();

  expect([read(ann), ann.opened.status?.saved]).toStrictEqual([[], true]);
});

test("someone who may only read keeps what they typed on the screen, read only", async () => {
  const { doc, ann, ben } = await two();
  await call(doc.target, ["pages_set_access", { opId: op(78), pageId: PAGE, access: "link-read" }]);
  textAt(ben, 0).insert(0, "mine ");
  await doc.rest();
  textAt(ann, 1).insert(0, "x");
  await doc.rest();

  expect([ben.opened.status?.readOnly, read(ben)[0]]).toStrictEqual([true, "mine one"]);
  expect(lines(await doc.stored())).toStrictEqual(["one", "two"]);
});

test("a session that was closed hears and saves nothing", async () => {
  const { doc, ann, ben } = await two();
  ann.opened.session.close();
  textAt(ann, 0).insert(0, "A");
  textAt(ben, 0).insert(0, "B");
  await doc.rest();

  expect([read(ann), lines(await doc.stored())]).toStrictEqual([["Aone", "two"], ["Bone", "two"]]);
});

test("what others write waits while the session is held, also a page that is read again", async () => {
  const { doc, ann, ben } = await two();
  const release = ann.opened.session.hold();
  textAt(ben, 0).insert(0, "B");
  await doc.rest();
  ann.way = "behind";
  await doc.pass(2000);
  await doc.rest();
  const held = read(ann);
  release();
  release();

  expect([held, read(ann)]).toStrictEqual([["one", "two"], ["Bone", "two"]]);
});
