import { createMemoryWake } from "@agentpages/server";
import type { Wake } from "@agentpages/storage";
import { DatabaseSync } from "node:sqlite";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import { openAlone, sqliteFiles } from "./support/sqlite.ts";

const files = sqliteFiles();

afterAll(files.remove);

const EVERY_MS = 100;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
});

afterEach(() => {
  vi.useRealTimers();
});

/** The Wake of a process that opens the file. */
const opening = (path: string): Wake => files.open({ path }).across(createMemoryWake(), { everyMs: EVERY_MS });

interface Watching {
  /** Every wake heard, oldest first. */
  heard: string[];
  unwatch: () => void;
}

const watching = async (wake: Wake, ...locks: string[]): Promise<Watching> => {
  const heard: string[] = [];
  const unwatches = await Promise.all(locks.map((lock) => wake.watch(lock, () => { heard.push(lock); })));
  return { heard, unwatch: () => { unwatches.forEach((unwatch) => { unwatch(); }); } };
};

/** The wakes that a file keeps. */
const keptIn = (path: string): unknown => {
  const db = new DatabaseSync(path);
  const kept = db.prepare("SELECT count(*) AS count, max(number) AS last FROM wakes").get();
  db.close();
  return { ...kept };
};

test("[HOST-14] a wake reaches its own process at once, and every other that opens the file at its next look", async () => {
  const path = files.path();
  const [one, other] = [opening(path), opening(path)];
  const [near, far] = [await watching(one, "a", "b"), await watching(other, "a", "b")];
  await one.wake("a");
  expect([near.heard, far.heard]).toStrictEqual([["a"], []]);
  vi.advanceTimersByTime(EVERY_MS - 1);
  expect(far.heard).toStrictEqual([]);
  vi.advanceTimersByTime(1);
  expect(far.heard).toStrictEqual(["a"]);
  vi.advanceTimersByTime(10 * EVERY_MS);
  expect(far.heard).toStrictEqual(["a"]);
});

test("[HOST-14] a look finds every lock that was woken since the one before, each once", async () => {
  const path = files.path();
  const [one, other] = [opening(path), opening(path)];
  const { heard } = await watching(other, "a", "b", "c");
  await one.wake("b");
  await one.wake("a");
  await one.wake("b");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard.toSorted()).toStrictEqual(["a", "b"]);
  await one.wake("c");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard.toSorted()).toStrictEqual(["a", "b", "c"]);
});

test("[HOST-14] a process hears its own wake once, and again only with one of another process before it", async () => {
  const path = files.path();
  const [one, other] = [opening(path), opening(path)];
  const { heard } = await watching(one, "a", "b");
  await one.wake("a");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard).toStrictEqual(["a"]);
  await other.wake("b");
  await one.wake("a");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard.toSorted()).toStrictEqual(["a", "a", "a", "b"]);
});

test("[HOST-14] a process hears no wake from before it opened the file, and none once it does not watch", async () => {
  const path = files.path();
  const one = opening(path);
  await one.wake("a");
  const other = opening(path);
  const { heard, unwatch } = await watching(other, "a");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard).toStrictEqual([]);
  unwatch();
  await one.wake("a");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard).toStrictEqual([]);
});

test("[HOST-14] a look that fails loses no wake: the next one finds it", async () => {
  const path = files.path();
  const [one, other] = [opening(path), opening(path)];
  const { heard } = await watching(other, "a");
  await one.wake("a");
  const db = new DatabaseSync(path);
  db.exec("ALTER TABLE wakes RENAME TO away");
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard).toStrictEqual([]);
  db.exec("ALTER TABLE away RENAME TO wakes");
  db.close();
  vi.advanceTimersByTime(EVERY_MS);
  expect(heard).toStrictEqual(["a"]);
});

test("[HOST-14] the file keeps the last 10 000 wakes", async () => {
  const path = files.path();
  const wake = opening(path);
  const db = new DatabaseSync(path);
  db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<9999) INSERT INTO wakes(lock) SELECT 'a' FROM n");
  db.close();
  await wake.wake("b");
  expect(keptIn(path)).toStrictEqual({ count: 10_000, last: 10_000 });
  await wake.wake("b");
  expect(keptIn(path)).toStrictEqual({ count: 10_000, last: 10_001 });
});

test("[HOST-14] a storage that is closed looks no more", () => {
  const storage = openAlone({ path: files.path() });
  storage.across(createMemoryWake(), { everyMs: EVERY_MS });
  expect(vi.getTimerCount()).toBe(1);
  storage.close();
  expect(vi.getTimerCount()).toBe(0);
});
