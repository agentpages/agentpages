import { LETTERS } from "@agentpages/conformance";
import { type Answer, TOOL_SCHEMAS } from "@agentpages/protocol";
import { createMemoryStorage } from "@agentpages/server";
import type { Storage } from "@agentpages/storage";
import { expect, test } from "vitest";
import { ADVERTISED, call, callEach, committed, errorOf, PAGE, resultOf, world, type World } from "./support/store.ts";
import { base64Of, LIVE_PAGE } from "./support/texts.ts";

/** A Store over `storage` whose states of a page of a list may take so many bytes. */
const storeOf = (storage: Storage, maxLiveBytes: number): World =>
  world({ ports: { storage }, config: { capability: { ...ADVERTISED, state: { maxDocumentBytes: 1024, maxUpdateBytes: 256, maxLiveBytes, maxOpsPerCommit: 10, liveChanges: true, models: [LETTERS] } } } });

/** A merge of one line into a text, whose state is then `bytes` bytes. */
const textOf = (id: string, bytes: number): Record<string, unknown> => ({ op: "merge", collection: "texts", id, update: base64Of(`${"1".padStart(bytes - 2, "a")}=x`) });

/** A Store over new storage with `PAGE`, whose texts `a` and `b` have states of so many bytes. */
const written = async ([a, b]: [number, number]): Promise<Storage> => {
  const storage = createMemoryStorage();
  const target = storeOf(storage, 4096);
  await callEach(target, [...LIVE_PAGE, committed(2, [textOf("a", a)]), committed(3, [textOf("b", b)])]);
  return storage;
};

const listed = (target: World, fields: object = {}): Promise<Answer> => call(target, ["state_list", { pageId: PAGE, scope: "page", collection: "texts", states: true, ...fields }]);

/** The ids of the documents of a page of a list with states, and whether the list goes on after it. */
const pageIn = async (target: World, fields: object = {}): Promise<[string[], boolean]> => {
  const { documents, nextCursor } = resultOf(TOOL_SCHEMAS.state_list.result, await listed(target, fields));
  return [documents.map(({ id }) => id), nextCursor !== undefined];
};

const idsIn = async (target: World): Promise<string[]> => (await pageIn(target))[0];

test("[LIVE-19] a page of a list with states that take maxLiveBytes exactly has them all, and the list ends there", async () => {
  expect(await pageIn(storeOf(await written([100, 200]), 300))).toStrictEqual([["a", "b"], false]);
});

test("[LIVE-19] a page of a list with states that has room for more goes on where its limit ends it", async () => {
  expect(await pageIn(storeOf(await written([100, 200]), 4096), { limit: 1 })).toStrictEqual([["a"], true]);
});

test("[LIVE-19] a page of a list with states has the first document, also when its state alone is more than maxLiveBytes", async () => {
  const target = storeOf(await written([100, 200]), 50);

  expect(await idsIn(target)).toStrictEqual(["a"]);
});

test("[LIVE-19] a page of a list with states of a collection without documents is empty", async () => {
  const target = storeOf(createMemoryStorage(), 4096);
  await callEach(target, LIVE_PAGE);

  expect(resultOf(TOOL_SCHEMAS.state_list.result, await listed(target))).toMatchObject({ documents: [] });
});

test("[LIVE-19] a list with states and a cursor that is no cursor is refused", async () => {
  const target = storeOf(createMemoryStorage(), 4096);
  await callEach(target, LIVE_PAGE);

  expect(errorOf(await listed(target, { cursor: "nonsense" }))).toBe("InvalidParams");
});
