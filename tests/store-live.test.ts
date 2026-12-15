import { LETTERS } from "@agentpages/conformance";
import { fromBase64, LIVE_SCHEMAS, type LiveEditResult, type StateGetResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import { createMemoryStorage, type StoreConfig } from "@agentpages/server";
import type { Storage, Value } from "@agentpages/storage";
import { afterAll, describe, expect, test } from "vitest";
import { sqliteFiles } from "./support/sqlite.ts";
import { ADVERTISED, ALICE, ask, BOB, call, callEach, committed, declaring, errorOf, failureOf, inTurn, op, PAGE, publishing, put, resultOf, saved, share, transactingAs, uuid, world, type World } from "./support/store.ts";
import { editing, linesOf, LIVE_PAGE, merge, reading, REMOVE } from "./support/texts.ts";

const databases = sqliteFiles();

afterAll(databases.remove);

const STORAGES: [string, () => Storage][] = [
  ["the memory storage", createMemoryStorage],
  ["the SQLite storage", () => databases.open({ path: databases.path() })],
];

/** A Store over `storage` with `PAGE`, whose texts are live. */
const withTexts = async (storage: Storage = createMemoryStorage()): Promise<World> => {
  const target = world({ ports: { storage } });
  await callEach(target, LIVE_PAGE);
  return target;
};

/** `storage`, with these rows put in it in one run. A disk that syncs slowly does so once, however many they are. */
const holding = async (storage: Storage, rows: [string, Value][]): Promise<Storage> => {
  await storage.transact(["rows"], (tx) => {
    rows.forEach(([key, value]) => {
      tx.put(key, value);
    });
    return Promise.resolve();
  });
  return storage;
};

/** A line whose id is `length` characters long. */
const longLine = (n: number, [length, letter]: [number, string]): string => `${String(n).padStart(length, "a")}=${letter}`;

const OTHER_PAGE: [string, unknown] = ["pages_publish", publishing({ page: 2, baseVersion: 0, op: 9 })];

const edit = async (target: World, input: unknown): Promise<LiveEditResult> => resultOf(LIVE_SCHEMAS.edit.result, await target.edit({ input, principal: ALICE }));

const editFails = async (target: World, input: unknown): Promise<unknown> => errorOf(await target.edit({ input, principal: ALICE }));

/** What a read of the text answers alice: its revision and its letters, or the error. */
const read = async (target: World, fields: object = {}): Promise<unknown> => {
  const answer = await target.read({ input: reading(fields), principal: ALICE });
  return answer.kind === "result" ? resultOf(LIVE_SCHEMAS.read.result, answer) : errorOf(answer);
};

const get = async (target: World, fields: object = {}): Promise<StateGetResult> =>
  resultOf(TOOL_SCHEMAS.state_get.result, await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: "texts", id: "a", ...fields }]));

/** What the updates of a commit hold. */
const updatesOf = ({ commit }: LiveEditResult): string[][] => commit.changes.map(({ update }) => linesOf(update));

/** The session in which an edit wrote. */
const sessionOf = (made: LiveEditResult): string | undefined => /^(.+)-\d+=/u.exec(updatesOf(made).flat().join())?.[1];

