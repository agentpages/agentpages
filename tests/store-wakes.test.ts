import { expect, test, vi } from "vitest";
import { areHeld, DEAF, headsIn, waiting } from "./support/holds.ts";
import { gate, settle } from "./support/host.ts";
import { call, committed, put, sharedPage } from "./support/store.ts";

const FAILURES: [string, () => Promise<never>, string[]][] = [
  ["hangs", () => new Promise(() => {}), []],
  ["rejects", () => Promise.reject(new TypeError("secret detail")), ["TypeError"]],
  ["throws", () => { throw new TypeError("secret detail"); }, ["TypeError"]],
];

const recordsOf = (causes: string[]): unknown[] => causes.map((cause) => ({ at: "2026-01-01T00:00:00.000Z", source: "wake", cause }));

test.each(FAILURES)("[HOST-17] a commit is answered though the wake after it %s, which is logged", async (_name, ...[wake, causes]) => {
  const { target } = await sharedPage({ ports: { wake: { ...DEAF, wake } } });
  await settle();
  target.wakes.length = 0;
  expect(await call(target, committed(20, [put("a")]))).toMatchObject({ kind: "result" });
  await settle();
  expect(target.wakes).toStrictEqual(recordsOf(causes));
});

test("[HOST-14] a commit that is refused wakes nobody, for nothing changed", async () => {
  const wake = vi.fn<() => Promise<void>>(() => Promise.resolve());
  const { target } = await sharedPage({ ports: { wake: { ...DEAF, wake } } });
  wake.mockClear();
  await call(target, committed(20, [{ ...put("a"), ifRevision: 7 }]));
  const refused = wake.mock.calls.length;
  await call(target, committed(21, [put("a")]));

  expect([refused, wake.mock.calls.length]).toStrictEqual([0, 1]);
});

test("[HOST-17] a request whose watch hangs ends after waitMs, when nobody waits for it and when the Store is released", async () => {
  const { target, url } = await sharedPage({ ports: { wake: { ...DEAF, watch: () => new Promise(() => {}) } } });
  const leaving = new AbortController();
  const gone = await waiting(target, { url, signal: leaving.signal });
  leaving.abort();
  const late = await waiting(target, { url, waitMs: 5000 });
  expect(await areHeld([gone, late])).toStrictEqual([false, true]);
  target.driver.advance(5000);
  expect(await areHeld([late])).toStrictEqual([false]);
  const last = await waiting(target, { url });
  target.release();
  expect(await areHeld([last])).toStrictEqual([false]);
  expect([target.timers.waiting(), target.wakes]).toStrictEqual([0, []]);
});

test.each(FAILURES.slice(1))("[HOST-17] a request whose watch %s is answered at once, gives its place back and is logged", async (_name, ...[watch, causes]) => {
  const { target, url } = await sharedPage({ ports: { wake: { ...DEAF, watch } } });
  const asked = [await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url })];
  expect(await areHeld(asked)).toStrictEqual([false, false, false, false]);
  expect(target.timers.waiting()).toBe(0);
  expect(target.wakes).toStrictEqual(asked.flatMap(() => recordsOf(causes)));
});

test("[HOST-17] a held request that ends is watched no longer, also when its watch began after the end", async () => {
  const unwatched: string[] = [];
  const slow = gate<() => void>();
  const watches = [slow.promise, Promise.resolve(() => { unwatched.push("first"); })];
  const { target, url } = await sharedPage({ ports: { wake: { ...DEAF, watch: () => Promise.resolve(watches.pop()).then((unwatch = () => {}) => unwatch) } } });
  const first = await waiting(target, { url, waitMs: 1000 });
  const before = [...unwatched];
  target.driver.advance(1000);
  await first.answer;
  const second = await waiting(target, { url, waitMs: 1000 });
  target.driver.advance(1000);
  await second.answer;
  await settle();
  expect([before, unwatched]).toStrictEqual([[], ["first"]]);
  slow.open(() => { unwatched.push("second"); });
  await settle();
  expect(unwatched).toStrictEqual(["first", "second"]);
});

const stuck = (): never => {
  throw new RangeError("secret detail");
};

test("[HOST-17] a request that a Store has no room for is not watched", async () => {
  const watched: string[] = [];
  const watch = (key: string): Promise<() => void> => {
    watched.push(key);
    return DEAF.watch(key, () => {});
  };
  const { target, url } = await sharedPage({ ports: { wake: { ...DEAF, watch } } });
  const asked = [await waiting(target, { url }), await waiting(target, { url }), await waiting(target, { url })];
  expect(await areHeld(asked)).toStrictEqual([true, true, false]);
  expect(watched).toHaveLength(2);
});

test("[HOST-17] a watch that cannot be ended is logged and leaves the answer as it is", async () => {
  const { target, url } = await sharedPage({ ports: { wake: { ...DEAF, watch: () => Promise.resolve(stuck) } } });
  const { before, answer } = await waiting(target, { url, waitMs: 1000 });
  target.driver.advance(1000);
  expect(headsIn(await answer)).toStrictEqual(before);
  await settle();
  expect(target.wakes).toMatchObject([{ cause: "RangeError" }]);
});
