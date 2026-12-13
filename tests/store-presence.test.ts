import { createMemoryPresences } from "@agentpages/server";
import { createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { manualTimers } from "./support/bridge.ts";
import { VIEWER } from "./support/holds.ts";
import { settle } from "./support/host.ts";
import { headsOf, hereIn, LEAST_MS, LEAVING_MS, type Meeting, meeting, openView, PRESENCE } from "./support/presence.ts";
import { ACTOR_KEY, ADVERTISED, call, committed, inTurn, op, PAGE, put, saved } from "./support/store.ts";

const SHOWN = { at: [1, 2] };

const TO_PRIVATE: [string, unknown] = ["pages_set_access", { opId: op(30), pageId: PAGE, access: "private" }];

test("[HOST-23] a held request ends for presence alone once nextMs has passed, and no sooner", async () => {
  const { target, bob, carol } = await meeting();
  const { answer, isAnswered } = await bob.wait();
  await carol.set(SHOWN);
  target.driver.advance(LEAST_MS - 1);
  await settle();
  const early = isAnswered();
  target.driver.advance(1);
  const { others, nextMs } = hereIn(await answer);

  expect([early, others.map(({ data }) => data), nextMs]).toStrictEqual([false, [SHOWN], LEAST_MS]);
});

test("[HOST-23] a request that was held for longer than nextMs ends as soon as another view sets", async () => {
  const { target, bob, carol } = await meeting();
  const { answer } = await bob.wait();
  target.driver.advance(LEAST_MS);
  await carol.set(SHOWN);

  expect(hereIn(await answer).others).toHaveLength(1);
});

test("[HOST-23] a commit ends a held request at once, and brings the others with it", async () => {
  const { target, bob, carol } = await meeting();
  const { answer } = await bob.wait();
  await carol.set(SHOWN);
  await call(target, committed(20, [put("a")]));
  const ended = await answer;

  expect([headsOf(ended).seq, hereIn(ended).others.length]).toStrictEqual([1, 1]);
});

test("[PRESENCE-4] [HOST-23] what a view sets itself, and what another sets again, ends no held request", async () => {
  const { target, bob, carol } = await meeting();
  await carol.set(SHOWN);
  const { answer, isAnswered } = await bob.wait();
  target.driver.advance(LEAST_MS);
  await bob.set(SHOWN);
  await carol.set(SHOWN);
  await settle();
  const before = isAnswered();
  await carol.set({});

  expect([before, hereIn(await answer).others.map(({ data }) => data)]).toStrictEqual([false, [{}]]);
});

test("[HOST-23] nextMs grows by 10 ms with every view beyond five, and so does the time a request is held", async () => {
  const { target, url, bob, carol } = await meeting();
  await inTurn([3, 4, 5, 6, 7, 8], (viewNumber) => openView({ target, url }, [viewNumber, VIEWER]).set(SHOWN));
  const { nextMs } = hereIn(await bob.look());
  const { answer, isAnswered } = await bob.wait();
  await carol.set(SHOWN);
  target.driver.advance(69);
  await settle();
  const early = isAnswered();
  target.driver.advance(1);

  expect([nextMs, early, hereIn(await answer).nextMs]).toStrictEqual([70, false, 80]);
});

test("[PRESENCE-6] a view is there for as long as a request of its host is held, and 5 seconds after that was given up", async () => {
  const { target, bob, carol } = await meeting();
  await bob.set(SHOWN);
  const gone = new AbortController();
  const { answer } = await bob.wait(gone.signal);
  const isThere = async (): Promise<boolean> => hereIn(await carol.look()).others.length > 0;
  target.driver.advance(LEAVING_MS * 3);
  const held = await isThere();
  gone.abort();
  await answer;
  target.driver.advance(LEAVING_MS - 1);
  const leaving = await isThere();
  target.driver.advance(1);

  expect([held, leaving, await isThere()]).toStrictEqual([true, true, false]);
});

test("[PRESENCE-6] a request that ends while another is held takes no view away", async () => {
  const { target, bob, carol } = await meeting();
  await bob.wait();
  await bob.set(SHOWN);
  target.driver.advance(LEAVING_MS);

  expect(hereIn(await carol.look()).others).toHaveLength(1);
});

test("[PRESENCE-6] a held request learns that another view is gone, and of nothing when one that set nothing goes", async () => {
  const { target, url, bob, carol } = await meeting();
  await openView({ target, url }, [3, VIEWER]).look();
  await carol.set(SHOWN);
  target.driver.advance(1);
  await openView({ target, url }, [4, VIEWER]).look();
  const { mark } = hereIn(await bob.look());
  const { answer, isAnswered } = await bob.wait();
  target.driver.advance(LEAVING_MS - 1);
  const here = hereIn(await answer);
  const again = await bob.wait();
  target.driver.advance(1);
  await settle();

  expect([isAnswered(), here.others, here.mark === mark, again.isAnswered()]).toStrictEqual([true, [], false, false]);
});

test("[PRESENCE-8] the key is the HMAC of the page and the viewId under the key of the Store", async () => {
  const { bob, carol } = await meeting();
  await bob.set(SHOWN);

  expect(hereIn(await carol.look()).others).toStrictEqual([
    { key: createHmac("sha256", ACTOR_KEY).update(`view/${PAGE}/${bob.viewId}`).digest("base64url"), name: "Guest", data: SHOWN },
  ]);
});

test("[PRESENCE-5] [HOST-22] a render sets no presence and is told of none", async () => {
  const { target, url } = await meeting();
  const render = openView({ target, url }, [3, { kind: "render", pageId: PAGE }]);

  expect(await render.set(SHOWN)).toMatchObject({ failure: { error: "Forbidden", message: "A render has no presence." } });
  expect(await render.look()).toStrictEqual({ kind: "result", result: { version: 1, seq: 0, comments: 0 } });
});

test("[REL-24] a set that succeeds leaves no log record, and one that is refused or fails leaves one", async () => {
  const { target, bob, carol } = await meeting();
  target.logs.length = 0;
  await bob.set(SHOWN);
  const quiet = [...target.logs];
  await bob.set({ text: "a".repeat(PRESENCE.maxDataBytes) });
  target.failAt("get");
  await bob.set(SHOWN);
  await call(target, TO_PRIVATE);
  await carol.set(SHOWN);

  expect(quiet).toStrictEqual([]);
  expect(target.logs.map(({ method, error }) => [method, error])).toStrictEqual([
    ["presence_set", "LimitExceeded"],
    ["presence_set", "Unavailable"],
    ["pages_set_access", undefined],
    ["presence_set", "Forbidden"],
  ]);
});

test("[REL-24] a held request leaves no log record when it ended because of others, and one when it ended for anything else", async () => {
  const { target, bob, carol } = await meeting();
  const methods = async (end: () => unknown): Promise<string[]> => {
    const { answer } = await bob.wait();
    target.logs.length = 0;
    await end();
    await answer;
    return target.logs.map(({ method }) => method);
  };
  const timeUp = await methods(() => { target.driver.advance(20_000); });
  const others = await methods(async () => {
    target.driver.advance(LEAST_MS);
    await carol.set(SHOWN);
  });
  const commit = await methods(async () => {
    target.driver.advance(LEAST_MS);
    await Promise.all([carol.set({}), call(target, committed(20, [put("a")]))]);
  });

  expect([timeUp, others, commit]).toStrictEqual([["pages_heads"], [], ["state_commit", "pages_heads"]]);
});

test("[PRESENCE-11] presence is in no log record, and the Store saves none of it", async () => {
  const { target, bob, carol } = await meeting();
  const before = await saved(target.storage);
  await bob.set({ secret: "on-the-screen" });
  await carol.look();

  expect(await saved(target.storage)).toStrictEqual(before);
  expect(JSON.stringify(target.logs)).not.toContain("on-the-screen");
});

test("[HOST-22] a mark of one process is none of another, whatever happened in each", () => {
  const onlooker = { pageId: PAGE, key: "bob" };
  const marks = ["first", "second"].map((id) => createMemoryPresences({ timers: manualTimers(), id: () => id }).read(onlooker).mark);

  expect(new Set(marks).size).toBe(2);
});

/** The moments, of these many seconds after a request of bob's, at which carol saw his view. */
const seenAt = async ({ target, carol }: Meeting, seconds: number[]): Promise<number[]> => {
  const state: { now: number; seen: number[] } = { now: 0, seen: [] };
  await inTurn(seconds, async (second) => {
    target.driver.advance((second - state.now) * 1000);
    state.now = second;
    if (hereIn(await carol.look()).others.length > 0) state.seen.push(second);
  });
  return state.seen;
};

test("[PRESENCE-6] a view whose browser vanished while its request was held is gone 10 seconds after that came", async () => {
  const made = await meeting();
  await made.bob.set(SHOWN);
  await made.carol.wait();
  const { answer } = await made.bob.wait();
  made.target.driver.advance(8000);
  await answer;

  expect(await seenAt(made, [0, 1, 2, 3])).toStrictEqual([0, 1]);
});

test("[HOST-23] a request of a view that another can see is held for 8 seconds, and one that only itself sees for waitMs", async () => {
  const { target, bob, carol } = await meeting();
  await bob.set(SHOWN);
  const alone = await bob.wait();
  target.driver.advance(19_999);
  await settle();
  const early = alone.isAnswered();
  target.driver.advance(1);
  await alone.answer;
  await carol.wait();
  const seen = await bob.wait();
  target.driver.advance(7999);
  await settle();
  const before = seen.isAnswered();
  target.driver.advance(1);

  expect([early, before, hereIn(await seen.answer).isSet]).toStrictEqual([false, false, true]);
});

test("[HOST-23] someone who comes ends a request that was held for more than 8 seconds, though they show nothing", async () => {
  const { target, bob, carol } = await meeting();
  await bob.set(SHOWN);
  const { answer, isAnswered } = await bob.wait();
  target.driver.advance(8000);
  await settle();
  const alone = isAnswered();
  await carol.look();

  expect([alone, hereIn(await answer).others]).toStrictEqual([false, []]);
});

test("[HOST-23] the request of a view that shows nothing is held for waitMs, and ends when it sets after 8 seconds in company", async () => {
  const { target, bob, carol } = await meeting();
  const { answer, isAnswered } = await bob.wait();
  await carol.wait();
  target.driver.advance(8000);
  await settle();
  const silent = isAnswered();
  await bob.set(SHOWN);

  expect([silent, hereIn(await answer).isSet]).toStrictEqual([false, true]);
});

test.each([
  ["5 seconds after a request held for 5 seconds", { heldMs: 4999, gaveUp: false, lingerMs: 5000 }],
  ["2 seconds after one the Store held for longer", { heldMs: 5000, gaveUp: false, lingerMs: 2000 }],
  ["5 seconds after one its host gave up, however long it was held", { heldMs: 7000, gaveUp: true, lingerMs: 5000 }],
])("[PRESENCE-6] a view is gone %s", async (_name, { heldMs, gaveUp, lingerMs }) => {
  const { target, bob, carol } = await meeting();
  await bob.set(SHOWN);
  const host = new AbortController();
  const { answer } = await bob.wait(host.signal);
  target.driver.advance(heldMs);
  const end = { true: () => { host.abort(); }, false: () => call(target, committed(20, [put("a")])) }[`${gaveUp}`];
  await end();
  await answer;
  const isThere = async (): Promise<boolean> => hereIn(await carol.look()).others.length > 0;
  target.driver.advance(lingerMs - 1);
  const before = await isThere();
  target.driver.advance(1);

  expect([before, await isThere()]).toStrictEqual([true, false]);
});

test("[EXT-3] [HOST-22] a Store without presence tells a host that asks of nobody", async () => {
  const { bob } = await meeting({ config: { capability: ADVERTISED } });

  expect(await bob.look()).toStrictEqual({ kind: "result", result: { version: 1, seq: 0, viewerSeq: 0, comments: 0 } });
});

test("[HOST-14] [HOST-23] time that passes with no news reads nothing, and a request that ended leaves no timer but that of its view", async () => {
  const { target, bob } = await meeting();
  const { answer } = await bob.wait();
  const reads: string[] = [];
  const before = target.timers.waiting();
  target.plan((point) => reads.push(point));
  target.driver.advance(LEAST_MS);
  await settle();
  const quiet = [...reads];
  const passed = target.timers.waiting();
  await call(target, committed(20, [put("a")]));
  await answer;

  expect([quiet, passed, target.timers.waiting()]).toStrictEqual([[], before - 1, before - 3]);
});
