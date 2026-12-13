import { footprintIn, treeMemory, treePids, whyNot } from "@agentpages/renderer";
import { beforeEach, expect, test, vi } from "vitest";
import { begin, begun, current, fakeProcess, JOB, LIMITS, pass, renderingWith, succeed } from "./support/render-process.ts";
import { PICTURE } from "./support/renderer.ts";

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

const taken = { kind: "picture", picture: PICTURE };

test("[RENDERER-1] a render is a process of its own, which is told what to do once its browser runs", async () => {
  const { rendering, child, rendered } = await begun();
  const before = [...child.got];
  await succeed(rendering);

  expect(rendering.renderer.limits).toStrictEqual(LIMITS);
  expect(before).toStrictEqual([]);
  expect(current(rendering).got).toStrictEqual([{ address: "https://pages.test/render/page/3", settleTimeoutMs: 10_000, viewport: JOB.viewport, theme: "dark", y: 40 }]);
  await expect(rendered).resolves.toMatchObject(taken);
  expect(vi.getTimerCount()).toBe(0);
});

test("[RENDERER-1] a render is over once its process has ended, and not before", async () => {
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
  const both = [rendering.renderer.render(begin), rendering.renderer.render(begin)];
  await pass();
  const alone = rendering.processes.length;
  await succeed(rendering);
  await succeed(rendering);

  await expect(Promise.all(both)).resolves.toMatchObject([taken, taken]);
  expect([alone, rendering.processes.length]).toStrictEqual([1, 2]);
});

test("[RENDER-17] one render runs and four wait, and the next one is told that it is too many", async () => {
  const rendering = renderingWith();
  const asked = Array.from({ length: 7 }, () => rendering.renderer.render(begin));
  await expect(Promise.all(asked.slice(5))).resolves.toStrictEqual([{ kind: "busy", retryAfterMs: 10_000 }, { kind: "busy", retryAfterMs: 10_000 }]);
  await succeed(rendering);
  asked.push(rendering.renderer.render(begin));
  await [1, 2, 3, 4, 5].reduce<Promise<unknown>>((earlier) => earlier.then(() => succeed(rendering)), Promise.resolve());

  await expect(Promise.all([...asked.slice(0, 5), ...asked.slice(7)])).resolves.toMatchObject(Array.from({ length: 6 }, () => taken));
  expect(rendering.processes).toHaveLength(6);
});

