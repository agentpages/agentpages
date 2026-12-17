import { expect, test } from "vitest";
import { answerOf, post, published, started } from "./support/app.ts";

const wait = (ms: number): Promise<string> =>
  new Promise((resolve) => {
    setTimeout(() => {
      resolve("hung");
    }, ms);
  });

test("[HOST-17] closing an app releases held pages_heads requests immediately", async () => {
  const server = await started();
  const url = await published(server, { access: "link-read" });
  const pending = post(server.app, {
    path: "/host",
    body: { operation: "pages_heads", input: { url, after: { version: 1, seq: 0, comments: 0 }, waitMs: 5000 }, requestId: "hold-1" },
  });

  await wait(10);
  await server.app.close();
  const settled = await Promise.race([pending.then(answerOf), wait(300)]);

  expect(settled).toMatchObject({ kind: "result", result: { version: 1, seq: 0, comments: 0 } });
});
