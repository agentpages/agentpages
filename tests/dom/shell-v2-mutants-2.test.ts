import { afterEach, beforeEach, expect, test } from "vitest";
import { failed, settle } from "../support/host.ts";
import { entered, opened, openedResult, result, shellSubject, SRC } from "../support/shell.ts";
import { A_UUID, discard, FRAME_ORIGIN, frameView, mounted, prepare } from "../support/shell-dom.ts";

beforeEach(prepare);

afterEach(discard);

const CHILD = "https://pages.test/p/child/secret";

test("[SHELL-1] a shell accepts a render visitor and treats it as not signed in", async () => {
  const subject = shellSubject();
  subject.store.open = () => result({ ...openedResult(), visitor: "render" });
  expect((await entered(subject)).screen().page?.signedIn).toBe(false);
});

test("[FRAME-1] [FRAME-4] a mounted shell frame opens embedded pages and maps Store failures to host errors", async () => {
  const server = await mounted();
  const { say, posted } = frameView();
  const ask = async (id: number): Promise<unknown> => {
    say({ jsonrpc: "2.0", id, method: "agentpages/frames/open", params: { url: CHILD } });
    await settle();
    return posted.at(-1);
  };

  server.open = opened({ title: "Child", access: "link-read" });
  const ok = await ask(1);
  expect(server.asked).toContainEqual({
    address: `${location.origin}/open`,
    body: { url: CHILD, requestId: A_UUID, within: FRAME_ORIGIN },
  });
  expect(ok).toMatchObject([{ jsonrpc: "2.0", id: 1, result: { src: SRC, title: "Child", access: "link-read" } }, FRAME_ORIGIN]);

  server.open = failed("NotFound");
  expect(await ask(2)).toMatchObject([{ jsonrpc: "2.0", id: 2, error: { code: -32_050 } }, FRAME_ORIGIN]);

  server.open = failed("Forbidden");
  expect(await ask(3)).toMatchObject([{ jsonrpc: "2.0", id: 3, error: { code: -32_053 } }, FRAME_ORIGIN]);

  server.open = failed("Internal");
  expect(await ask(4)).toMatchObject([{ jsonrpc: "2.0", id: 4, error: { code: -32_055 } }, FRAME_ORIGIN]);
});