describe.each(STORAGES)("over %s", (_, storage) => {
  test("[REL-2] an agent's edit is one commit that changes the document as a merge does, made once however often it is sent", async () => {
    const target = await withTexts(storage());
    await call(target, committed(2, [merge("a=o")]));
    const made = await edit(target, editing(3, "hi"));
    const again = await edit(target, editing(3, "hi"));
    const { document, state } = await get(target);

    expect(made).toMatchObject({ answer: "ohi", commit: { seq: 2, opId: op(3), by: { kind: "agent" }, changes: [{ collection: "texts", id: "a", revision: 2, document }] } });
    expect(updatesOf(made)).toStrictEqual([[expect.stringMatching(/^request-\d+-1=h$/u), expect.stringMatching(/^request-\d+-2=i$/u)]]);
    expect(again).toStrictEqual(made);
    expect(linesOf(state)).toStrictEqual(["a=o", ...updatesOf(made).flat()]);
  });

  test("[LIVE-10] a document of hundreds of revisions is read from no more than 256 rows, and none of its revisions is lost", async () => {
    const read256: number[] = [];
    const counting = (from: Storage): Storage =>
      transactingAs(from, (tx) => ({
        scan: async (range) => {
          const rows = await tx.scan(range);
          read256.push(rows.length);
          return rows;
        },
      }));
    const written = createMemoryStorage();
    const writer = await withTexts(counting(written));
    await inTurn(Array.from({ length: 520 }, (_each, n) => n), (n) => call(writer, committed(100 + n, [merge(`${n}=`)])));
    const rows = await written.scan({ prefix: "", limit: 10_000 });
    const target = world({ ports: { storage: counting(await holding(storage(), rows)) } });
    const under = (part: string): unknown[] => rows.filter(([key]) => key.includes(part));

    expect(Math.max(...read256)).toBe(256);
    expect([under("/b/texts/a/").length, under("/h/texts/a/").length]).toStrictEqual([520, 520]);
    expect([linesOf((await get(target)).state).length, linesOf((await get(target, { revision: 256 })).state).length]).toStrictEqual([520, 256]);
    expect(read256.slice(-2)).toStrictEqual([8, 256]);
  });

  test("[PAGES-14] a deleted page leaves nothing of its live documents", async () => {
    const target = await withTexts(storage());
    await callEach(target, [committed(2, [merge("a=o")]), committed(3, [REMOVE]), ["pages_delete", { opId: op(4), pageId: PAGE }]]);

    expect(JSON.stringify(await saved(target.storage))).not.toContain("texts/a");
  });
});

test("[LIVE-11] a revision that a live document never had is not found, and the message names it", async () => {
  const target = await withTexts();
  await call(target, committed(2, [merge("a=o")]));
  const answer = await target.read({ input: reading({ revision: 9 }), principal: ALICE });

  expect(failureOf(answer)).toMatchObject({ error: "NotFound", message: "The document does not exist at revision 9. Read it without a revision to learn its latest one." });
});

test("[LIVE-10] a sweep of the commits of a live document leaves every revision of it", async () => {
  const target = await withTexts();
  await callEach(target, [committed(2, [merge("a=o")]), committed(3, [merge("b=h")])]);
  target.driver.advance((limits.commitRetentionSeconds + limits.requestTimeoutMs) * 1000);
  const swept = await target.sweep(100);

  expect(swept).toBeGreaterThan(2);
  expect([await read(target, { revision: 1 }), await read(target)]).toStrictEqual([{ revision: 1, answer: "o" }, { revision: 2, answer: "oh" }]);
});

test("[LIVE-13] a Store that has kept more bytes of a document than maxLiveBytes measures its state, and refuses only one that is larger", async () => {
  const target = await withTexts();
  const rows = [...Array.from({ length: 16 }, (_, n) => longLine(n, [238, "x"])), longLine(16, [239, "x"])];
  await callEach(target, rows.map((row, n) => committed(2 + n, [merge(row)])));
  const exact = await call(target, committed(20, [merge(longLine(0, [238, ""]))]));
  const size = fromBase64(String((await get(target)).state)).length;
  const beyond = await call(target, committed(21, [merge("b=x")]));
  const smaller = await call(target, committed(22, [merge(longLine(1, [238, ""]))]));

  expect([exact.kind, size, smaller.kind]).toStrictEqual(["result", 4096, "result"]);
  expect(failureOf(beyond)).toMatchObject({ error: "LimitExceeded", opIndex: 0, message: expect.stringContaining("maxLiveBytes 4096") as unknown });
});

test("[LIVE-10] [STATE-12] the delete of a live document without content is a revision, and another delete after it is none", async () => {
  const target = await withTexts();
  await call(target, committed(2, [merge("a=")]));
  const emptied = resultOf(TOOL_SCHEMAS.state_commit.result, await call(target, committed(3, [REMOVE])));
  await call(target, committed(4, [REMOVE]));
  await call(target, committed(5, [merge("b=h")]));

  expect(emptied.commit.changes).toStrictEqual([{ collection: "texts", id: "a", revision: 2, document: null }]);
  expect([await read(target, { revision: 1 }), await read(target)]).toStrictEqual([{ revision: 1, answer: "" }, { revision: 3, answer: "h" }]);
});

