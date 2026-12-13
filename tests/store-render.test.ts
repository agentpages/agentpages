import { type Answer, type LayoutFinding, type PartReport, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { PageProblem, Picture, RenderJob } from "@agentpages/server";
import { expect, test } from "vitest";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { ADVERTISED, call, callEach, COMMIT, committed, committing, failureOf, HOST_REQUEST, op, PAGE, PUBLISHED, publishing, put, resultOf, UNANSWERED, uuid, world, type World } from "./support/store.ts";
import { TYPED_PAGE } from "./support/typed-page.ts";

const urlOf = (answer: Answer): string => resultOf(TOOL_SCHEMAS.pages_publish.result, answer).url;

const rendering = (target: World, chosen: object = {}): Promise<Answer> => call(target, ["pages_render", { pageId: PAGE, ...chosen }]);

/** A Store that renders, with a page that has one commit. */
const withPage = async (answer: Parameters<typeof rendererOf>[0]): Promise<{ target: World; url: string; jobs: unknown[] }> => {
  const { renderer, jobs } = rendererOf(answer);
  const target = world({ ports: { renderer } });
  const url = urlOf(await call(target, PUBLISHED));
  await call(target, committed(2, [put("a")]));
  return { target, url, jobs };
};

test("[RENDER-3] a Store advertises the limits of its renderer, and lists pages_render exactly when it has one", () => {
  const { renderer } = rendererOf(PICTURE);
  const [able, unable] = [world({ ports: { renderer } }), world()];

  expect(able.driver.capability).toStrictEqual({ version: "0.1", ...ADVERTISED, render: { maxWidth: 1400, maxHeight: 900, settleTimeoutMs: 10_000 } });
  expect(able.tools).toContain("pages_render");
  expect([Object.keys(unable.driver.capability), unable.tools].flat()).not.toContain("render");
  expect(unable.tools).not.toContain("pages_render");
});

test("[RENDER-1] [RENDER-4] [RENDER-5] a render answers its result with the picture beside it, and the seq of the page scope", async () => {
  const diagnostics: PageProblem[] = [{ kind: "script-error", message: "Error: no" }];
  const { target, url, jobs } = await withPage({ ...PICTURE, settled: false, diagnostics, diagnosticsTruncated: true });
  const answer = await rendering(target, { viewport: { width: 400, height: 300 }, theme: "dark", y: 50 });

  expect(answer).toStrictEqual({
    kind: "result",
    result: {
      version: 1,
      seq: 1,
      settled: false,
      image: { mimeType: "image/png", width: 400, height: 300 },
      page: { width: 1280, height: 2400 },
      diagnostics,
      diagnosticsTruncated: true,
    },
    image: { mimeType: "image/png", data: "UE5H" },
  });
  expect(jobs).toStrictEqual([{ pageId: PAGE, url, version: 1, viewport: { width: 400, height: 300 }, theme: "dark", y: 50, parts: [] }]);
});

test("[RENDER-6] a render is of the top of the page in a light window of 1280 by 800, when the agent does not say", async () => {
  const { target, url, jobs } = await withPage(PICTURE);
  const answer = await rendering(target);

  expect(jobs).toStrictEqual([{ pageId: PAGE, url, version: 1, viewport: { width: 1280, height: 800 }, theme: "light", y: 0, parts: [] }]);
  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer).image).toStrictEqual({ mimeType: "image/png", width: 1280, height: 800 });
});

test("[RENDER-9] the 1280 by 800 of a render that names no viewport is within the limits or beyond them", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const target = world({ ports: { renderer: { ...renderer, limits: { ...renderer.limits, maxWidth: 1279 } } } });
  await call(target, PUBLISHED);

  expect(failureOf(await rendering(target))).toMatchObject({ error: "LimitExceeded", message: expect.stringContaining("1280 by 800 is larger than the largest there is, 1279 by 900") as unknown });
  expect(jobs).toStrictEqual([]);
});

test("[RENDER-17] a full queue, a page that stops the browser and a browser that fails are each an error of their own", async () => {
  const outcomes = [{ kind: "busy", retryAfterMs: 700 } as const, { kind: "overrun" } as const, new Error("The browser is gone.")];
  const failures = await Promise.all(outcomes.map(async (outcome) => failureOf(await rendering((await withPage(outcome)).target))));

  expect(failures).toMatchObject([
    { error: "RateLimited", retryable: true, retryAfterMs: 700, message: expect.stringContaining("Wait 700 ms, then repeat the same call.") as unknown },
    { error: "LimitExceeded", retryable: false, message: expect.stringContaining("no picture or file of it") as unknown },
    { error: "Unavailable", retryable: true, message: expect.stringContaining("the browser that makes pictures and files failed. Repeat") as unknown },
  ]);
});

