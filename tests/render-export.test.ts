import type { Inspection, ViewExportParams } from "@agentpages/protocol";
import { beforeEach, expect, test, vi } from "vitest";
import { pass, saying, taking } from "./support/render-page.ts";

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

const INSPECTION: Inspection = { seq: 3, parts: ["s1", "s2"], reports: [{ part: "s1", findings: [], truncated: false }] };
const MADE = { blob: "UEsD", losses: ["Element opacity: slide 1 (s1)."] };

const runExport = async ({ inspection, asked, make }: { inspection?: Inspection; asked: ViewExportParams; make?: () => Promise<typeof MADE | undefined> }) => {
  const result = taking({ inspect: saying(inspection), ...(make !== undefined && { export: make }) }, { export: asked });
  await pass(0);
  return { calls: result.calls, outcome: await result.picture };
};

test("[VIEW-6] [DECK-108] the file that a view makes is the picture, with what it lacks, and the window is not taken", async () => {
  const { calls, outcome } = await runExport({ inspection: INSPECTION, asked: { format: "pptx", part: "s1" }, make: () => Promise.resolve(MADE) });

  expect(calls).toStrictEqual(["loaded", "inspect s1", "export pptx s1", "measure"]);
  expect(outcome).toMatchObject({ kind: "picture", picture: { data: "UEsD", settled: true, losses: MADE.losses } });
});

test("[VIEW-6] a view that makes no file leaves the picture without losses or a screenshot", async () => {
  const { calls, outcome } = await runExport({ asked: { format: "pptx" } });

  expect(calls).toStrictEqual(["loaded", "inspect ", "export pptx undefined", "measure"]);
  expect(outcome).toMatchObject({ kind: "picture", picture: { data: "", settled: true } });
  expect(outcome).not.toHaveProperty("picture.losses");
});

test.each([
  { name: "a missing part", inspection: { ...INSPECTION, reports: [] }, asked: { format: "pptx", part: "s9" }, called: ["inspect s9"], expected: { data: "", inspection: { ...INSPECTION, reports: [] } }, absent: "picture.losses" },
  { name: "an empty page", inspection: { seq: 3, parts: [], reports: [] }, asked: { format: "pptx" }, called: ["inspect "], expected: { data: "", inspection: { seq: 3, parts: [], reports: [] } }, absent: "picture.losses" },
  { name: "all parts of a non-empty page", inspection: { ...INSPECTION, reports: [] }, asked: { format: "pptx" }, called: ["inspect ", "export pptx undefined"], expected: { data: "UEsD", losses: MADE.losses }, absent: "picture.inspection" },
  { name: "a present part", inspection: INSPECTION, asked: { format: "pptx", part: "s1" }, called: ["inspect s1", "export pptx s1"], expected: { data: "UEsD", losses: MADE.losses }, absent: "picture.inspection" },
])("[DECK-97] [VIEW-6] [DECK-108] exporting $name inspects first and handles the outcome", async ({ inspection, asked, called, expected, absent }) => {
  const { calls, outcome } = await runExport({ inspection, asked, make: () => Promise.resolve(MADE) });

  expect(calls).toStrictEqual(["loaded", ...called, "measure"]);
  expect(outcome).toMatchObject({ kind: "picture", picture: { settled: true, ...expected } });
  expect(outcome).not.toHaveProperty(absent);
});

test("[VIEW-6] there is no file when the view does not export in time", async () => {
  const pending = taking({ export: () => new Promise<undefined>(() => {}) }, { export: { format: "pptx" } });
  await pass(10_000);
  const outcome = await pending.picture;

  expect([outcome, pending.calls]).toStrictEqual([undefined, ["loaded", "inspect ", "export pptx undefined"]]);
});
