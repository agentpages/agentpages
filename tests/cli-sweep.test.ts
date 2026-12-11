import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { clientOf, newPlace, stopped } from "./support/cli.ts";
import { until } from "./support/sockets.ts";
import { HTML, op, PAGE } from "./support/store.ts";

const DAY_MS = 86_400_000;

/** Two days from now, when a request made now is past its retention. */
const fakeTime = (): void => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: Date.now() + 2 * DAY_MS });
};

/** How long it is until the next sweep starts, in milliseconds. */
const nextIn = async (): Promise<number> => {
  await until(() => vi.getTimerCount() > 0);
  const now = Date.now();
  await vi.advanceTimersToNextTimerAsync();
  return Date.now() - now;
};

test("[CMD-6] it sweeps at its start, at once again while that cleared something, and else every minute", async () => {
  const { start } = await newPlace();
  const first = await start();
  const agent = await clientOf(first);
  await agent.callTool({ name: "pages_publish", arguments: { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content: { kind: "html", html: HTML } } });
  await agent.close();
  await stopped(first);
  fakeTime();
  await start();
  const waits = [await nextIn(), await nextIn(), await nextIn()];

  expect(waits).toStrictEqual([0, 60_000, 60_000]);
});

test("[REL-27] a sweep that fails is logged with its cause, and the next one comes", async () => {
  const { start } = await newPlace();
  fakeTime();
  const { database, logged } = await start();
  await until(() => vi.getTimerCount() > 0);
  const file = new DatabaseSync(database);
  file.exec("DROP TABLE rows");
  file.close();
  await nextIn();
  const failed = Date.now();
  await nextIn();

  expect(logged()).toStrictEqual([failed, failed + 60_000].map((time) => ({ at: new Date(time).toISOString(), source: "sweep", cause: "Error" })));
});

test("[CMD-4] a signal during a sweep waits for it, and no other follows", async () => {
  const { start } = await newPlace();
  fakeTime();
  const { exit, logged } = await start((signal) => {
    signal("SIGINT");
  });

  await expect(exit).resolves.toBe(0);
  expect(logged()).toStrictEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});

test("[CMD-4] a signal between two sweeps calls the next one off", async () => {
  const { start } = await newPlace();
  fakeTime();
  const command = await start();
  await until(() => vi.getTimerCount() > 0);
  await stopped(command);

  expect(vi.getTimerCount()).toBe(0);
});
