import type { FaultPlan } from "@agentpages/conformance";
import { type Heads, TOOL_SCHEMAS } from "@agentpages/protocol";
import { createMemoryStorage, createMemoryWake, type Visitor } from "@agentpages/server";
import type { Storage, Wake } from "@agentpages/storage";
import { expect, test } from "vitest";
import { comment } from "./support/comments.ts";
import { ANYONE, askHeads, headsIn, LONGEST, VIEWER, waiting } from "./support/holds.ts";
import { settle } from "./support/host.ts";
import { ADVERTISED, ask, call, COMMIT, committed, committing, errorOf, failureOf, op, PAGE, publishing, put, resultOf, sharedPage, uuid, type World, world } from "./support/store.ts";

interface Held extends Awaited<ReturnType<typeof waiting>> {
  target: World;
  url: string;
}

/** A shared page, and a request for its heads that the Store holds. */
const held = async (asking: Partial<Parameters<typeof waiting>[1]> = {}, options: Parameters<typeof sharedPage>[0] = {}): Promise<Held> => {
  const { target, url } = await sharedPage(options);
  return { target, url, ...(await waiting(target, { url, ...asking })) };
};

/** A commit of alice's to the page scope. */
const commits = (target: World, opNumber = 20): Promise<unknown> => call(target, committed(opNumber, [put("a")]));

const commitsAs = (target: World, { url, subject }: { url: string; subject: string }): Promise<unknown> =>
  ask(target, { method: COMMIT, params: { ...committing(21, [put("a")]), scope: "viewer" }, url, subject });

interface Changing {
  target: World;
  url: string;
}

const CHANGES: [string, (changing: Changing) => Promise<unknown>, Partial<Heads>][] = [
  ["a commit", ({ target }) => commits(target), { seq: 1 }],
  ["a commit of their own", ({ target, url }) => commitsAs(target, { url, subject: "bob" }), { viewerSeq: 1 }],
  ["a new version", ({ target }) => call(target, ["pages_publish", publishing({ page: 1, baseVersion: 1, op: 22 })]), { version: 2 }],
  ["a comment", ({ target, url }) => comment(target, { operation: "comments_start", subject: "carol", input: { opId: op(23), url, body: "First" } }), { comments: 1 }],
];

test.each(CHANGES)("[HOST-14] a held request is answered as soon as there is %s, with the new heads", async (_name, ...[change, changed]) => {
  const { target, url, before, answer, isAnswered } = await held({ principal: VIEWER });
  expect(await isAnswered()).toBe(false);
  await change({ target, url });
  expect(headsIn(await answer)).toStrictEqual({ ...before, ...changed });
  expect(target.timers.waiting()).toBe(0);
});

test("[HOST-14] a held request goes on over a change that its heads do not count, and ends at the next that they do", async () => {
  const { target, url, before, answer, isAnswered } = await held({ principal: VIEWER });
  await commitsAs(target, { url, subject: "carol" });
  expect(await isAnswered()).toBe(false);
  await commits(target);
  expect(headsIn(await answer)).toStrictEqual({ ...before, seq: 1 });
});

test("[HOST-14] [REL-24] a held request ends after waitMs with the heads as they are, and is one log record", async () => {
  const { target, before, answer, isAnswered } = await held({ waitMs: 5000 });
  const logged = target.logs.length;
  target.driver.advance(4999);
  expect(await isAnswered()).toBe(false);
  target.driver.advance(1);
  expect(headsIn(await answer)).toStrictEqual(before);
  expect(target.logs.slice(logged)).toMatchObject([{ method: "pages_heads", outcome: "ok", durationMs: 5000 }]);
});

const AT: Heads = { version: 1, seq: 0, viewerSeq: 0, comments: 0 };

const { viewerSeq: _, ...UNSIGNED } = AT;

test.each<[string, object, Visitor?]>([
  ["without after", { waitMs: LONGEST }],
  ["without waitMs", { after: AT }],
  ["with a waitMs of 0", { after: AT, waitMs: 0 }],
  ["after another version", { after: { ...AT, version: 2 }, waitMs: LONGEST }],
  ["after another seq", { after: { ...AT, seq: 1 }, waitMs: LONGEST }],
  ["after another viewerSeq", { after: { ...AT, viewerSeq: 1 }, waitMs: LONGEST }],
  ["after the heads of nobody", { after: UNSIGNED, waitMs: LONGEST }],
  ["after another count of comments", { after: { ...AT, comments: 1 }, waitMs: LONGEST }],
])("[HOST-14] a request %s is answered at once", async (_name, asking) => {
  const { target, url } = await sharedPage();
  expect(headsIn(await askHeads(target, { url, principal: VIEWER, ...asking }).answer)).toStrictEqual(AT);
});