test("[REL-24] a render has one log record, which says what became of it", async () => {
  const { target } = await withPage(new Error("The browser is gone."));
  const before = target.logs.length;
  await rendering(target);

  expect(target.logs.slice(before)).toMatchObject([{ method: "pages_render", pageId: PAGE, outcome: "error", error: "Unavailable", actor: { kind: "agent" } }]);
});

test("[SERVER-4] a render holds no lock of its page while the browser takes the picture", async () => {
  const { renderer } = rendererOf(PICTURE);
  const meanwhile: Answer[] = [];
  const target: World = world({
    ports: {
      renderer: {
        ...renderer,
        render: async (begin) => {
          const rendered = await renderer.render(begin);
          meanwhile.push(await call(target, committed(3, [put("b")])));
          return rendered;
        },
      },
    },
  });
  await call(target, PUBLISHED);
  const answer = await rendering(target);

  expect(meanwhile.map(({ kind }) => kind)).toStrictEqual(["result"]);
  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer).seq).toBe(0);
});

const SMALL: LayoutFinding = { kind: "small_text", elements: [{ id: "t1", box: { x: 1, y: 2, width: 30, height: 4 } }], size: 14, least: 24 };

const reportOf = (findings: LayoutFinding[], truncated = false): PartReport => ({ part: "s2", findings, truncated });

/** The answer to a render of the slide `s2` of a deck, whose view said this of it. */
const renderingPart = async (picture: Partial<Picture>): Promise<{ answer: Answer; jobs: RenderJob[] }> => {
  const { renderer, jobs } = rendererOf({ ...PICTURE, ...picture });
  const target = world({ ports: { renderer } });
  await callEach(target, TYPED_PAGE);
  return { answer: await rendering(target, { part: "s2" }), jobs };
};

