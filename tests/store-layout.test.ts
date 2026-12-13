import { type Inspection, type PartReport, RENDER_DEFAULTS } from "@agentpages/protocol";
import { layoutOf, type LayoutReport, type Renderer } from "@agentpages/server";
import { beforeEach, expect, test, vi } from "vitest";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { PAGE } from "./support/store.ts";

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

const SHOWN = { pageId: PAGE, url: "https://pages.test/p/page", version: 4 };

const REPORT: PartReport = { part: "s1", findings: [{ kind: "empty", elements: [{ id: "t1", box: { x: 0, y: 0, width: 10, height: 10 } }] }], truncated: false };

const INSPECTION: Inspection = { parts: ["s1", "s2"], reports: [REPORT] };

const said = (why: string): LayoutReport => ({ kind: "unavailable", message: `The layout was not checked: ${why}` });

const BUSY = said("the browser is busy. Call pages_render with `part` to see it.");

const FAILED = said("the browser failed. Call pages_render with `part` to see it.");

test("[DECK-81] the layout of some slides is what the view says of them at the current version", async () => {
  const { renderer, jobs } = rendererOf({ ...PICTURE, inspection: INSPECTION });
  const report = await layoutOf(renderer, { page: SHOWN, parts: ["s1", "gone"] });

  expect(report).toStrictEqual({ kind: "reports", reports: [REPORT] });
  expect(jobs).toStrictEqual([{ ...RENDER_DEFAULTS, ...SHOWN, parts: ["s1", "gone"] }]);
  expect(vi.getTimerCount()).toBe(0);
});

test("[DECK-81] an edit that changes no slide asks no browser, and one that changes many asks for the first 100", async () => {
  const { renderer, jobs } = rendererOf({ ...PICTURE, inspection: INSPECTION });
  const none = await layoutOf(renderer, { page: SHOWN, parts: [] });
  await layoutOf(renderer, { page: SHOWN, parts: Array.from({ length: 101 }, (_, at) => `s${at}`) });

  expect(none).toStrictEqual({ kind: "reports", reports: [] });
  expect(jobs.map(({ parts }) => [parts.length, parts.at(-1)])).toStrictEqual([[100, "s99"]]);
});

test("[DECK-81] without a browser, or with one that is busy or broken, the report says that nobody looked", async () => {
  const outcomes = [{ kind: "busy", retryAfterMs: 700 } as const, { kind: "overrun" } as const, new Error("The browser is gone."), PICTURE];
  const renderers = [undefined, ...outcomes.map((outcome) => rendererOf(outcome).renderer)];

  expect(await Promise.all(renderers.map((renderer) => layoutOf(renderer, { page: SHOWN, parts: ["s1"] })))).toStrictEqual([said("this Store has no browser."), BUSY, FAILED, FAILED, FAILED]);
});

test("[DECK-81] nobody waits longer than 5 seconds, and a browser whose turn comes later is told so", async () => {
  const { renderer: fast, jobs } = rendererOf(PICTURE);
  const turn: { come: () => void } = { come: () => {} };
  const slow: Renderer = {
    ...fast,
    render: async (begin) => {
      await new Promise<void>((resolve) => { turn.come = resolve; });
      return fast.render(begin);
    },
  };
  const answers: LayoutReport[] = [];
  void layoutOf(slow, { page: SHOWN, parts: ["s1"] }).then((report) => answers.push(report));
  await vi.advanceTimersByTimeAsync(4999);
  const early = answers.length;
  await vi.advanceTimersByTimeAsync(1);
  turn.come();
  await vi.advanceTimersByTimeAsync(0);

  expect([early, answers, jobs]).toStrictEqual([0, [BUSY], []]);
});