test("[HOST-17] a request of a render is answered at once", async () => {
  const { before, answer } = await held({ principal: { kind: "render", pageId: PAGE } });
  expect(headsIn(await answer)).toStrictEqual(before);
});

test("[HOST-15] a waitMs over maxWaitMs is beyond the limit, and maxWaitMs is not", async () => {
  const { target, url } = await sharedPage();
  expect(failureOf(await askHeads(target, { url, waitMs: LONGEST + 1 }).answer)).toMatchObject({ error: "LimitExceeded", message: `waitMs ${LONGEST + 1} is more than ${LONGEST}.` });
  expect(await (await waiting(target, { url, waitMs: LONGEST })).isAnswered()).toBe(false);
});

const waitingFor = (maxWaitMs: number): World => world({ config: { capability: { ...ADVERTISED, limits: { ...ADVERTISED.limits, maxWaitMs } } } });

test("[HOST-15] a Store whose maxWaitMs is not less than its requestTimeoutMs is not created", () => {
  expect(() => waitingFor(30_000)).toThrow(new RangeError("maxWaitMs must be less than requestTimeoutMs."));
  expect(waitingFor(29_999).driver.capability.limits.maxWaitMs).toBe(29_999);
});

test.each([
  { error: "Forbidden", tool: "pages_set_access", input: { opId: op(24), pageId: PAGE, access: "private" } },
  { error: "NotFound", tool: "pages_delete", input: { opId: op(24), pageId: PAGE } },
])("[HOST-16] a held request gets $error as soon as $tool ends what its viewer may read, and no heads", async ({ error, tool, input }) => {
  const { target, answer } = await held();
  await call(target, [tool, input]);
  expect(errorOf(await answer)).toBe(error);
});

test("[HOST-14] a Store reads the page again once it holds a request, and no more until the page changes", async () => {
  const { target, url } = await sharedPage();
  const before = headsIn(await askHeads(target, { url }).answer);
  const reads: string[] = [];
  target.plan((point) => reads.push(point));
  const { isAnswered } = askHeads(target, { url, after: before, waitMs: LONGEST });
  target.driver.advance(LONGEST - 1);

  expect(await isAnswered()).toBe(false);
  expect(reads.filter((point) => point === "getMany")).toHaveLength(2);
});

/** A Wake that no one hears. */
const DEAF: Wake = { wake: () => Promise.resolve(), watch: () => Promise.resolve(() => {}) };

test("[HOST-16] a held request whose time is over is checked again: a viewer who lost access gets the error", async () => {
  const { target, answer, isAnswered } = await held({}, { ports: { wake: DEAF } });
  await call(target, ["pages_set_access", { opId: op(24), pageId: PAGE, access: "private" }]);
  expect(await isAnswered()).toBe(false);
  target.driver.advance(LONGEST);
  expect(errorOf(await answer)).toBe("Forbidden");
});

/** A Store that a commit reaches while a request starts to be held: `at` says when. */
const committedWhile = async (at: "before it watches" | "once it watches"): Promise<Changing> => {
  const inner = createMemoryWake();
  const changing: { target?: World } = {};
  const commitOnce = async (): Promise<void> => {
    if (changing.target !== undefined) await commits(changing.target);
  };
  const watch: Wake["watch"] = async (key, woken) => {
    if (at === "before it watches") await commitOnce();
    const unwatch = await inner.watch(key, woken);
    if (at === "once it watches") await commitOnce();
    return unwatch;
  };
  const shared = await sharedPage({ ports: { wake: { ...inner, watch } } });
  changing.target = shared.target;
  return shared;
};

test.each(["before it watches", "once it watches"] as const)("[HOST-14] a commit after the first look at the heads and %s is not missed", async (at) => {
  const { target, url } = await committedWhile(at);
  const { before, answer } = await waiting(target, { url });
  expect(headsIn(await answer)).toStrictEqual({ ...before, seq: 1 });
});

/** A storage that calls `meanwhile` once, after the next `looks` reads without a lock and before their answer. */
const interrupted = (): { storage: Storage; after: (looks: number, meanwhile: () => Promise<unknown>) => void } => {
  const storage = createMemoryStorage();
  const state = { left: Infinity, meanwhile: (): Promise<unknown> => Promise.resolve() };
  const look = async (): Promise<void> => {
    state.left -= 1;
    if (state.left === 0) await state.meanwhile();
  };
  return {
    storage: {
      ...storage,
      transact: async (locks, run) => {
        const result = await storage.transact(locks, run);
        if (locks.length === 0) await look();
        return result;
      },
    },
    after: (left, meanwhile) => {
      Object.assign(state, { left, meanwhile });
    },
  };
};