test("[RENDER-5] [RENDER-25] [RENDER-28] a render of a part shows that part, says at which commit, and says what looks wrong on it after what went wrong in the page", async () => {
  const error: PageProblem = { kind: "script-error", message: "no" };
  const { answer, jobs } = await renderingPart({ diagnostics: [error], inspection: { seq: 7, parts: ["s1", "s2"], reports: [reportOf([SMALL])] } });

  expect(jobs).toMatchObject([{ parts: ["s2"] }]);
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

test("[RENDER-26] a part that the page does not have is not found, and the message names those there are", async () => {
  const [some, none] = [await renderingPart({ inspection: { seq: 7, parts: ["s1", "s3"], reports: [] } }), await renderingPart({ inspection: { seq: 7, parts: [], reports: [] } })];

  expect([some, none].map(({ answer }) => failureOf(answer))).toMatchObject([
    { error: "NotFound", message: "The page has no part s2. Its parts are s1, s3." },
    { error: "NotFound", message: "The page has no part s2, nor any other." },
  ]);
});

test("[RENDER-26] a part of a page that has no parts is refused, and no browser opens a page of html for it", async () => {
  const { target, jobs } = await withPage(PICTURE);
  const refusal = { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." };

  expect(failureOf(await rendering(target, { part: "s2" }))).toMatchObject(refusal);
  expect(jobs).toStrictEqual([]);
  expect(failureOf((await renderingPart({})).answer)).toMatchObject(refusal);
});

/** A Store that renders `PAGE`, and the answer to a render of which `meanwhile` happens while it waits for its turn. */
const waited = async (meanwhile: (target: World) => Promise<unknown>): Promise<Answer> => {
  const { renderer } = rendererOf(PICTURE);
  const target: World = world({
    ports: {
      renderer: {
        ...renderer,
        render: async (begin) => {
          await meanwhile(target);
          return renderer.render(begin);
        },
      },
    },
  });
  await call(target, PUBLISHED);
  return rendering(target);
};

test("[RENDER-5] a render that waited shows the version and the seq of when its turn came", async () => {
  const answer = await waited(async (target) => {
    await call(target, ["pages_publish", publishing({ page: 1, baseVersion: 1, op: 5 })]);
    await call(target, committed(6, [put("a")]));
  });

  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer)).toMatchObject({ version: 2, seq: 1 });
});

test("[RENDER-17] a render whose page was deleted while it waited is not found", async () => {
  const answer = await waited((target) => call(target, ["pages_delete", { opId: op(5), pageId: PAGE }]));

  expect(failureOf(answer)).toMatchObject({ error: "NotFound" });
});

test("[RENDER-5] a renderer whose turn comes for a page that was deleted is told so", async () => {
  const { target } = await withPage(PICTURE);
  const told: unknown[] = [];
  const { renderer } = rendererOf(PICTURE);
  const deleting: World = world({
    ports: {
      storage: target.storage,
      renderer: {
        ...renderer,
        render: async (begin) => {
          await call(target, ["pages_delete", { opId: op(5), pageId: PAGE }]);
          told.push(await begin().catch(String));
          return { kind: "overrun" };
        },
      },
    },
  });
  await rendering(deleting);

  expect(told).toStrictEqual(["Error: The page is gone."]);
});

test("[RENDER-17] a render whose storage fails or is corrupt when its turn comes is refused for that", async () => {
  const down = await waited((target) => {
    target.failAt("get");
    return Promise.resolve();
  });
  const corrupt = await waited((target) => target.storage.transact([], (tx) => {
    tx.put(`page/${PAGE}/meta`, {});
    return Promise.resolve();
  }));

  expect([failureOf(down)?.message, failureOf(corrupt)?.error]).toStrictEqual([UNANSWERED, "Internal"]);
});

test("[RENDER-17] a render whose storage fails asks no browser", async () => {
  const { target, jobs } = await withPage(PICTURE);
  target.failAt("get");

  expect(failureOf(await rendering(target))).toMatchObject({ error: "Unavailable" });
  expect(jobs).toStrictEqual([]);
});

/** What the browser that renders `PAGE` is answered, by the method or the operation it asks for. */
const askedByRender = (target: World, url: string) => {
  const envelope = { principal: { kind: "render", pageId: PAGE } as const, requestId: HOST_REQUEST };
  return {
    view: (method: string, params: unknown): Promise<Answer> => target.view({ method, params, url, ...envelope }),
    host: (operation: string, input: object = {}): Promise<Answer> => target.host({ operation, input: { url, ...input }, ...envelope }),
  };
};

test("[RENDER-20] a render reads a private page, as a viewer whom nobody knows", async () => {
  const { target, url } = await withPage(PICTURE);
  const { view, host } = askedByRender(target, url);
  const listed = await view("agentpages/state/list", { scope: "page", collection: "tasks" });
  const before = target.logs.length;

  expect(listed).toMatchObject({ kind: "result", result: { documents: [{ id: "a" }] } });
  expect(await view("agentpages/identity/get", {})).toStrictEqual({ kind: "result", result: { viewer: null } });
  expect(await host("pages_open")).toMatchObject({ kind: "result", result: { page: { pageId: PAGE, access: "private" } } });
  expect(await host("pages_heads")).toStrictEqual({ kind: "result", result: { version: 1, seq: 1, comments: 0 } });
  expect(target.logs.slice(before).map(({ actor }) => actor)).toStrictEqual([{ kind: "anonymous" }, { kind: "anonymous" }, { kind: "anonymous" }]);
});

test("[RENDER-20] a render changes nothing, also of a page anyone may write, and has no scope of its own", async () => {
  const { target } = await withPage(PICTURE);
  const url = urlOf(await call(target, ["pages_set_access", { opId: op(5), pageId: PAGE, access: "link-write" }]));
  const { view, host } = askedByRender(target, url);
  const commit = committing(6, [put("b")]);
  const file = { opId: op(7), id: "f", name: "f", mimeType: "f", blob: "" };
  const answers = [
    await view(COMMIT, commit),
    await view("agentpages/files/put", file),
    await view("agentpages/files/delete", { opId: op(8), id: "f" }),
    await host("comments_start", { opId: op(9), body: "Hi" }),
    await view(COMMIT, { ...commit, scope: "viewer" }),
    await view("agentpages/state/list", { scope: "viewer", collection: "tasks" }),
  ];

  expect(answers.map((answer) => failureOf(answer)?.error)).toStrictEqual(["Forbidden", "Forbidden", "Forbidden", "Forbidden", "Unauthenticated", "Unauthenticated"]);
});

test("[RENDER-20] a render of one page reads no other, whoever its owner is", async () => {
  const { target } = await withPage(PICTURE);
  const other = urlOf(await call(target, ["pages_publish", publishing({ page: 2, baseVersion: 0, op: 4 })]));

  expect(failureOf(await askedByRender(target, other).host("pages_open"))).toMatchObject({ error: "Forbidden" });
  expect(failureOf(await askedByRender(target, other.replace(uuid(2), uuid(3))).host("pages_open"))).toMatchObject({ error: "NotFound" });
});

test("[RENDER-21] a render is answered nothing that only a real host has", async () => {
  const { target, url } = await withPage(PICTURE);
  const methods = ["sampling/createMessage", "ui/message", "ui/update-model-context", "ui/download-file", "ui/open-link"];
  const answers = await Promise.all(methods.map((method) => askedByRender(target, url).view(method, {})));

  expect(answers).toStrictEqual(methods.map(() => ({ kind: "unknown-method", code: -32_601 })));
});

test("[RENDER-5] [RENDER-16] a Store without state renders too, at seq 0, and says that nothing went wrong", async () => {
  const { renderer } = rendererOf(PICTURE);
  const target = world({ ports: { renderer }, config: { capability: { limits: ADVERTISED.limits } } });
  await call(target, PUBLISHED);

  expect(resultOf(TOOL_SCHEMAS.pages_render.result, await rendering(target))).toMatchObject({ seq: 0, diagnostics: [], diagnosticsTruncated: false });
});
