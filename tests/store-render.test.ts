import { type Answer, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { PageProblem, Renderer, RenderJob } from "@agentpages/server";
import { expect, test, vi } from "vitest";
import { gate, settle } from "./support/host.ts";
import { type HeldRenderer, heldRenderer, PICTURE, rendererOf } from "./support/renderer.ts";
import { ADVERTISED, call, COMMIT, committed, committing, failureOf, HOST_REQUEST, inTurn, op, PAGE, PUBLISHED, publishing, put, resultOf, UNANSWERED, uuid, world, type World } from "./support/store.ts";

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
  const { target, url, jobs } = await withPage({ ...PICTURE, size: { width: 400, height: 300 }, settled: false, diagnostics, diagnosticsTruncated: true });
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
  expect(jobs).toStrictEqual([{ pageId: PAGE, url, version: 1, viewport: { width: 400, height: 300 }, theme: "dark", y: 50 }]);
});

test("[RENDER-6] a render is of the top of the page in a light window of 1280 by 800, when the agent does not say", async () => {
  const { target, url, jobs } = await withPage(PICTURE);
  const answer = await rendering(target);

  expect(jobs).toStrictEqual([{ pageId: PAGE, url, version: 1, viewport: { width: 1280, height: 800 }, theme: "light", y: 0 }]);
  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer).image).toStrictEqual({ mimeType: "image/png", width: 1280, height: 800 });
});

test("[RENDER-9] the 1280 by 800 of a render that names no viewport is within the limits or beyond them", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const target = world({ ports: { renderer: { ...renderer, limits: { ...renderer.limits, maxWidth: 1279 } } } });
  await call(target, PUBLISHED);

  expect(failureOf(await rendering(target))).toMatchObject({ error: "LimitExceeded", message: expect.stringContaining("viewport: 1280 by 800 is too large. A window is at most 1279 by 900.") as unknown });
  expect(jobs).toStrictEqual([]);
});

test("[RENDER-28] [RENDER-29] a render of a part of a block asks the browser for it, and says how large its picture is", async () => {
  const block = { id: "chart1", crop: { x: 0.5, y: 0, width: 0.5, height: 1 } };
  const { target, jobs } = await withPage({ ...PICTURE, size: { width: 900, height: 800 } });
  const answer = await rendering(target, { block });

  expect(jobs).toMatchObject([{ block }]);
  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer).image).toStrictEqual({ mimeType: "image/png", width: 900, height: 800 });
});

test("[RENDER-27] a render of a block that the page does not show says which, and where the ids are", async () => {
  const { target } = await withPage({ kind: "no-block" });

  expect(failureOf(await rendering(target, { block: { id: "gone1" } }))).toMatchObject({ error: "NotFound", message: expect.stringMatching(/no block `gone1`.*`block\.id`.*`doc_read`/u) as unknown });
});

test("[RENDER-28] a crop that is no share of the block is refused by its name", async () => {
  const { target, jobs } = await withPage(PICTURE);
  const answer = await rendering(target, { block: { id: "chart1", crop: { x: 0, y: 0, width: 300, height: 1 } } });

  expect(failureOf(answer)).toMatchObject({ error: "InvalidParams", message: expect.stringContaining("block.crop.width") as unknown });
  expect(jobs).toStrictEqual([]);
});

test("[RENDER-17] a page that stops the browser and a browser that fails are each an error of their own", async () => {
  const outcomes = [{ kind: "overrun" } as const, new Error("The browser is gone.")];
  const failures = await Promise.all(outcomes.map(async (outcome) => failureOf(await rendering((await withPage(outcome)).target))));

  expect(failures).toMatchObject([
    { error: "LimitExceeded", retryable: false, message: expect.stringContaining("there is no picture of it") as unknown },
    { error: "Unavailable", retryable: true, message: expect.stringContaining("the browser that takes the picture failed. Repeat") as unknown },
  ]);
});

test("[REL-24] a render has one log record, which says what became of it", async () => {
  const { target } = await withPage(new Error("The browser is gone."));
  const before = target.logs.length;
  await rendering(target);

  expect(target.logs.slice(before)).toMatchObject([{ method: "pages_render", pageId: PAGE, outcome: "error", error: "Unavailable", actor: { kind: "agent" } }]);
});

/** A Store whose renders take until a test ends them, with `PAGE`. */
const withHeld = async (): Promise<HeldRenderer & { target: World }> => {
  const held = heldRenderer();
  const target = world({ ports: { renderer: held.renderer } });
  await call(target, PUBLISHED);
  return { ...held, target };
};

