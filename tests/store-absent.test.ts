import { expect, test } from "vitest";
import { call, failureOf, inTurn, PAGE, PUBLISHED, world } from "./support/store.ts";
import { LIVE_PAGE } from "./support/texts.ts";

test("[STORE-12] a cursor that the history of a document or the list of types did not return is malformed", async () => {
  const target = world();
  const asked: [string, unknown][] = [
    ["state_history", { pageId: PAGE, scope: "page", collection: "texts", id: "a", cursor: "stray" }],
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