test("[ERR-3] the message of an op or a read that is not for its collection names the collection", async () => {
  const target = await withTexts();
  const refused = [
    await call(target, committed(2, [{ ...merge("a=o"), collection: "tasks" }])),
    await call(target, committed(3, [{ ...put("a"), collection: "texts" }])),
    await target.read({ input: reading({ collection: "tasks" }), principal: ALICE }),
  ];

  expect(refused.map((answer) => failureOf(answer)?.message)).toStrictEqual([
    "ops[0].op: merge is for a live collection, and tasks is not one. Send a put with the whole data.",
    "ops[0].op: texts is live, so a put cannot change it. Use the tool that edits it, such as doc_edit for a document.",
    expect.stringContaining("tasks"),
  ]);
});

test("[LIVE-3] [LIVE-9] the Store writes to a document in one session for as long as the page, through a delete", async () => {
  const target = await withTexts();
  const [first, second] = [await edit(target, editing(2, "a")), await edit(target, editing(3, "b"))];
  await call(target, committed(4, [REMOVE]));
  const third = await edit(target, editing(5, "c"));

  expect(sessionOf(first)).toMatch(/^request-\d+$/u);
  expect(sessionOf(second)).toBe(sessionOf(first));
  expect(sessionOf(third)).toBe(sessionOf(first));
});

test("[LIVE-8] what a model repairs of an agent's edit is in its commit, and an edit that changes nothing is a commit without changes", async () => {
  const target = await withTexts();
  const [repaired, idle] = [await edit(target, editing(2, "(")), await edit(target, editing(3, ""))];

  expect(repaired.commit.changes).toMatchObject([{ revision: 1, notices: [expect.stringContaining("was closed")] }]);
  expect(idle).toMatchObject({ commit: { seq: 2, changes: [] }, answer: ")(" });
  expect(target.logs.slice(2)).toMatchObject([{ method: "live_edit", seq: 1, opId: op(2), pageId: PAGE, outcome: "ok" }, { method: "live_edit", seq: 2 }]);
});

test("[REL-8] an agent's edit that cannot be made changes nothing, and its model says why", async () => {
  const target = await withTexts();
  await callEach(target, [committed(2, [merge("z=!")]), OTHER_PAGE]);
  const before = await saved(target.storage);
  const refused = [
    await editFails(target, editing(3, "more")),
    await editFails(target, editing(4, 7)),
    await editFails(target, { ...editing(5, "a"), collection: "tasks" }),
    await editFails(target, { ...editing(6, "a"), collection: "none" }),
    await editFails(target, { ...editing(7, "a"), pageId: uuid(2) }),
    await editFails(target, { ...editing(8, "a"), pageId: uuid(3) }),
    await editFails(target, { ...editing(8, "a"), opId: "8" }),
    await editFails(target, { ...editing(8, "a".repeat(400)), id: "b" }),
    errorOf(await target.edit({ input: editing(8, "a"), principal: BOB })),
  ];

  expect(refused).toStrictEqual(["Conflict", "InvalidParams", "InvalidParams", "InvalidParams", "InvalidParams", "NotFound", "InvalidParams", "LimitExceeded", "Forbidden"]);
  expect(failureOf(await target.edit({ input: editing(3, "more"), principal: ALICE }))).toMatchObject({ message: "The text takes no more letters." });
  expect(await saved(target.storage)).toStrictEqual(before);
});

test("[REL-3] the opId of an edit used again for another edit is malformed", async () => {
  const target = await withTexts();
  await edit(target, editing(2, "a"));

  expect(await editFails(target, editing(2, "b"))).toBe("InvalidParams");
});

test("[LIVE-11] an agent reads a live document as it is, as a revision left it, and before it exists", async () => {
  const target = await withTexts();
  const missing = await read(target);
  await callEach(target, [committed(2, [merge("a=o")]), committed(3, [merge("b=h")]), committed(4, [REMOVE])]);

  expect([missing, await read(target), await read(target, { revision: 2 })]).toStrictEqual([{ revision: 0, answer: "" }, { revision: 3, answer: "" }, { revision: 2, answer: "oh" }]);
  expect([await read(target, { revision: 3 }), await read(target, { revision: 4 })]).toStrictEqual(["NotFound", "NotFound"]);
});

