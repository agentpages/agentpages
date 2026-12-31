import { footprintIn, treeMemory, treePids, whyNot } from "@agentpages/renderer";
import { beforeEach, expect, test, vi } from "vitest";
import { begun, current, fakeProcess, JOB, LIMITS, pass, succeed } from "./support/render-process.ts";
import { TAKEN } from "./support/renderer.ts";

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});


test("[RENDERER-1] a render is a process of its own, which is told what to do once its browser runs", async () => {
  const { rendering, child, rendered } = await begun();
  const before = [...child.got];
  await succeed(rendering);

  expect(rendering.renderer.limits).toStrictEqual(LIMITS);
  expect(before).toStrictEqual([]);
  expect(current(rendering).got).toStrictEqual([{ address: "https://pages.test/render/page/3", settleTimeoutMs: 10_000, viewport: JOB.viewport, theme: "dark", y: 40 }]);
  await expect(rendered).resolves.toMatchObject(TAKEN);
  expect(vi.getTimerCount()).toBe(0);
});

test("[RENDER-27] a process that finds no such block says so", async () => {
  const { child, rendered } = await begun();
  child.say({ kind: "opened" });
  child.say({ kind: "no-block" });
  child.end();

  await expect(rendered).resolves.toStrictEqual({ kind: "no-block" });
});

test("[RENDERER-1] a render is over once its process has ended, and not before", async () => {
  const { child, rendered } = await begun();
  const ended = vi.fn<() => void>();
  void rendered.then(ended);
  child.say({ kind: "opened" });
  child.say(TAKEN);
  await pass();

  expect(ended).not.toHaveBeenCalled();
  child.end();
  await pass();
  expect(ended).toHaveBeenCalledTimes(1);
});

test("[RENDER-23] every render has a process that no other had", async () => {
  const { rendering, rendered } = await begun();
  await succeed(rendering);
  const next = rendering.renderer.render(JOB);
  const started = rendering.processes.length;
  await succeed(rendering);

  await expect(Promise.all([rendered, next])).resolves.toMatchObject([TAKEN, TAKEN]);
  expect([started, new Set(rendering.processes).size]).toStrictEqual([2, 2]);
});

test.each(["exit", "error"] as const)("[RENDER-17] a process that never opened the page is a browser that failed: %s", async (how) => {
  const { rendering, child, rendered } = await begun();
  child.say({ kind: "ready" });
  child.end(how);

  await expect(rendered).resolves.toBe("Error: The browser failed.");
  const next = rendering.renderer.render(JOB);
  await succeed(rendering);

  await expect(next).resolves.toMatchObject(TAKEN);
});

test("[RENDER-17] a process that ends by itself while the page is open was stopped by the page", async () => {
  const { child, rendered } = await begun();
  child.say({ kind: "opened" });
  child.end();

  expect([await rendered, vi.getTimerCount()]).toStrictEqual([{ kind: "overrun" }, 0]);
});

test.each([
  { label: "a page", seconds: 5, wait: 14_999, before: 14_999, job: JOB },
  { label: "a file", seconds: 15, wait: 0, before: 24_999, job: { ...JOB, print: "page" as const } },
])("[RENDER-17] $label that keeps its browser busy for $seconds seconds after it should have settled is ended", async ({ wait, before, job }) => {
  const { child, gotAfter, rendered } = await begun(undefined, job);
  await pass(wait);
  child.say({ kind: "opened" });

  expect([await gotAfter(before), await gotAfter(1)]).toStrictEqual([[], ["SIGTERM"]]);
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
  child.say(TAKEN);
  await pass(15_000);

  expect(child.got).toStrictEqual(["SIGTERM"]);
  await expect(rendered).resolves.toMatchObject(TAKEN);
});

test("[RENDERER-2] a renderer that is closed ends its process, fails every later render, and starts no other", async () => {
  const { rendering, child, rendered } = await begun(["SIGKILL"]);
  const closed = vi.fn<() => void>();
  child.say({ kind: "opened" });
  void rendering.renderer.close().then(closed);
  await pass(4999);
  expect(closed).not.toHaveBeenCalled();
  await pass(1);

  await expect(rendered).resolves.toStrictEqual({ kind: "overrun" });
  expect(closed).toHaveBeenCalledTimes(1);
  expect(current(rendering).got).toStrictEqual(["SIGTERM", "SIGKILL"]);
  await expect(rendering.renderer.render(JOB)).rejects.toThrow("The renderer is closed.");
  expect(rendering.processes).toHaveLength(1);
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