test.each(["exit", "error"] as const)("[RENDER-17] a process that never opened the page is a browser that failed: %s", async (how) => {
  const { rendering, child, rendered } = await begun();
  const others = rendering.renderer.render(begin);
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

test("[RENDERER-1] a picture that was taken is kept when its process does not end by itself", async () => {
  const { child, rendered } = await begun();
  child.say({ kind: "opened" });
  child.say({ kind: "picture", picture: PICTURE });
  await pass(15_000);

  expect(child.got).toStrictEqual(["SIGTERM"]);
  await expect(rendered).resolves.toMatchObject(taken);
});

test("[RENDERER-2] a renderer that is closed ends its process, fails what waits, and starts no other", async () => {
  const { rendering, child, rendered } = await begun(["SIGKILL"]);
  const closed = vi.fn<() => void>();
  const waiting = rendering.renderer.render(begin).catch(String);
  child.say({ kind: "opened" });
  void rendering.renderer.close().then(closed);
  await pass(4999);
  expect(closed).not.toHaveBeenCalled();
  await pass(1);

  await expect(Promise.all([rendered, waiting])).resolves.toStrictEqual([{ kind: "overrun" }, "Error: The renderer is closed."]);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(current(rendering).got).toStrictEqual(["SIGTERM", "SIGKILL"]);
  expect(rendering.processes).toHaveLength(1);
  await expect(rendering.renderer.render(begin)).rejects.toThrow("The renderer is closed.");
});

test("[RENDERER-2] a renderer that is closed when nothing runs is closed at once", async () => {
  const { rendering, child } = await begun();
  await succeed(rendering);
  await rendering.renderer.close();

  expect(child.got).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});

test("[RENDERER-3] a browser runs when its process says so, and the process is then ended", async () => {
  const child = fakeProcess();
  const problem = whyNot(child);
  child.say({ kind: "ready" });

  await expect(problem).resolves.toBeUndefined();
  expect(child.got).toStrictEqual(["SIGTERM"]);
  expect(vi.getTimerCount()).toBe(0);
});

test.each(["exit", "error"] as const)("[RENDERER-3] a browser whose process ends without being ready does not run, for the reason it wrote: %s", async (how) => {
  const child = fakeProcess([], "No such file");
  const problem = whyNot(child);
  child.end(how);

  await expect(problem).resolves.toBe("No such file");
  expect(vi.getTimerCount()).toBe(0);
});

test("[RENDERER-3] a browser that says nothing for 15 seconds does not run", async () => {
  const child = fakeProcess();
  const problem = whyNot(child);
  await pass(14_999);
  const before = [...child.got];
  await pass(1);

  await expect(problem).resolves.toBe("");
  expect([before, child.got]).toStrictEqual([[], ["SIGTERM"]]);
});

const GIGABYTES_2 = 2 * 1024 ** 3;

test("[RENDER-17] a page whose browser has more than 2 GB of memory is killed, at the next look a quarter of a second later", async () => {
  const { child, gotAfter, rendered } = await begun();
  child.say({ kind: "opened" });
  child.uses(GIGABYTES_2);
  const within = await gotAfter(1000);
  child.uses(GIGABYTES_2 + 1);

  expect([within, await gotAfter(249), await gotAfter(1), await rendered]).toStrictEqual([[], [], ["SIGKILL"], { kind: "overrun" }]);
  expect(vi.getTimerCount()).toBe(0);
});

test("[RENDER-17] a page whose browser's memory cannot be measured is killed", async () => {
  const { child, gotAfter, rendered } = await begun();
  child.say({ kind: "opened" });
  child.uses(new Error("ps failed"));

  expect([await gotAfter(250), await rendered]).toStrictEqual([["SIGKILL"], { kind: "overrun" }]);
});

test("[RENDER-17] a process that ended is not killed for the memory it had", async () => {
  const { child, rendered } = await begun();
  child.memory = () => new Promise((resolve) => { setTimeout(resolve, 500, Infinity); });
  await pass(250);
  child.end();
  await pass(1000);

  expect([await rendered, child.got, vi.getTimerCount()]).toStrictEqual(["Error: The browser failed.", [], 0]);
});

test("[RENDER-17] the memory of a process is that of it and of every process under it", () => {
  const table = "    1     0   9999\n  100     1     10\n  101   100     20\n 1020   101     30\n  103     1   5000\n  104  1000   7000\n";

  expect([100, 101, 1020, 7].map((pid) => treeMemory(table, pid))).toStrictEqual([60 * 1024, 50 * 1024, 30 * 1024, 0]);
  expect([100, 101, 1020, 7].map((pid) => treePids(table, pid))).toStrictEqual([[100, 101, 1020], [101, 1020], [1020], []]);
});

/** What `footprint` says of a process that has this much memory. */
const footprintOf = (bytes: number): string =>
  `chrome-headless-shell [7]: 64-bit    Footprint: ${bytes + 1} B (16384 bytes per page)\nAuxiliary data:\n    phys_footprint: ${bytes} B\n    phys_footprint_peak: 99999 B\n`;

test("[RENDER-17] a footprint is that of every process of the report, each one once", () => {
  expect([footprintIn(footprintOf(1500)), footprintIn(`${footprintOf(1500)}${footprintOf(20)}Summary Footprint: 1522 B\n`)]).toStrictEqual([1500, 1520]);
});

test("[RENDER-5] a render learns what to render when its turn comes", async () => {
  const { rendering, rendered } = await begun();
  const second = vi.fn<typeof begin>(begin);
  const waiting = rendering.renderer.render(second);
  await pass(1000);
  expect(second).not.toHaveBeenCalled();
  await succeed(rendering);
  await rendered;
  expect(second).toHaveBeenCalledTimes(1);
  await succeed(rendering);

  await expect(waiting).resolves.toMatchObject(taken);
});

test("[RENDER-5] a render of a page that is gone when its turn comes starts no process, and the next one does", async () => {
  const rendering = renderingWith();
  const gone = rendering.renderer.render(() => Promise.reject(new Error("The page is gone."))).catch(String);
  const next = rendering.renderer.render(begin);
  await pass();
  await succeed(rendering);

  await expect(Promise.all([gone, next])).resolves.toMatchObject(["Error: The page is gone.", taken]);
  expect(rendering.processes).toHaveLength(1);
});
