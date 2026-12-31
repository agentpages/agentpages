import { type Answer, type LayoutFinding, type PartReport, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { PageProblem, Picture, RenderJob } from "@agentpages/server";
import { expect, test } from "vitest";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { call, callEach, failureOf, PAGE, PUBLISHED, resultOf, world, type World } from "./support/store.ts";
import { TYPED_PAGE } from "./support/typed-page.ts";

const rendering = (target: World, part: string): Promise<Answer> => call(target, ["pages_render", { pageId: PAGE, part }]);

const SMALL: LayoutFinding = { kind: "small_text", elements: [{ id: "t1", box: { x: 1, y: 2, width: 30, height: 4 } }], size: 14, least: 24 };

const reportOf = (findings: LayoutFinding[], truncated = false): PartReport => ({ part: "s2", findings, truncated });

/** The answer to a render of the slide `s2` of a deck, whose view said this of it. */
const renderingPart = async (picture: Partial<Picture>): Promise<{ answer: Answer; jobs: RenderJob[] }> => {
  const { renderer, jobs } = rendererOf({ ...PICTURE, ...picture });
  const target = world({ ports: { renderer } });
  await callEach(target, TYPED_PAGE);
  return { answer: await rendering(target, "s2"), jobs };
};

test("[RENDER-5] [RENDER-30] [RENDER-33] a render of a part shows that part, says at which commit, and says what looks wrong on it after what went wrong in the page", async () => {
  const error: PageProblem = { kind: "script-error", message: "no" };
  const { answer, jobs } = await renderingPart({ diagnostics: [error], inspection: { seq: 7, parts: ["s1", "s2"], reports: [reportOf([SMALL])] } });

  expect(jobs).toMatchObject([{ inspect: ["s2"] }]);
  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer)).toMatchObject({ seq: 7, diagnostics: [error, SMALL], diagnosticsTruncated: false });
});

test.each([
  { name: "20 findings", problems: 0, findings: 20, truncated: false, kept: 20, said: false },
  { name: "a problem and 20 findings", problems: 1, findings: 20, truncated: false, kept: 20, said: true },
  { name: "a report that has more", problems: 0, findings: 20, truncated: true, kept: 20, said: true },
])("[RENDER-16] of $name at most 20 are returned, and the result says whether there were more", async ({ problems, findings, truncated, kept, said }) => {
  const diagnostics: PageProblem[] = Array.from({ length: problems }, () => ({ kind: "script-error", message: "no" }));
  const { answer } = await renderingPart({ diagnostics, inspection: { seq: 7, parts: ["s2"], reports: [reportOf(Array.from({ length: findings }, () => SMALL), truncated)] } });
  const result = resultOf(TOOL_SCHEMAS.pages_render.result, answer);

  expect([result.diagnostics.length, result.diagnosticsTruncated]).toStrictEqual([kept, said]);
});

test("[RENDER-31] a part that the page does not have is not found, and the message names those there are", async () => {
  const [some, none] = [await renderingPart({ inspection: { seq: 7, parts: ["s1", "s3"], reports: [] } }), await renderingPart({ inspection: { seq: 7, parts: [], reports: [] } })];

  expect([some, none].map(({ answer }) => failureOf(answer))).toMatchObject([
    { error: "NotFound", message: "The page has no part s2. Its parts are s1, s3." },
    { error: "NotFound", message: "The page has no part s2, nor any other." },
  ]);
});

test("[RENDER-31] a part of a page that has no parts is refused, and no browser opens a page of html for it", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const target = world({ ports: { renderer } });
  await call(target, PUBLISHED);
  const refusal = { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." };

  expect(failureOf(await rendering(target, "s2"))).toMatchObject(refusal);
  expect(jobs).toStrictEqual([]);
  expect(failureOf((await renderingPart({})).answer)).toMatchObject(refusal);
});

test("[RENDER-30] sending both part and block is refused before page lookup and viewport limits", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const target = world({ ports: { renderer } });
  const both = { pageId: PAGE, part: "s2", block: { id: "b1" } };
  const refusal = { error: "InvalidParams", message: "`part` is a slide and `block` a block of a document: send one of them, not both." };

  expect(failureOf(await call(target, ["pages_render", both]))).toMatchObject(refusal);
  await callEach(target, TYPED_PAGE);
  expect(failureOf(await call(target, ["pages_render", { ...both, viewport: { width: 99999, height: 99999 } }]))).toMatchObject(refusal);
  expect(jobs).toStrictEqual([]);
});
