import { expect, test } from "vitest";
import { call, failureOf, inTurn, op, PAGE, PUBLISHED, publishing, world } from "./support/store.ts";
import { LIVE_PAGE } from "./support/texts.ts";

test("[STORE-12] a cursor that the history of a document, the list of files or the list of types did not return is malformed", async () => {
  const target = world();
  const asked: [string, unknown][] = [
    ["state_history", { pageId: PAGE, scope: "page", collection: "texts", id: "a", cursor: "stray" }],
    ["files_list", { pageId: PAGE, cursor: "stray" }],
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

const idOf = (n: number): string => String(publishing({ page: n, baseVersion: 0, op: n }).pageId);

test("[ERR-3] [ERR-4] a page that is not there is told with the agent's pages, last changed first, or whether it was deleted", async () => {
  const target = world();
  const empty = failureOf(await call(target, ["pages_get", { pageId: PAGE }]));
  const pages = Array.from({ length: 21 }, (_, at) => at + 1);
  await inTurn(pages, (n) => {
    target.driver.advance(1000);
    return call(target, ["pages_publish", { ...publishing({ page: n, baseVersion: 0, op: n }), title: `Page ${String(n)}` }]);
  });
  const newest = idOf(21);
  const typo = newest.replace(/.$/u, "f");
  const close = failureOf(await call(target, ["pages_get", { pageId: typo }]));
  const other = failureOf(await call(target, ["pages_get", { pageId: "ffffffff-ffff-4fff-8fff-ffffffffffff" }]));
  await call(target, ["pages_delete", { opId: op(99), pageId: newest }]);
  const gone = failureOf(await call(target, ["pages_get", { pageId: newest }]));
  const shown = pages.slice(1).toReversed().map((n) => `${idOf(n)} version 1 "Page ${String(n)}"`).join("\n");

  expect(empty).toMatchObject({ error: "NotFound", message: `There is no page ${PAGE}. You have no pages: pages_publish makes one.` });
  expect(empty).not.toHaveProperty("current");
  expect(close).toMatchObject({ error: "NotFound", message: `There is no page ${typo}. Did you mean ${newest} or ${idOf(20)}?`, current: shown });
  expect(other).toMatchObject({ error: "NotFound", message: "There is no page ffffffff-ffff-4fff-8fff-ffffffffffff. current has your pages, last changed first.", current: shown });
  expect(gone).toMatchObject({ error: "NotFound", message: `The page ${newest} was deleted, with all it had. pages_list has the pages there are.` });
  expect(gone).not.toHaveProperty("current");
});
