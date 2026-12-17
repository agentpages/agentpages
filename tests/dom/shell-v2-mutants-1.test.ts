import { afterEach, beforeEach, expect, test } from "vitest";
import { mountRender } from "@agentpages/shell";
import { A_UUID, deploy, discard, FRAME_ORIGIN, frameView, prepare, serving } from "../support/shell-dom.ts";
import { CAPABILITY, settle } from "../support/host.ts";
import { SRC } from "../support/shell.ts";

beforeEach(prepare);

afterEach(discard);

test("[RENDER-19] [FRAME-1] a frame opened inside a render asks the host with a generated request id", async () => {
  deploy({ capability: CAPABILITY, url: "https://pages.test/p/page/secret", version: 3, src: SRC, pass: "the.pass" });
  const { asked } = serving();
  mountRender(document);
  await settle();
  const child = "https://pages.test/p/child/secret";
  frameView().say({ jsonrpc: "2.0", id: 1, method: "agentpages/frames/open", params: { url: child } });
  await settle();

  expect(asked[1]).toStrictEqual({
    address: `${location.origin}/open`,
    body: { url: child, requestId: A_UUID, within: FRAME_ORIGIN },
  });
});