test("[HOST-14] a commit that is saved while the heads are read is not missed", async () => {
  const { storage, after } = interrupted();
  const { target, url } = await sharedPage({ ports: { storage } });
  after(3, () => commits(target));
  expect(headsIn(await (await waiting(target, { url })).answer)).toMatchObject({ seq: 1 });
});

const losingAnswers: FaultPlan = (point, { locks }) => {
  if (point === "committed" && locks.length > 0) throw new Error("The storage crashed.");
};

test("[HOST-14] a commit that was saved, but whose answer is lost, ends a held request", async () => {
  const { target, answer } = await held();
  target.plan(losingAnswers);
  await commits(target);
  expect(headsIn(await answer)).toMatchObject({ seq: 1 });
});

test("[HOST-14] only a request that changed something wakes the held ones, under the lock of its page", async () => {
  const woken: string[] = [];
  const wake: Wake = { ...DEAF, wake: (key) => Promise.resolve(void woken.push(key)) };
  const { target, url } = await sharedPage({ ports: { wake } });
  const before = woken.length;
  await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: "tasks", id: "a" }]);
  await askHeads(target, { url }).answer;
  await call(target, ["state_commit", { pageId: uuid(9), ...committing(20, []) }]);
  expect(woken).toHaveLength(before);
  await commits(target);
  expect(woken.slice(before)).toStrictEqual([`page/${PAGE}/meta`]);
});

const broken = (): Promise<never> => Promise.reject(new Error("The wake is down."));

test("[HOST-17] a Store whose wakes fail answers every request as it is, and holds none", async () => {
  const { target, url } = await sharedPage({ ports: { wake: { wake: broken, watch: broken } } });
  expect(await commits(target)).toMatchObject({ kind: "result" });
  const asked = [await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url })];
  expect(await Promise.all(asked.map(({ isAnswered }) => isAnswered()))).toStrictEqual([true, true, true, true]);
  expect(target.timers.waiting()).toBe(0);
});

/** Whether each of some requests is held. */
const areHeld = async (asked: { isAnswered: () => Promise<boolean> }[]): Promise<boolean[]> => (await Promise.all(asked.map(({ isAnswered }) => isAnswered()))).map((isAnswered) => !isAnswered);

const otherPage = async (target: World): Promise<string> => {
  await call(target, ["pages_publish", publishing({ page: 2, baseVersion: 0, op: 31 })]);
  const shared = await call(target, ["pages_set_access", { opId: op(32), pageId: uuid(2), access: "link-read" }]);
  return resultOf(TOOL_SCHEMAS.pages_set_access.result, shared).url;
};

test("[HOST-17] a Store holds so many requests for a page and in all, answers one more at once, and has room again when one ends", async () => {
  const { target, url } = await sharedPage();
  const other = await otherPage(target);
  const asked = [await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url: other }), await waiting(target, { url: other })];
  expect(await areHeld(asked)).toStrictEqual([true, true, false, true, false]);
  await commits(target);
  expect(await areHeld(asked)).toStrictEqual([false, false, false, true, false]);
  expect(await areHeld([await waiting(target, { url: other }), await waiting(target, { url }), await waiting(target, { url })])).toStrictEqual([true, true, false]);
});

test("[HOST-17] a held request that nobody waits for any more ends, and makes room", async () => {
  const { target, url } = await sharedPage();
  const leaving = new AbortController();
  const gone = [await waiting(target, { url, signal: leaving.signal }), await waiting(target, { url, signal: leaving.signal })];
  expect(await areHeld(gone)).toStrictEqual([true, true]);
  leaving.abort();
  expect(await areHeld(gone)).toStrictEqual([false, false]);
  expect(target.timers.waiting()).toBe(0);
  expect(await areHeld([await waiting(target, { url }), await waiting(target, { url, signal: AbortSignal.abort() })])).toStrictEqual([true, false]);
});

test("[HOST-17] a Store that is released answers every request it holds, and holds no other", async () => {
  const { target, url, before, answer } = await held();
  target.release();
  expect(headsIn(await answer)).toStrictEqual(before);
  expect(headsIn(await (await waiting(target, { url, principal: ANYONE })).answer)).toStrictEqual(before);
  await settle();
  expect(target.timers.waiting()).toBe(0);
});
