import { runs } from "@agentpages/renderer";
import { beforeEach, expect, test, vi } from "vitest";
import { begun, current, fakeProcess, JOB, LIMITS, pass, renderingWith, succeed } from "./support/render-process.ts";
import { PICTURE } from "./support/renderer.ts";

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

const taken = { kind: "picture", picture: PICTURE };

test("a render is a process of its own, which is told what to do once its browser runs", async () => {
  const { rendering, child, rendered } = await begun();
  const before = [...child.got];
  await succeed(rendering);

  expect(rendering.renderer.limits).toStrictEqual(LIMITS);
  expect(before).toStrictEqual([]);
  expect(current(rendering).got).toStrictEqual([{ address: "https://pages.test/render/page/3", settleTimeoutMs: 10_000, viewport: JOB.viewport, theme: "dark", y: 40 }]);
  await expect(rendered).resolves.toMatchObject(taken);
  expect(vi.getTimerCount()).toBe(0);
});

test("a render is over once its process has ended, and not before", async () => {
  const { child, rendered } = await begun();
  const ended = vi.fn<() => void>();
  void rendered.then(ended);
  child.say({ kind: "opened" });
  child.say({ kind: "picture", picture: PICTURE });
  await pass();

  expect(ended).not.toHaveBeenCalled();
  child.end();
  await pass();
  expect(ended).toHaveBeenCalledTimes(1);
});

test("[RENDER-23] every render has a process that no other had", async () => {
  const rendering = renderingWith();
  const both = [rendering.renderer.render(JOB), rendering.renderer.render(JOB)];
  await pass();
  const alone = rendering.processes.length;
  await succeed(rendering);
  await succeed(rendering);

  await expect(Promise.all(both)).resolves.toMatchObject([taken, taken]);
  expect([alone, rendering.processes.length]).toStrictEqual([1, 2]);
});

test("[RENDER-17] one render runs and four wait, and the next one is told that it is too many", async () => {
  const rendering = renderingWith();
  const asked = Array.from({ length: 7 }, () => rendering.renderer.render(JOB));
  await expect(Promise.all(asked.slice(5))).resolves.toStrictEqual([{ kind: "busy", retryAfterMs: 10_000 }, { kind: "busy", retryAfterMs: 10_000 }]);
  await succeed(rendering);
  asked.push(rendering.renderer.render(JOB));
  await [1, 2, 3, 4, 5].reduce<Promise<unknown>>((earlier) => earlier.then(() => succeed(rendering)), Promise.resolve());

  await expect(Promise.all([...asked.slice(0, 5), ...asked.slice(7)])).resolves.toMatchObject(Array.from({ length: 6 }, () => taken));
  expect(rendering.processes).toHaveLength(6);
});

test.each(["exit", "error"] as const)("[RENDER-17] a process that never opened the page is a browser that failed: %s", async (how) => {
  const { rendering, child, rendered } = await begun();
  const others = rendering.renderer.render(JOB);
  child.say({ kind: "ready" });
  child.end(how);

  await expect(rendered).resolves.toBe("Error: The browser failed.");
  await succeed(rendering);

  await expect(others).resolves.toMatchObject(taken);
});

test("[RENDER-17] a process that ends by itself while the page is open was stopped by the page", async () => {
  const { child, rendered } = await begun();
  child.say({ kind: "opened" });
  child.end();

  expect([await rendered, vi.getTimerCount()]).toStrictEqual([{ kind: "overrun" }, 0]);
});

test("[RENDER-17] a page that keeps its browser busy for 5 seconds after it should have settled is ended", async () => {
  const { child, gotAfter, rendered } = await begun();
  await pass(14_999);
  child.say({ kind: "opened" });

  expect([await gotAfter(14_999), await gotAfter(1)]).toStrictEqual([[], ["SIGTERM"]]);
  await expect(rendered).resolves.toStrictEqual({ kind: "overrun" });
  expect(vi.getTimerCount()).toBe(0);
});

test("[RENDER-17] a browser that opens no page in 15 seconds is ended, and one that does not end is killed 5 seconds later", async () => {
  const { gotAfter, rendered } = await begun(["SIGKILL"]);
  const [inTime, asked, waited, last] = [await gotAfter(14_999), await gotAfter(1), await gotAfter(4999), await gotAfter(1)];

  await expect(rendered).resolves.toBe("Error: The browser failed.");
  expect([inTime, asked, waited, last]).toStrictEqual([[], ["SIGTERM"], ["SIGTERM"], ["SIGTERM", "SIGKILL"]]);
});

test("a picture that was taken is kept when its process does not end by itself", async () => {
  const { child, rendered } = await begun();
  child.say({ kind: "opened" });
  child.say({ kind: "picture", picture: PICTURE });
  await pass(15_000);

  expect(child.got).toStrictEqual(["SIGTERM"]);
  await expect(rendered).resolves.toMatchObject(taken);
});

test("a renderer that is closed ends its process, fails what waits, and starts no other", async () => {
  const { rendering, child, rendered } = await begun(["SIGKILL"]);
  const closed = vi.fn<() => void>();
  const waiting = rendering.renderer.render(JOB).catch(String);
  child.say({ kind: "opened" });
  void rendering.renderer.close().then(closed);
  await pass(4999);
  expect(closed).not.toHaveBeenCalled();
  await pass(1);

  await expect(Promise.all([rendered, waiting])).resolves.toStrictEqual([{ kind: "overrun" }, "Error: The renderer is closed."]);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(current(rendering).got).toStrictEqual(["SIGTERM", "SIGKILL"]);
  expect(rendering.processes).toHaveLength(1);
  await expect(rendering.renderer.render(JOB)).rejects.toThrow("The renderer is closed.");
});

test("a renderer that is closed when nothing runs is closed at once", async () => {
  const { rendering, child } = await begun();
  await succeed(rendering);
  await rendering.renderer.close();

  expect(child.got).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});

test("a browser runs when its process says so, and the process is then ended", async () => {
  const child = fakeProcess();
  const able = runs(child);
  child.say({ kind: "ready" });

  await expect(able).resolves.toBe(true);
  expect(child.got).toStrictEqual(["SIGTERM"]);
  expect(vi.getTimerCount()).toBe(0);
});

test.each(["exit", "error"] as const)("a browser whose process ends without a word does not run: %s", async (how) => {
  const child = fakeProcess();
  const able = runs(child);
  child.end(how);

  await expect(able).resolves.toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

test("a browser that says nothing for 15 seconds does not run", async () => {
  const child = fakeProcess();
  const able = runs(child);
  await pass(14_999);
  const before = [...child.got];
  await pass(1);

  await expect(able).resolves.toBe(false);
  expect([before, child.got]).toStrictEqual([[], ["SIGTERM"]]);
});