test("[LIVE-4] an agent's read of what is not a live document of a page of theirs, or of no view of the model, fails", async () => {
  const target = await withTexts();
  await call(target, OTHER_PAGE);
  const failures = [await read(target, { view: "outline" }), await read(target, { collection: "tasks" }), await read(target, { pageId: uuid(2) }), await read(target, { pageId: uuid(3) }), await read(target, { revision: -1 })];
  const stranger = errorOf(await target.read({ input: reading(), principal: BOB }));

  expect([...failures, stranger]).toStrictEqual(["InvalidParams", "InvalidParams", "InvalidParams", "NotFound", "InvalidParams", "Forbidden"]);
});

test("[EXT-3] a Store without state neither edits nor reads a live document", async () => {
  const target = world({ config: { capability: { limits: limits } } });
  const unknown = { kind: "unknown-method", code: -32_601 };

  expect([await target.edit({ input: editing(2, "a"), principal: ALICE }), await target.read({ input: reading(), principal: ALICE })]).toStrictEqual([unknown, unknown]);
});

const { limits, state: STATE } = { state: undefined, ...ADVERTISED };

/** What makes a Store that advertises these models. */
const advertising = (models: string[]): StoreConfig["capability"] => ({ limits, ...(STATE && { state: { ...STATE, models } }) });

test("[LIVE-15] a Store that advertises a model it does not have is refused, and one without state has no live collections", async () => {
  const stateless = world({ config: { capability: { limits: limits } } });
  const published = await call(stateless, ["types_publish", { ...declaring("deck", 8), collections: { texts: { live: LETTERS } } }]);

  expect(() => world({ config: { capability: advertising([LETTERS, "none"]) } })).toThrow(new RangeError("The Store has no model none."));
  expect(() => world({ config: { capability: advertising([]) } })).not.toThrow();
  expect(failureOf(published)).toMatchObject({ error: "InvalidParams", message: "collections.texts.live: there is no model letters. There are none." });
});

test("[TYPES-12] a collection that stops being live is named", async () => {
  const target = await withTexts();
  const answer = await call(target, ["types_publish", { ...declaring("deck", 9), baseVersion: 1, collections: { texts: { schema: {} } } }]);

  expect(failureOf(answer)).toMatchObject({ error: "InvalidParams", message: expect.stringMatching(/^collections\.texts: .*another name\.$/u) as unknown });
});

test("[REL-27] a live document whose model the Store no longer has, or whose bytes the storage damaged, is an Internal error", async () => {
  const target = await withTexts();
  await call(target, committed(2, [merge("a=o")]));
  const bare = world({ ports: { storage: target.storage, models: new Map() }, config: { capability: advertising([]) } });
  const damaged = world({ ports: { storage: transactingAs(target.storage, (tx) => ({ scan: async (range) => (await tx.scan(range)).map(([key]) => [key, {}]) })) } });
  const asked: [string, unknown] = ["state_get", { pageId: PAGE, scope: "page", collection: "texts", id: "a" }];
  const answers = [await call(bare, asked), await call(damaged, asked), await call(bare, committed(3, [{ ...merge("b=h"), id: "b" }])), await call(bare, committed(4, [merge("b=h")]))];

  expect(answers.map((answer) => errorOf(answer))).toStrictEqual(["Internal", "Internal", "Internal", "Internal"]);
  expect([...bare.logs, ...damaged.logs].map(({ cause }) => cause)).toStrictEqual(["CorruptRecord", "CorruptRecord", "CorruptRecord", "CorruptRecord"]);
  expect((await call(bare, committed(5, [put("t")]))).kind).toBe("result");
});

test("[LIVE-16] [ERR-4] a merge under another's name is refused with a code and in words", async () => {
  const target = await withTexts();
  const url = await share(target);
  const asking = { url, subject: "ben", method: "agentpages/state/commit" };
  await call(target, committed(3, [merge("ann_1=h")]));
  const answer = await ask(target, { ...asking, params: { opId: op(4), scope: "page", ops: [merge("ann_2=i")] } });

  expect(failureOf(answer)).toMatchObject({ error: "InvalidParams", code: "writer_taken", message: "The update writes under a name that someone else wrote under first." });
});