test("[SERVER-4] a render holds no lock of its page while the browser takes the picture", async () => {
  const { target, finish, jobs } = await withHeld();
  const answer = rendering(target);
  await settle();
  const meanwhile = await call(target, committed(3, [put("b")]));

  expect([jobs.length, meanwhile.kind]).toStrictEqual([1, "result"]);
  await finish();
  expect(resultOf(TOOL_SCHEMAS.pages_render.result, await answer).seq).toBe(0);
});

test("[RENDER-17] [RENDER-26] one render runs and four wait, and the next ones are told that they are too many", async () => {
  const { target, finish, jobs } = await withHeld();
  const asked = Array.from({ length: 7 }, () => rendering(target));
  const refusals = await Promise.all(asked.slice(5));
  await settle();
  const alone = jobs.length;
  await finish();
  asked.push(rendering(target));
  await inTurn([1, 2, 3, 4, 5], finish);

  expect(refusals.map(failureOf)).toMatchObject([5, 6].map(() => ({ error: "RateLimited", retryable: true, retryAfterMs: 3000, message: "Too many pictures and files are being made now. Wait 3000 ms, then repeat the same call." })));
  expect(alone).toBe(1);
  expect((await Promise.all([...asked.slice(0, 5), ...asked.slice(7)])).map(({ kind }) => kind)).toStrictEqual(Array.from({ length: 6 }, () => "result"));
  expect(jobs).toHaveLength(6);
});

test("[RENDER-17] [RENDER-26] renders that wait have their turn after one whose browser fails", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const held = gate<void>();
  const render = vi.fn<Renderer["render"]>((job) => renderer.render(job)).mockImplementationOnce(async () => {
    await held.promise;
    throw new Error("The browser is gone.");
  });
  const target = world({ ports: { renderer: { ...renderer, render } } });
  await call(target, PUBLISHED);
  const asked = [rendering(target), rendering(target), rendering(target)];
  await settle();
  const begun = render.mock.calls.length;
  held.open();
  const [failed, ...others] = await Promise.all(asked);

  expect(begun).toBe(1);
  expect(failed).toMatchObject({ kind: "failure", failure: { error: "Unavailable" } });
  expect(others.map(({ kind }) => kind)).toStrictEqual(["result", "result"]);
  expect(jobs).toHaveLength(2);
});

interface Waited {
  answer: Answer;
  jobs: RenderJob[];
}

/** The answer to a render of which `meanwhile` happens while it waits for the one before it, and everything that was rendered. */
const waited = async (meanwhile: (target: World) => Promise<unknown>): Promise<Waited> => {
  const { target, finish, jobs } = await withHeld();
  const [, waiting] = [rendering(target), rendering(target)];
  await settle();
  await meanwhile(target);
  await inTurn([1, 2], finish);
  return { answer: await waiting, jobs };
};

test("[RENDER-5] [RENDER-26] a render that waited shows the version and the seq of when its turn came", async () => {
  const { answer, jobs } = await waited(async (target) => {
    await call(target, ["pages_publish", publishing({ page: 1, baseVersion: 1, op: 5 })]);
    await call(target, committed(6, [put("a")]));
  });

  expect(resultOf(TOOL_SCHEMAS.pages_render.result, answer)).toMatchObject({ version: 2, seq: 1 });
  expect(jobs.map(({ version }) => version)).toStrictEqual([1, 2]);
});

test("[RENDER-17] [RENDER-26] a render whose page was deleted while it waited is not found, and the next one has its turn", async () => {
  const { target, finish, jobs } = await withHeld();
  await call(target, ["pages_publish", publishing({ page: 2, baseVersion: 0, op: 4 })]);
  const [, gone, next] = [rendering(target), rendering(target), rendering(target, { pageId: uuid(2) })];
  await settle();
  await call(target, ["pages_delete", { opId: op(5), pageId: PAGE }]);
  await inTurn([1, 2], finish);

  expect(failureOf(await gone)).toMatchObject({ error: "NotFound" });
  expect((await next).kind).toBe("result");
  expect(jobs.map(({ pageId }) => pageId)).toStrictEqual([PAGE, uuid(2)]);
});

test("[RENDER-17] a render whose storage fails or is corrupt when its turn comes is refused for that", async () => {
  const { answer: down } = await waited((target) => {
    target.failAt("get");
    return Promise.resolve();
  });
  const { answer: corrupt } = await waited((target) => target.storage.transact([], (tx) => {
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
