import { LETTERS } from "@agentpages/conformance";
import { METHOD_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { ask, call, COMMIT, failureOf, HTML, inTurn, op, PAGE, PUBLISHED, publishing, resultOf, share, sharedPage, uuid, world } from "./support/store.ts";
import { LIVE_PAGE, merge } from "./support/texts.ts";

test("[STORE-12] a cursor that the history of a document, the list of files, the list of comments or the list of types did not return is malformed", async () => {
  const target = world();
  const asked: [string, unknown][] = [
    ["state_history", { pageId: PAGE, scope: "page", collection: "texts", id: "a", cursor: "stray" }],
    ["files_list", { pageId: PAGE, cursor: "stray" }],
    ["comments_list", { pageId: PAGE, cursor: "stray" }],
    ["types_list", { cursor: "stray" }],
  ];
  await inTurn(LIVE_PAGE, (request) => call(target, request));
  const failures = await Promise.all(asked.map(async (request) => failureOf(await call(target, request))));

  expect(failures).toMatchObject(asked.map(() => ({ error: "InvalidParams", message: expect.stringContaining("returned no such cursor") as unknown })));
});

test("[STORE-13] a file that is not there is named, with the files the page has", async () => {
  const target = world();
  await call(target, PUBLISHED);
  await call(target, ["files_put", { opId: PAGE, pageId: PAGE, id: "plan", name: "Plan", mimeType: "text/plain", blob: "AQI=" }]);

  expect(failureOf(await call(target, ["files_get", { pageId: PAGE, id: "plam" }]))).toMatchObject({ error: "NotFound", message: "The page has no file plam. Did you mean plan?" });
});

test("[ERR-3] [ERR-4] a page that is not there is told with the agent's pages, last changed first, or whether it was deleted", async () => {
  const target = world();
  const empty = failureOf(await call(target, ["pages_get", { pageId: PAGE }]));
  const pages = Array.from({ length: 21 }, (_, at) => at + 1);
  await inTurn(pages, (n) => {
    target.driver.advance(1000);
    return call(target, ["pages_publish", { ...publishing({ page: n, baseVersion: 0, op: n }), title: `Page ${String(n)}` }]);
  });
  const newest = uuid(21);
  const typo = newest.replace(/.$/u, "f");
  const close = failureOf(await call(target, ["pages_get", { pageId: typo }]));
  const other = failureOf(await call(target, ["pages_get", { pageId: "ffffffff-ffff-4fff-8fff-ffffffffffff" }]));
  await call(target, ["pages_delete", { opId: op(99), pageId: newest }]);
  const gone = failureOf(await call(target, ["pages_get", { pageId: newest }]));
  const shown = pages.slice(1).toReversed().map((n) => `${uuid(n)} version 1 "Page ${String(n)}"`).join("\n");

  expect(empty).toMatchObject({ error: "NotFound", message: `There is no page ${PAGE}. You have no pages: pages_publish makes one.` });
  expect(empty).not.toHaveProperty("current");
  expect(close).toMatchObject({ error: "NotFound", message: `There is no page ${typo}. Did you mean ${newest} or ${uuid(20)}?`, current: shown });
  expect(other).toMatchObject({ error: "NotFound", message: "There is no page ffffffff-ffff-4fff-8fff-ffffffffffff. current has your pages, last changed first.", current: shown });
  expect(gone).toMatchObject({ error: "NotFound", message: `The page ${newest} was deleted, with all it had. pages_list has the pages there are.` });
  expect(gone).not.toHaveProperty("current");
});

test("[LIVE-7] a missing revision of a live document says whether it was ever written or which revision it is at", async () => {
  const target = world();
  await inTurn(LIVE_PAGE, (request) => call(target, request));
  await call(target, ["state_commit", { opId: op(20), pageId: PAGE, scope: "page", ops: [merge("a=o")] }]);
  const never = failureOf(await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: "texts", id: "never", revision: 1 }]));
  const later = failureOf(await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: "texts", id: "a", revision: 9 }]));

  expect([never, later]).toMatchObject([
    { error: "NotFound", message: "There is no revision 1 of texts/never. It was never written." },
    { error: "NotFound", message: "There is no revision 9 of texts/a. It is at revision 1. state_history has those kept of a live collection; leave revision out for the document as it is." },
  ]);
});

const NO_HISTORY = "state_get returns a document as it is now, and state_commits what changed.";

test("[LIVE-7] [STORE-13] reading history of a collection that is not live names the live ones, or says there are none, while a view gets not found", async () => {
  const { target, url } = await sharedPage();
  const plain = failureOf(await call(target, ["state_history", { pageId: PAGE, scope: "page", collection: "tasks", id: "a" }]));
  const viewer = await ask(target, { url, method: "agentpages/state/get", params: { scope: "page", collection: "tasks", id: "a", revision: 1 } });
  const two = { typeId: "two", title: "Two", description: "", guides: {}, exports: {}, content: { html: HTML }, collections: { a: { live: LETTERS }, b: { live: LETTERS }, tasks: { schema: {} } } };
  await call(target, ["types_publish", { ...two, opId: op(11), baseVersion: 0 }]);
  await call(target, ["pages_publish", { ...publishing({ page: 2, baseVersion: 0, op: 12 }), content: { kind: "type", typeId: "two" } }]);
  const notLive = failureOf(await call(target, ["state_history", { pageId: uuid(2), scope: "page", collection: "tasks", id: "a" }]));
  const missing = failureOf(await call(target, ["state_history", { pageId: uuid(2), scope: "page", collection: "nope", id: "a" }]));

  expect(plain).toMatchObject({ error: "InvalidParams", message: `collection: tasks is not live, and only a live collection keeps a history. This page has none. ${NO_HISTORY}` });
  expect(failureOf(viewer)).toMatchObject({ error: "NotFound" });
  expect(notLive).toMatchObject({ error: "InvalidParams", message: `collection: tasks is not live, and only a live collection keeps a history. Live here: a, b. ${NO_HISTORY}` });
  expect(missing).toMatchObject({ error: "InvalidParams", message: expect.stringContaining("has no collection nope") as unknown });
});

test("[STATE-12] a view deleting a missing live document writes no revision", async () => {
  const target = world();
  await inTurn(LIVE_PAGE, (request) => call(target, request));
  const url = await share(target);
  const { commit } = resultOf(METHOD_SCHEMAS[COMMIT].result, await ask(target, { url, method: COMMIT, params: { opId: op(31), scope: "page", ops: [{ op: "delete", collection: "texts", id: "missing" }] } }));
  const history = failureOf(await call(target, ["state_history", { pageId: PAGE, scope: "page", collection: "texts", id: "missing" }]));

  expect(commit).toMatchObject({ changes: [] });
  expect(history).toMatchObject({ error: "NotFound" });
});
